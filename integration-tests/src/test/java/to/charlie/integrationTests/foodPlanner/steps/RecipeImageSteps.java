package to.charlie.integrationTests.foodPlanner.steps;

import io.cucumber.java.Before;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import lombok.SneakyThrows;
import org.springframework.beans.factory.annotation.Autowired;
import software.amazon.awssdk.services.s3.S3Client;
import to.charlie.integrationTests.foodPlanner.S3Container;
import to.charlie.integrationTests.foodPlanner.utilities.Context;
import to.charlie.integrationTests.foodPlanner.utilities.Ports;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HexFormat;

/**
 * Plays the browser's part in an image upload: asks the API for a URL, then sends the file to it.
 */
public class RecipeImageSteps {

	private static final byte[] PNG = HexFormat.of().parseHex(
					"89504e470d0a1a0a0000000d4948445200000001000000010806000000" + "1f15c489");

	private final HttpClient client = HttpClient.newHttpClient();

	@Autowired
	private Context context;

	@Autowired
	private S3Client s3Client;

	private byte[] file;

	@Before("@RecipeImage")
	public void createBucket() {
		if (s3Client.listBuckets().buckets().isEmpty()) {
			s3Client.createBucket(create -> create.bucket(S3Container.BUCKET));
		}
	}

	@Given("I have a PNG file")
	public void iHaveAPngFile() {
		file = PNG;
	}

	@Given("I have a file that says {string}")
	public void iHaveAFileThatSays(final String text) {
		file = text.getBytes(StandardCharsets.UTF_8);
	}

	@When("I ask to upload it as {string}")
	public void iAskToUploadItAs(final String contentType) {
		iAskToUpload(contentType, file.length);
	}

	@SneakyThrows
	@When("I ask to upload {string} of {long} bytes")
	public void iAskToUpload(final String contentType, final long size) {
		send(HttpRequest.newBuilder(URI.create("http://localhost:" + Ports.SPRING + "/recipe/image"))
						.header("Content-Type", "application/json")
						.POST(BodyPublishers.ofString(
										"{\"contentType\": \"%s\", \"size\": %d}".formatted(contentType, size))));
	}

	@When("I send the file to the upload URL as {string}")
	public void iSendTheFileToTheUploadUrlAs(final String contentType) {
		putToUploadUrl(contentType, file);
	}

	@When("I send a bigger file to the upload URL as {string}")
	public void iSendABiggerFileToTheUploadUrlAs(final String contentType) {
		putToUploadUrl(contentType, Arrays.copyOf(file, file.length + 1));
	}

	@SneakyThrows
	@Then("the image at {string} should be the uploaded file, served as {string}")
	public void theImageShouldBeTheUploadedFile(final String key, final String contentType) {
		final HttpResponse<byte[]> response = client.send(
						HttpRequest.newBuilder(URI.create(context.get(key))).build(), BodyHandlers.ofByteArray());

		final String actualType = response.headers().firstValue("Content-Type").orElse(null);
		if (response.statusCode() != 200 || !Arrays.equals(file, response.body()) || !contentType.equals(actualType)) {
			throw new AssertionError("Expected the uploaded file as " + contentType + ", but got status "
							+ response.statusCode() + " and " + response.body().length + " bytes of " + actualType);
		}
	}

	private void putToUploadUrl(final String contentType, final byte[] body) {
		send(HttpRequest.newBuilder(URI.create(context.get("UPLOAD_URL")))
						.header("Content-Type", contentType)
						.PUT(BodyPublishers.ofByteArray(body)));
	}

	@SneakyThrows
	private void send(final HttpRequest.Builder request) {
		final HttpResponse<String> response = client.send(request.build(), BodyHandlers.ofString());

		context.set("RESPONSE_STATUS", String.valueOf(response.statusCode()));
		context.set("RESPONSE_BODY", response.body());
	}
}

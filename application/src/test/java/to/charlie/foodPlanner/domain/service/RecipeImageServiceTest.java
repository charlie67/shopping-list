package to.charlie.foodPlanner.domain.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.ResponseBytes;
import software.amazon.awssdk.core.exception.SdkClientException;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.CopyObjectRequest;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import to.charlie.foodPlanner.config.RecipeImageConfiguration;
import to.charlie.foodPlanner.domain.model.dto.recipeImage.ImageUploadDto;
import to.charlie.foodPlanner.domain.model.dto.recipeImage.ImageUploadRequestDto;

import java.util.HexFormat;
import java.util.UUID;
import java.util.function.Consumer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RecipeImageServiceTest {

	private static final long MAX_SIZE = 10 * 1024 * 1024;
	private static final UUID ID = UUID.randomUUID();

	@Mock
	private S3Client s3Client;

	private RecipeImageConfiguration configuration;
	private RecipeImageService service;

	@BeforeEach
	void setUp() {
		configuration = new RecipeImageConfiguration();
		configuration.setBucket("pictures");
		configuration.setRegion("eu-west-2");

		// Signing happens offline, so the real presigner can be used.
		final S3Presigner presigner = S3Presigner.builder()
						.region(Region.EU_WEST_2)
						.credentialsProvider(StaticCredentialsProvider.create(AwsBasicCredentials.create("id", "secret")))
						.build();
		service = new RecipeImageService(configuration, s3Client, presigner);
	}

	@Test
	void createUpload_whenTheImageIsAllowed_thenSignsItsTypeAndSizeForAPrivateKey() {
		// when
		final ImageUploadDto upload = service.createUpload(new ImageUploadRequestDto("image/png", MAX_SIZE));

		// then
		assertThat(upload.uploadUrl())
						.startsWith("https://pictures.s3.eu-west-2.amazonaws.com/pending/" + upload.id() + "?")
						.contains("X-Amz-SignedHeaders=content-length%3Bcontent-type%3Bhost")
						.contains("X-Amz-Expires=300");
	}

	@ParameterizedTest
	@CsvSource({
					"image/svg+xml, 100, 415",
					"text/html, 100, 415",
					", 100, 415",
					"image/png, 0, 400",
					"image/png, -1, 400",
					"image/png, 10485761, 413",
	})
	void createUpload_whenTheFileIsNotAllowed_thenItIsRejected(final String contentType, final long size,
	                                                           final int status) {
		assertStatus(() -> service.createUpload(new ImageUploadRequestDto(contentType, size)), status);
	}

	@Test
	void whenNoBucketIsConfigured_thenUploadsAreUnavailable() {
		// given
		configuration.setBucket("");

		// when / then
		assertStatus(() -> service.createUpload(new ImageUploadRequestDto("image/png", 1)), 503);
		assertStatus(() -> service.completeUpload(ID), 503);
	}

	@ParameterizedTest
	@CsvSource({
					"ffd8ffe000104a4649460001, jpg, image/jpeg",
					"89504e470d0a1a0a0000000d, png, image/png",
					"524946460a00000057454250, webp, image/webp",
	})
	void completeUpload_whenTheFileIsAnImage_thenPublishesTheCheckedFileAsItsRealType(
					final String start, final String extension, final String contentType) {
		// given
		givenUploadStartsWith(start);

		// when
		final String imageUrl = service.completeUpload(ID).imageUrl();

		// then
		final String key = "recipe-images/" + ID + "." + extension;
		assertThat(imageUrl).isEqualTo("https://pictures.s3.eu-west-2.amazonaws.com/" + key);
		final CopyObjectRequest copy = capturedCopy();
		assertThat(copy.sourceKey()).isEqualTo("pending/" + ID);
		assertThat(copy.copySourceIfMatch()).isEqualTo("etag");
		assertThat(copy.destinationKey()).isEqualTo(key);
		assertThat(copy.contentType()).isEqualTo(contentType);
		assertThat(capturedDelete().key()).isEqualTo("pending/" + ID);
	}

	@Test
	void completeUpload_whenAPublicBaseUrlIsConfigured_thenTheImageIsLinkedFromThere() {
		// given
		configuration.setPublicBaseUrl("https://cdn.example.com/");
		givenUploadStartsWith("ffd8ffe000104a4649460001");

		// when / then
		assertThat(service.completeUpload(ID).imageUrl())
						.isEqualTo("https://cdn.example.com/recipe-images/" + ID + ".jpg");
	}

	@ParameterizedTest
	@CsvSource({
					// "<html><body>"
					"3c68746d6c3e3c626f64793e",
					// A RIFF file that is audio rather than WebP.
					"524946460a00000057415645",
					"ff",
	})
	void completeUpload_whenTheFileIsNotAnImage_thenItIsDeletedAndNeverPublished(final String start) {
		// given
		givenUploadStartsWith(start);

		// when / then
		assertStatus(() -> service.completeUpload(ID), 422);
		assertThat(capturedDelete().key()).isEqualTo("pending/" + ID);
		verify(s3Client, never()).copyObject(anyConsumer());
	}

	@Test
	void completeUpload_whenNothingWasUploaded_thenReturnsNotFound() {
		// given
		when(s3Client.getObjectAsBytes(anyConsumer())).thenThrow(NoSuchKeyException.builder().build());

		// when / then
		assertStatus(() -> service.completeUpload(ID), 404);
	}

	@Test
	void completeUpload_whenThePendingFileCannotBeDeleted_thenTheImageIsStillReturned() {
		// given
		givenUploadStartsWith("ffd8ffe000104a4649460001");
		when(s3Client.deleteObject(anyConsumer())).thenThrow(SdkClientException.create("offline"));

		// when / then
		assertThat(service.completeUpload(ID).imageUrl()).endsWith(ID + ".jpg");
	}

	private void givenUploadStartsWith(final String hex) {
		when(s3Client.getObjectAsBytes(anyConsumer())).thenReturn(ResponseBytes.fromByteArray(
						GetObjectResponse.builder().eTag("etag").build(), HexFormat.of().parseHex(hex)));
	}

	private CopyObjectRequest capturedCopy() {
		final ArgumentCaptor<Consumer<CopyObjectRequest.Builder>> captor = ArgumentCaptor.captor();
		verify(s3Client).copyObject(captor.capture());
		return CopyObjectRequest.builder().applyMutation(captor.getValue()).build();
	}

	private DeleteObjectRequest capturedDelete() {
		final ArgumentCaptor<Consumer<DeleteObjectRequest.Builder>> captor = ArgumentCaptor.captor();
		verify(s3Client).deleteObject(captor.capture());
		return DeleteObjectRequest.builder().applyMutation(captor.getValue()).build();
	}

	private static <T> Consumer<T> anyConsumer() {
		return any();
	}

	private static void assertStatus(final Runnable call, final int status) {
		assertThatThrownBy(call::run)
						.isInstanceOfSatisfying(ResponseStatusException.class,
										e -> assertThat(e.getStatusCode().value()).isEqualTo(status));
	}
}

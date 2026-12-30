package to.charlie.integrationTests.foodPlanner;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.utility.DockerImageName;

public class S3Container extends GenericContainer<S3Container> {

	public static final String BUCKET = "recipe-images-test";

	private static final Logger logger = LoggerFactory.getLogger(S3Container.class);
	private static final DockerImageName IMAGE = DockerImageName.parse("localstack/localstack:4.0");
	private static final int S3_PORT = 4566;
	private static S3Container container;

	private S3Container() {
		super(IMAGE);
		withExposedPorts(S3_PORT);
		withEnv("SERVICES", "s3");
		// Off by default, and without it an upload that breaks the signed type or size would be let in.
		withEnv("S3_SKIP_SIGNATURE_VALIDATION", "0");
		waitingFor(Wait.forLogMessage(".*Ready\\.\\n", 1));
	}

	public static S3Container getInstance() {
		if (container == null) {
			container = new S3Container();
			container.start();
			final String endpoint = "http://" + container.getHost() + ":" + container.getMappedPort(S3_PORT);
			logger.info("S3Container started with endpoint: {}", endpoint);
			System.setProperty("aws.accessKeyId", "test");
			System.setProperty("aws.secretAccessKey", "test");
			System.setProperty("recipe-image.bucket", BUCKET);
			System.setProperty("recipe-image.endpoint", endpoint);
			System.setProperty("recipe-image.public-base-url", endpoint + "/" + BUCKET);
		}
		return container;
	}

	@Override
	public void stop() {
		//do nothing, JVM handles shut down
		logger.info("S3Container is stopping.");
	}
}

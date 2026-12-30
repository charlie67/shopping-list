package to.charlie.foodPlanner.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.util.StringUtils;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3ClientBuilder;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

import java.net.URI;

/**
 * Credentials come from the AWS default chain and are only looked up when a request is signed, so
 * neither bean needs any to be created.
 */
@Configuration
public class S3ClientConfiguration {

	@Bean
	public S3Client s3Client(final RecipeImageConfiguration configuration) {
		final S3ClientBuilder builder = S3Client.builder()
						.region(Region.of(configuration.getRegion()))
						.serviceConfiguration(serviceConfiguration(configuration));
		if (StringUtils.hasText(configuration.getEndpoint())) {
			builder.endpointOverride(URI.create(configuration.getEndpoint()));
		}
		return builder.build();
	}

	@Bean
	public S3Presigner s3Presigner(final RecipeImageConfiguration configuration) {
		final S3Presigner.Builder builder = S3Presigner.builder()
						.region(Region.of(configuration.getRegion()))
						.serviceConfiguration(serviceConfiguration(configuration));
		if (StringUtils.hasText(configuration.getEndpoint())) {
			builder.endpointOverride(URI.create(configuration.getEndpoint()));
		}
		return builder.build();
	}

	private S3Configuration serviceConfiguration(final RecipeImageConfiguration configuration) {
		// Other S3-compatible stores rarely serve a bucket from its own subdomain.
		return S3Configuration.builder()
						.pathStyleAccessEnabled(StringUtils.hasText(configuration.getEndpoint()))
						.build();
	}
}

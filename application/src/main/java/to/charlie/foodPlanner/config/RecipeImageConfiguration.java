package to.charlie.foodPlanner.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;
import org.springframework.util.StringUtils;
import org.springframework.util.unit.DataSize;

import java.time.Duration;

@Configuration
@ConfigurationProperties(prefix = "recipe-image")
@Getter
@Setter
public class RecipeImageConfiguration {

	private String bucket;

	private String region = "us-east-1";

	/**
	 * Where browsers load images from, when that is not the bucket itself (a CDN, for example).
	 */
	private String publicBaseUrl;

	/**
	 * Only for S3-compatible stores other than AWS.
	 */
	private String endpoint;

	private DataSize maxSize = DataSize.ofMegabytes(10);

	private Duration uploadUrlExpiry = Duration.ofMinutes(5);

	public boolean isEnabled() {
		return StringUtils.hasText(bucket);
	}

	public String publicUrlOf(final String key) {
		final String base = StringUtils.hasText(publicBaseUrl)
						? StringUtils.trimTrailingCharacter(publicBaseUrl, '/')
						: "https://%s.s3.%s.amazonaws.com".formatted(bucket, region);
		return base + "/" + key;
	}
}

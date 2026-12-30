package to.charlie.foodPlanner.domain.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import software.amazon.awssdk.core.ResponseBytes;
import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;
import software.amazon.awssdk.services.s3.model.MetadataDirective;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import to.charlie.foodPlanner.config.RecipeImageConfiguration;
import to.charlie.foodPlanner.domain.model.dto.recipeImage.ImageUploadDto;
import to.charlie.foodPlanner.domain.model.dto.recipeImage.ImageUploadRequestDto;
import to.charlie.foodPlanner.domain.model.dto.recipeImage.RecipeImageDto;
import to.charlie.foodPlanner.domain.model.internal.recipeImage.ImageType;

import java.util.Optional;
import java.util.UUID;

/**
 * Lets the browser upload a recipe image straight to S3. The file first lands under a private prefix,
 * and only moves to the public one after its contents have been checked. That also means an upload URL,
 * which keeps working until it expires, can never be used to change an image that has been accepted.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class RecipeImageService {

	static final String PENDING_PREFIX = "pending/";
	static final String PUBLIC_PREFIX = "recipe-images/";

	private final RecipeImageConfiguration configuration;
	private final S3Client s3Client;
	private final S3Presigner s3Presigner;

	public ImageUploadDto createUpload(final ImageUploadRequestDto request) {
		requireEnabled();

		final ImageType type = ImageType.fromContentType(request.contentType())
						.orElseThrow(() -> new ResponseStatusException(HttpStatus.UNSUPPORTED_MEDIA_TYPE));
		if (request.size() <= 0) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
		}
		if (request.size() > configuration.getMaxSize().toBytes()) {
			throw new ResponseStatusException(HttpStatus.CONTENT_TOO_LARGE);
		}

		final UUID id = UUID.randomUUID();
		// The type and size are part of the signature, so S3 turns away an upload of anything else.
		final String uploadUrl = s3Presigner.presignPutObject(presign -> presign
										.signatureDuration(configuration.getUploadUrlExpiry())
										.putObjectRequest(put -> put
														.bucket(configuration.getBucket())
														.key(PENDING_PREFIX + id)
														.contentType(type.getContentType())
														.contentLength(request.size())))
						.url()
						.toString();

		return new ImageUploadDto(id, uploadUrl);
	}

	public RecipeImageDto completeUpload(final UUID id) {
		requireEnabled();

		final String pendingKey = PENDING_PREFIX + id;
		final ResponseBytes<GetObjectResponse> start;
		try {
			start = s3Client.getObjectAsBytes(get -> get
							.bucket(configuration.getBucket())
							.key(pendingKey)
							.range("bytes=0-" + (ImageType.SIGNATURE_LENGTH - 1)));
		} catch (final NoSuchKeyException e) {
			throw new ResponseStatusException(HttpStatus.NOT_FOUND);
		}

		final Optional<ImageType> type = ImageType.fromBytes(start.asByteArray());
		if (type.isEmpty()) {
			log.info("Uploaded file {} is not an image", id);
			deletePending(pendingKey);
			throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_CONTENT);
		}

		final String publicKey = PUBLIC_PREFIX + id + "." + type.get().getExtension();
		s3Client.copyObject(copy -> copy
						.sourceBucket(configuration.getBucket())
						.sourceKey(pendingKey)
						// Fails if the file was replaced after it was checked.
						.copySourceIfMatch(start.response().eTag())
						.destinationBucket(configuration.getBucket())
						.destinationKey(publicKey)
						.metadataDirective(MetadataDirective.REPLACE)
						.contentType(type.get().getContentType())
						.cacheControl("public, max-age=31536000, immutable"));
		deletePending(pendingKey);

		log.info("Stored recipe image {}", publicKey);
		return new RecipeImageDto(configuration.publicUrlOf(publicKey));
	}

	private void requireEnabled() {
		if (!configuration.isEnabled()) {
			throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
		}
	}

	// Whatever is left behind is removed by the bucket's lifecycle rule, so failing here costs nothing.
	private void deletePending(final String key) {
		try {
			s3Client.deleteObject(delete -> delete.bucket(configuration.getBucket()).key(key));
		} catch (final SdkException e) {
			log.warn("Could not delete {}", key, e);
		}
	}
}

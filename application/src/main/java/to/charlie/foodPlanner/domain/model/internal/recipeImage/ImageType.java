package to.charlie.foodPlanner.domain.model.internal.recipeImage;

import lombok.Getter;
import lombok.RequiredArgsConstructor;

import java.util.Arrays;
import java.util.HexFormat;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * The image formats a recipe can be given. SVG is left out on purpose: it can carry scripts.
 */
@Getter
@RequiredArgsConstructor
public enum ImageType {
	JPEG("image/jpeg", "jpg", "ffd8ff.*"),
	PNG("image/png", "png", "89504e470d0a1a0a.*"),
	// "RIFF", four bytes of file size, "WEBP".
	WEBP("image/webp", "webp", "52494646.{8}57454250.*");

	/**
	 * How much of a file has to be read to recognise any of the formats.
	 */
	public static final int SIGNATURE_LENGTH = 12;

	private final String contentType;
	private final String extension;
	private final String signature;

	public static Optional<ImageType> fromContentType(final String contentType) {
		return Arrays.stream(values())
						.filter(type -> type.contentType.equals(contentType))
						.findFirst();
	}

	/**
	 * Goes by what the file starts with, whatever it claims to be.
	 */
	public static Optional<ImageType> fromBytes(final byte[] start) {
		final String hex = HexFormat.of().formatHex(start);
		return Arrays.stream(values())
						.filter(type -> Pattern.matches(type.signature, hex))
						.findFirst();
	}
}

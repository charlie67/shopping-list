package to.charlie.foodPlanner.domain.model.dto.recipeImage;

import java.util.UUID;

/**
 * Where the browser should PUT the file. The request must carry the content type it asked for.
 */
public record ImageUploadDto(UUID id, String uploadUrl) {

}

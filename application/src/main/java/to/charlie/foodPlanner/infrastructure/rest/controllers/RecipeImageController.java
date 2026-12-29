package to.charlie.foodPlanner.infrastructure.rest.controllers;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import to.charlie.foodPlanner.domain.model.dto.recipeImage.ImageUploadDto;
import to.charlie.foodPlanner.domain.model.dto.recipeImage.ImageUploadRequestDto;
import to.charlie.foodPlanner.domain.model.dto.recipeImage.RecipeImageDto;
import to.charlie.foodPlanner.domain.service.RecipeImageService;

import java.util.UUID;

@RestController
@RequestMapping("/recipe/image")
@RequiredArgsConstructor
public class RecipeImageController {

	private final RecipeImageService recipeImageService;

	@PostMapping
	public ResponseEntity<ImageUploadDto> createUpload(@RequestBody final ImageUploadRequestDto request) {
		return ResponseEntity.status(HttpStatus.CREATED).body(recipeImageService.createUpload(request));
	}

	@PostMapping("/{id}/complete")
	public ResponseEntity<RecipeImageDto> completeUpload(@PathVariable final UUID id) {
		return ResponseEntity.ok(recipeImageService.completeUpload(id));
	}
}

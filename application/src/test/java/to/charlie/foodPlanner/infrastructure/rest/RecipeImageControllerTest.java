package to.charlie.foodPlanner.infrastructure.rest;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.server.ResponseStatusException;
import to.charlie.foodPlanner.domain.model.dto.recipeImage.ImageUploadDto;
import to.charlie.foodPlanner.domain.model.dto.recipeImage.ImageUploadRequestDto;
import to.charlie.foodPlanner.domain.model.dto.recipeImage.RecipeImageDto;
import to.charlie.foodPlanner.domain.service.RecipeImageService;
import to.charlie.foodPlanner.infrastructure.rest.controllers.RecipeImageController;

import java.util.UUID;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class RecipeImageControllerTest {

	private static final UUID ID = UUID.randomUUID();

	@Mock
	private RecipeImageService recipeImageService;

	private MockMvc mockMvc;

	@BeforeEach
	void setUp() {
		mockMvc = MockMvcBuilders.standaloneSetup(new RecipeImageController(recipeImageService)).build();
	}

	@Test
	void createUpload_whenAllowed_thenReturnsCreatedWithTheUploadUrl() throws Exception {
		// given
		when(recipeImageService.createUpload(new ImageUploadRequestDto("image/png", 42)))
						.thenReturn(new ImageUploadDto(ID, "https://s3/upload"));

		// when / then
		mockMvc.perform(post("/recipe/image")
										.contentType(MediaType.APPLICATION_JSON)
										.content("{\"contentType\": \"image/png\", \"size\": 42}"))
						.andExpect(status().isCreated())
						.andExpect(jsonPath("$.id").value(ID.toString()))
						.andExpect(jsonPath("$.uploadUrl").value("https://s3/upload"));
	}

	@Test
	void completeUpload_whenTheFileIsAnImage_thenReturnsItsUrl() throws Exception {
		// given
		when(recipeImageService.completeUpload(ID)).thenReturn(new RecipeImageDto("https://s3/image.png"));

		// when / then
		mockMvc.perform(post("/recipe/image/{id}/complete", ID))
						.andExpect(status().isOk())
						.andExpect(jsonPath("$.imageUrl").value("https://s3/image.png"));
	}

	@Test
	void completeUpload_whenTheFileIsRejected_thenReturnsTheRejectionsStatus() throws Exception {
		// given
		when(recipeImageService.completeUpload(ID))
						.thenThrow(new ResponseStatusException(HttpStatus.UNPROCESSABLE_CONTENT));

		// when / then
		mockMvc.perform(post("/recipe/image/{id}/complete", ID))
						.andExpect(status().isUnprocessableContent());
	}

	@Test
	void completeUpload_whenTheIdIsNotAUuid_thenReturnsBadRequest() throws Exception {
		mockMvc.perform(post("/recipe/image/{id}/complete", "not-an-id"))
						.andExpect(status().isBadRequest());
	}
}

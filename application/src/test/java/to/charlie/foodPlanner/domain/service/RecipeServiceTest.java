package to.charlie.foodPlanner.domain.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.modelmapper.ModelMapper;
import to.charlie.foodPlanner.domain.extraction.recipe.manualjson.ManualJsonExtractor;
import to.charlie.foodPlanner.domain.model.dto.extraction.ExtractedRecipeDto;
import to.charlie.foodPlanner.domain.model.exception.DuplicateRecipeException;
import to.charlie.foodPlanner.domain.model.exception.RecipeExtractionFailed;
import to.charlie.foodPlanner.domain.model.internal.recipeExtraction.ExtractedRecipe;
import to.charlie.foodPlanner.domain.service.plan.RecipeYieldParser;
import to.charlie.foodPlanner.infrastructure.dal.dao.RecipeDao;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RecipeServiceTest {

	private static final String URL = "https://example.com/recipe";

	@Mock
	private RecipeDao recipeDao;

	@Mock
	private RecipeExtractionService recipeExtractionService;

	@Mock
	private ManualJsonExtractor manualJsonExtractor;

	private RecipeService service;

	@BeforeEach
	void setUp() {
		service = new RecipeService(recipeDao, recipeExtractionService, manualJsonExtractor, new ModelMapper(),
						new RecipeYieldParser());
	}

	@Test
	void saveRecipe_whenAnExtractedRecipesUrlIsAlreadySaved_thenReturnsTheStoredCopy()
					throws DuplicateRecipeException {
		// given
		final ExtractedRecipeDto stored = ExtractedRecipeDto.builder().name("Stored").url(URL).build();
		when(recipeDao.existsByUrl(URL)).thenReturn(true);
		when(recipeDao.findDtoByUrl(URL)).thenReturn(Optional.of(stored));

		// when
		final ExtractedRecipeDto result = service.saveRecipe(
						ExtractedRecipeDto.builder().name("Again").url(URL).extractionMethod("JSON-LD").build());

		// then
		assertThat(result).isSameAs(stored);
		verify(recipeDao, never()).save(any(ExtractedRecipe.class));
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = "manual_json")
	void saveRecipe_whenAHandWrittenRecipesUrlIsAlreadySaved_thenItIsRejectedRatherThanDropped(
					final String extractionMethod) {
		// given
		when(recipeDao.existsByUrl(URL)).thenReturn(true);

		// when / then
		assertThatThrownBy(() -> service.saveRecipe(
						ExtractedRecipeDto.builder().name("Mine").url(URL).extractionMethod(extractionMethod).build()))
						.isInstanceOf(DuplicateRecipeException.class);
		verify(recipeDao, never()).save(any(ExtractedRecipe.class));
	}

	@Test
	void updateRecipe_whenTheUrlBelongsToAnotherRecipe_thenItIsRejected() {
		// given
		final UUID id = UUID.randomUUID();
		when(recipeDao.existsByUrlOnAnotherRecipe(URL, id)).thenReturn(true);

		// when / then
		assertThatThrownBy(() -> service.updateRecipe(id, ExtractedRecipeDto.builder().name("Mine").url(URL).build()))
						.isInstanceOf(DuplicateRecipeException.class);
		verify(recipeDao, never()).save(any(ExtractedRecipe.class));
	}

	@Test
	void extractRecipeFromJson_whenTheUrlIsAlreadySaved_thenStillReturnsWhatTheJsonSays()
					throws RecipeExtractionFailed {
		// given
		when(manualJsonExtractor.extract("json")).thenReturn(ExtractedRecipe.builder()
						.name("Edited").url(URL)
						.extractedRecipeIngredients(List.of()).extractedRecipeInstructions(List.of())
						.build());

		// when
		final ExtractedRecipeDto result = service.extractRecipeFromJson("json");

		// then
		assertThat(result.getName()).isEqualTo("Edited");
		assertThat(result.getId()).isNull();
		verify(recipeDao, never()).findDtoByUrl(any());
	}
}

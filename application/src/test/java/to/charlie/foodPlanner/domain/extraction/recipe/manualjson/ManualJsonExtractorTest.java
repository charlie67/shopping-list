package to.charlie.foodPlanner.domain.extraction.recipe.manualjson;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import to.charlie.foodPlanner.config.ObjectMapperConfiguration;
import to.charlie.foodPlanner.domain.extraction.ingredient.IngredientBreakdownService;
import to.charlie.foodPlanner.domain.model.exception.RecipeExtractionFailed;
import to.charlie.foodPlanner.domain.model.internal.recipeExtraction.ExtractedRecipe;
import to.charlie.foodPlanner.domain.model.internal.recipeExtraction.ExtractedRecipeIngredient;
import to.charlie.foodPlanner.domain.model.internal.recipeExtraction.ExtractedRecipeInstruction;
import to.charlie.foodPlanner.domain.model.internal.recipeExtraction.ExtractionMethod;
import tools.jackson.core.JacksonException;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class ManualJsonExtractorTest {

	@Mock
	private IngredientBreakdownService ingredientBreakdownService;

	private ManualJsonExtractor extractor;

	@BeforeEach
	void setUp() {
		extractor = new ManualJsonExtractor(new ObjectMapperConfiguration().manualJsonObjectMapper(),
						ingredientBreakdownService);

		when(ingredientBreakdownService.convertIngredient(anyString())).thenAnswer(invocation -> List.of(
						ExtractedRecipeIngredient.builder().fullText(invocation.getArgument(0)).build()));
	}

	@Test
	void extract_whenEveryAttributeIsGiven_thenAllAreRead() throws RecipeExtractionFailed {
		// when
		final ExtractedRecipe recipe = extractor.extract("""
						{"name":"Soup","description":"Warm\\nand filling","url":"https://example.com/soup",
						 "imageUrl":"https://example.com/soup.jpg","prepTime":"10 mins","cookTime":"20 mins",
						 "totalTime":"30 mins","recipeYield":4,"recipeCategory":"Main","keywords":"easy, quick",
						 "datePublished":"2026-01-01","dateModified":"2026-01-02",
						 "ingredients":["1 onion","1 carrot"],"instructions":["Chop","Boil"],
						 "nutrition":{"calories":"1","fatContent":"2","saturatedFatContent":"3","carbohydrateContent":"4",
						  "sugarContent":"5","fiberContent":"6","proteinContent":"7","sodiumContent":"8"}}""");

		// then
		assertThat(recipe).usingRecursiveComparison().isEqualTo(ExtractedRecipe.builder()
						.name("Soup").description("Warm\nand filling").url("https://example.com/soup")
						.imageUrl("https://example.com/soup.jpg").prepTime("10 mins").cookTime("20 mins")
						.totalTime("30 mins").recipeYield("4").recipeCategory("Main").keywords(List.of("easy", "quick"))
						.datePublished("2026-01-01").dateModified("2026-01-02")
						.extractedRecipeIngredients(List.of(
										ExtractedRecipeIngredient.builder().fullText("1 onion").build(),
										ExtractedRecipeIngredient.builder().fullText("1 carrot").build()))
						.extractedRecipeInstructions(List.of(
										ExtractedRecipeInstruction.builder().text("Chop").build(),
										ExtractedRecipeInstruction.builder().text("Boil").build()))
						.calories("1").fatContent("2").saturatedFatContent("3").carbohydrateContent("4")
						.sugarContent("5").fiberContent("6").proteinContent("7").sodiumContent("8")
						.extractionMethod(ExtractionMethod.MANUAL_JSON)
						.build());
	}

	@Test
	void extract_whenStepsAreInASection_thenTheHeadingComesAheadOfThem() throws RecipeExtractionFailed {
		// when
		final ExtractedRecipe recipe = extractor.extract("""
						{"name":"Pie","instructions":["Heat the oven",{"section":"Bake","steps":["Put it in","Wait"]}]}""");

		// then
		assertThat(recipe.getExtractedRecipeInstructions())
						.extracting(ExtractedRecipeInstruction::getType, ExtractedRecipeInstruction::getText)
						.containsExactly(tuple(null, "Heat the oven"), tuple("HowToSection", "Bake"),
										tuple(null, "Put it in"), tuple(null, "Wait"));
	}

	@Test
	void extract_whenAttributesAreLeftBlank_thenTheyAreNotFilledIn() throws RecipeExtractionFailed {
		// given what the UI's LLM instructions ask for when the recipe does not say, and a trailing comma
		final ExtractedRecipe recipe = extractor.extract("""
						{"name":"Sparse soup","description":"","url":"","imageUrl":"","keywords":"",
						 "ingredients":["1 onion",""],"instructions":[""],"nutrition":{"calories":""},}""");

		// then
		assertThat(recipe.getUrl()).isNull();
		assertThat(recipe.getImageUrl()).isNull();
		assertThat(recipe.getDescription()).isNull();
		assertThat(recipe.getCalories()).isNull();
		assertThat(recipe.getKeywords()).isEmpty();
		assertThat(recipe.getExtractedRecipeIngredients()).hasSize(1);
		assertThat(recipe.getExtractedRecipeInstructions()).isEmpty();
	}

	@ParameterizedTest
	@ValueSource(strings = {
					"{}", "[]", "", "42", "null",
					"{\"name\":\"Nothing to cook\"}",
					"{\"ingredients\":[\"1 onion\"]}",
					"{\"name\":\"Soup\",\"ingredients\":[{\"item\":\"onion\"}]}",
					"{\"name\":\"Soup\",\"instructions\":[{\"text\":\"Boil\"}]}",
					"{\"name\":\"Soup\",\"instructions\":[{\"section\":\"Boil\",\"steps\":[{\"text\":\"Boil\"}]}]}",
					"{\"@type\":\"Recipe\",\"name\":\"JSON-LD\",\"recipeIngredient\":[\"1 onion\"]}"})
	void extract_whenItIsNotARecipeInOurFormat_thenFails(final String json) {
		assertThatThrownBy(() -> extractor.extract(json)).isInstanceOf(RecipeExtractionFailed.class);
	}

	@Test
	void extract_whenTheTextIsNotJson_thenThrowsJacksonException() {
		assertThatThrownBy(() -> extractor.extract("{\"name\": \"Soup"))
						.isInstanceOf(JacksonException.class);
	}
}

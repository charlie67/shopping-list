package to.charlie.foodPlanner.domain.extraction.recipe.manualjson;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;
import to.charlie.foodPlanner.domain.extraction.ingredient.IngredientBreakdownService;
import to.charlie.foodPlanner.domain.model.exception.RecipeExtractionFailed;
import to.charlie.foodPlanner.domain.model.internal.recipeExtraction.ExtractedRecipe;
import to.charlie.foodPlanner.domain.model.internal.recipeExtraction.ExtractedRecipeInstruction;
import to.charlie.foodPlanner.domain.model.internal.recipeExtraction.ExtractionMethod;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Objects;
import java.util.stream.Stream;

/**
 * Reads a recipe the user wrote as JSON, in the format {@link ManualJsonRecipe} describes. There is no
 * page involved, so this is not a {@code RecipeExtractor} and takes no part in the chain of them.
 */
@Component
public class ManualJsonExtractor {

	/** How a heading among the steps is marked on every stored recipe. */
	private static final String SECTION_TYPE = "HowToSection";

	private final ObjectMapper objectMapper;
	private final IngredientBreakdownService ingredientBreakdownService;

	public ManualJsonExtractor(@Qualifier("manualJsonObjectMapper") final ObjectMapper objectMapper,
	                           final IngredientBreakdownService ingredientBreakdownService) {
		this.objectMapper = objectMapper;
		this.ingredientBreakdownService = ingredientBreakdownService;
	}

	/**
	 * @throws JacksonException       when the text is not JSON
	 * @throws RecipeExtractionFailed when it is JSON, but not a recipe in our format
	 */
	public ExtractedRecipe extract(final String json) throws RecipeExtractionFailed {
		final ManualJsonRecipe source = read(objectMapper.readTree(json));

		final String name = tidy(source.name());
		final List<String> ingredients = tidy(source.ingredients()).toList();
		final List<ExtractedRecipeInstruction> instructions = readInstructions(source.instructions());

		if (name == null || (ingredients.isEmpty() && instructions.isEmpty())) {
			throw new RecipeExtractionFailed("Recipe JSON needs a name, and ingredients or instructions");
		}

		final ManualJsonRecipe.Nutrition nutrition =
						source.nutrition() == null ? ManualJsonRecipe.Nutrition.EMPTY : source.nutrition();

		return ExtractedRecipe.builder()
						.name(name)
						.description(tidy(source.description()))
						.url(tidy(source.url()))
						.imageUrl(tidy(source.imageUrl()))
						.prepTime(tidy(source.prepTime()))
						.cookTime(tidy(source.cookTime()))
						.totalTime(tidy(source.totalTime()))
						.recipeYield(tidy(source.recipeYield()))
						.recipeCategory(tidy(source.recipeCategory()))
						// written as one comma separated string or as a list
						.keywords(tidy(source.keywords())
										.flatMap(keywords -> tidy(Arrays.asList(keywords.split(","))))
										.toList())
						.datePublished(tidy(source.datePublished()))
						.dateModified(tidy(source.dateModified()))
						.extractedRecipeIngredients(ingredients.stream()
										.flatMap(line -> ingredientBreakdownService.convertIngredient(line).stream())
										.toList())
						.extractedRecipeInstructions(instructions)
						.calories(tidy(nutrition.calories()))
						.fatContent(tidy(nutrition.fatContent()))
						.saturatedFatContent(tidy(nutrition.saturatedFatContent()))
						.carbohydrateContent(tidy(nutrition.carbohydrateContent()))
						.sugarContent(tidy(nutrition.sugarContent()))
						.fiberContent(tidy(nutrition.fiberContent()))
						.proteinContent(tidy(nutrition.proteinContent()))
						.sodiumContent(tidy(nutrition.sodiumContent()))
						.extractionMethod(ExtractionMethod.MANUAL_JSON)
						.build();
	}

	private ManualJsonRecipe read(final JsonNode root) throws RecipeExtractionFailed {
		if (!root.isObject()) {
			throw new RecipeExtractionFailed("Recipe JSON must be a single object");
		}

		try {
			return objectMapper.treeToValue(root, ManualJsonRecipe.class);
		} catch (final JacksonException e) {
			throw new RecipeExtractionFailed("Recipe JSON is not in the expected format: " + e.getOriginalMessage());
		}
	}

	private static List<ExtractedRecipeInstruction> readInstructions(final List<JsonNode> instructions)
					throws RecipeExtractionFailed {
		final List<ExtractedRecipeInstruction> steps = new ArrayList<>();
		if (instructions == null) {
			return steps;
		}

		for (final JsonNode instruction : instructions) {
			if (instruction == null || instruction.isNull()) {
				continue;
			}

			if (instruction.isString()) {
				addStep(steps, null, instruction.asString());
			} else if (instruction.path("steps").isArray()) {
				addStep(steps, SECTION_TYPE, instruction.path("section").asString(""));
				for (final JsonNode step : instruction.get("steps")) {
					if (!step.isString()) {
						throw new RecipeExtractionFailed("Every step in a section must be text");
					}
					addStep(steps, null, step.asString());
				}
			} else {
				// said out loud rather than skipped, or a step would go missing without anyone noticing
				throw new RecipeExtractionFailed("Every instruction must be text, or a section with steps");
			}
		}

		return steps;
	}

	private static void addStep(final List<ExtractedRecipeInstruction> steps, final String type, final String text) {
		final String tidied = tidy(text);
		if (tidied != null) {
			steps.add(ExtractedRecipeInstruction.builder().type(type).text(tidied).build());
		}
	}

	private static Stream<String> tidy(final List<String> values) {
		return values == null
						? Stream.empty()
						: values.stream().map(ManualJsonExtractor::tidy).filter(Objects::nonNull);
	}

	/** Blank is how the format says a value is missing. */
	private static String tidy(final String value) {
		return value == null || value.isBlank() ? null : value.strip();
	}
}

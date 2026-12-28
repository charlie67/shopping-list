package to.charlie.foodPlanner.domain.extraction.recipe.manualjson;

import tools.jackson.databind.JsonNode;

import java.util.List;

record ManualJsonRecipe(
				String name,
				String description,
				String url,
				String imageUrl,
				String prepTime,
				String cookTime,
				String totalTime,
				String recipeYield,
				String recipeCategory,
				List<String> keywords,
				String datePublished,
				String dateModified,
				List<String> ingredients,
				List<JsonNode> instructions,
				Nutrition nutrition) {

	record Nutrition(
					String calories,
					String fatContent,
					String saturatedFatContent,
					String carbohydrateContent,
					String sugarContent,
					String fiberContent,
					String proteinContent,
					String sodiumContent) {

		static final Nutrition EMPTY = new Nutrition(null, null, null, null, null, null, null, null);
	}
}

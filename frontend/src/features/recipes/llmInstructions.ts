// Every attribute the JSON view reads, each described by its value. Keep in step with toRecipeJson.
const JSON_FORMAT = {
    name: '<recipe name>',
    description: '<short description>',
    url: '<link to the original recipe>',
    image: '<link to a photo>',
    prepTime: '<e.g. 10 mins>',
    cookTime: '<e.g. 1 hr 30 mins>',
    totalTime: '<e.g. 1 hr 40 mins>',
    recipeYield: '<e.g. 4 servings>',
    recipeCategory: '<e.g. Main course>',
    keywords: '<comma separated keywords>',
    datePublished: '<YYYY-MM-DD>',
    dateModified: '<YYYY-MM-DD>',
    recipeIngredient: [
        '<one ingredient with its quantity, e.g. 4 large onions, sliced>',
        '<next ingredient>',
    ],
    recipeInstructions: ['<first step>', '<next step>'],
    nutrition: {
        calories: '<e.g. 250 kcal>',
        fatContent: '<e.g. 10 g>',
        saturatedFatContent: '<e.g. 3 g>',
        carbohydrateContent: '<e.g. 30 g>',
        sugarContent: '<e.g. 5 g>',
        fiberContent: '<e.g. 4 g>',
        proteinContent: '<e.g. 12 g>',
        sodiumContent: '<e.g. 400 mg>',
    },
};

/** A prompt to hand an LLM along with a recipe, asking for JSON that can be pasted into the JSON view. */
export const LLM_INSTRUCTIONS = `Convert the attached recipe to this JSON format. Do not make up any attributes. If something is missing, leave it blank.

${JSON.stringify(JSON_FORMAT, null, 2)}`;

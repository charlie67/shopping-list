import type {ExtractedRecipeDto, RecipeIngredient, RecipeInstruction} from '@/common/types/recipe';

const SECTION_TYPE = 'HowToSection';

// Our flat field names against the ones schema.org keeps inside its nutrition block.
const NUTRIENTS = [
    'calories',
    'fatContent',
    'saturatedFatContent',
    'carbohydrateContent',
    'sugarContent',
    'fiberContent',
    'proteinContent',
    'sodiumContent',
] as const;

/** A recipe with nothing filled in. Like any draft, it has no id until the backend stores it. */
export function blankRecipe(): ExtractedRecipeDto {
    return {
        url: null,
        name: '',
        imageUrl: '',
        description: '',
        dateModified: null,
        datePublished: null,
        keywords: null,
        cookTime: null,
        prepTime: null,
        totalTime: null,
        recipeCategory: null,
        recipeYield: null,
        servings: null,
        calories: null,
        fatContent: null,
        saturatedFatContent: null,
        carbohydrateContent: null,
        sugarContent: null,
        fiberContent: null,
        proteinContent: null,
        sodiumContent: null,
        extractionMethod: null,
        instructions: [],
        ingredients: [],
    } as unknown as ExtractedRecipeDto;
}

const tidy = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();

/** The line an ingredient is written as. A row filled in field by field has no text of its own. */
function ingredientLine(ingredient: RecipeIngredient): string {
    const written = tidy(ingredient.fullText);
    if (written) return written;

    const name = tidy(ingredient.ingredientName);
    if (!name) return '';

    const unit = ingredient.unit && ingredient.unit !== 'UNKNOWN' ? ingredient.unit.toLowerCase() : '';
    const quantity = tidy(ingredient.quantityText)
        || (ingredient.quantity ? tidy(`${ingredient.quantity} ${unit}`) : '');
    return tidy(`${quantity} ${name}`);
}

interface IngredientGroup {
    line: string;
    rows: RecipeIngredient[];
}

/**
 * One line can break down into several rows ("salt and pepper"), which all carry that line. Neighbours
 * sharing a line are the same line unless the ingredient repeats, which means it was written twice.
 */
function groupByLine(ingredients: RecipeIngredient[]): IngredientGroup[] {
    const groups: IngredientGroup[] = [];
    for (const row of ingredients) {
        const line = ingredientLine(row);
        if (!line) continue;

        const last = groups[groups.length - 1];
        const sameLine = last?.line === line
            && !last.rows.some((other) => tidy(other.ingredientName) === tidy(row.ingredientName));
        if (sameLine) {
            last.rows.push(row);
        } else {
            groups.push({line, rows: [row]});
        }
    }
    return groups;
}

function instructionsJson(instructions: RecipeInstruction[]): unknown[] {
    const result: unknown[] = [];
    // A heading arrives as a step of its own, ahead of the steps it covers.
    let sectionSteps: string[] | null = null;
    for (const step of instructions) {
        const text = tidy(step.text);
        if (!text) continue;

        if (step.type === SECTION_TYPE) {
            sectionSteps = [];
            result.push({'@type': SECTION_TYPE, name: text, itemListElement: sectionSteps});
        } else {
            (sectionSteps ?? result).push(text);
        }
    }
    return result;
}

/**
 * A recipe as schema.org JSON, leaving out whatever is not filled in. An untouched recipe gives an
 * empty string rather than an empty object, so there is nothing to clear before pasting.
 */
export function toRecipeJson(recipe: ExtractedRecipeDto): string {
    const nutrition = Object.fromEntries(
        NUTRIENTS.filter((key) => tidy(recipe[key])).map((key) => [key, recipe[key]]),
    );

    const fields: Record<string, unknown> = {
        name: recipe.name,
        description: recipe.description,
        url: recipe.url,
        image: recipe.imageUrl,
        prepTime: recipe.prepTime,
        cookTime: recipe.cookTime,
        totalTime: recipe.totalTime,
        recipeYield: recipe.recipeYield,
        recipeCategory: recipe.recipeCategory,
        keywords: recipe.keywords,
        datePublished: recipe.datePublished,
        dateModified: recipe.dateModified,
        recipeIngredient: groupByLine(recipe.ingredients).map((group) => group.line),
        recipeInstructions: instructionsJson(recipe.instructions),
        nutrition,
    };

    const filled = Object.entries(fields).filter(([, value]) =>
        typeof value === 'string' ? value.trim() : value && Object.keys(value).length > 0);

    return filled.length === 0 ? '' : JSON.stringify(Object.fromEntries(filled), null, 2);
}

/**
 * Takes what the backend read out of edited JSON back into the form. JSON carries less than the form
 * holds, so whatever was not touched keeps what it had. For an ingredient line that is the rows it broke
 * down into, along with any corrections made to them; rows never given a name have not been broken down
 * yet, so those take the backend's reading. For text it is the line breaks, which reading collapses.
 */
export function mergeReadRecipe(previous: ExtractedRecipeDto, read: ExtractedRecipeDto): ExtractedRecipeDto {
    const reusable = groupByLine(previous.ingredients)
        .filter((group) => group.rows.every((row) => tidy(row.ingredientName)));

    const ingredients = groupByLine(read.ingredients).flatMap((group) => {
        const index = reusable.findIndex((candidate) => candidate.line === group.line);
        return index === -1 ? group.rows : reusable.splice(index, 1)[0].rows;
    });

    const isSection = (step: RecipeInstruction) => step.type === SECTION_TYPE;
    const instructions = read.instructions.map((step) =>
        previous.instructions.find((old) => tidy(old.text) === tidy(step.text) && isSection(old) === isSection(step))
        ?? {...step, type: step.type ?? 'HowToStep'});

    return {
        ...read,
        // Neither is in the JSON: it is the same recipe, and came from wherever it first came from.
        id: previous.id,
        extractionMethod: previous.extractionMethod,
        name: tidy(read.name) === tidy(previous.name) ? previous.name : read.name,
        description: tidy(read.description) === tidy(previous.description) ? previous.description : read.description,
        ingredients,
        instructions,
    };
}

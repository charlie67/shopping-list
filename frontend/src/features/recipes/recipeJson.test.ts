import {describe, expect, it} from 'vitest';
import {IngredientUnit, type RecipeIngredient, type RecipeInstruction} from '@/common/types/recipe';
import {blankRecipe, mergeReadRecipe, toRecipeJson} from './recipeJson';

const ingredient = (fullText: string, ingredientName: string, rest: Partial<RecipeIngredient> = {}) =>
    ({fullText, ingredientName, quantity: 0, unit: null, quantityText: null, ...rest}) as RecipeIngredient;

const step = (text: string, type = 'HowToStep') => ({text, type}) as RecipeInstruction;

describe('toRecipeJson', () => {
    it('is empty for a blank recipe, even with empty rows in it', () => {
        expect(toRecipeJson(blankRecipe())).toBe('');
        expect(toRecipeJson({...blankRecipe(), ingredients: [ingredient('', '')], instructions: [step(' ')]})).toBe('');
    });

    it('writes only what is filled in, with nutrition in its own block', () => {
        const json = toRecipeJson({
            ...blankRecipe(),
            name: 'Soup',
            imageUrl: 'https://example.com/soup.jpg',
            calories: '200 kcal',
            ingredients: [ingredient('1 onion', 'onion')],
            instructions: [step('Boil it')],
        });
        expect(JSON.parse(json)).toEqual({
            name: 'Soup',
            image: 'https://example.com/soup.jpg',
            recipeIngredient: ['1 onion'],
            recipeInstructions: ['Boil it'],
            nutrition: {calories: '200 kcal'},
        });
    });

    it('writes a line once when it broke down into several ingredients, and twice when it was repeated', () => {
        const json = toRecipeJson({
            ...blankRecipe(),
            ingredients: [
                ingredient('salt and pepper', 'salt'),
                ingredient('salt and pepper', 'pepper'),
                ingredient('1 egg', 'egg'),
                ingredient('1 egg', 'egg'),
            ],
        });
        expect(JSON.parse(json).recipeIngredient).toEqual(['salt and pepper', '1 egg', '1 egg']);
    });

    it('builds a line for a row filled in without any text', () => {
        const json = toRecipeJson({
            ...blankRecipe(),
            ingredients: [ingredient('', 'flour', {quantity: 200, unit: IngredientUnit.GRAMS})],
        });
        expect(JSON.parse(json).recipeIngredient).toEqual(['200 grams flour']);
    });

    it('puts steps back under their headings', () => {
        const json = toRecipeJson({
            ...blankRecipe(),
            instructions: [step('Heat the oven'), step('Bake', 'HowToSection'), step('Put it in'), step('Wait')],
        });
        expect(JSON.parse(json).recipeInstructions).toEqual([
            'Heat the oven',
            {'@type': 'HowToSection', name: 'Bake', itemListElement: ['Put it in', 'Wait']},
        ]);
    });
});

describe('mergeReadRecipe', () => {
    const previous = {
        ...blankRecipe(),
        ingredients: [
            ingredient('2 onions', 'red onion', {quantity: 2}),
            ingredient('1 carrot', ''),
        ],
    };

    it('keeps corrected rows whose line was not touched and takes the reading of everything else', () => {
        const merged = mergeReadRecipe(previous, {
            ...blankRecipe(),
            name: 'Soup',
            extractionMethod: 'JSON-LD',
            ingredients: [
                ingredient('1 carrot', 'carrot', {quantity: 1}),
                ingredient('2 onions', 'onion', {quantity: 9}),
                ingredient('1 leek', 'leek', {quantity: 1}),
            ],
        });
        expect(merged.name).toBe('Soup');
        // Added by hand, however it was typed in.
        expect(merged.extractionMethod).toBeNull();
        expect(merged.ingredients.map((i) => [i.ingredientName, i.quantity])).toEqual([
            ['carrot', 1],
            ['red onion', 2],
            ['leek', 1],
        ]);
    });

    it('keeps what the JSON does not carry when a saved recipe is edited', () => {
        const saved = {
            ...blankRecipe(),
            id: 'abc',
            extractionMethod: 'microdata' as const,
            description: 'First line\nsecond line',
            instructions: [step('Bake', 'HowToSection'), step('Heat it\nwell', 'CustomStep')],
        };
        const merged = mergeReadRecipe(saved, {
            ...blankRecipe(),
            extractionMethod: 'JSON-LD',
            description: 'First line second line',
            instructions: [
                step('Bake', 'HowToSection'),
                {...step('Heat it well'), type: null as unknown as string},
                {...step('Eat'), type: null as unknown as string},
            ],
        });
        expect(merged.id).toBe('abc');
        expect(merged.extractionMethod).toBe('microdata');
        expect(merged.description).toBe('First line\nsecond line');
        expect(merged.instructions.map((s) => [s.text, s.type])).toEqual([
            ['Bake', 'HowToSection'],
            ['Heat it\nwell', 'CustomStep'],
            ['Eat', 'HowToStep'],
        ]);
    });

    it('drops a line that was removed', () => {
        const merged = mergeReadRecipe(previous, {...blankRecipe(), ingredients: [ingredient('1 carrot', 'carrot')]});
        expect(merged.ingredients).toHaveLength(1);
    });
});

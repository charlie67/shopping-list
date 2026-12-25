import {expect, it} from 'vitest';
import type {ExtractedRecipeDto} from '@/common/types/recipe';
import {LLM_INSTRUCTIONS} from './llmInstructions';
import {blankRecipe, toRecipeJson} from './recipeJson';

it('describes every attribute the JSON view can hold', () => {
    const blank = blankRecipe();
    const full = {
        ...Object.fromEntries(Object.keys(blank).map((key) => [key, 'x'])),
        ingredients: [{fullText: '1 onion', ingredientName: 'onion'}],
        instructions: [{text: 'Boil it', type: 'HowToStep'}],
    } as unknown as ExtractedRecipeDto;

    const written = JSON.parse(toRecipeJson(full));
    const described = JSON.parse(LLM_INSTRUCTIONS.slice(LLM_INSTRUCTIONS.indexOf('{')));

    expect(Object.keys(described)).toEqual(Object.keys(written));
    expect(Object.keys(described.nutrition)).toEqual(Object.keys(written.nutrition));
});

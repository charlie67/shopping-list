import {useCallback, useEffect, useState} from 'react';
import {Loader2} from 'lucide-react';
import {useAppDispatch, useAppSelector} from '@/common/hooks/redux';
import {useEscapeKey} from '@/common/hooks/useEscapeKey';
import {
    clearJsonImport,
    extractRecipeFromJson,
    selectJsonImportError,
    selectJsonImportStatus,
} from '../recipesSlice';
import {useSelectedRecipeId} from '../useSelectedRecipeId';

interface Props {
    onClose: () => void;
}

const EXAMPLE = `{
  "name": "Onion soup",
  "description": "A simple weeknight soup",
  "recipeYield": "4 servings",
  "prepTime": "10 mins",
  "cookTime": "40 mins",
  "recipeIngredient": [
    "4 large onions, sliced",
    "1 tbsp olive oil"
  ],
  "recipeInstructions": [
    "Fry the onions gently until golden.",
    "Add a litre of stock and simmer."
  ]
}`;

/**
 * Takes a recipe as JSON instead of a URL. It is only read here: the result opens in the recipe
 * editor for review, exactly as a recipe extracted from a page does.
 */
export function RecipeJsonModal({onClose}: Props) {
    const dispatch = useAppDispatch();
    const status = useAppSelector(selectJsonImportStatus);
    const error = useAppSelector(selectJsonImportError);
    const [, setSelectedRecipeId] = useSelectedRecipeId();
    const [json, setJson] = useState('');

    const isLoading = status === 'loading';

    const handleClose = useCallback(() => {
        dispatch(clearJsonImport());
        onClose();
    }, [dispatch, onClose]);

    useEscapeKey(() => {
        if (!isLoading) handleClose();
    });

    useEffect(() => {
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = prevOverflow;
        };
    }, []);

    const handleSubmit = async () => {
        if (!json.trim() || isLoading) return;

        try {
            const recipe = await dispatch(extractRecipeFromJson(json)).unwrap();
            handleClose();

            // An id means the recipe's source URL was already saved, so there is nothing to review.
            if (recipe.id) {
                window.alert('That recipe has already been saved.');
                setSelectedRecipeId(recipe.id);
            }
        } catch {
            // The status renders the failure; what was pasted stays put to be corrected.
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Add recipe from JSON"
        >
            <div
                className="flex max-h-[95vh] w-full flex-col overflow-hidden rounded-t-2xl bg-gray-900 ring-1 ring-white/10 sm:max-w-2xl sm:rounded-2xl">
                <div className="border-b border-white/5 p-4 sm:px-7">
                    <h2 className="text-base font-semibold text-white">Add recipe from JSON</h2>
                    <p className="mt-0.5 text-xs text-gray-400">
                        Paste a schema.org recipe. You can check it over before it is saved.
                    </p>
                </div>

                <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-5 sm:p-7">
                    <textarea
                        autoFocus
                        value={json}
                        onChange={(e) => setJson(e.target.value)}
                        disabled={isLoading}
                        placeholder={EXAMPLE}
                        aria-label="Recipe JSON"
                        spellCheck={false}
                        autoCapitalize="off"
                        autoCorrect="off"
                        className="h-96 w-full resize-y rounded-lg bg-white/5 px-3 py-2 font-mono text-sm text-white placeholder-gray-500 outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
                    />
                    {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
                    <button
                        onClick={() => setJson(EXAMPLE)}
                        disabled={isLoading || json !== ''}
                        className="cursor-pointer self-start text-xs font-medium text-indigo-300 transition-colors hover:text-indigo-200 disabled:cursor-default disabled:text-gray-600"
                    >
                        Start from the example
                    </button>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-white/5 p-4 sm:px-7">
                    <button
                        onClick={handleClose}
                        disabled={isLoading}
                        className="cursor-pointer rounded-lg bg-white/5 px-4 py-2.5 text-sm font-medium text-gray-300 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleSubmit}
                        disabled={isLoading || !json.trim()}
                        className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-gray-700 disabled:text-gray-400"
                    >
                        {isLoading && <Loader2 size={16} className="animate-spin"/>}
                        {isLoading ? 'Reading…' : 'Review recipe'}
                    </button>
                </div>
            </div>
        </div>
    );
}

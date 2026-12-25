interface Props {
    value: string;
    error: string | null;
    disabled: boolean;
    onChange: (value: string) => void;
    onDiscard: () => void;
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

const linkClass =
    'cursor-pointer text-xs font-medium text-indigo-300 transition-colors hover:text-indigo-200 disabled:cursor-default disabled:text-gray-600';

/** The recipe editor's fields as one block of schema.org JSON. */
export function RecipeJsonPane({value, error, disabled, onChange, onDiscard}: Props) {
    return (
        <div className="flex flex-col gap-3">
            <textarea
                autoFocus
                value={value}
                onChange={(e) => onChange(e.target.value)}
                disabled={disabled}
                placeholder={EXAMPLE}
                aria-label="Recipe JSON"
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                className="h-[55vh] w-full resize-y rounded-lg bg-white/5 px-3 py-2 font-mono text-sm text-white placeholder-gray-500 outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
            />
            {error && (
                <div role="alert" className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <p className="text-sm text-red-400">{error}</p>
                    {/* The way out when the JSON cannot be read and is not worth fixing. */}
                    <button onClick={onDiscard} className={linkClass}>
                        Discard JSON changes
                    </button>
                </div>
            )}
            {value === '' && (
                <button onClick={() => onChange(EXAMPLE)} disabled={disabled} className={`${linkClass} self-start`}>
                    Start from the example
                </button>
            )}
        </div>
    );
}

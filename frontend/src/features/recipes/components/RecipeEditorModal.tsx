import {useCallback, useEffect, useState} from 'react';
import {AlertTriangle, Code2, Loader2, Plus, RotateCcw, Trash2} from 'lucide-react';
import {
    ExtractedRecipeDto,
    IngredientUnit,
    JUST_THE_RECIPE,
    RecipeIngredient,
    RecipeInstruction,
} from '@/common/types/recipe';
import {ApiError} from '@/common/api/client';
import {extractRecipeFromJson} from '@/common/api/recipe.api';
import {useAppDispatch, useAppSelector} from '@/common/hooks/redux';
import {useEscapeKey} from '@/common/hooks/useEscapeKey';
import {
    clearDraft,
    clearUpdateStatus,
    reExtractDraft,
    saveRecipe,
    selectReExtractStatus,
    selectSaveError,
    selectSaveStatus,
    selectUpdateError,
    selectUpdateStatus,
    updateRecipe,
} from '../recipesSlice';
import {mergeReadRecipe, toRecipeJson} from '../recipeJson';
import {RecipeImageUpload} from './RecipeImageUpload';
import {RecipeJsonPane} from './RecipeJsonPane';

interface Props {
    recipe: ExtractedRecipeDto;
    // 'create' fills in a draft, freshly extracted or blank; 'edit' updates a recipe already in the database.
    mode?: 'create' | 'edit';
    // Required in edit mode: closes the editor and returns to the detail view.
    onClose?: () => void;
}

const EMPTY_INGREDIENT: RecipeIngredient = {
    ingredientName: '',
    quantity: 0,
    quantityMax: null,
    unit: IngredientUnit.UNKNOWN,
    size: null,
    preparation: null,
    purpose: null,
    comment: null,
    quantityText: null,
    fullText: '',
    possibleDuplicate: false,
};

const EMPTY_INSTRUCTION: RecipeInstruction = {
    text: '',
    type: 'HowToStep',
    stepCount: 0,
    possibleDuplicate: false,
};

const inputClass =
    'w-full rounded-lg bg-white/5 px-3 py-2 text-sm text-white ring-1 ring-white/10 outline-none placeholder-gray-500 focus:ring-2 focus:ring-indigo-500';

const primaryClass =
    'flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-gray-700 disabled:text-gray-400';

const labelClass = 'text-xs font-semibold uppercase tracking-wider text-gray-500';

/**
 * Edits a recipe in one of two modes. In 'create' mode it shows a draft before anything is stored,
 * either a freshly extracted recipe for review or a blank one being added by hand — saving posts it to
 * the backend, cancelling throws the draft away. In 'edit' mode it changes a stored recipe, patching
 * it on save.
 *
 * A recipe being added by hand or edited can also be written as JSON. That is another view of the same
 * recipe, read back into the form before it can be saved.
 */
export function RecipeEditorModal({recipe, mode = 'create', onClose}: Props) {
    const dispatch = useAppDispatch();
    const saveStatus = useAppSelector(selectSaveStatus);
    const saveError = useAppSelector(selectSaveError);
    const updateStatus = useAppSelector(selectUpdateStatus);
    const updateError = useAppSelector(selectUpdateError);
    const reExtractStatus = useAppSelector(selectReExtractStatus);
    const [edited, setEdited] = useState<ExtractedRecipeDto>(recipe);
    // Tracks whether anything has been typed, so a re-read only interrupts when there is work to lose.
    const [hasEdits, setHasEdits] = useState(false);
    const [confirmingReExtract, setConfirmingReExtract] = useState(false);
    // The text of the JSON view, or null while the form is showing.
    const [jsonText, setJsonText] = useState<string | null>(null);
    const [jsonError, setJsonError] = useState<string | null>(null);
    const [isReadingJson, setIsReadingJson] = useState(false);
    // Kept out of isBusy so that a slow upload can still be cancelled along with the editor.
    const [isUploadingImage, setIsUploadingImage] = useState(false);

    const isEditMode = mode === 'edit';
    // Every extractor stamps its name on what it reads, so a draft without one was started by hand.
    const isManual = !isEditMode && !recipe.extractionMethod;
    // What an extraction is under review for is how the page was read, so that keeps to the form and its
    // source stays the page it came from.
    const isExtracted = !isEditMode && !isManual;
    const isJsonView = jsonText !== null;
    const status = isEditMode ? updateStatus : saveStatus;
    const isSaving = status === 'loading';
    const isReExtracting = reExtractStatus === 'loading';
    const isBusy = isSaving || isReExtracting || isReadingJson;

    // Only the review of a fresh draft can be re-read: an edit is of a stored recipe, where replacing
    // the fields would throw away what was saved. JustTheRecipe is the only alternative on offer, so
    // there is nothing to re-read once it is what produced the draft.
    const canReExtract = isExtracted && Boolean(edited.url) && recipe.extractionMethod !== JUST_THE_RECIPE;

    // The other modes start from a recipe that already exists; a blank one could be saved as nothing.
    const isIncomplete = isManual && !(edited.name?.trim() && (
        edited.ingredients.some((ing) => ing.fullText?.trim() || ing.ingredientName?.trim())
        || edited.instructions.some((step) => step.text?.trim())
    ));

    useEffect(() => {
        setEdited(recipe);
        setHasEdits(false);
        setConfirmingReExtract(false);
    }, [recipe]);

    const handleCancel = useCallback(() => {
        if (isEditMode) {
            dispatch(clearUpdateStatus());
            onClose?.();
        } else {
            dispatch(clearDraft());
        }
    }, [dispatch, isEditMode, onClose]);

    // Escape is still swallowed mid-save, so it neither closes whatever is underneath nor reaches
    // the browser.
    useEscapeKey(() => {
        if (!isBusy) handleCancel();
    });

    useEffect(() => {
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = prevOverflow;
        };
    }, []);

    // Every change to the draft goes through here, so the re-read prompt knows there is something to
    // lose without each handler having to say so.
    const applyEdit = (change: (prev: ExtractedRecipeDto) => ExtractedRecipeDto) => {
        setHasEdits(true);
        setEdited(change);
    };

    const setField = <K extends keyof ExtractedRecipeDto>(field: K, value: ExtractedRecipeDto[K]) => {
        applyEdit((prev) => ({...prev, [field]: value}));
    };

    const setIngredient = (index: number, changes: Partial<RecipeIngredient>) => {
        applyEdit((prev) => ({
            ...prev,
            ingredients: prev.ingredients.map((ing, i) => (i === index ? {...ing, ...changes} : ing)),
        }));
    };

    const removeIngredient = (index: number) => {
        applyEdit((prev) => ({
            ...prev,
            ingredients: prev.ingredients.filter((_, i) => i !== index),
        }));
    };

    const addIngredient = () => {
        applyEdit((prev) => ({...prev, ingredients: [...prev.ingredients, {...EMPTY_INGREDIENT}]}));
    };

    const setStepText = (index: number, text: string) => {
        applyEdit((prev) => ({
            ...prev,
            instructions: prev.instructions.map((step, i) => (i === index ? {...step, text} : step)),
        }));
    };

    const removeStep = (index: number) => {
        applyEdit((prev) => ({
            ...prev,
            instructions: prev.instructions.filter((_, i) => i !== index),
        }));
    };

    const addStep = () => {
        applyEdit((prev) => ({...prev, instructions: [...prev.instructions, {...EMPTY_INSTRUCTION}]}));
    };

    const runReExtract = async () => {
        if (!edited.url) return;
        setConfirmingReExtract(false);
        try {
            await dispatch(reExtractDraft({url: edited.url, extractionMethod: JUST_THE_RECIPE})).unwrap();
        } catch {
            // reExtractStatus renders the failure; the draft on screen is untouched.
        }
    };

    const handleReExtract = () => {
        // Re-reading replaces the whole draft, so anything typed here would go with it.
        if (hasEdits) {
            setConfirmingReExtract(true);
            return;
        }
        runReExtract();
    };

    const openJson = () => {
        setJsonText(toRecipeJson(edited));
    };

    const closeJson = () => {
        setJsonText(null);
        setJsonError(null);
    };

    const changeJson = (text: string) => {
        setJsonText(text);
        setJsonError(null);
    };

    // The backend reads the JSON, because that is what breaks the ingredient lines down.
    const applyJson = async () => {
        if (jsonText === null) return;
        if (jsonText.trim() === toRecipeJson(edited)) {
            closeJson();
            return;
        }

        setIsReadingJson(true);
        setJsonError(null);
        try {
            const read = await extractRecipeFromJson(jsonText);
            applyEdit((prev) => mergeReadRecipe(prev, read));
            closeJson();
        } catch (e) {
            const status = e instanceof ApiError ? e.status : null;
            setJsonError(
                status === 400 ? 'That is not valid JSON. Check for a missing quote, comma or bracket.'
                    : status === 422 ? 'That JSON is not in the recipe format. It needs a name, and ingredients or instructions.'
                        : 'Could not read that recipe. Please try again.',
            );
        } finally {
            setIsReadingJson(false);
        }
    };

    const handleSave = async () => {
        // The backend needs an ingredient name for every row, so rows the user typed in fall back to
        // their full text. Step order is what the backend numbers the steps from, so it is kept as-is.
        const payload: ExtractedRecipeDto = {
            ...edited,
            // An empty source is no source: stored as text, every such recipe would share it.
            url: edited.url?.trim() || null,
            ingredients: edited.ingredients
                .filter((ing) => ing.fullText?.trim() || ing.ingredientName?.trim())
                .map((ing) => ({
                    ...ing,
                    ingredientName: ing.ingredientName?.trim() || ing.fullText.trim(),
                })),
            instructions: edited.instructions.filter((step) => step.text?.trim()),
        };

        try {
            if (isEditMode) {
                await dispatch(updateRecipe({id: recipe.id, recipe: payload})).unwrap();
                onClose?.();
            } else {
                await dispatch(saveRecipe(payload)).unwrap();
            }
        } catch {
            // The status renders the failure; the editor stays open so the edits are not lost.
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={isEditMode ? 'Edit recipe' : isManual ? 'Add recipe' : 'Review extracted recipe'}
        >
            <div
                className="relative flex max-h-[95vh] w-full flex-col overflow-hidden rounded-t-2xl bg-gray-900 ring-1 ring-white/10 sm:max-w-3xl sm:rounded-2xl lg:max-w-5xl">
                <div className="border-b border-white/5 p-4 sm:px-7">
                    <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
                        <div className="min-w-0 flex-1">
                            <h2 className="text-base font-semibold text-white">
                                {isEditMode ? 'Edit recipe' : isManual ? 'Add recipe' : 'Review recipe'}
                            </h2>
                            {!isJsonView && (
                                <p className="mt-0.5 text-xs text-gray-400">
                                    {isEditMode
                                        ? 'Update anything that is wrong or missing.'
                                        : isManual
                                            ? 'Fill in the recipe, or switch to JSON to paste one.'
                                            : 'Check what was extracted and fix anything that looks wrong before saving.'}
                                </p>
                            )}
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                            {!isExtracted && (
                                <div role="group" aria-label="Edit as" className="flex rounded-lg bg-white/5 p-1">
                                    {([
                                        ['Form', !isJsonView, applyJson],
                                        ['JSON', isJsonView, openJson],
                                    ] as const).map(([label, isActive, onSelect]) => (
                                        <button
                                            key={label}
                                            onClick={() => {
                                                if (!isActive) onSelect();
                                            }}
                                            disabled={isBusy || isUploadingImage}
                                            aria-pressed={isActive}
                                            className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                                                isActive ? 'bg-indigo-600 text-white' : 'text-gray-400 hover:text-white'
                                            }`}
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>
                            )}
                            {recipe.extractionMethod && (
                                <span
                                    className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-2.5 py-1 text-xs font-medium text-gray-400 ring-1 ring-white/5"
                                    title="How this recipe was read"
                                >
                                    <Code2 size={12}/>
                                    Read via {recipe.extractionMethod}
                                </span>
                            )}
                            {canReExtract && (
                                <button
                                    onClick={handleReExtract}
                                    disabled={isBusy || isUploadingImage}
                                    className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-white/5 px-3 py-2 text-xs font-medium text-gray-300 transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    {isReExtracting
                                        ? <Loader2 size={14} className="animate-spin"/>
                                        : <RotateCcw size={14}/>}
                                    {isReExtracting ? 'Reading…' : 'Re-read with JustTheRecipe'}
                                </button>
                            )}
                        </div>
                    </div>

                    {confirmingReExtract && (
                        <div
                            className="mt-3 flex items-start gap-2.5 rounded-lg bg-amber-500/10 p-3 ring-1 ring-amber-400/25">
                            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-300"/>
                            <div className="text-xs leading-relaxed text-gray-300">
                                Re-reading with JustTheRecipe replaces the draft, including the edits you have
                                made here. Nothing is saved yet either way.
                                <div className="mt-2 flex gap-2">
                                    <button
                                        onClick={runReExtract}
                                        disabled={isUploadingImage}
                                        className="cursor-pointer rounded-md bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-500"
                                    >
                                        Re-read anyway
                                    </button>
                                    <button
                                        onClick={() => setConfirmingReExtract(false)}
                                        className="cursor-pointer rounded-md bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-gray-300 transition-colors hover:bg-white/10 hover:text-white"
                                    >
                                        Keep my edits
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {reExtractStatus === 'failed' && (
                        <p className="mt-3 text-sm text-red-400">
                            JustTheRecipe could not read this page.
                        </p>
                    )}
                </div>

                <div className="flex flex-1 flex-col gap-6 overflow-y-auto p-5 sm:p-7">
                    {jsonText !== null ? (
                        <RecipeJsonPane
                            value={jsonText}
                            error={jsonError}
                            disabled={isReadingJson}
                            onChange={changeJson}
                            onDiscard={closeJson}
                        />
                    ) : (
                        <>
                            {edited.imageUrl && (
                                <div
                                    className="aspect-video w-full shrink-0 overflow-hidden rounded-xl bg-gray-800 sm:aspect-[21/9]">
                                    <img src={edited.imageUrl} alt={edited.name} className="h-full w-full object-cover"/>
                                </div>
                            )}

                            <div className="flex flex-col gap-3">
                                <label className="flex flex-col gap-1.5">
                                    <span className={labelClass}>Name</span>
                                    <input
                                        className={inputClass}
                                        value={edited.name ?? ''}
                                        onChange={(e) => setField('name', e.target.value)}
                                    />
                                </label>
                                <label className="flex flex-col gap-1.5">
                                    <span className={labelClass}>Description</span>
                                    <textarea
                                        className={`${inputClass} min-h-20 resize-y`}
                                        value={edited.description ?? ''}
                                        onChange={(e) => setField('description', e.target.value)}
                                    />
                                </label>
                                <label className="flex flex-col gap-1.5">
                                    <span className={labelClass}>Image URL</span>
                                    <input
                                        className={inputClass}
                                        value={edited.imageUrl ?? ''}
                                        onChange={(e) => setField('imageUrl', e.target.value)}
                                    />
                                </label>
                                <RecipeImageUpload
                                    disabled={isBusy}
                                    onUploadingChange={setIsUploadingImage}
                                    onUploaded={(imageUrl) => setField('imageUrl', imageUrl)}
                                />
                                <label className="flex flex-col gap-1.5">
                                    <span className={labelClass}>Source</span>
                                    <input
                                    className={`${inputClass} ${isExtracted ? 'text-gray-400' : ''}`}
                                    value={edited.url ?? ''}
                                    placeholder="Optional link to the original"
                                    onChange={(e) => setField('url', e.target.value)}
                                    readOnly={isExtracted}
                                />
                                </label>
                            </div>

                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                                {([
                                    ['prepTime', 'Prep time'],
                                    ['cookTime', 'Cook time'],
                                    ['totalTime', 'Total time'],
                                    ['recipeYield', 'Serves'],
                                    ['recipeCategory', 'Category'],
                                    ['keywords', 'Keywords'],
                                ] as const).map(([field, label]) => (
                                    <label key={field} className="flex flex-col gap-1.5">
                                        <span className={labelClass}>{label}</span>
                                        <input
                                            className={inputClass}
                                            value={edited[field] ?? ''}
                                            onChange={(e) => setField(field, e.target.value)}
                                        />
                                    </label>
                                ))}
                            </div>

                            <section className="flex flex-col gap-2">
                                <h3 className={labelClass}>Ingredients</h3>
                                {edited.ingredients.map((ing, i) => (
                                    <div key={i} className="flex flex-col gap-2 rounded-lg bg-white/5 p-3 ring-1 ring-white/5">
                                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                                            <input
                                                className={`${inputClass} sm:flex-1`}
                                                value={ing.fullText ?? ''}
                                                placeholder="1 large onion"
                                                onChange={(e) => setIngredient(i, {fullText: e.target.value})}
                                            />
                                            <div className="flex gap-2">
                                                <input
                                                    className={`${inputClass} sm:w-40`}
                                                    value={ing.ingredientName ?? ''}
                                                    placeholder="onion"
                                                    onChange={(e) => setIngredient(i, {ingredientName: e.target.value})}
                                                />
                                                <input
                                                    type="number"
                                                    className={`${inputClass} w-20`}
                                                    value={ing.quantity ?? 0}
                                                    onChange={(e) => setIngredient(i, {quantity: Number(e.target.value)})}
                                                />
                                                <select
                                                    className={`${inputClass} w-32`}
                                                    value={ing.unit ?? IngredientUnit.UNKNOWN}
                                                    onChange={(e) => setIngredient(i, {unit: e.target.value as IngredientUnit})}
                                                >
                                                    {Object.values(IngredientUnit).map((unit) => (
                                                        <option key={unit} value={unit} className="bg-gray-900">
                                                            {unit.toLowerCase()}
                                                        </option>
                                                    ))}
                                                </select>
                                                <button
                                                    onClick={() => removeIngredient(i)}
                                                    aria-label="Remove ingredient"
                                                    className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-white/5 text-gray-400 transition-colors hover:bg-red-500/20 hover:text-red-300"
                                                >
                                                    <Trash2 size={16}/>
                                                </button>
                                            </div>
                                        </div>
                                        {/* The rest of what the ingredient breakdown produced, so nothing is edited blind. */}
                                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                                            {([
                                                ['quantityText', 'Quantity text'],
                                                ['size', 'Size'],
                                                ['preparation', 'Preparation'],
                                                ['purpose', 'Purpose'],
                                                ['comment', 'Comment'],
                                            ] as const).map(([field, placeholder]) => (
                                                <input
                                                    key={field}
                                                    className={`${inputClass} text-xs`}
                                                    value={ing[field] ?? ''}
                                                    placeholder={placeholder}
                                                    aria-label={placeholder}
                                                    onChange={(e) => setIngredient(i, {[field]: e.target.value})}
                                                />
                                            ))}
                                        </div>
                                    </div>
                                ))}
                                <button
                                    onClick={addIngredient}
                                    className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-white/5 px-3 py-2 text-xs font-medium text-gray-300 transition-colors hover:bg-white/10 hover:text-white"
                                >
                                    <Plus size={14}/>
                                    Add ingredient
                                </button>
                            </section>

                            <section className="flex flex-col gap-2">
                                <h3 className={labelClass}>Steps</h3>
                                {edited.instructions.map((step, i) => (
                                    <div key={i} className="flex gap-3">
                                        <span
                                            className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-600/20 text-xs font-semibold text-indigo-300">
                                            {i + 1}
                                        </span>
                                        <textarea
                                            className={`${inputClass} min-h-20 flex-1 resize-y`}
                                            value={step.text}
                                            onChange={(e) => setStepText(i, e.target.value)}
                                        />
                                        <button
                                            onClick={() => removeStep(i)}
                                            aria-label="Remove step"
                                            className="mt-1 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-white/5 text-gray-400 transition-colors hover:bg-red-500/20 hover:text-red-300"
                                        >
                                            <Trash2 size={16}/>
                                        </button>
                                    </div>
                                ))}
                                <button
                                    onClick={addStep}
                                    className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-white/5 px-3 py-2 text-xs font-medium text-gray-300 transition-colors hover:bg-white/10 hover:text-white"
                                >
                                    <Plus size={14}/>
                                    Add step
                                </button>
                            </section>
                        </>
                    )}
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-white/5 p-4 sm:px-7">
                    {status === 'failed' && (
                        <p className="mr-auto text-sm text-red-400">
                            {isEditMode ? updateError : saveError}
                        </p>
                    )}
                    <button
                        onClick={handleCancel}
                        disabled={isBusy}
                        className="cursor-pointer rounded-lg bg-white/5 px-4 py-2.5 text-sm font-medium text-gray-300 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50"
                    >
                        Cancel
                    </button>
                    {jsonText !== null ? (
                        <button
                            onClick={applyJson}
                            disabled={isBusy || !jsonText.trim()}
                            className={primaryClass}
                        >
                            {isReadingJson && <Loader2 size={16} className="animate-spin"/>}
                            {isReadingJson ? 'Reading…' : isEditMode ? 'Review changes' : 'Review recipe'}
                        </button>
                    ) : (
                        <button
                            onClick={handleSave}
                            disabled={isBusy || isUploadingImage || isIncomplete}
                            title={isIncomplete ? 'Needs a name, and an ingredient or a step' : undefined}
                            className={primaryClass}
                        >
                            {isSaving && <Loader2 size={16} className="animate-spin"/>}
                            {isEditMode ? 'Save changes' : 'Save'}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}

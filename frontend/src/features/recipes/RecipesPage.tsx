import {useEffect} from 'react';
import {Plus} from 'lucide-react';
import {useAppDispatch, useAppSelector} from '@/common/hooks/redux';
import {
    fetchRecipesPage,
    selectExtractionStatus,
    selectRecipeDraft,
    selectRecipesPage,
    startManualDraft,
} from './recipesSlice';
import {RecipeUrlInput} from './components/RecipeUrlInput';
import {RecipeGrid} from './components/RecipeGrid';
import {RecipeEditorModal} from './components/RecipeEditorModal';

export function RecipesPage() {
    const dispatch = useAppDispatch();
    const currentPage = useAppSelector(selectRecipesPage);
    const draft = useAppSelector(selectRecipeDraft);
    // An extraction that finished while a recipe was being typed in would replace it.
    const isExtracting = useAppSelector(selectExtractionStatus) === 'loading';

    useEffect(() => {
        if (currentPage === -1) {
            dispatch(fetchRecipesPage(0));
        }
    }, [dispatch, currentPage]);

    return (
        <div className="mx-auto w-full max-w-6xl px-4 py-6">
            <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                    <RecipeUrlInput/>
                </div>
                <button
                    onClick={() => dispatch(startManualDraft())}
                    disabled={isExtracting}
                    aria-label="Add recipe manually"
                    className="flex h-16 shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-gray-900 px-5 text-sm font-medium text-gray-300 ring-1 ring-white/10 transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                    <Plus size={18}/>
                    <span className="hidden sm:inline">Add manually</span>
                </button>
            </div>
            <div className="mt-6">
                <RecipeGrid/>
            </div>
            {draft && <RecipeEditorModal recipe={draft}/>}
        </div>
    );
}

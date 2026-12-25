import {useCallback, useEffect, useState} from 'react';
import {Braces} from 'lucide-react';
import {useAppDispatch, useAppSelector} from '@/common/hooks/redux';
import {fetchRecipesPage, selectRecipeDraft, selectRecipesPage} from './recipesSlice';
import {RecipeUrlInput} from './components/RecipeUrlInput';
import {RecipeJsonModal} from './components/RecipeJsonModal';
import {RecipeGrid} from './components/RecipeGrid';
import {RecipeEditorModal} from './components/RecipeEditorModal';

export function RecipesPage() {
    const dispatch = useAppDispatch();
    const currentPage = useAppSelector(selectRecipesPage);
    const draft = useAppSelector(selectRecipeDraft);
    const [showJsonModal, setShowJsonModal] = useState(false);
    const closeJsonModal = useCallback(() => setShowJsonModal(false), []);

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
                    onClick={() => setShowJsonModal(true)}
                    aria-label="Add recipe from JSON"
                    className="flex h-16 shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-gray-900 px-5 text-sm font-medium text-gray-300 ring-1 ring-white/10 transition-colors hover:bg-white/10 hover:text-white"
                >
                    <Braces size={18}/>
                    <span className="hidden sm:inline">Add from JSON</span>
                </button>
            </div>
            <div className="mt-6">
                <RecipeGrid/>
            </div>
            {/* Never alongside the editor: each locks page scrolling and restores what it found, so an
                overlap during the handover would leave the page locked once both had closed. */}
            {showJsonModal && !draft && <RecipeJsonModal onClose={closeJsonModal}/>}
            {draft && <RecipeEditorModal recipe={draft}/>}
        </div>
    );
}

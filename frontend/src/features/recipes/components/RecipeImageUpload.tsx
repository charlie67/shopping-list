import {useEffect, useRef, useState} from 'react';
import {ImageUp, Loader2} from 'lucide-react';
import {uploadRecipeImage} from '@/common/api/recipe-image.api';
import {IMAGE_TYPES, imageFileProblem, uploadErrorMessage} from '../recipeImage';

interface Props {
    disabled: boolean;
    onUploadingChange: (isUploading: boolean) => void;
    onUploaded: (imageUrl: string) => void;
}

export function RecipeImageUpload({disabled, onUploadingChange, onUploaded}: Props) {
    const inputRef = useRef<HTMLInputElement>(null);
    const uploadRef = useRef<AbortController | null>(null);
    const [isUploading, setIsUploading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Closing the editor abandons the upload.
    useEffect(() => () => uploadRef.current?.abort(), []);

    const upload = async (file: File) => {
        const controller = new AbortController();
        uploadRef.current = controller;
        setError(null);
        setIsUploading(true);
        onUploadingChange(true);
        try {
            const problem = await imageFileProblem(file);
            if (problem) {
                setError(problem);
                return;
            }
            const imageUrl = await uploadRecipeImage(file, controller.signal);
            if (!controller.signal.aborted) onUploaded(imageUrl);
        } catch (e) {
            setError(uploadErrorMessage(e));
        } finally {
            setIsUploading(false);
            onUploadingChange(false);
        }
    };

    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <input
                ref={inputRef}
                type="file"
                accept={IMAGE_TYPES.join(',')}
                aria-label="Upload an image"
                className="hidden"
                onChange={(e) => {
                    const file = e.target.files?.[0];
                    // Cleared so that picking the same file again after a failure still counts as a change.
                    e.target.value = '';
                    if (file) upload(file);
                }}
            />
            <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={disabled || isUploading}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-white/5 px-3 py-2 text-xs font-medium text-gray-300 transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
                {isUploading ? <Loader2 size={14} className="animate-spin"/> : <ImageUp size={14}/>}
                {isUploading ? 'Uploading…' : 'Upload an image'}
            </button>
            {error
                ? <p role="alert" className="text-xs text-red-400">{error}</p>
                : <p className="text-xs text-gray-500">JPEG, PNG or WebP, up to 10 MB</p>}
        </div>
    );
}

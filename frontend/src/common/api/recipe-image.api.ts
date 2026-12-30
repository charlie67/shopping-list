import {RECIPE_IMAGE_ENDPOINT} from '../constants';
import {ApiError, apiPost} from './client';

interface ImageUpload {
    id: string;
    uploadUrl: string;
}

/**
 * Uploads an image straight to S3 and returns the URL it is served from. The backend signs the upload
 * beforehand and checks what arrived afterwards; the file itself never passes through it.
 */
export async function uploadRecipeImage(file: File, signal: AbortSignal): Promise<string> {
    const {id, uploadUrl} = await apiPost<ImageUpload>(RECIPE_IMAGE_ENDPOINT, {
        contentType: file.type,
        size: file.size,
    });

    // The type is part of the signature, so it has to be the one the URL was asked for with.
    const response = await fetch(uploadUrl, {
        method: 'PUT',
        headers: {'Content-Type': file.type},
        body: file,
        signal,
    });
    if (!response.ok) {
        throw new ApiError(response);
    }

    const {imageUrl} = await apiPost<{imageUrl: string}>(`${RECIPE_IMAGE_ENDPOINT}/${id}/complete`);
    return imageUrl;
}

import {ApiError} from '@/common/api/client';

// These mirror the backend, which has the final say; checking here saves a pointless upload.
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const WRONG_TYPE = 'Choose a JPEG, PNG or WebP image.';
const TOO_LARGE = 'That image is too big. The limit is 10 MB.';
const NOT_AN_IMAGE = 'That file is not an image, or it is damaged.';

/** What is wrong with a file picked as a recipe image, or null when it can be uploaded. */
export async function imageFileProblem(file: File): Promise<string | null> {
    if (!IMAGE_TYPES.includes(file.type)) return WRONG_TYPE;
    if (file.size > MAX_IMAGE_BYTES) return TOO_LARGE;

    // The type above only comes from the file's name, so have the browser actually read it.
    try {
        (await createImageBitmap(file)).close();
        return null;
    } catch {
        return NOT_AN_IMAGE;
    }
}

export function uploadErrorMessage(error: unknown): string {
    switch (error instanceof ApiError ? error.status : null) {
        case 413:
            return TOO_LARGE;
        case 415:
            return WRONG_TYPE;
        case 422:
            return NOT_AN_IMAGE;
        case 503:
            return 'Image uploads are not set up on this server.';
        default:
            return 'Could not upload the image. Please try again.';
    }
}

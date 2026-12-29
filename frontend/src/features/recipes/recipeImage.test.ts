import {afterEach, describe, expect, it, vi} from 'vitest';
import {ApiError} from '@/common/api/client';
import {imageFileProblem, uploadErrorMessage} from './recipeImage';

const file = (type: string, size = 10) => new File([new Uint8Array(size)], 'photo', {type});

describe('imageFileProblem', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('accepts an image the browser can read', async () => {
        vi.stubGlobal('createImageBitmap', async () => ({close: () => {}}));

        expect(await imageFileProblem(file('image/png', 10 * 1024 * 1024))).toBeNull();
    });

    it('rejects a file the browser cannot read, whatever its type says', async () => {
        vi.stubGlobal('createImageBitmap', async () => {
            throw new Error('not an image');
        });

        expect(await imageFileProblem(file('image/png'))).toMatch(/not an image/);
    });

    it.each(['image/svg+xml', 'application/pdf', ''])('rejects the type "%s"', async (type) => {
        expect(await imageFileProblem(file(type))).toMatch(/JPEG, PNG or WebP/);
    });

    it('rejects an image over the limit', async () => {
        expect(await imageFileProblem(file('image/jpeg', 10 * 1024 * 1024 + 1))).toMatch(/too big/);
    });
});

describe('uploadErrorMessage', () => {
    it('explains a rejection by the backend', () => {
        expect(uploadErrorMessage(new ApiError(new Response(null, {status: 503})))).toMatch(/not set up/);
    });

    it('falls back for anything else, such as a dropped connection', () => {
        expect(uploadErrorMessage(new TypeError('Failed to fetch'))).toMatch(/try again/);
    });
});

/**
 * Copies text, resolving to whether it worked. Browsers only offer navigator.clipboard over HTTPS or on
 * localhost, and the app is also served over plain HTTP, where selecting a throwaway field still works.
 */
export async function copyText(text: string): Promise<boolean> {
    if (navigator.clipboard) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch {
            // Refused by the browser; the older way may still be allowed.
        }
    }

    const previousFocus = document.activeElement;
    const field = document.createElement('textarea');
    field.value = text;
    field.readOnly = true;
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.appendChild(field);
    field.select();
    try {
        return document.execCommand('copy');
    } catch {
        return false;
    } finally {
        field.remove();
        if (previousFocus instanceof HTMLElement) previousFocus.focus();
    }
}

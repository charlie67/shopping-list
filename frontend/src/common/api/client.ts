// Carries the status so a caller can say what went wrong, not only that something did.
export class ApiError extends Error {
    readonly status: number;

    constructor(response: Response) {
        super(`API error: ${response.status} ${response.statusText}`);
        this.name = 'ApiError';
        this.status = response.status;
    }
}

export async function apiGet<T>(url: string): Promise<T> {
    const response = await fetch(url);
    if (!response.ok) {
        throw new ApiError(response);
    }
    return response.json();
}

export async function apiPost<T>(url: string, body?: unknown): Promise<T> {
    const response = await fetch(url, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) {
        throw new ApiError(response);
    }
    return response.json();
}

// Posts JSON the user wrote exactly as written, leaving the backend to judge whether it is readable.
export async function apiPostRawJson<T>(url: string, json: string): Promise<T> {
    const response = await fetch(url, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: json,
    });
    if (!response.ok) {
        throw new ApiError(response);
    }
    return response.json();
}

export async function apiPut<T>(url: string, body: unknown): Promise<T> {
    const response = await fetch(url, {
        method: 'PUT',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(body),
    });
    if (!response.ok) {
        throw new ApiError(response);
    }
    return response.json();
}

export async function apiPatch<T>(url: string, body: unknown): Promise<T> {
    const response = await fetch(url, {
        method: 'PATCH',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(body),
    });
    if (!response.ok) {
        throw new ApiError(response);
    }
    return response.json();
}

// The planner answers a delete with the week the deleted row belonged to, so the caller needs the
// body rather than just a 204.
export async function apiDeleteJson<T>(url: string): Promise<T> {
    const response = await fetch(url, {method: 'DELETE'});
    if (!response.ok) {
        throw new ApiError(response);
    }
    return response.json();
}

export async function apiDelete(url: string): Promise<void> {
    const response = await fetch(url, {method: 'DELETE'});
    if (!response.ok) {
        throw new ApiError(response);
    }
}

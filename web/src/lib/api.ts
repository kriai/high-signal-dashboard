// JSON over fetch. A failed response becomes an Error carrying the server's
// own message, its status and its body (a failed job's id rides in there).

export class ApiError extends Error {
  status?: number;
  body?: Record<string, unknown>;
}

export interface RequestOptions extends RequestInit {
  /** Send the owner token; refuse before asking if there is none. */
  admin?: boolean;
  headers?: Record<string, string>;
}

let adminToken = '';

// Deliberately memory-only: the owner token never touches storage.
export function setAdminToken(token: string): void {
  adminToken = token;
}

export function fetchJson<T = unknown>(url: string, options: RequestOptions = {}): Promise<T> {
  const { admin, headers, ...rest } = options;
  const requestHeaders: Record<string, string> = { ...(headers || {}) };
  if (admin) {
    if (!adminToken) return Promise.reject(new ApiError('Enter the owner token first.'));
    requestHeaders.Authorization = 'Bearer ' + adminToken;
  }
  return fetch(url, { ...rest, headers: requestHeaders }).then((response) => {
    if (!response.ok) {
      return response.json().catch(() => ({}))
        .then((body: Record<string, unknown>) => {
          const error = new ApiError(String(body.error || (url + ' ' + response.status)));
          error.status = response.status;
          error.body = body;
          throw error;
        });
    }
    return response.json() as Promise<T>;
  });
}

export function postJson<T = unknown>(url: string, payload: unknown, options: RequestOptions = {}): Promise<T> {
  return fetchJson<T>(url, {
    ...options,
    method: options.method || 'POST',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    body: JSON.stringify(payload),
  });
}

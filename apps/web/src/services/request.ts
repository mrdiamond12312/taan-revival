import { translateMessage } from '@/helpers/translate';

export const request = async <T>(url: string): Promise<T> => {
  const response = await fetch(url);
  // Vite answers a missing file with index.html, so the type is checked as well as the status.
  if (!response.ok || !response.headers.get('content-type')?.includes('json')) {
    throw new Error(`Could not load ${url} (${response.status})`);
  }
  return (await response.json()) as T;
};

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

type TApiBody<T> = { result?: { data: T }; message?: string | string[] };

/** For our own API: unwraps `result.data`, and throws the server's message as an `ApiError`. */
export const requestApi = async <T>(
  url: string,
  method: 'GET' | 'POST' | 'DELETE' = 'GET',
  body?: unknown,
): Promise<T> => {
  const response = await fetch(url, {
    // What the server has may have changed with its version.
    cache: 'no-cache',
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  // Something other than the API answers when it is down, and not in JSON.
  const answer = (await response.json().catch(() => ({}))) as TApiBody<T>;
  if (!response.ok || !answer.result) {
    const message = [answer.message ?? 'The server is not available']
      .flat()
      .map(translateMessage)
      .join('. ');
    throw new ApiError(message, response.status);
  }
  return answer.result.data;
};

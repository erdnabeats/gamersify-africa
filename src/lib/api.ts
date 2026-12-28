import { apiFetch } from './site';

export type ApiResponse<T = any> = {
  data: T;
};

async function request<T = any>(
  method: string,
  url: string,
  body?: unknown
): Promise<ApiResponse<T>> {
  let response: Response;

  try {
    response = await apiFetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('Could not reach the server. Check your connection and try again.');
  }

  let payload: any = null;

  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const message =
      payload?.error ||
      payload?.message ||
      `Request failed with status ${response.status}`;

    // Database errors come back as multi-line internals. Keep them in the
    // console and show people something readable.
    if (response.status >= 500 && message.includes('\n')) {
      console.error(`${method} ${url} failed`, message);
      throw new Error('The server could not complete this request. Please try again later.');
    }

    throw new Error(message);
  }

  return {
    data: payload,
  };
}

export const api = {
  get<T = any>(url: string) {
    return request<T>('GET', url);
  },

  post<T = any>(url: string, body?: unknown) {
    return request<T>('POST', url, body);
  },

  put<T = any>(url: string, body?: unknown) {
    return request<T>('PUT', url, body);
  },

  delete<T = any>(url: string) {
    return request<T>('DELETE', url);
  },
};
import { deviceId } from './device';

// Base da API. Em dev fica '/api' (proxy do Vite). Em produção, VITE_API_URL
// aponta para a URL pública da API no Railway.
const BASE = import.meta.env.VITE_API_URL || '/api';

function request(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('X-Device-Id', deviceId());
  return fetch(`${BASE}${path}`, { ...init, headers, credentials: 'include' });
}

export async function apiGet<T>(path: string): Promise<T> {
  const res = await request(path);
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || `GET ${path} -> ${res.status}`);
  return data as T;
}

export async function apiPostForm<T>(path: string, form: FormData): Promise<T> {
  const res = await request(path, {
    method: 'POST',
    body: form,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || `POST ${path} -> ${res.status}`);
  return data as T;
}

// Lê uma resposta NDJSON (um JSON por linha) chamando `onEvent` por evento.
async function consumeNdjson<E>(res: Response, path: string, onEvent: (event: E) => void) {
  if (!res.ok || !res.body) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || `POST ${path} -> ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const flushLines = (final = false) => {
    let idx: number;
    while ((idx = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (line) onEvent(JSON.parse(line) as E);
    }
    if (final && buffer.trim()) onEvent(JSON.parse(buffer.trim()) as E);
  };

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    flushLines();
  }
  flushLines(true);
}

/** POST multipart cuja resposta é NDJSON. Chama `onEvent` por evento. */
export async function apiPostFormStream<E>(
  path: string,
  form: FormData,
  onEvent: (event: E) => void,
): Promise<void> {
  const res = await request(path, { method: 'POST', body: form });
  return consumeNdjson(res, path, onEvent);
}

/** POST JSON cuja resposta é NDJSON. Chama `onEvent` por evento. */
export async function apiPostJsonStream<E>(
  path: string,
  body: unknown,
  onEvent: (event: E) => void,
): Promise<void> {
  const res = await request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return consumeNdjson(res, path, onEvent);
}


export async function apiPost<T>(
  path: string,
  body: unknown,
): Promise<T> {
  const res = await request(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const data = (await res.json().catch(() => ({}))) as T & {
    error?: string;
  };

  if (!res.ok) {
    throw new Error(data.error || `POST ${path} -> ${res.status}`);
  }

  return data as T;
}


export type HealthResponse = {
  status: string;
  uptime: number;
  timestamp: string;
};

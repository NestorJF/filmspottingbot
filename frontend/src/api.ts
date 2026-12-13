// Typed client for the FilmSpottingBot API. Paths are relative: Vite proxies them in development
// and FastAPI serves this app from the same origin in production.

export interface User {
  id: number;
  email: string;
  name: string;
}

export interface Session {
  token: string;
  user: User;
}

export interface ChatResponse {
  thread_id: string;
  reply: string;
  files: string[];
  question: string | null;
  options: string[];
  titles: string[];
}

export interface Generation {
  id: number;
  thread_id: string;
  prompt: string;
  reply: string;
  titles: string[];
  files: string[];
  created_at: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const TOKEN_KEY = "filmspotting.token";

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

// Called when the server rejects the stored session, so the UI can send the user to the login page.
let onUnauthorized: () => void = () => {};
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler;
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  if (res.status === 401 && token) onUnauthorized();
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const detail = typeof data.detail === "string" ? data.detail : res.statusText;
    throw new ApiError(res.status, detail);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export const api = {
  register: (name: string, email: string, password: string) =>
    request<Session>("POST", "/auth/register", { name, email, password }),
  login: (email: string, password: string) => request<Session>("POST", "/auth/login", { email, password }),
  logout: () => request<void>("POST", "/auth/logout"),
  me: () => request<User>("GET", "/auth/me"),
  chat: (message: string, threadId?: string) =>
    request<ChatResponse>("POST", "/chat", { message, thread_id: threadId }),
  resume: (threadId: string, answer: string) =>
    request<ChatResponse>("POST", `/chat/${encodeURIComponent(threadId)}/resume`, { answer }),
  history: () => request<Generation[]>("GET", "/history"),
};

export function isVideo(file: string) {
  return file.toLowerCase().endsWith(".mp4");
}

function resolveApiBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  if (typeof window !== "undefined" && window.location.hostname === "127.0.0.1") {
    return "http://127.0.0.1:8000";
  }
  return "http://localhost:8000";
}

let inMemoryToken: string | null = null;
let refreshInFlight: Promise<boolean> | null = null;

export class ApiClientError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function setAccessToken(token: string | null): void {
  inMemoryToken = token;
}

async function performRefresh(baseUrl: string): Promise<boolean> {
  if (refreshInFlight) {
    return refreshInFlight;
  }
  refreshInFlight = fetch(`${baseUrl}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
  })
    .then(async (res) => {
      if (!res.ok) return false;
      const body = (await res.json()) as { tokens?: { access_token?: string } };
      const nextToken = body.tokens?.access_token;
      if (!nextToken) return false;
      inMemoryToken = nextToken;
      return true;
    })
    .catch(() => false)
    .finally(() => {
      refreshInFlight = null;
    });

  return refreshInFlight;
}

async function executeFetch(
  baseUrl: string,
  path: string,
  options: RequestInit,
): Promise<Response> {
  const headers = new Headers(options.headers);
  headers.set("Content-Type", "application/json");
  if (inMemoryToken) {
    headers.set("Authorization", `Bearer ${inMemoryToken}`);
  }
  try {
    return await fetch(`${baseUrl}${path}`, {
      ...options,
      headers,
      credentials: "include",
    });
  } catch {
    throw new ApiClientError(
      `Cannot connect to backend API at ${baseUrl}. Ensure uvicorn is running.`,
      0,
    );
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const baseUrl = resolveApiBaseUrl();
  let response = await executeFetch(baseUrl, path, options);

  if (response.status === 401 && !path.startsWith("/auth/")) {
    const refreshed = await performRefresh(baseUrl);
    if (refreshed) {
      response = await executeFetch(baseUrl, path, options);
    }
  }

  if (!response.ok) {
    const errorPayload = (await response.json().catch(() => ({}))) as {
      detail?: string;
    };
    throw new ApiClientError(
      errorPayload.detail || `Request failed (${response.status})`,
      response.status,
    );
  }

  return (await response.json()) as T;
}

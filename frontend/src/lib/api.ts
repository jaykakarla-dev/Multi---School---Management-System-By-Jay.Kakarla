const ACCESS_KEY = 'ms_erp_access_token';
const SESSION_KEY = 'ms_erp_login_id';
const REFRESH_KEY = 'ms_erp_refresh_token';
const WORKSPACE_KEY = 'ms_erp_workspace_id';

export function getStoredTokens() {
  return {
    sessionId: localStorage.getItem(SESSION_KEY),
    accessToken: localStorage.getItem(ACCESS_KEY),
    refreshToken: localStorage.getItem(REFRESH_KEY),
    workspaceId: localStorage.getItem(WORKSPACE_KEY),
  };
}

export function setStoredTokens(accessToken: string, refreshToken?: string, workspaceId?: number | null) {
  localStorage.setItem(ACCESS_KEY, accessToken);
  if (refreshToken) localStorage.setItem(REFRESH_KEY, refreshToken);
  if (workspaceId !== undefined && workspaceId !== null) {
    localStorage.setItem(WORKSPACE_KEY, String(workspaceId));
  } else if (workspaceId === null) {
    localStorage.removeItem(WORKSPACE_KEY);
  }
}

export function startSession(access: string, refresh: string, workspaceId: number | null) {
  localStorage.setItem(SESSION_KEY, crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join('-'));
  setStoredTokens(access, refresh, workspaceId);
}

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

// Serialize rotation across requests and, when available, across same-origin tabs.
let refreshing: Promise<boolean> | undefined;
function renewSession(previous: ReturnType<typeof getStoredTokens>) {
  const { accessToken: access, refreshToken: refresh, workspaceId, sessionId } = previous;
  const rotate = async () => {
    const current = getStoredTokens();
    if (current.sessionId !== sessionId || current.workspaceId !== workspaceId) return false;
    if (current.accessToken !== access) return Boolean(current.accessToken && current.refreshToken);
    if (!refresh || current.refreshToken !== refresh) return false;
    const response = await fetch('/api/v1/auth/refresh', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: refresh }),
    });
    if (response.status === 401 && getStoredTokens().refreshToken === refresh) {
      clearStoredTokens();
      window.dispatchEvent(new Event('erp-session-ended'));
      return false;
    }
    if (!response.ok) throw new ApiError(response.status, 'Could not refresh the workspace session');
    const tokens = await response.json();
    if (getStoredTokens().refreshToken !== refresh || getStoredTokens().accessToken !== access) return false;
    setStoredTokens(tokens.accessToken, tokens.refreshToken);
    return true;
  };
  refreshing ??= (async () => navigator.locks ? await navigator.locks.request('ms-erp-token-refresh', rotate) : await rotate())()
    .finally(() => { refreshing = undefined; });
  return refreshing;
}

export function clearStoredTokens() {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(WORKSPACE_KEY);
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { raw?: boolean } = {}
): Promise<T> {
  const session = getStoredTokens();
  const { accessToken, refreshToken, workspaceId } = session;
  const headers = new Headers(options.headers);

  if (accessToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }
  if (workspaceId && !headers.has('X-Workspace-Id')) {
    headers.set('X-Workspace-Id', workspaceId);
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let res = await fetch(path, {
    ...options,
    headers,
  });

  if (res.status === 401 && accessToken && refreshToken &&
      (!path.startsWith('/api/v1/auth/') || path === '/api/v1/auth/me' || (path === '/api/v1/auth/profile' || path === '/api/v1/auth/profile/photo') || path === '/api/v1/auth/switch-workspace')) {
    if (await renewSession(session)) {
      const current = getStoredTokens();
      if (!current.accessToken || current.sessionId !== session.sessionId || current.workspaceId !== workspaceId) {
        throw new ApiError(409, 'Workspace session changed. Please retry in the active workspace.');
      }
      headers.set('Authorization', 'Bearer ' + current.accessToken);
      res = await fetch(path, { ...options, headers });
    }
  }
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const errBody = (await res.json()) as { error?: string };
      if (errBody.error) message = errBody.error;
    } catch {
      // ignore non-json error bodies
    }
    throw new ApiError(res.status, message);
  }

  if (options.raw) {
    return res as unknown as T;
  }

  return (await res.json()) as T;
}

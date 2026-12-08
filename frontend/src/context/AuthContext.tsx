import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { isRtlLanguage, translate } from '../i18n/translations';
import { ApiError, apiRequest, clearStoredTokens, getStoredTokens, setStoredTokens, startSession } from '../lib/api';
import { encryptCredentialsWithSpki } from '../lib/webCrypto';

export type PermissionAction =
  | 'create'
  | 'view'
  | 'edit'
  | 'manage'
  | 'delete'
  | 'import'
  | 'export'
  | 'print';

export interface PermissionMatrix {
  create: boolean;
  view: boolean;
  edit: boolean;
  manage: boolean;
  delete: boolean;
  import: boolean;
  export: boolean;
  print: boolean;
}

export interface WorkspaceBinding {
  workspaceId: number;
  workspaceSlug: string;
  workspaceName: string;
  category: string;
  icon: string;
  schoolId: number | null;
  schoolName: string | null;
  roleId: number;
  roleSlug: string;
  roleName: string;
  isDefault: boolean;
  permissions: Record<string, PermissionMatrix>;
}

export interface AuthUser {
  userId: number;
  email: string;
  fullName: string;
  phone?:string|null;
  userType: string;
  schoolId: number | null;
  activeWorkspaceId: number | null;
  activeWorkspace: WorkspaceBinding | null;
  workspaces: WorkspaceBinding[];
  preferredLanguage: string;
  rtlMode: boolean;
  websiteGrantsCount?: number;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  sessionError: boolean;
  language: string;
  rtl: boolean;
  t: (key: string) => string;
  login: (email: string, password: string, licenseKey?: string, schoolId?:number) => Promise<void>;
  demoLogin: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  switchWorkspace: (workspaceId: number) => Promise<AuthUser>;
  setLanguage: (langCode: string, forceRtl?: boolean) => Promise<void>;
  can: (moduleKey: string, action: PermissionAction) => boolean;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState(false);
  const [language, setLanguageState] = useState<string>('en');
  const [rtl, setRtl] = useState<boolean>(false);
  const currentRequest = useRef(0);

  const applyDocumentLang = useCallback((langCode: string, isRtl: boolean) => {
    document.documentElement.lang = langCode;
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
  }, []);

  const refreshUser = useCallback(async () => {
    const request = ++currentRequest.current;
    setSessionError(false);
    const { accessToken } = getStoredTokens();
    if (!accessToken) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const data = await apiRequest<{ user: AuthUser }>('/api/v1/auth/me');
      if (currentRequest.current !== request) return;
      setUser(data.user);
      const lang = data.user.preferredLanguage || 'en';
      const isRtl = data.user.rtlMode || isRtlLanguage(lang);
      setLanguageState(lang);
      setRtl(isRtl);
      applyDocumentLang(lang, isRtl);
    } catch (err) {
      if (currentRequest.current !== request) return;
      if (err instanceof ApiError && err.status === 401) {
        if (getStoredTokens().accessToken && getStoredTokens().accessToken !== accessToken) return;
        clearStoredTokens();
        setUser(null);
      } else {
        setSessionError(true);
      }
    } finally {
      if (currentRequest.current === request) setLoading(false);
    }
  }, [applyDocumentLang]);

  useEffect(() => {
    void refreshUser();
    const sync = () => void refreshUser();
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === 'ms_erp_access_token' || e.key === 'ms_erp_workspace_id') sync();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('erp-session-ended', sync);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('erp-session-ended', sync);
    };
  }, [refreshUser]);

  const login = useCallback(
    async (email: string, password: string, licenseKey?: string, schoolId?:number) => {
      let res: { accessToken: string; refreshToken: string; user: AuthUser } | null = null;
      try {
        const challenge = await apiRequest<{ spkiBase64: string; nonce: string }>('/api/v1/auth/public-key');
        const encryptedCredentials = await encryptCredentialsWithSpki(challenge.spkiBase64, {
          email,
          password,
          nonce: challenge.nonce,
          ...(licenseKey?.trim() ? { licenseKey: licenseKey.trim() } : {}),
        });
        if (encryptedCredentials) {
          res = await apiRequest<{ accessToken: string; refreshToken: string; user: AuthUser }>(
            '/api/v1/auth/encrypted-login',
            {
              method: 'POST',
              body: JSON.stringify({ encryptedCredentials, schoolId }),
            }
          );
        }
      } catch (err) {
        if (err instanceof Error && !err.message.includes('Failed to fetch')) {
          throw err;
        }
      }

      if (!res) {
        res = await apiRequest<{ accessToken: string; refreshToken: string; user: AuthUser }>(
          '/api/v1/auth/login',
          {
            method: 'POST',
            body: JSON.stringify({
              email,
              password,
              schoolId,
              ...(licenseKey?.trim() ? { licenseKey: licenseKey.trim() } : {}),
            }),
          }
        );
      }

      ++currentRequest.current;
      setSessionError(false);
      setLoading(false);
      startSession(res.accessToken, res.refreshToken, res.user.activeWorkspaceId);
      setUser(res.user);
      const lang = res.user.preferredLanguage || 'en';
      const isRtl = res.user.rtlMode || isRtlLanguage(lang);
      setLanguageState(lang);
      setRtl(isRtl);
      applyDocumentLang(lang, isRtl);
    },
    [applyDocumentLang]
  );

  const demoLogin = useCallback(
    async (email: string) => {
      const challenge = await apiRequest<{ nonce: string }>('/api/v1/auth/public-key');
      const res = await apiRequest<{ accessToken: string; refreshToken: string; user: AuthUser }>(
        '/api/v1/auth/demo-login',
        {
          method: 'POST',
          body: JSON.stringify({ email, nonce: challenge.nonce }),
        }
      );
      ++currentRequest.current;
      setSessionError(false);
      setLoading(false);
      startSession(res.accessToken, res.refreshToken, res.user.activeWorkspaceId);
      setUser(res.user);
      const lang = res.user.preferredLanguage || 'en';
      const isRtl = res.user.rtlMode || isRtlLanguage(lang);
      setLanguageState(lang);
      setRtl(isRtl);
      applyDocumentLang(lang, isRtl);
    },
    [applyDocumentLang]
  );

  const logout = useCallback(async () => {
    const { refreshToken } = getStoredTokens();
    try {
      await apiRequest('/api/v1/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      });
    } catch {
      // always clear local session even if token expired
    }
    ++currentRequest.current;
    clearStoredTokens();
    setUser(null);
  }, []);

  const switchWorkspace = useCallback(async (workspaceId: number) => {
    const res = await apiRequest<{ accessToken: string; user: AuthUser }>('/api/v1/auth/switch-workspace', {
      method: 'POST',
      body: JSON.stringify({ workspaceId }),
    });
    ++currentRequest.current;
    setStoredTokens(res.accessToken, undefined, workspaceId);
    setUser(res.user);
    return res.user;
  }, []);

  const setLanguage = useCallback(
    async (langCode: string, forceRtl?: boolean) => {
      const nextRtl = forceRtl !== undefined ? forceRtl : isRtlLanguage(langCode);
      setLanguageState(langCode);
      setRtl(nextRtl);
      applyDocumentLang(langCode, nextRtl);
      if (user) {
        try {
          const res = await apiRequest<{ user: AuthUser }>('/api/v1/auth/profile', {
            method: 'PATCH',
            body: JSON.stringify({ preferredLanguage: langCode, rtlMode: nextRtl }),
          });
          setUser(res.user);
        } catch {
          // keep local visual preference even if offline
        }
      }
    },
    [applyDocumentLang, user]
  );

  const can = useCallback(
    (moduleKey: string, action: PermissionAction): boolean => {
      if (!user) return false;
      if (user.userType === 'super_admin') return true;
      const perms = user.activeWorkspace?.permissions[moduleKey];
      if (perms?.[action]) return true;
      const wild = user.activeWorkspace?.permissions['*'];
      return Boolean(wild?.[action]);
    },
    [user]
  );

  const t = useCallback((key: string) => translate(language, key), [language]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        sessionError,
        language,
        rtl,
        t,
        login,
        demoLogin,
        logout,
        switchWorkspace,
        setLanguage,
        can,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

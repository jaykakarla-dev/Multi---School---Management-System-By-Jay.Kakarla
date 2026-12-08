import { IconAction } from '../../components/ui/IconAction';
import { X, EyeOff, Power } from 'lucide-react';
import {AgentKeys} from '../../components/AgentKeys';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import React, { useCallback, useEffect, useState } from 'react';

import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  KeyRound,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDeleteModal } from '../../components/ui/ConfirmDeleteModal';
import { DetailDrawer } from '../../components/ui/DetailDrawer';
import { DownloadPreviewModal } from '../../components/ui/DownloadPreviewModal';
import { PrintPreviewModal } from '../../components/ui/PrintPreviewModal';
import { apiRequest } from '../../lib/api';

interface LicenseKeyItem {
  id: number;
  user_id: number | null;
  school_id: number | null;
  bound_email: string;
  key_label: string;
  masked_key: string;
  encrypted_preview?: string;
  install_scope: 'demo_preview' | 'full_install';
  status: 'active' | 'used' | 'revoked' | 'expired';
  max_activations: number;
  activation_count: number;
  expires_at: string | null;
  last_verified_at: string | null;
  notes: string | null;
  created_at: string;
  user_name: string | null;
  school_name: string | null;
}

interface DeveloperKeyItem {
  id: number;
  key_name: string;
  masked_key: string;
  status: 'active' | 'revoked';
  last_verified_at: string | null;
  created_at: string;
}

interface SecurityAttemptItem {
  id: number;
  ip_address: string;
  target_identifier: string;
  attempt_kind: 'login' | 'license_verify' | 'developer_key' | 'install';
  failed_count: number;
  locked_until: string | null;
  last_attempt_at: string;
}

interface InstallInfo {
  id: number;
  install_mode: 'demo_preview' | 'installed_licensed';
  organization_name: string | null;
  installed_by_email: string | null;
  domain_host: string | null;
  installed_at: string | null;
  integrity_seal: string | null;
}

interface UserOpt {
  id: number;
  school_id: number | null;
  full_name: string;
  email: string;
  user_type: string;
}

interface SchoolOpt {
  id: number;
  code: string;
  name: string;
}

export function LicenseKeysVaultPage() {
  const [keys, setKeys] = useState<LicenseKeyItem[]>([]);
  const [devKeys, setDevKeys] = useState<DeveloperKeyItem[]>([]);
  const [lockouts, setLockouts] = useState<SecurityAttemptItem[]>([]);
  const [users, setUsers] = useState<UserOpt[]>([]);
  const [schools, setSchools] = useState<SchoolOpt[]>([]);
  useEffect(()=>{if(schools.length && window.location.hash==='#windows-device-key')document.getElementById('windows-device-key')?.scrollIntoView({block:'start'});},[schools]);
  const [installation, setInstallation] = useState<InstallInfo | null>(null);

  const [revealedBanner, setRevealedBanner] = useState<{
    label: string;
    plaintext: string;
    boundEmail?: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [deletingKey, setDeletingKey] = useState<LicenseKeyItem | null>(null);
  const [printOpen, setPrintOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);

  const [form, setForm] = useState({
    userId: 0,
    schoolId: 0,
    boundEmail: '',
    keyLabel: 'Customer 16-Digit Install Key',
    installScope: 'full_install' as 'full_install' | 'demo_preview',
    maxActivations: 3,
    expiresAt: '',
    notes: '',
  });

  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadVault = useCallback(async () => {
    setError(null);
    try {
      const res = await apiRequest<{
        keys: LicenseKeyItem[];
        developerKeys: DeveloperKeyItem[];
        users: UserOpt[];
        schools: SchoolOpt[];
        lockouts: SecurityAttemptItem[];
        installation: InstallInfo | null;
      }>('/api/v1/admin/license-keys');
      setKeys(res.keys);
      setDevKeys(res.developerKeys);
      setUsers(res.users);
      setSchools(res.schools);
      setLockouts(res.lockouts);
      setInstallation(res.installation);

      setForm((prev) => {
        if (prev.userId) return prev;
        const firstUser = res.users.find((u) => u.email !== 'superadmin@multischoolerp.local') ?? res.users[0];
        return {
          ...prev,
          userId: firstUser?.id ?? 0,
          schoolId: firstUser?.school_id ?? res.schools[0]?.id ?? 0,
          boundEmail: firstUser?.email ?? '',
        };
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open License & Developer Key Vault');
    }
  }, []);

  useEffect(() => {
    void loadVault();
  }, [loadVault]);

  const handleCreateLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      const res = await apiRequest<{
        id: number;
        maskedKey: string;
        boundEmail: string;
        plaintextKeyOnce: string;
      }>('/api/v1/admin/license-keys', {
        method: 'POST',
        body: JSON.stringify({
          userId: form.userId || null,
          schoolId: form.schoolId || null,
          boundEmail: form.boundEmail,
          keyLabel: form.keyLabel,
          installScope: form.installScope,
          maxActivations: Number(form.maxActivations),
          expiresAt: form.expiresAt || null,
          notes: form.notes || null,
        }),
      });
      setDrawerOpen(false);
      setRevealedBanner({
        label: 'Newly Generated 16-Digit User License Key (AES-256-GCM + Scrypt + HMAC)',
        plaintext: res.plaintextKeyOnce,
        boundEmail: res.boundEmail,
      });
      setMsg(`Generated encrypted 16-digit key ${res.maskedKey} matched exclusively to ${res.boundEmail}.`);
      await loadVault();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate 16-digit license key');
    } finally {
      setBusy(false);
    }
  };

  const handleRevealLicense = async (item: LicenseKeyItem) => {
    setBusy(true);
    setRevealedBanner(null);
    try {
      const res = await apiRequest<{ decryptedKey: string; boundEmail: string }>(
        `/api/v1/admin/license-keys/${item.id}/reveal`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      setRevealedBanner({
        label: `Decrypted 16-Digit Key (#${item.id}) — Audited`,
        plaintext: res.decryptedKey,
        boundEmail: res.boundEmail,
      });
      setCopied(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reveal key');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleLicenseStatus = async (item: LicenseKeyItem) => {
    const nextStatus = item.status === 'revoked' ? 'active' : 'revoked';
    await apiRequest(`/api/v1/admin/license-keys/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    setMsg(`License ${item.masked_key} marked ${nextStatus}.`);
    await loadVault();
  };

  const handleDeleteLicense = async () => {
    if (!deletingKey) return;
    setBusy(true);
    try {
      await apiRequest(`/api/v1/admin/license-keys/${deletingKey.id}`, { method: 'DELETE' });
      setDeletingKey(null);
      setMsg(`Deleted license ${deletingKey.masked_key}.`);
      await loadVault();
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateDeveloperKey = async (revokePrevious: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{
        id: number;
        maskedKey: string;
        plaintextDeveloperKeyOnce: string;
      }>('/api/v1/admin/developer-keys', {
        method: 'POST',
        body: JSON.stringify({ keyName: 'Master Developer Key', revokePrevious }),
      });
      setRevealedBanner({
        label: 'Encrypted Developer Key Generated (Keep Offline / Give Authorized Installer Only)',
        plaintext: res.plaintextDeveloperKeyOnce,
      });
      setCopied(false);
      setMsg(`Developer Key ${res.maskedKey} created and encrypted with Scrypt + HMAC-SHA512 + AES-256-GCM.`);
      await loadVault();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate Developer Key');
    } finally {
      setBusy(false);
    }
  };

  const handleRevealDeveloperKey = async (dk: DeveloperKeyItem) => {
    setBusy(true);
    setRevealedBanner(null);
    try {
      const res = await apiRequest<{ developerKey: string }>(`/api/v1/admin/developer-keys/${dk.id}/reveal`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setRevealedBanner({
        label: `Decrypted Developer Key (${dk.key_name}) — Audited`,
        plaintext: res.developerKey,
      });
      setCopied(false);
    } finally {
      setBusy(false);
    }
  };

  const handleUnlockAttempt = async (id?: number) => {
    await apiRequest('/api/v1/admin/security-attempts/unlock', {
      method: 'POST',
      body: JSON.stringify(id ? { id } : {}),
    });
    setMsg('Cleared brute-force lockout counters.');
    await loadVault();
  };

  const handleResetDemo = async () => {
    await apiRequest('/api/v1/admin/installation/reset-demo', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    setMsg('Installation state reset to Demo Preview Mode. Re-run /install with Customer Key + Developer Key to activate.');
    await loadVault();
  };

  const copyPlaintext = async (text: string) => {
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopied(true);
  };

  const exportRows = keys.map((k) => ({
    ID: k.id,
    MaskedKey: k.masked_key,
    BoundUser: k.user_name ?? k.bound_email,
    BoundEmail: k.bound_email,
    School: k.school_name ?? 'Platform',
    Scope: k.install_scope,
    Status: k.status,
    Activations: `${k.activation_count}/${k.max_activations}`,
    CreatedAt: k.created_at,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-3 py-1 text-[11px] font-bold text-indigo-800">
            <ShieldCheck className="h-3.5 w-3.5" /> High-Security Cryptographic Vault • AES-256-GCM + Scrypt + HMAC-SHA512
          </div>
          <h1 className="mt-2 text-2xl font-extrabold text-slate-900">16-Digit License Keys &amp; Developer Key Vault</h1>
          <p className="text-sm text-slate-500">
            Generate encrypted 16-digit customer keys matched strictly to each user, manage the Developer Key gate, and monitor anti-brute-force lockouts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <IconAction icon={ExternalLink} label="Open Installer Wizard" to="/app/install"/>
          <IconAction icon={Printer} label="Print Preview"
            action="print"
            onClick={() => setPrintOpen(true)}/>
          <IconAction icon={Download} label="Export"
            action="export"
            onClick={() => setDownloadOpen(true)}/>
          <IconAction icon={Plus} label="Generate 16-Digit User Key" tone="primary" onClick={() => setDrawerOpen(true)}/>
        </div>
      </div>

      {msg && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          <span>{msg}</span>
          <IconAction icon={X} label="Dismiss" onClick={() => setMsg(null)}/>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">{error}</div>
      )}

      {/* One-Time / Decrypted Secret Display Banner */}
      {revealedBanner && (
        <div className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-black uppercase tracking-wider text-amber-800">{revealedBanner.label}</div>
              {revealedBanner.boundEmail && (
                <div className="text-xs font-semibold text-amber-900 mt-0.5">
                  Matched Exclusively to User Email: <span className="font-mono">{revealedBanner.boundEmail}</span>
                </div>
              )}
              <div className="mt-2 font-mono text-2xl font-black tracking-widest text-slate-950 select-all" data-testid="revealed-secret-key">
                {revealedBanner.plaintext}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <IconAction icon={Copy} label={copied ? 'Copied ✓' : 'Copy Key'} onClick={() => void copyPlaintext(revealedBanner.plaintext)}/>
              <IconAction icon={EyeOff} label="Hide" onClick={() => setRevealedBanner(null)}/>
            </div>
          </div>
        </div>
      )}

      {/* Top Grid: Installation State + Developer Key Vault */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-black text-slate-900">SaaS Installation Status</h2>
            <Badge tone={installation?.install_mode === 'installed_licensed' ? 'emerald' : 'amber'}>
              {installation?.install_mode === 'installed_licensed' ? 'Licensed Installed ✓' : 'Demo Preview Only'}
            </Badge>
          </div>
          <p className="text-xs text-slate-600">
            Without a matched 16-digit customer key and encrypted Developer Key, open-source builds stay restricted to Demo Preview mode.
          </p>
          <div className="rounded-2xl bg-slate-50 border border-slate-100 p-4 text-xs space-y-1.5">
            <div><span className="font-bold text-slate-500">Organization:</span> <span className="font-bold text-slate-900">{installation?.organization_name ?? 'Demo Sandbox'}</span></div>
            <div><span className="font-bold text-slate-500">Bound Installer:</span> <span className="font-mono text-slate-800">{installation?.installed_by_email ?? 'Not Activated'}</span></div>
            <div><span className="font-bold text-slate-500">HMAC-SHA512 Seal:</span> <span className="font-mono text-slate-600">{installation?.integrity_seal ? `${installation.integrity_seal.slice(0, 18)}...` : 'Unsealed (Demo)'}</span></div>
          </div>
          <div className="flex flex-wrap gap-2">
            <IconAction icon={Sparkles} label="Launch Install Wizard" to="/install"/>
            {installation?.install_mode === 'installed_licensed' && (
              <IconAction icon={RefreshCw} label="Reset Gate to Demo" onClick={() => void handleResetDemo()}/>
            )}
          </div>
        </div>

        {/* Encrypted Developer Key Vault */}
        <div className="lg:col-span-7 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black text-slate-900">Developer Key Authorization Vault</h2>
              <p className="text-xs text-slate-500">Required alongside customer 16-digit key during production installation. Stored AES-256-GCM + Scrypt + HMAC-SHA512.</p>
            </div>
            <div className="flex gap-2">
              <IconAction icon={KeyRound} label="Generate Developer Key"
                disabled={busy}
                onClick={() => void handleGenerateDeveloperKey(false)}/>
            </div>
          </div>

          <div className="space-y-2.5">
            {devKeys.map((dk) => (
              <div key={dk.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-black text-slate-900">{dk.key_name}</span>
                    <Badge tone={dk.status === 'active' ? 'emerald' : 'rose'}>{dk.status}</Badge>
                  </div>
                  <div className="mt-1 font-mono font-bold text-indigo-700">{dk.masked_key}</div>
                </div>
                <div className="flex items-center gap-2">
                  <IconAction icon={Eye} label="Reveal Key" onClick={() => void handleRevealDeveloperKey(dk)}/>
                  <IconAction icon={Power} label={dk.status === 'active' ? 'Revoke' : 'Reactivate'}
                    onClick={async () => {
                      await apiRequest(`/api/v1/admin/developer-keys/${dk.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ status: dk.status === 'active' ? 'revoked' : 'active' }),
                      });
                      await loadVault();
                    }}/>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <AgentKeys schools={schools}/>
      {/* Customer 16-Digit License Keys Registry */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs overflow-x-auto">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-black text-slate-900">User-Matched 16-Digit License Keys ({keys.length})</h2>
            <p className="text-xs text-slate-500">Each 16-digit key is cryptographically signed to one specific Customer User email &amp; School tenant.</p>
          </div>
        </div>

        <table className="w-full min-w-[820px] text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <th className="py-2.5 pr-3">16-Digit Key (Masked)</th>
              <th className="py-2.5 pr-3">Matched Customer User</th>
              <th className="py-2.5 pr-3">School</th>
              <th className="py-2.5 pr-3">Scope &amp; Uses</th>
              <th className="py-2.5 pr-3">Status</th>
              <th className="py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {keys.map((k) => (
              <tr key={k.id} className="hover:bg-slate-50">
                <td className="py-3 pr-3">
                  <div className="font-mono font-black text-slate-900">{k.masked_key}</div>
                  <div className="text-[11px] text-slate-500">{k.key_label}</div>
                  {k.encrypted_preview && (
                    <div className="font-mono text-[10px] text-emerald-700" title="AES-256-GCM Encrypted (Admin Only)">
                      AES-256: {k.encrypted_preview}
                    </div>
                  )}
                </td>
                <td className="py-3 pr-3">
                  <div className="font-bold text-slate-900">{k.user_name ?? 'Email Bound User'}</div>
                  <div className="font-mono text-[11px] text-indigo-700">{k.bound_email}</div>
                </td>
                <td className="py-3 pr-3 font-semibold text-slate-700">{k.school_name ?? 'Platform Global'}</td>
                <td className="py-3 pr-3">
                  <Badge tone={k.install_scope === 'full_install' ? 'indigo' : 'sky'}>{k.install_scope}</Badge>
                  <div className="mt-1 font-mono text-[11px] text-slate-500">
                    {k.activation_count} / {k.max_activations} activations
                  </div>
                </td>
                <td className="py-3 pr-3">
                  <Badge tone={k.status === 'active' ? 'emerald' : k.status === 'used' ? 'sky' : 'rose'}>{k.status}</Badge>
                </td>
                <td className="py-3 text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <IconAction icon={Eye} label="Decrypt" onClick={() => void handleRevealLicense(k)}/>
                    <IconAction icon={Power} label={k.status === 'revoked' ? 'Activate' : 'Revoke'} onClick={() => void handleToggleLicenseStatus(k)}/>
                    <IconAction icon={Trash2} label={`Delete key ${k.id}`} tone="danger" onClick={() => setDeletingKey(k)}/>
                  </div>
                </td>
              </tr>
            ))}
            {keys.length === 0 && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-400">
                  No 16-digit customer license keys generated yet. Click “Generate 16-Digit User Key” above.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Live Brute-Force & Intrusion Prevention Monitor */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-black text-slate-900">Anti-Brute-Force Shield &amp; Lockout Monitor</h2>
            <p className="text-xs text-slate-500">Tracks consecutive invalid Login, 16-Digit Key, Developer Key &amp; Installer attempts (locks after 5 attempts).</p>
          </div>
          {lockouts.length > 0 && (
            <IconAction icon={Unlock} label="Unlock All IP/Accounts" onClick={() => void handleUnlockAttempt()}/>
          )}
        </div>
        {lockouts.length === 0 ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs font-bold text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" /> Zero active brute-force lockouts or repeated invalid key attacks detected.
          </div>
        ) : (
          <div className="space-y-2">
            {lockouts.map((lo) => (
              <div key={lo.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/60 px-4 py-3 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge tone="rose"><ShieldAlert className="h-3 w-3 inline mr-1" /> {lo.attempt_kind}</Badge>
                    <span className="font-mono font-bold text-slate-900">{lo.target_identifier}</span>
                    <span className="text-slate-500">from IP {lo.ip_address}</span>
                  </div>
                  <div className="mt-1 text-rose-800 font-semibold">
                    {lo.failed_count} failed attempts {lo.locked_until ? `• Locked until ${new Date(lo.locked_until).toLocaleString()}` : ''}
                  </div>
                </div>
                <IconAction icon={Unlock} label="Clear Lock" onClick={() => void handleUnlockAttempt(lo.id)}/>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Left-to-Right Generate 16-Digit User License Key Drawer */}
      <DetailDrawer
        open={drawerOpen}
        title="Generate Encrypted 16-Digit License Key"
        subtitle="Cryptographically bind a CSPRNG 16-digit key to a specific user account & school"
        onClose={() => setDrawerOpen(false)}
      >
        <form onSubmit={handleCreateLicense} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-slate-700">Match to Specific User *</label>
              <SearchableSelect
                value={form.userId}
                onChange={(e) => {
                  const uid = Number(e.target.value);
                  const found = users.find((u) => u.id === uid);
                  setForm({
                    ...form,
                    userId: uid,
                    boundEmail: found?.email ?? form.boundEmail,
                    schoolId: found?.school_id ?? form.schoolId,
                  });
                }}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                required
              >
                <option value={0}>Select customer user...</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name} ({u.email})
                  </option>
                ))}
              </SearchableSelect>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Customer School *</label>
              <SearchableSelect
                value={form.schoolId}
                onChange={(e) => setForm({ ...form, schoolId: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value={0}>Platform Global</option>
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </SearchableSelect>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-slate-700">Bound Email (Auto-matched to User)</label>
              <input
                type="email"
                value={form.boundEmail}
                onChange={(e) => setForm({ ...form, boundEmail: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-mono"
                required
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Key Label</label>
              <input
                value={form.keyLabel}
                onChange={(e) => setForm({ ...form, keyLabel: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                required
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="text-xs font-bold text-slate-700">License Scope</label>
              <SearchableSelect
                value={form.installScope}
                onChange={(e) => setForm({ ...form, installScope: e.target.value as 'full_install' | 'demo_preview' })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="full_install">Full Production Install</option>
                <option value="demo_preview">Demo Preview Only</option>
              </SearchableSelect>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Max Activations</label>
              <input
                type="number"
                min={1}
                max={500}
                value={form.maxActivations}
                onChange={(e) => setForm({ ...form, maxActivations: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Expiry Date (Optional)</label>
              <input
                type="date"
                value={form.expiresAt}
                onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-4 text-xs text-indigo-900 flex items-start gap-2.5">
            <Lock className="h-4 w-4 shrink-0 mt-0.5 text-indigo-700" />
            <span>
              The generated 16-digit key will be hashed with Scrypt, HMAC-SHA512 signed specifically to{' '}
              <strong className="font-mono">{form.boundEmail || 'the selected user'}</strong>, and AES-256-GCM encrypted before saving in XAMPP MariaDB.
            </span>
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <button type="button" onClick={() => setDrawerOpen(false)} className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-bold text-slate-700">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-xs font-bold text-white hover:bg-indigo-700">
              <KeyRound className="h-4 w-4" /> {busy ? 'Encrypting...' : 'Generate 16-Digit Key'}
            </button>
          </div>
        </form>
      </DetailDrawer>

      <ConfirmDeleteModal
        open={Boolean(deletingKey)}
        itemLabel={`license key ${deletingKey?.masked_key ?? ''}`}
        description="This permanently deletes the encrypted customer license key from MariaDB."
        onCancel={() => setDeletingKey(null)}
        onConfirm={handleDeleteLicense}
        busy={busy}
      />

      <PrintPreviewModal
        open={printOpen}
        title="Encrypted 16-Digit License Registry (Masked)"
        subtitle="Audit-compliant key inventory with user email bindings"
        onClose={() => setPrintOpen(false)}
      >
        <div className="space-y-3 text-xs">
          {exportRows.map((r) => (
            <div key={r.ID} className="flex justify-between border-b border-slate-200 pb-2">
              <div>
                <div className="font-mono font-bold text-slate-900">{r.MaskedKey}</div>
                <div className="text-slate-600">{r.BoundUser} ({r.BoundEmail}) — {r.School}</div>
              </div>
              <div className="text-right font-mono">{r.Status} • {r.Activations}</div>
            </div>
          ))}
        </div>
      </PrintPreviewModal>

      <DownloadPreviewModal
        open={downloadOpen}
        baseFilename="encrypted-license-keys-registry"
        columns={exportRows[0] ? Object.keys(exportRows[0]) : ['ID', 'MaskedKey']}
        rows={exportRows}
        onClose={() => setDownloadOpen(false)}
      />
    </div>
  );
}

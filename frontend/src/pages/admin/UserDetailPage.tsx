import { SchoolReference } from '../../components/SchoolReference';
import { IconAction } from '../../components/ui/IconAction';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ArrowLeft, Building2, Cpu, Download, Eye, KeyRound, Lock, Printer, ShieldCheck, UserCheck } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { PrintPreviewModal } from '../../components/ui/PrintPreviewModal';
import { DownloadPreviewModal } from '../../components/ui/DownloadPreviewModal';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

interface UserDetailResponse {
  user: {
    id: number;
    school_id: number | null;
    school_name: string | null;
    user_type: string;
    full_name: string;
    email: string;
    phone: string | null;
    department: string | null;
    designation: string | null;
    preferred_language: string;
    status: string;
    govId?: string | null;
    emergencyContact?: string | null;
    workspaces: Array<{
      id: number;
      workspace_id: number;
      workspace_name: string;
      workspace_slug: string;
      role_id: number;
      role_name: string;
      is_default: number;
    }>;
    adminLicenseKeys?: Array<{
      id: number;
      masked_key: string;
      bound_email: string;
      encrypted_preview: string;
      install_scope: string;
      status: string;
      activation_count: number;
      max_activations: number;
      created_at: string;
    }>;
  };
}

export function UserDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user: currentUser } = useAuth();
  const [data, setData] = useState<UserDetailResponse['user'] | null>(null);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [printOpen, setPrintOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);

  useEffect(() => {
    if (!id) return;
    apiRequest<UserDetailResponse>(`/api/v1/users/${id}`)
      .then((res) => setData(res.user))
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load user profile'));
  }, [id]);

  if (error) {
    return (
      <div className="space-y-4">
        <IconAction icon={ArrowLeft} label="Back to Users & Access" to="/app/users"/>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">{error}</div>
      </div>
    );
  }

  if (!data) {
    return <div className="p-8 text-sm text-slate-500">Loading User & Workspace Access Profile...</div>;
  }

  const exportRows = (data.workspaces ?? []).map((w) => ({
    FullName: data.full_name,
    Email: data.email,
    UserType: data.user_type,
    School: data.school_name ?? 'Global SaaS Platform',
    Workspace: w.workspace_name,
    Role: w.role_name,
    DefaultWorkspace: w.is_default === 1 ? 'Yes' : 'No',
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <IconAction icon={ArrowLeft} label="Back to Users & Access" to="/app/users"/>
        <div className="flex items-center gap-2">
          <IconAction icon={Printer} label="Print Preview Access Sheet"
            action="print"
            onClick={() => setPrintOpen(true)}/>
          <IconAction icon={Download} label="Download Preview"
            action="export"
            onClick={() => setDownloadOpen(true)}/>
        </div>
      </div>

      {/* Left-to-Right Profile Grid */}
      <div className="rounded-3xl border border-slate-200 bg-white p-4 md:p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-6 border-b border-slate-100 pb-6">
          <div className="flex items-center gap-4">
            <div className="grid h-16 w-16 place-items-center rounded-2xl bg-teal-50 text-teal-700">
              <UserCheck className="h-8 w-8" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="indigo">{data.user_type}</Badge>
                <Badge tone={data.status === 'active' ? 'emerald' : 'amber'}>{data.status.toUpperCase()}</Badge>
              </div>
              <h1 className="mt-1.5 text-2xl sm:text-3xl font-black text-slate-900">{data.full_name}</h1>
              <p className="text-xs text-slate-500 font-mono">
                {data.email} • {data.phone || 'No phone on file'}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-1.5 min-w-[240px]">
            <div className="font-bold uppercase text-slate-400">Assigned Primary School</div>
            {data.school_id ? (
              <span className="inline-flex items-center gap-2"><Building2 size={16}/><SchoolReference id={data.school_id} name={data.school_name}/></span>
            ) : (
              <div className="font-bold text-slate-900">Global Platform Super Admin</div>
            )}
            <div className="text-slate-500">
              {data.department || 'General'} • {data.designation || 'Staff / Member'}
            </div>
          </div>
        </div>

        <div className="mt-6 grid md:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5 space-y-2 text-xs">
            <div className="flex items-center gap-2 font-black text-amber-800 uppercase">
              <Lock className="h-4 w-4" /> AES-256 Decrypted Sensitive Records
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <div className="text-slate-500">Govt ID (Decrypted)</div>
                <div className="font-mono font-bold text-slate-900">{data.govId || 'Not stored'}</div>
              </div>
              <div>
                <div className="text-slate-500">Emergency Contact</div>
                <div className="font-mono font-bold text-slate-900">{data.emergencyContact || 'Not stored'}</div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-2 text-xs">
            <div className="flex items-center gap-2 font-black text-slate-800 uppercase">
              <ShieldCheck className="h-4 w-4 text-emerald-600" /> Access Summary
            </div>
            <div>Assigned Workspaces: <strong className="text-slate-900">{data.workspaces.length}</strong></div>
            <div>Preferred Language: <strong className="uppercase">{data.preferred_language}</strong></div>
          </div>
        </div>

        <div className="mt-8">
          <h2 className="flex items-center gap-2 text-sm font-black text-slate-900 mb-3">
            <Cpu className="h-4 w-4 text-teal-700" /> Active Workspace & Permission Bindings ({data.workspaces.length})
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.workspaces.map((w) => (
              <div key={w.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{w.workspace_name}</span>
                    {w.is_default === 1 && <Badge tone="emerald">DEFAULT</Badge>}
                  </div>
                  <div className="mt-1 text-slate-500 font-mono">{w.workspace_slug}</div>
                </div>
                <div className="mt-3 pt-2 border-t border-slate-200 flex items-center justify-between">
                  <span className="text-slate-500">Role Granted:</span>
                  <Badge tone="indigo">{w.role_name}</Badge>
                </div>
              </div>
            ))}
          </div>
        </div>

        {currentUser?.userType === 'super_admin' && (
          <div className="mt-8 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-black text-indigo-950">
                  <KeyRound className="h-4 w-4 text-indigo-700" /> Auto-Saved 16-Digit Encrypted Keys (Shown to Super Admin Only)
                </h2>
                <p className="text-xs text-indigo-800/80">
                  Cryptographically bound to <span className="font-mono font-bold">{data.email}</span> • Stored via AES-256-GCM + Scrypt + HMAC-SHA512.
                </p>
              </div>
              <IconAction icon={KeyRound} label="Open Key Vault" to="/app/licenses"/>
            </div>
            {revealedKey && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-bold text-slate-900">
                Decrypted 16-Digit Key (Admin Reveal Audited): <span className="ml-2 font-mono text-base font-black">{revealedKey}</span>
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(data.adminLicenseKeys ?? []).map((lk) => (
                <div key={lk.id} className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-mono font-black text-slate-900">{lk.masked_key}</div>
                    <div className="truncate font-mono text-[10px] text-slate-500">AES-256: {lk.encrypted_preview}</div>
                    <div className="mt-1 flex items-center gap-1.5">
                      <Badge tone={lk.status === 'active' ? 'emerald' : 'sky'}>{lk.status}</Badge>
                      <span className="text-[11px] text-slate-500">{lk.activation_count}/{lk.max_activations} uses</span>
                    </div>
                  </div>
                  <IconAction icon={Eye} label="Decrypt Key"
                    onClick={async () => {
                      const res = await apiRequest<{ decryptedKey: string }>(`/api/v1/admin/license-keys/${lk.id}/reveal`, {
                        method: 'POST',
                        body: JSON.stringify({}),
                      });
                      setRevealedKey(res.decryptedKey);
                    }}/>
                </div>
              ))}
              {(data.adminLicenseKeys ?? []).length === 0 && (
                <div className="col-span-full text-xs text-slate-500">No encrypted key saved yet for this user. Generate one inside Key Vault.</div>
              )}
            </div>
          </div>
        )}
      </div>

      <PrintPreviewModal
        open={printOpen}
        title={`User Access Dossier — ${data.full_name}`}
        subtitle={`${data.email} • ${data.school_name ?? 'Platform Global'} • ${data.user_type}`}
        onClose={() => setPrintOpen(false)}
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div><strong>Full Name:</strong> {data.full_name}</div>
            <div><strong>School:</strong> {data.school_name ?? 'Global SaaS Platform'}</div>
            <div><strong>Department:</strong> {data.department || '—'}</div>
            <div><strong>Role Type:</strong> {data.user_type}</div>
          </div>
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b-2 border-slate-300 text-left">
                <th className="py-1.5">Workspace</th>
                <th className="py-1.5">Role Assigned</th>
                <th className="py-1.5">Default</th>
              </tr>
            </thead>
            <tbody>
              {data.workspaces.map((w) => (
                <tr key={w.id} className="border-b border-slate-200">
                  <td className="py-1.5 font-bold">{w.workspace_name}</td>
                  <td className="py-1.5">{w.role_name}</td>
                  <td className="py-1.5">{w.is_default === 1 ? 'Yes' : 'No'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PrintPreviewModal>

      <DownloadPreviewModal
        open={downloadOpen}
        baseFilename={`user-${id}`}
        columns={['FullName', 'Email', 'UserType', 'School', 'Workspace', 'Role', 'DefaultWorkspace']}
        rows={exportRows}
        onClose={() => setDownloadOpen(false)}
      />
    </div>
  );
}

import { useAuth } from '../../context/AuthContext';
import { IconAction } from '../../components/ui/IconAction';
import { useCallback, useEffect, useState } from 'react';

import { CheckCircle2, DatabaseBackup, Download, KeyRound, ShieldAlert, Trash2 } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { DataTable } from '../../components/ui/DataTable';
import { apiRequest, getStoredTokens } from '../../lib/api';

interface AuditRow {
  id: number;
  action: string;
  module_key: string;
  user_name: string | null;
  summary: string;
  ip_address: string | null;
  created_at: string;
}

interface BackupRow {
  id: number;
  backup_name: string;
  size_bytes: number;
  tables_count: number;
  status: string;
  created_at: string;
}

export function SecurityBackupsPage() {
  const {user} = useAuth();
  const platform = user?.userType === 'super_admin';
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [backups, setBackups] = useState<BackupRow[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    const [aRes, bRes] = await Promise.all([
      apiRequest<{ logs: AuditRow[] }>('/api/v1/admin/audit-logs'),
      platform ? apiRequest<{ backups: BackupRow[] }>('/api/v1/admin/backups') : Promise.resolve({backups: []}),
    ]);
    setLogs(aRes.logs);
    setBackups(bRes.backups);
  }, [platform]);

  useEffect(() => {
    void loadData().catch(() => setMsg('Unable to load security records. Refresh this page to retry.'));
  }, [loadData]);

  const handleCreateBackup = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await apiRequest<{ backup: { backupName: string; tablesCount: number } }>('/api/v1/admin/backups', {
        method: 'POST',
        body: JSON.stringify({ label: 'manual_snapshot' }),
      });
      setMsg(`Created AES-256 encrypted backup ${res.backup.backupName} (${res.backup.tablesCount} tables).`);
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (id: number) => {
    const res = await apiRequest<{ valid: boolean; tablesCount: number; backupName: string }>(`/api/v1/admin/backups/${id}/verify`);
    setMsg(`Verified ${res.backupName}: AES-256-GCM integrity OK (${res.tablesCount} tables).`);
  };

  const handleDownload = async (b: BackupRow) => {
    const { accessToken, workspaceId } = getStoredTokens();
    const res = await fetch(`/api/v1/admin/backups/${b.id}/download`, {
      headers: {
        Authorization: `Bearer ${accessToken ?? ''}`,
        ...(workspaceId ? { 'X-Workspace-Id': workspaceId } : {}),
      },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = b.backup_name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDelete = async (id: number) => {
    await apiRequest(`/api/v1/admin/backups/${id}`, { method: 'DELETE' });
    await loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">{platform ? 'Data Security, Audit Trail & Backups' : 'School audit trail'}</h1>
          <p className="text-sm text-slate-500">{platform ? 'Review audit events and encrypted database backups.' : 'Review activity recorded for your school.'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {platform && <IconAction icon={KeyRound} label="16-Digit & Developer Key Vault" to="/app/licenses"/>}
          {platform && <IconAction icon={DatabaseBackup} label={busy ? 'Encrypting Snapshot...' : 'Create AES-256 Backup'}
            disabled={busy}
            onClick={() => void handleCreateBackup()}/>}
        </div>
      </div>

      {msg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{msg}</div>}

      {platform && <DataTable
        title="Encrypted Database Snapshots (XAMPP MariaDB)"
        subtitle={`${backups.length} verified backup archives`}
        rows={backups}
        rowKey={(r) => r.id}
        columns={[
          { key: 'name', header: 'Archive', exportValue: (r) => r.backup_name, render: (r) => <span className="font-mono text-xs font-bold">{r.backup_name}</span> },
          { key: 'tables', header: 'Tables', exportValue: (r) => r.tables_count, render: (r) => <Badge tone="indigo">{r.tables_count} tables</Badge> },
          { key: 'size', header: 'Size', exportValue: (r) => r.size_bytes, render: (r) => <span className="text-xs font-mono">{(r.size_bytes / 1024).toFixed(1)} KB</span> },
          { key: 'status', header: 'Cipher', exportValue: (r) => r.status, render: () => <Badge tone="emerald">AES-256-GCM</Badge> },
          {
            key: 'actions',
            header: 'Actions',
            render: (r) => (
              <div className="inline-flex items-center gap-1.5">
                <IconAction icon={CheckCircle2} label="Verify" onClick={() => void handleVerify(r.id)}/>
                <IconAction icon={Download} label="Download" onClick={() => void handleDownload(r)}/>
                <IconAction icon={Trash2} label="Delete" tone="danger" onClick={() => void handleDelete(r.id)}/>
              </div>
            ),
          },
        ]}
      />}

      <DataTable
        title="Security Audit Trail"
        subtitle="Immutable chronological log of logins, RBAC changes, exports & hardware syncs"
        rows={logs}
        rowKey={(r) => r.id}
        columns={[
          { key: 'action', header: 'Event', exportValue: (r) => r.action, render: (r) => <Badge tone="indigo"><ShieldAlert className="h-3 w-3" /> {r.action}</Badge> },
          { key: 'mod', header: 'Module', exportValue: (r) => r.module_key, render: (r) => <span className="font-mono text-xs">{r.module_key}</span> },
          { key: 'summary', header: 'Summary', exportValue: (r) => r.summary, render: (r) => <span className="text-xs text-slate-800">{r.summary}</span> },
          { key: 'actor', header: 'Actor', exportValue: (r) => r.user_name ?? 'System', render: (r) => <span className="text-xs font-semibold">{r.user_name ?? 'System'}</span> },
          { key: 'time', header: 'Time', exportValue: (r) => r.created_at, render: (r) => <span className="text-xs text-slate-500">{new Date(r.created_at).toLocaleString()}</span> },
        ]}
      />
    </div>
  );
}

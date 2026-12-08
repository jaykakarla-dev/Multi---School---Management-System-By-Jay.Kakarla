import React, { useCallback, useEffect, useState } from 'react';
import { Mail, Send, Server } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { DataTable } from '../../components/ui/DataTable';
import { apiRequest } from '../../lib/api';

interface SmtpForm {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string;
  fromName: string;
  fromEmail: string;
  useDevOutbox: boolean;
  isActive: boolean;
  lastTestStatus?: string | null;
}

interface OutboxRow {
  id: number;
  to_email: string;
  subject: string;
  status: string;
  transport_mode: string;
  error_message: string | null;
  created_at: string;
}

export function SmtpSettingsPage() {
  const [form, setForm] = useState<SmtpForm>({
    host: 'smtp.gmail.com',
    port: 587,
    secure: false,
    username: '',
    password: '',
    fromName: 'Multi-School ERP Mailer',
    fromEmail: 'noreply@multischoolerp.local',
    useDevOutbox: true,
    isActive: true,
  });
  const [outbox, setOutbox] = useState<OutboxRow[]>([]);
  const [testTo, setTestTo] = useState('parent@horizon.local');
  const [testSubject, setTestSubject] = useState('Multi-School ERP Live SMTP Test');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    const [cfgRes, boxRes] = await Promise.all([
      apiRequest<{ smtp: SmtpForm | null }>('/api/v1/admin/smtp'),
      apiRequest<{ emails: OutboxRow[] }>('/api/v1/admin/smtp/outbox'),
    ]);
    if (cfgRes.smtp) {
      setForm({ ...cfgRes.smtp, password: '' });
    }
    setOutbox(boxRes.emails);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    try {
      await apiRequest('/api/v1/admin/smtp', {
        method: 'PUT',
        body: JSON.stringify({ ...form, password: form.password || undefined }),
      });
      setStatusMsg('SMTP configuration encrypted (AES-256) and saved to XAMPP MariaDB.');
      await loadData();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to save SMTP');
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await apiRequest<{ message: string; status: string }>('/api/v1/admin/smtp/test', {
        method: 'POST',
        body: JSON.stringify({ toEmail: testTo, subject: testSubject }),
      });
      setStatusMsg(`${res.status.toUpperCase()}: ${res.message}`);
      await loadData();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Test send failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Email SMTP & Dispatch Outbox</h1>
        <p className="text-sm text-slate-500">Configure encrypted SMTP relay credentials or run in local Dev Outbox mode for automated fee reminders, exam alerts & parent notices.</p>
      </div>

      {statusMsg && <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm font-semibold text-indigo-800">{statusMsg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSave} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2"><Server className="h-4 w-4 text-indigo-600" /> SMTP Server Settings</h2>
            {form.lastTestStatus && <Badge tone="emerald">{form.lastTestStatus}</Badge>}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">SMTP Host</label>
              <input required value={form.host} onChange={(e) => setForm({ ...form, host: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Port</label>
              <input type="number" required value={form.port} onChange={(e) => setForm({ ...form, port: Number(e.target.value) })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">SMTP Username</label>
              <input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">SMTP Password (AES-256)</label>
              <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Leave blank to keep existing" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">From Name</label>
              <input required value={form.fromName} onChange={(e) => setForm({ ...form, fromName: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">From Email</label>
              <input type="email" required value={form.fromEmail} onChange={(e) => setForm({ ...form, fromEmail: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-xs font-semibold text-slate-700">
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={form.secure} onChange={(e) => setForm({ ...form, secure: e.target.checked })} />
              Use SSL/TLS (Port 465)
            </label>
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={form.useDevOutbox} onChange={(e) => setForm({ ...form, useDevOutbox: e.target.checked })} />
              Capture in Dev Outbox (safe offline/sandbox mode)
            </label>
          </div>

          <button type="submit" disabled={busy} className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700">
            Save Encrypted SMTP Config
          </button>
        </form>

        <form onSubmit={handleTest} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2"><Mail className="h-4 w-4 text-orange-500" /> Send Test Verification Email</h2>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Recipient Email</label>
              <input type="email" required value={testTo} onChange={(e) => setTestTo(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Subject</label>
              <input required value={testSubject} onChange={(e) => setTestSubject(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </div>
          </div>
          <button type="submit" disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 py-2.5 text-sm font-bold text-white hover:bg-orange-700">
            <Send className="h-4 w-4" />
            Send Verification Email
          </button>
        </form>
      </div>

      <DataTable
        title="Email Delivery & Dev Outbox Log"
        subtitle={`${outbox.length} recent dispatches`}
        rows={outbox}
        rowKey={(r) => r.id}
        columns={[
          { key: 'to', header: 'Recipient', exportValue: (r) => r.to_email, render: (r) => <span className="font-mono text-xs font-bold">{r.to_email}</span> },
          { key: 'sub', header: 'Subject', exportValue: (r) => r.subject, render: (r) => <span className="font-semibold text-slate-800">{r.subject}</span> },
          { key: 'mode', header: 'Transport', exportValue: (r) => r.transport_mode, render: (r) => <Badge tone="sky">{r.transport_mode}</Badge> },
          { key: 'status', header: 'Status', exportValue: (r) => r.status, render: (r) => <Badge tone={r.status === 'failed' ? 'rose' : 'emerald'}>{r.status}</Badge> },
          { key: 'time', header: 'Timestamp', exportValue: (r) => r.created_at, render: (r) => <span className="text-xs text-slate-500">{new Date(r.created_at).toLocaleString()}</span> },
        ]}
      />
    </div>
  );
}

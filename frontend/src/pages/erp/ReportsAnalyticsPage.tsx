import { WorkspaceLink as Link } from '../../lib/workspaceNavigation';
import { IconAction } from '../../components/ui/IconAction';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import React, { useCallback, useEffect, useState } from 'react';

import {
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  Pencil,
  Plus,
  Printer,
  Settings2,
  Trash2,
  Upload,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDeleteModal } from '../../components/ui/ConfirmDeleteModal';
import { DetailDrawer } from '../../components/ui/DetailDrawer';
import { PrintPreviewModal } from '../../components/ui/PrintPreviewModal';
import { DownloadPreviewModal } from '../../components/ui/DownloadPreviewModal';
import { useAuth } from '../../context/AuthContext';
import { apiRequest, getStoredTokens } from '../../lib/api';

interface ReportMeta {
  id: number;
  report_code: string;
  title: string;
  domain_key: string;
  description: string | null;
  schedule_cron: string;
  visibility: 'school' | 'super_admin' | 'workspace_only' | 'parents';
  is_system: number;
}

interface ReportViewPayload {
  report: ReportMeta;
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
}

export function ReportsAnalyticsPage() {
  const { can, user } = useAuth();
  const [reports, setReports] = useState<ReportMeta[]>([]);
  const [viewing, setViewing] = useState<ReportViewPayload | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<ReportMeta | null>(null);
  const [managing, setManaging] = useState<ReportMeta | null>(null);
  const [deleting, setDeleting] = useState<ReportMeta | null>(null);
  const [printPreviewData, setPrintPreviewData] = useState<ReportViewPayload | null>(null);
  const [downloadPreviewData, setDownloadPreviewData] = useState<ReportViewPayload | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({ title: '', domainKey: 'students', description: '', scheduleCron: 'Manual', visibility: 'school' as ReportMeta['visibility'] });
  const [importForm, setImportForm] = useState({ title: '', csvText: 'Student,Class,Score\nAnanya Sharma,Grade 8,94\nKabir Malhotra,Grade 8,82' });

  const loadData = useCallback(async () => {
    const res = await apiRequest<{ reports: ReportMeta[] }>('/api/v1/reports');
    setReports(res.reports);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleView = async (r: ReportMeta) => {
    const data = await apiRequest<ReportViewPayload>(`/api/v1/reports/${r.id}`);
    setViewing(data);
  };

  const handleDownload = async (r: ReportMeta, format: 'csv' | 'json') => {
    const { accessToken, workspaceId } = getStoredTokens();
    const res = await fetch(`/api/v1/reports/${r.id}/export?format=${format}`, {
      headers: {
        Authorization: `Bearer ${accessToken ?? ''}`,
        ...(workspaceId ? { 'X-Workspace-Id': workspaceId } : {}),
      },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${r.report_code.toLowerCase()}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg(`Downloaded ${r.report_code}.${format}`);
  };

  const handleCreateOrEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (editing) {
        await apiRequest(`/api/v1/reports/${editing.id}`, { method: 'PUT', body: JSON.stringify(form) });
        setEditing(null);
      } else {
        await apiRequest('/api/v1/reports', { method: 'POST', body: JSON.stringify(form) });
        setCreateOpen(false);
      }
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const [importError,setImportError]=useState('');
  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);setImportError('');
    try {
      const res = await apiRequest<{ rowCount: number }>('/api/v1/reports/import', {
        method: 'POST',
        body: JSON.stringify(importForm),
      });
      setImportOpen(false);
      setMsg(`Imported CSV report with ${res.rowCount} rows.`);
      await loadData();
    } catch(err){setImportError(err instanceof Error?err.message:"Import failed.");} finally {
      setBusy(false);
    }
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportForm((prev) => ({
          title: prev.title || file.name.replace(/\.csv$/i, ''),
          csvText: reader.result as string,
        }));
      }
    };
    reader.readAsText(file);
  };

  const handleManageSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managing) return;
    setBusy(true);
    try {
      await apiRequest(`/api/v1/reports/${managing.id}/manage`, {
        method: 'PATCH',
        body: JSON.stringify({ scheduleCron: managing.schedule_cron, visibility: managing.visibility }),
      });
      setManaging(null);
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await apiRequest(`/api/v1/reports/${deleting.id}`, { method: 'DELETE' });
      setDeleting(null);
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between no-print">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Universal Reports & Analytics Center</h1>
          <p className="text-sm text-slate-500">Browse reports, manage access and export the records you need.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can('reports', 'import') && (
            <IconAction action="import" icon={Upload} label="Import CSV" onClick={() => setImportOpen(true)}/>
          )}
          <IconAction action="print" icon={Printer} label="Print Catalog" onClick={() => window.print()}/>
          {can('reports', 'create') && (
            <IconAction icon={Plus} label="Create Report" tone="primary" onClick={() => { setEditing(null); setForm({ title: '', domainKey: 'students', description: '', scheduleCron: 'Weekly', visibility: 'school' }); setCreateOpen(true); }}/>
          )}
        </div>
      </div>

      {msg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{msg}</div>}

      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-start">Report</th>
                <th className="px-4 py-3 text-start">Domain & Visibility</th>
                <th className="px-4 py-3 text-start">Schedule</th>
                <th className="px-4 py-3 text-start no-print">All Report Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reports.map((r) => (
                <tr key={r.id} className="hover:bg-indigo-50/30">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <FileSpreadsheet className="h-4 w-4 text-indigo-600 shrink-0" />
                      <div>
                        <Link to={`/app/reports/${r.id}`} className="font-bold text-slate-900 hover:text-teal-600 hover:underline transition">{r.title}</Link>
                        <div className="text-xs text-slate-500">{r.description}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      <Badge tone="indigo">{r.domain_key}</Badge>
                      <Badge tone="sky">{r.visibility}</Badge>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs font-mono text-slate-600">{r.schedule_cron}</td>
                  <td className="px-4 py-3 no-print">
                    <div className="flex flex-wrap gap-1">
                      <IconAction icon={Eye} label="View" onClick={() => void handleView(r)}/>
                      <IconAction icon={ExternalLink} label="Page" to={`/app/reports/${r.id}`}/>
                      {can('reports', 'export') && (
                        <IconAction action="export" icon={Download} label="Download Preview" onClick={() => void apiRequest<ReportViewPayload>(`/api/v1/reports/${r.id}`).then(setDownloadPreviewData)}/>
                      )}
                      {can('reports', 'print') && (
                        <IconAction action="print" icon={Printer} label="Print Preview" onClick={() => void apiRequest<ReportViewPayload>(`/api/v1/reports/${r.id}`).then(setPrintPreviewData)}/>
                      )}
                      {can('reports', 'edit') && (
                        <IconAction icon={Pencil} label="Edit" onClick={() => { setEditing(r); setForm({ title: r.title, domainKey: r.domain_key, description: r.description ?? '', scheduleCron: r.schedule_cron, visibility: r.visibility }); setCreateOpen(true); }}/>
                      )}
                      {can('reports', 'manage') && (
                        <IconAction icon={Settings2} label="Manage" onClick={() => setManaging({ ...r })}/>
                      )}
                      {can('reports', 'delete') && (
                        <IconAction icon={Trash2} label="Delete" tone="danger" onClick={() => setDeleting(r)}/>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detailed Report View + Print + Download */}
      <DetailDrawer open={Boolean(viewing)} title={viewing?.report.title ?? 'Report View'} subtitle={`${viewing?.rowCount ?? 0} live records • ${viewing?.report.report_code ?? ''}`} onClose={() => setViewing(null)}>
        {viewing && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 no-print">
              <div className="flex gap-2">
                <IconAction action="export" icon={Download} label="Export CSV" onClick={() => void handleDownload(viewing.report, 'csv')}/>
                <IconAction action="export" icon={Download} label="Download Preview" onClick={() => setDownloadPreviewData(viewing)}/>
              </div>
              <IconAction action="print" icon={Printer} label="Print Preview" onClick={() => setPrintPreviewData(viewing)}/>
            </div>
            <PrintPreviewModal
              open={Boolean(printPreviewData)}
              title={printPreviewData?.report.title ?? 'Report Preview'}
              subtitle={`${printPreviewData?.rowCount ?? 0} rows • ${printPreviewData?.report.report_code ?? ''}`}
              onClose={() => setPrintPreviewData(null)}
            >
              {printPreviewData && (
                <table className="w-full text-left text-[11px] border-collapse">
                  <thead>
                    <tr className="border-b-2 border-slate-300 uppercase">
                      {printPreviewData.columns.map((c) => <th key={c} className="py-1.5 pr-2">{c}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {printPreviewData.rows.map((row, idx) => (
                      <tr key={idx} className="border-b border-slate-200">
                        {printPreviewData.columns.map((c) => <td key={c} className="py-1.5 pr-2 font-mono">{String(row[c] ?? '—')}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </PrintPreviewModal>
            <DownloadPreviewModal
              open={Boolean(downloadPreviewData)}
              baseFilename={downloadPreviewData?.report.report_code.toLowerCase() ?? 'report'}
              columns={downloadPreviewData?.columns ?? []}
              rows={downloadPreviewData?.rows ?? []}
              onClose={() => setDownloadPreviewData(null)}
            />
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-start text-xs">
                <thead className="bg-slate-50 font-bold text-slate-600 border-b">
                  <tr>{viewing.columns.map((c) => <th key={c} className="p-2.5 text-start uppercase">{c}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {viewing.rows.map((row, idx) => (
                    <tr key={idx}>{viewing.columns.map((c) => <td key={c} className="p-2.5 font-mono text-slate-800">{String(row[c] ?? '—')}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </DetailDrawer>

      {/* Create / Edit Report Drawer */}
      <DetailDrawer open={createOpen} title={editing ? `Edit Report: ${editing.title}` : 'Create Custom Report'} onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreateOrEdit} className="space-y-4">
          <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Report Title" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <SearchableSelect value={form.domainKey} onChange={(e) => setForm({ ...form, domainKey: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
            {['students', 'fees', 'exams', 'attendance', 'gps', 'hr', 'inventory', 'library', 'communication', 'security'].map((d) => <option key={d} value={d}>{d}</option>)}
          </SearchableSelect>
          <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Description" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <button type="submit" disabled={busy} className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white">Save Report</button>
        </form>
      </DetailDrawer>

      {/* Import CSV Drawer */}
      <DetailDrawer open={importOpen} title="Import CSV Report Dataset" onClose={() => setImportOpen(false)}>
        <form onSubmit={handleImportCsv} className="space-y-4">
          <input required value={importForm.title} onChange={(e) => setImportForm({ ...importForm, title: e.target.value })} placeholder="Imported Report Title" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <label className="block rounded-xl border border-dashed border-indigo-300 bg-indigo-50/40 p-3 text-center text-xs font-bold text-indigo-700 cursor-pointer">
            Pick .CSV File (or paste CSV below)
            <input type="file" accept=".csv" className="hidden" onChange={handleFilePick} />
          </label>
          {importError && <p role="alert" className="text-sm text-rose-700">{importError}</p>}
          <textarea aria-label="CSV data to import" rows={6} required value={importForm.csvText} onChange={(e) => setImportForm({ ...importForm, csvText: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono" />
          <button type="submit" disabled={busy} className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white">Import & Save Report</button>
        </form>
      </DetailDrawer>

      {/* Manage Schedule & Permissions Drawer */}
      <DetailDrawer open={Boolean(managing)} title={`Manage Report: ${managing?.title ?? ''}`} onClose={() => setManaging(null)}>
        {managing && (
          <form onSubmit={handleManageSave} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Auto-Schedule</label>
              <SearchableSelect value={managing.schedule_cron} onChange={(e) => setManaging({ ...managing, schedule_cron: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
                <option value="Manual">Manual</option>
                <option value="Daily 08:00">Daily 08:00</option>
                <option value="Weekly">Weekly</option>
                <option value="Monthly">Monthly</option>
              </SearchableSelect>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Workspace Visibility</label>
              <SearchableSelect value={managing.visibility} onChange={(e) => setManaging({ ...managing, visibility: e.target.value as ReportMeta['visibility'] })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
                <option value="school">School Admin & Staff</option>
                <option value="workspace_only">Workspace Restricted</option>
                <option value="parents">Parents & Students</option>
                {user?.userType === 'super_admin' && <option value="super_admin">Super Admin Only</option>}
              </SearchableSelect>
            </div>
            <button type="submit" disabled={busy} className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white">Save Governance Settings</button>
          </form>
        )}
      </DetailDrawer>

      <ConfirmDeleteModal open={Boolean(deleting)} itemLabel={deleting?.title ?? 'Report'} busy={busy} onCancel={() => setDeleting(null)} onConfirm={() => void handleDelete()} />
    </div>
  );
}

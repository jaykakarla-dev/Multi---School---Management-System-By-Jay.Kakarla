import { IconAction } from '../../components/ui/IconAction';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ArrowLeft, Building2, Cpu, CreditCard, Download, Globe, Mail, Phone, Printer } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { PrintPreviewModal } from '../../components/ui/PrintPreviewModal';
import { DownloadPreviewModal } from '../../components/ui/DownloadPreviewModal';
import { apiRequest } from '../../lib/api';

interface SchoolDetailResponse {
  school: {
    id: number;
    code: string;
    name: string;
    slug: string;
    domain: string | null;
    email: string;
    phone: string;
    address: string | null;
    plan_name: string | null;
    status: string;
    theme_color: string;
    language: string;
    max_students: number;
  };
  workspaces: Array<{ id: number; name: string; slug: string; category: string; is_active: number }>;
  invoices: Array<{ id: number; invoice_number: string; amount: number; currency: string; status: string; due_date: string }>;
}

export function SchoolDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<SchoolDetailResponse | null>(null);
  const [error, setError] = useState('');
  const [printOpen, setPrintOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);

  useEffect(() => {
    if (!id) return;
    apiRequest<SchoolDetailResponse>(`/api/v1/admin/schools/${id}`)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load school detail'));
  }, [id]);

  if (error) {
    return (
      <div className="space-y-4">
        <IconAction icon={ArrowLeft} label="Back to Schools" to="/app/schools"/>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">{error}</div>
      </div>
    );
  }

  if (!data) {
    return <div className="p-8 text-sm text-slate-500">Loading School Campus Profile...</div>;
  }

  const { school, workspaces, invoices } = data;
  const exportRows = workspaces.map((w) => ({
    SchoolCode: school.code,
    SchoolName: school.name,
    Plan: school.plan_name ?? 'Enterprise',
    Status: school.status,
    Workspace: w.name,
    Category: w.category,
    Active: w.is_active === 1 ? 'Active' : 'Disabled',
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <IconAction icon={ArrowLeft} label="Back to Schools Directory" to="/app/schools"/>
        <div className="flex items-center gap-2">
          <IconAction icon={Printer} label="Print Preview Charter"
            action="print"
            onClick={() => setPrintOpen(true)}/>
          <IconAction icon={Download} label="Download Preview"
            action="export"
            onClick={() => setDownloadOpen(true)}/>
        </div>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-4 md:p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-6">
          <div className="flex items-center gap-4">
            <div className="grid h-16 w-16 place-items-center rounded-2xl bg-indigo-50 text-indigo-700">
              <Building2 className="h-8 w-8" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold text-teal-700">{school.code}</span>
                <Badge tone="emerald">{school.status.toUpperCase()}</Badge>
                <Badge tone="indigo">{school.plan_name ?? 'Multi-School Plan'}</Badge>
              </div>
              <h1 className="mt-1 text-2xl sm:text-3xl font-black text-slate-900">{school.name}</h1>
              <p className="text-xs text-slate-500">{school.address || 'Registered Campus Tenant'}</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-1.5">
            <div className="flex items-center gap-2"><Mail className="h-3.5 w-3.5 text-teal-700" /> {school.email}</div>
            <div className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 text-teal-700" /> {school.phone}</div>
            <div className="flex items-center gap-2"><Globe className="h-3.5 w-3.5 text-teal-700" /> /{school.slug} • Cap {school.max_students} students</div>
          </div>
        </div>

        <div className="mt-6 grid lg:grid-cols-2 gap-6">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-black text-slate-900 mb-3">
              <Cpu className="h-4 w-4 text-teal-700" /> Configured Workspaces ({workspaces.length})
            </h2>
            <div className="space-y-2">
              {workspaces.map((w) => (
                <div key={w.id} className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div>
                    <div className="font-bold text-slate-900">{w.name}</div>
                    <div className="font-mono text-slate-500">{w.slug} • {w.category}</div>
                  </div>
                  <Badge tone={w.is_active === 1 ? 'emerald' : 'amber'}>{w.is_active === 1 ? 'ACTIVE' : 'PAUSED'}</Badge>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h2 className="flex items-center gap-2 text-sm font-black text-slate-900 mb-3">
              <CreditCard className="h-4 w-4 text-indigo-600" /> SaaS Subscription Invoices ({invoices.length})
            </h2>
            <div className="space-y-2">
              {invoices.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 p-4 text-xs text-slate-500">No SaaS billing invoices issued yet.</div>
              ) : (
                invoices.map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs">
                    <div>
                      <div className="font-mono font-bold text-slate-900">{inv.invoice_number}</div>
                      <div className="text-slate-500">Due {String(inv.due_date).slice(0, 10)}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-black text-slate-900">₹{Number(inv.amount).toLocaleString()}</div>
                      <Badge tone={inv.status === 'paid' ? 'emerald' : 'amber'}>{inv.status}</Badge>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      <PrintPreviewModal
        open={printOpen}
        title={`School Tenant Profile — ${school.name}`}
        subtitle={`Code ${school.code} • Plan: ${school.plan_name ?? 'Enterprise'}`}
        onClose={() => setPrintOpen(false)}
      >
        <div className="space-y-3 text-xs">
          <div><strong>Address:</strong> {school.address || '—'}</div>
          <div><strong>Contact:</strong> {school.email} • {school.phone}</div>
          <div><strong>Workspaces ({workspaces.length}):</strong> {workspaces.map((w) => w.name).join(', ')}</div>
        </div>
      </PrintPreviewModal>

      <DownloadPreviewModal
        open={downloadOpen}
        baseFilename={`school-${school.code.toLowerCase()}`}
        columns={['SchoolCode', 'SchoolName', 'Plan', 'Status', 'Workspace', 'Category', 'Active']}
        rows={exportRows}
        onClose={() => setDownloadOpen(false)}
      />
    </div>
  );
}

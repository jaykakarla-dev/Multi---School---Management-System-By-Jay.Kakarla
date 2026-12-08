import { IconAction } from '../../components/ui/IconAction';
import { WorkspaceLink as Link } from '../../lib/workspaceNavigation';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import React, { useCallback, useEffect, useState } from 'react';

import { Building2, ExternalLink, Plus } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDeleteModal } from '../../components/ui/ConfirmDeleteModal';
import { DataTable } from '../../components/ui/DataTable';
import { DetailDrawer } from '../../components/ui/DetailDrawer';
import { RecordActions } from '../../components/ui/RecordActions';
import { apiRequest } from '../../lib/api';

interface SchoolRow {
  id: number;
  code: string;
  name: string;
  slug: string;
  domain: string | null;
  email: string;
  phone: string;
  address: string | null;
  subscription_ends_on: string | null;
  subscription_plan_id: number | null;
  plan_name?: string;
  status: 'active' | 'trial' | 'suspended' | 'archived';
  theme_color: string;
  max_students: number;
  users_count?: number;
  workspaces_count?: number;
}

interface PlanRow {
  id: number;
  code: string;
  name: string;
  price_monthly: number;
  price_yearly: number;
  max_students: number;
}

export function SchoolsManagementPage() {
  const [schools, setSchools] = useState<SchoolRow[]>([]);
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SchoolRow | null>(null);
  const [viewing, setViewing] = useState<{ school: SchoolRow; workspaces: Array<{ id: number; name: string; slug: string }>; invoices: Array<{ id: number; invoice_number: string; amount: number; status: string }> } | null>(null);
  const [managing, setManaging] = useState<SchoolRow | null>(null);
  const [deleting, setDeleting] = useState<SchoolRow | null>(null);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    code: '',
    name: '',
    slug: '', domain: '',
    email: '',
    phone: '',
    address: '',
    subscriptionEndsOn: '',
    subscriptionPlanId: 2,
    status: 'active' as SchoolRow['status'],
    maxStudents: 2500,
    themeColor: '#1E3A8A',
  });

  const loadData = useCallback(async () => {
    try {
      const [sRes, pRes] = await Promise.all([
        apiRequest<{ schools: SchoolRow[] }>('/api/v1/admin/schools'),
        apiRequest<{ plans: PlanRow[] }>('/api/v1/admin/plans'),
      ]);
      setSchools(sRes.schools);
      setPlans(pRes.plans);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load schools');
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      code: '',
      name: '',
      slug: '', domain: '',
      email: '',
      phone: '',
      address: '',
      subscriptionEndsOn: '',
      subscriptionPlanId: plans[0]?.id ?? 1,
      status: 'active',
      maxStudents: 2500,
      themeColor: '#1E3A8A',
    });
    setFormOpen(true);
  };

  const openEdit = (row: SchoolRow) => {
    setEditing(row);
    setForm({
      code: row.code,
      name: row.name,
      slug: row.slug, domain: row.domain ?? '',
      email: row.email,
      phone: row.phone,
      address: row.address ?? '',
      subscriptionEndsOn: row.subscription_ends_on?.slice(0,10) ?? '',
      subscriptionPlanId: row.subscription_plan_id ?? plans[0]?.id ?? 1,
      status: row.status,
      maxStudents: row.max_students,
      themeColor: row.theme_color,
    });
    setFormOpen(true);
  };

  const openView = async (row: SchoolRow) => {
    const detail = await apiRequest<{ school: SchoolRow; workspaces: Array<{ id: number; name: string; slug: string }>; invoices: Array<{ id: number; invoice_number: string; amount: number; status: string }> }>(
      `/api/v1/admin/schools/${row.id}`
    );
    setViewing(detail);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (editing) {
        await apiRequest(`/api/v1/admin/schools/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({...form, subscriptionEndsOn: form.subscriptionEndsOn || null}),
        });
      } else {
        await apiRequest('/api/v1/admin/schools', {
          method: 'POST',
          body: JSON.stringify({...form, subscriptionEndsOn: form.subscriptionEndsOn || null}),
        });
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (status: SchoolRow['status']) => {
    if (!managing) return;
    setBusy(true);
    try {
      await apiRequest(`/api/v1/admin/schools/${managing.id}/manage`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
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
      await apiRequest(`/api/v1/admin/schools/${deleting.id}`, { method: 'DELETE' });
      setDeleting(null);
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Schools & Multi-Tenant SaaS</h1>
          <p className="text-sm text-slate-500">Create, inspect, edit, manage subscription status, and govern unlimited school campuses.</p>
        </div>
        <IconAction icon={Plus} label="Create School" tone="primary" onClick={openCreate}/>
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}

      <DataTable
        title="School Campuses"
        subtitle={`${schools.length} active or provisioned school tenants`}
        rows={schools}
        rowKey={(r) => r.id}
        columns={[
          {
            key: 'name',
            header: 'School',
            exportValue: (r) => `${r.code} - ${r.name}`,
            render: (r) => (
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl text-white font-bold text-xs" style={{ backgroundColor: r.theme_color }}>
                  <Building2 className="h-4 w-4" />
                </div>
                <div>
                  <Link to={`/app/schools/${r.id}`} className="font-bold text-slate-900 hover:text-teal-600 hover:underline transition">{r.name}</Link>
                  <div className="text-xs font-mono text-slate-500">{r.code} • /{r.slug}</div>
                </div>
              </div>
            ),
          },
          {
            key: 'plan',
            header: 'Plan & Capacity',
            exportValue: (r) => `${r.plan_name ?? 'Standard'} (${r.max_students})`,
            render: (r) => (
              <div>
                <div className="font-semibold text-slate-800">{r.plan_name ?? 'Standard'}</div>
                <div className="text-xs text-slate-500">Max {r.max_students.toLocaleString()} students</div>
              </div>
            ),
          },
          {
            key: 'contact',
            header: 'Contact',
            exportValue: (r) => `${r.email} | ${r.phone}`,
            render: (r) => (
              <div className="text-xs text-slate-600">
                <div>{r.email}</div>
                <div className="font-mono">{r.phone}</div>
              </div>
            ),
          },
          {
            key: 'status',
            header: 'Status',
            exportValue: (r) => r.status,
            render: (r) => (
              <Badge tone={r.status === 'active' ? 'emerald' : r.status === 'trial' ? 'amber' : 'rose'}>
                {r.status.toUpperCase()}
              </Badge>
            ),
          },
          {
            key: 'actions',
            header: 'Actions',
            render: (r) => (
              <RecordActions
                onView={() => void openView(r)}
                onEdit={() => openEdit(r)}
                onManage={() => setManaging(r)}
                onDelete={() => setDeleting(r)}
              />
            ),
          },
        ]}
      />

      {/* Create / Edit Drawer */}
      <DetailDrawer
        open={formOpen}
        title={editing ? `Edit School: ${editing.name}` : 'Create New School Tenant'}
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">School Code</label>
              <input
                required
                disabled={Boolean(editing)}
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                placeholder="HORIZON"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">URL Slug</label>
              <input
                required
                disabled={Boolean(editing)}
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase() })}
                placeholder="horizon-academy"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">School Name</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="mb-3 block text-xs font-bold">School domain<input value={form.domain} maxLength={180} placeholder="school.example.org" onChange={e=>setForm({...form,domain:e.target.value.trim().toLowerCase()})} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"/></label>
              <label className="block text-xs font-bold text-slate-700 mb-1">Official Email</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Phone</label>
              <input
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Campus Address</label>
            <textarea
              rows={2}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="mb-3 block text-xs font-bold">Subscription end date<input type="date" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" value={form.subscriptionEndsOn} onChange={e=>setForm({...form,subscriptionEndsOn:e.target.value})}/></label>
              <label className="block text-xs font-bold text-slate-700 mb-1">Subscription Plan</label>
              <SearchableSelect
                value={form.subscriptionPlanId}
                onChange={(e) => setForm({ ...form, subscriptionPlanId: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </SearchableSelect>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Max Students</label>
              <input
                type="number"
                value={form.maxStudents}
                onChange={(e) => setForm({ ...form, maxStudents: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Brand Color</label>
              <input
                type="color"
                value={form.themeColor}
                onChange={(e) => setForm({ ...form, themeColor: e.target.value })}
                className="h-10 w-full rounded-xl border border-slate-200 px-2 py-1"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700"
          >
            {busy ? 'Saving...' : editing ? 'Save School Changes' : 'Create School'}
          </button>
        </form>
      </DetailDrawer>

      {/* Detailed View Drawer */}
      <DetailDrawer
        open={Boolean(viewing)}
        title={viewing?.school.name ?? 'School Details'}
        subtitle={`Code: ${viewing?.school.code} • Slug: ${viewing?.school.slug}`}
        onClose={() => setViewing(null)}
      >
        {viewing && (
          <div className="space-y-6">
            <div className="flex justify-end">
              <IconAction icon={ExternalLink} label="Open Full School View Page" to={`/app/schools/${viewing.school.id}`}/>
            </div>
            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
              <div><span className="text-xs text-slate-500 block">Status</span><Badge tone="emerald">{viewing.school.status}</Badge></div>
              <div><span className="text-xs text-slate-500 block">Plan</span><strong>{viewing.school.plan_name ?? 'Enterprise'}</strong></div>
              <div><span className="text-xs text-slate-500 block">Email</span><strong>{viewing.school.email}</strong></div>
              <div><span className="text-xs text-slate-500 block">Phone</span><strong>{viewing.school.phone}</strong></div>
              <div className="col-span-2"><span className="text-xs text-slate-500 block">Address</span><strong>{viewing.school.address ?? '—'}</strong></div>
            </div>

            <div>
              <h3 className="text-sm font-bold text-slate-900 mb-2">Provisioned Workspaces ({viewing.workspaces.length})</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {viewing.workspaces.map((w) => (
                  <div key={w.id} className="rounded-xl border border-slate-200 px-3 py-2 text-xs">
                    <div className="font-bold text-slate-800">{w.name}</div>
                    <div className="font-mono text-slate-500">{w.slug}</div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-bold text-slate-900 mb-2">SaaS Invoices ({viewing.invoices.length})</h3>
              <div className="space-y-2">
                {viewing.invoices.map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs">
                    <span className="font-mono font-bold">{inv.invoice_number}</span>
                    <span>₹{Number(inv.amount).toLocaleString()}</span>
                    <Badge tone={inv.status === 'paid' ? 'emerald' : 'amber'}>{inv.status}</Badge>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </DetailDrawer>

      {/* Manage Status Drawer */}
      <DetailDrawer
        open={Boolean(managing)}
        title={`Manage Tenant: ${managing?.name ?? ''}`}
        subtitle="Control campus activation, trial, suspension, or archive status"
        onClose={() => setManaging(null)}
      >
        {managing && (
          <div className="space-y-3">
            {(['active', 'trial', 'suspended', 'archived'] as const).map((st) => (
              <button
                key={st}
                type="button"
                disabled={busy}
                onClick={() => void handleStatusChange(st)}
                className={`flex w-full items-center justify-between rounded-xl border p-4 text-start transition ${
                  managing.status === st ? 'border-indigo-600 bg-indigo-50' : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div>
                  <div className="text-sm font-bold capitalize text-slate-900">{st}</div>
                  <div className="text-xs text-slate-500">Set {managing.name} operational mode to {st}</div>
                </div>
                {managing.status === st && <Badge tone="indigo">Current</Badge>}
              </button>
            ))}
          </div>
        )}
      </DetailDrawer>

      <ConfirmDeleteModal
        open={Boolean(deleting)}
        itemLabel={deleting?.name ?? 'School'}
        busy={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}

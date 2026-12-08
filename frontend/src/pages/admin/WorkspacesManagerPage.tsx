import { SchoolReference } from '../../components/SchoolReference';
import { IconAction } from '../../components/ui/IconAction';
import { WorkspaceLink as Link } from '../../lib/workspaceNavigation';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import React, { useCallback, useEffect, useState } from 'react';

import { Cpu, Plus } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDeleteModal } from '../../components/ui/ConfirmDeleteModal';
import { DataTable } from '../../components/ui/DataTable';
import { DetailDrawer } from '../../components/ui/DetailDrawer';
import { RecordActions } from '../../components/ui/RecordActions';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

interface WorkspaceRow {
  id: number;
  school_id: number | null;
  school_name: string | null;
  slug: string;
  name: string;
  category: 'platform' | 'academic' | 'finance' | 'operations' | 'communication' | 'portal';
  icon: string;
  description: string | null;
  sort_order: number;
  is_active: number;
  members_count?: number;
}

interface SchoolOpt {
  id: number;
  name: string;
  code: string;
}

export function WorkspacesManagerPage() {
  const { can, user } = useAuth();
  const [rows, setRows] = useState<WorkspaceRow[]>([]);
  const [schools, setSchools] = useState<SchoolOpt[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<WorkspaceRow | null>(null);
  const [viewing, setViewing] = useState<{ workspace: WorkspaceRow; members: Array<{ binding_id: number; user_id?: number; full_name: string; email: string; role_name: string; user_type: string }> } | null>(null);
  const [deleting, setDeleting] = useState<WorkspaceRow | null>(null);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    schoolId: null as number | null,
    slug: '',
    name: '',
    category: 'operations' as WorkspaceRow['category'],
    description: '',
    sortOrder: 20,
    isActive: true,
  });

  const loadData = useCallback(async () => {
    try {
      const [wRes, sRes] = await Promise.all([
        apiRequest<{ workspaces: WorkspaceRow[] }>('/api/v1/workspaces'),
        user?.userType === 'super_admin'
          ? apiRequest<{ schools: SchoolOpt[] }>('/api/v1/admin/schools').catch(() => ({ schools: [] }))
          : Promise.resolve({ schools: [] }),
      ]);
      setRows(wRes.workspaces);
      setSchools(sRes.schools);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load workspaces');
    }
  }, [user?.userType]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      schoolId: user?.schoolId ?? schools[0]?.id ?? null,
      slug: '',
      name: '',
      category: 'operations',
      description: '',
      sortOrder: 20,
      isActive: true,
    });
    setFormOpen(true);
  };

  const openEdit = (r: WorkspaceRow) => {
    setEditing(r);
    setForm({
      schoolId: r.school_id ?? null,
      slug: r.slug,
      name: r.name,
      category: r.category,
      description: r.description ?? '',
      sortOrder: r.sort_order,
      isActive: r.is_active === 1,
    });
    setFormOpen(true);
  };

  const openView = async (r: WorkspaceRow) => {
    const detail = await apiRequest<{ workspace: WorkspaceRow; members: Array<{ binding_id: number; user_id?: number; full_name: string; email: string; role_name: string; user_type: string }> }>(
      `/api/v1/workspaces/${r.id}`
    );
    setViewing(detail);
  };

  const handleToggleManage = async (r: WorkspaceRow) => {
    await apiRequest(`/api/v1/workspaces/${r.id}/manage`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: r.is_active !== 1 }),
    });
    await loadData();
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (editing) {
        await apiRequest(`/api/v1/workspaces/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
      } else {
        await apiRequest('/api/v1/workspaces', {
          method: 'POST',
          body: JSON.stringify(form),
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

  const handleDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await apiRequest(`/api/v1/workspaces/${deleting.id}`, { method: 'DELETE' });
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
          <h1 className="text-2xl font-extrabold text-slate-900">Workspaces & Department Silos</h1>
          <p className="text-sm text-slate-500">Organize departments, employee workspaces, parent portals, and driver portals shown at the top of the sidebar.</p>
        </div>
        {can('workspaces', 'create') && (
          <IconAction icon={Plus} label="Create Workspace" tone="primary" onClick={openCreate}/>
        )}
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}

      <DataTable
        title="Configured Workspaces"
        subtitle={`${rows.length} multi-user workspaces`}
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          {
            key: 'name',
            header: 'Workspace',
            exportValue: (r) => `${r.name} (${r.slug})`,
            render: (r) => (
              <div className="flex items-center gap-2.5">
                <div className="rounded-xl bg-indigo-50 p-2 text-indigo-600"><Cpu className="h-4 w-4" /></div>
                <div>
                  <button type="button" onClick={() => void openView(r)} className="font-bold text-slate-900 hover:text-teal-600 hover:underline transition text-left">{r.name}</button>
                  <div className="text-xs font-mono text-slate-500">
                    {r.slug} •{' '}
                    {r.school_id ? (
                      <SchoolReference id={r.school_id} name={r.school_name} className="text-teal-700 hover:underline"/>
                    ) : (
                      <span>Global Platform</span>
                    )}
                  </div>
                </div>
              </div>
            ),
          },
          {
            key: 'category',
            header: 'Category',
            exportValue: (r) => r.category,
            render: (r) => <Badge tone="indigo">{r.category}</Badge>,
          },
          {
            key: 'members',
            header: 'Members',
            exportValue: (r) => r.members_count ?? 0,
            render: (r) => <span className="font-semibold text-slate-800">{r.members_count ?? 0} assigned</span>,
          },
          {
            key: 'status',
            header: 'Status',
            exportValue: (r) => (r.is_active === 1 ? 'Active' : 'Paused'),
            render: (r) => <Badge tone={r.is_active === 1 ? 'emerald' : 'slate'}>{r.is_active === 1 ? 'Active' : 'Paused'}</Badge>,
          },
          {
            key: 'actions',
            header: 'Actions',
            render: (r) => (
              <RecordActions
                onView={() => void openView(r)}
                onEdit={() => openEdit(r)}
                onManage={() => void handleToggleManage(r)}
                onDelete={() => setDeleting(r)}
                canEdit={can('workspaces', 'edit')}
                canManage={can('workspaces', 'manage')}
                canDelete={can('workspaces', 'delete')}
                manageLabel={r.is_active === 1 ? 'Pause' : 'Enable'}
              />
            ),
          },
        ]}
      />

      <DetailDrawer
        open={formOpen}
        title={editing ? `Edit Workspace: ${editing.name}` : 'Create Workspace'}
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {user?.userType === 'super_admin' && schools.length > 0 && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">1. Assign School First</label>
              <SearchableSelect
                value={form.schoolId ?? ''}
                onChange={(e) => setForm({ ...form, schoolId: e.target.value ? Number(e.target.value) : null })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Global Platform Workspace (All Schools)</option>
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
                ))}
              </SearchableSelect>
            </div>
          )}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Workspace Slug</label>
            <input
              required
              disabled={Boolean(editing)}
              value={form.slug}
              onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '_') })}
              placeholder="sports_department"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Display Name</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Sports & Playground Department"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Category</label>
            <SearchableSelect
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value as WorkspaceRow['category'] })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="platform">Platform</option>
              <option value="academic">Academic</option>
              <option value="finance">Finance</option>
              <option value="operations">Operations</option>
              <option value="communication">Communication</option>
              <option value="portal">Portal</option>
            </SearchableSelect>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <button type="submit" disabled={busy} className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700">
            {busy ? 'Saving...' : 'Save Workspace'}
          </button>
        </form>
      </DetailDrawer>

      <DetailDrawer
        open={Boolean(viewing)}
        title={viewing?.workspace.name ?? 'Workspace Detail'}
        subtitle={viewing?.workspace.description ?? ''}
        onClose={() => setViewing(null)}
      >
        {viewing && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-slate-50 p-4 border border-slate-200 text-sm">
              <div><strong>Slug:</strong> <span className="font-mono">{viewing.workspace.slug}</span></div>
              <div><strong>Category:</strong> {viewing.workspace.category}</div>
            </div>
            <h3 className="text-sm font-bold text-slate-900">Assigned Members ({viewing.members.length})</h3>
            <div className="space-y-2">
              {viewing.members.map((m) => (
                <div key={m.binding_id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs">
                  <div>
                    {m.user_id ? (
                      <Link to={`/app/users/${m.user_id}`} className="font-bold text-slate-900 hover:text-teal-600 hover:underline transition">{m.full_name}</Link>
                    ) : (
                      <div className="font-bold text-slate-900">{m.full_name}</div>
                    )}
                    <div className="text-slate-500">{m.email}</div>
                  </div>
                  <Badge tone="indigo">{m.role_name}</Badge>
                </div>
              ))}
            </div>
          </div>
        )}
      </DetailDrawer>

      <ConfirmDeleteModal
        open={Boolean(deleting)}
        itemLabel={deleting?.name ?? 'Workspace'}
        busy={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}

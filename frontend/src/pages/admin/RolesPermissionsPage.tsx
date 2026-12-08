import { SchoolReference } from '../../components/SchoolReference';
import { IconAction } from '../../components/ui/IconAction';
import { useWorkspaceNavigate as useNavigate } from '../../lib/workspaceNavigation';
import { useMatch, useLocation } from 'react-router-dom';
import { AppDistribution,artifacts } from '../../components/AppDistribution';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import React, { useCallback, useEffect, useState } from 'react';

import { Plus, ShieldCheck } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDeleteModal } from '../../components/ui/ConfirmDeleteModal';
import { DataTable } from '../../components/ui/DataTable';
import { DetailDrawer } from '../../components/ui/DetailDrawer';
import { RecordActions } from '../../components/ui/RecordActions';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

interface RolePermRow {
  module_key: string;
  can_create: number;
  can_view: number;
  can_edit: number;
  can_manage: number;
  can_delete: number;
  can_import: number;
  can_export: number;
  can_print: number;
}

interface RoleRow {
  id: number;
  school_id: number | null;
  school_name: string | null;
  workspace_id: number | null;
  workspace_name: string | null;
  slug: string;
  name: string;
  description: string | null;
  is_system: number;
  permissions: RolePermRow[];
}

interface PermState {
  moduleKey: string;
  create: boolean;
  view: boolean;
  edit: boolean;
  manage: boolean;
  delete: boolean;
  import: boolean;
  export: boolean;
  print: boolean;
}

const ALL_MODULES = [
  ...Object.keys(artifacts).map(key=>'app_'+key),
  'schools', 'subscriptions', 'workspaces', 'roles', 'users', 'websites', 'smtp', 'security', 'backups',
  'devices', 'students', 'fees', 'exams', 'attendance', 'gps', 'communication', 'hr',
  'inventory', 'library', 'hostel', 'lms', 'reports', 'ai_assistant',
];

interface SchoolOpt {
  id: number;
  name: string;
  code: string;
}

interface WorkspaceOpt {
  id: number;
  name: string;
  school_id: number | null;
}

export function RolesPermissionsPage() {
  const creating=!!useMatch('/:area/roles/new');
  const navigate=useNavigate();
  const route=useLocation();
  const { can, user } = useAuth();
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [schools, setSchools] = useState<SchoolOpt[]>([]);
  const [workspaces, setWorkspaces] = useState<WorkspaceOpt[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(()=>typeof route.state?.createdRole==="string" ? "Created role "+route.state.createdRole+"." : null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RoleRow | null>(null);
  const [viewing, setViewing] = useState<RoleRow | null>(null);
  const [deleting, setDeleting] = useState<RoleRow | null>(null);
  const [busy, setBusy] = useState(false);

  const [schoolId, setSchoolId] = useState<number | null>(null);
  const [workspaceId, setWorkspaceId] = useState<number | null>(null);
  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [moduleQuery,setModuleQuery]=useState('');
  const [matrix, setMatrix] = useState<PermState[]>([]);

  const makeBlankMatrix = (): PermState[] =>
    ALL_MODULES.map((m) => ({
      moduleKey: m,
      create: false,
      view: false,
      edit: false,
      manage: false,
      delete: false,
      import: false,
      export: false,
      print: false,
    }));

  const loadData = useCallback(async () => {
    try {
      const [res, sRes, wRes] = await Promise.all([
        apiRequest<{ roles: RoleRow[] }>('/api/v1/roles'),
        user?.userType === 'super_admin'
          ? apiRequest<{ schools: SchoolOpt[] }>('/api/v1/admin/schools').catch(() => ({ schools: [] }))
          : Promise.resolve({ schools: [] }),
        apiRequest<{ workspaces: WorkspaceOpt[] }>('/api/v1/workspaces').catch(() => ({ workspaces: [] })),
      ]);
      setRoles(res.roles);
      setSchools(sRes.schools);
      setWorkspaces(wRes.workspaces);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load roles');
    }
  }, [user?.userType]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setSchoolId(user?.activeWorkspace?.schoolId ?? user?.schoolId ?? null);
    setWorkspaceId(null);
    setSlug('');
    setName('');
    setDescription('');
    setModuleQuery('');
    setMatrix(makeBlankMatrix());
    setFormOpen(true);
  };

  useEffect(()=>{if(creating && can('roles','create'))openCreate();},[creating]);
  const closeForm=()=>{setFormOpen(false);if(creating)navigate('/app/roles',{replace:true});};
  const openEdit = (r: RoleRow) => {
    setEditing(r);
    setModuleQuery('');
    setSchoolId(r.school_id ?? null);
    setWorkspaceId(r.workspace_id ?? null);
    setSlug(r.slug);
    setName(r.name);
    setDescription(r.description ?? '');
    const map = new Map(r.permissions.map((p) => [p.module_key, p]));
    setMatrix(
      [...new Set([...ALL_MODULES,...map.keys()])].map((m) => {
        const p = map.get(m);
        return {
          moduleKey: m,
          create: p?.can_create === 1,
          view: p?.can_view === 1,
          edit: p?.can_edit === 1,
          manage: p?.can_manage === 1,
          delete: p?.can_delete === 1,
          import: p?.can_import === 1,
          export: p?.can_export === 1,
          print: p?.can_print === 1,
        };
      })
    );
    setFormOpen(true);
  };

  const togglePerm = (moduleKey: string, field: keyof Omit<PermState, 'moduleKey'>) => {
    setMatrix((prev) =>
      prev.map((row) => (row.moduleKey === moduleKey ? { ...row, [field]: !row[field] } : row))
    );
  };

  const toggleAllModule = (moduleKey: string) => {
    setMatrix((prev) =>
      prev.map((row) => {
        if (row.moduleKey !== moduleKey) return row;
        const allOn = row.create && row.view && row.edit && row.manage && row.delete && row.import && row.export && row.print;
        const next = !allOn;
        return { ...row, create: next, view: next, edit: next, manage: next, delete: next, import: next, export: next, print: next };
      })
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMsg(null);
    const activeRules = matrix.filter((p) => p.create || p.view || p.edit || p.manage || p.delete || p.import || p.export || p.print);
    try {
      if (editing) {
        await apiRequest(`/api/v1/roles/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({ schoolId, workspaceId, name, description, permissions: activeRules }),
        });
        setMsg(`Saved "${name}" (${activeRules.length} module rule sets) to MariaDB.`);
      } else {
        await apiRequest('/api/v1/roles', {
          method: 'POST',
          body: JSON.stringify({ schoolId, workspaceId, slug, name, description, permissions: activeRules }),
        });
        setMsg(`Created role "${name}" with ${activeRules.length} module permission sets.`);
      }
      if(creating){navigate('/app/roles',{replace:true,state:{createdRole:name}});return;}
      closeForm();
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
      await apiRequest(`/api/v1/roles/${deleting.id}`, { method: 'DELETE' });
      setDeleting(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Roles & Permissions</h1>
          <p className="text-sm text-slate-500">Create a role, choose its school and workspace, then select the actions its users need. For application downloads, grant Export and assign the role in Users, Staff & Parents.</p>
        </div>
        {can('roles', 'create') && (
          <IconAction icon={Plus} label="Create Role" tone="primary" onClick={()=>navigate('/app/roles/new')}/>
        )}
      </div>

      {creating && !can('roles','create') && <p role="alert">Creating roles requires the Create permission for Roles.</p>}
      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
      {msg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{msg}</div>}

      {user?.userType==='super_admin' && <AppDistribution/>}
      <DataTable
        title="Access Control Roles"
        subtitle={`${roles.length} configured roles`}
        rows={roles}
        rowKey={(r) => r.id}
        columns={[
          {
            key: 'name',
            header: 'Role',
            exportValue: (r) => `${r.name} (${r.slug})`,
            render: (r) => (
              <div className="flex items-center gap-2.5">
                <div className="rounded-xl bg-indigo-50 p-2 text-indigo-600"><ShieldCheck className="h-4 w-4" /></div>
                <div>
                  <div className="font-bold text-slate-900">{r.name}</div>
                  <div className="text-xs font-mono text-slate-500">{r.slug} • {r.school_name ?? 'Platform'}</div>
                </div>
              </div>
            ),
          },
          {
            key: 'scope',
            header: 'Modules Granted',
            exportValue: (r) => r.permissions.length,
            render: (r) => (
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="indigo">{r.permissions.length} {r.permissions.length===1?'module':'modules'}</Badge>
                {r.school_id ? (
                  <SchoolReference id={r.school_id} name={r.school_name} className="text-xs font-semibold text-teal-700 hover:underline"/>
                ) : (
                  <span className="text-xs text-slate-500">Global Platform</span>
                )}
              </div>
            ),
          },
          {
            key: 'type',
            header: 'Kind',
            exportValue: (r) => (r.is_system === 1 ? 'System' : 'Custom'),
            render: (r) => <Badge tone={r.is_system === 1 ? 'emerald' : 'amber'}>{r.is_system === 1 ? 'System Role' : 'Custom Role'}</Badge>,
          },
          {
            key: 'actions',
            header: 'Actions',
            render: (r) => (
              <RecordActions
                onView={() => setViewing(r)}
                onEdit={() => openEdit(r)}
                onDelete={r.is_system === 0 ? () => setDeleting(r) : undefined}
                canEdit={can('roles', 'edit')}
                canDelete={can('roles', 'delete') && r.is_system === 0}
              />
            ),
          },
        ]}
      />

      <DetailDrawer
        open={formOpen}
        title={editing ? `Edit Role Permissions: ${editing.name}` : 'Create Custom Role'}
        onClose={closeForm}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {error && <p role="alert" className="text-red-700">{error}</p>}
          {user?.userType === 'super_admin' && schools.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl border border-teal-200 bg-teal-50/40 p-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">1. Assign School First</label>
                <SearchableSelect
                  value={schoolId ?? ''}
                  onChange={(e) => {
                    const v = e.target.value ? Number(e.target.value) : null;
                    setSchoolId(v);
                    setWorkspaceId(null);
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="">Global Platform Role</option>
                  {schools.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
                  ))}
                </SearchableSelect>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">2. Workspace Scope (Optional)</label>
                <SearchableSelect
                  value={workspaceId ?? ''}
                  onChange={(e) => setWorkspaceId(e.target.value ? Number(e.target.value) : null)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="">Any School Workspace</option>
                  {workspaces
                    .filter((w) => w.school_id === schoolId)
                    .map((w) => (
                      <option key={w.id} value={w.id}>{w.name}</option>
                    ))}
                </SearchableSelect>
              </div>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Role Slug</label>
              <input
                required
                disabled={Boolean(editing)}
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '_'))}
                placeholder="exam_controller"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Role Name</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Examination Controller"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Description</label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <label className="grid gap-1 text-sm font-bold">Find a module or app<input type="search" className="rounded-xl border p-2 font-normal" value={moduleQuery} onChange={e=>setModuleQuery(e.target.value)} placeholder="Search fees, attendance, GPS…"/></label>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 font-bold">
                <tr>
                  <th className="p-2 text-start">Module</th>
                  <th className="p-2 text-center uppercase">All</th>
                  {(['create', 'view', 'edit', 'manage', 'delete', 'import', 'export', 'print'] as const).map((act) => (
                    <th key={act} className="p-2 text-center uppercase">{act}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {matrix.filter(row=>(row.moduleKey+" "+(artifacts[row.moduleKey.slice(4)]??"")).toLowerCase().includes(moduleQuery.toLowerCase().trim())).map((row) => (
                  <tr key={row.moduleKey} className="hover:bg-slate-50">
                    <td className="p-2 font-mono font-semibold text-slate-800">{artifacts[row.moduleKey.slice(4)] ?? row.moduleKey.replaceAll('_',' ')}</td>
                    <td className="p-2 text-center">
                      <input
                        type="checkbox"
                        disabled={row.moduleKey.startsWith('app_')}
                        checked={row.create && row.view && row.edit && row.manage && row.delete && row.import && row.export && row.print}
                        onChange={() => toggleAllModule(row.moduleKey)}
                        aria-label={`Select all ${row.moduleKey}`}
                        className="h-4 w-4 rounded border-slate-300 text-teal-600"
                      />
                    </td>
                    {(['create', 'view', 'edit', 'manage', 'delete', 'import', 'export', 'print'] as const).map((act) => (
                      <td key={act} className="p-2 text-center">
                        <input
                          type="checkbox"
                          aria-label={row.moduleKey+' '+act}
                          disabled={row.moduleKey.startsWith('app_') && act!=='export'}
                          checked={row[act]}
                          onChange={() => togglePerm(row.moduleKey, act)}
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <button type="submit" disabled={busy} className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700">
            {busy ? 'Saving...' : 'Save Role & Permissions'}
          </button>
        </form>
      </DetailDrawer>

      <DetailDrawer
        open={Boolean(viewing)}
        title={viewing?.name ?? 'Role Matrix'}
        subtitle={viewing?.description ?? ''}
        onClose={() => setViewing(null)}
      >
        {viewing && (
          <div className="space-y-3">
            {viewing.permissions.map((p) => (
              <div key={p.module_key} className="rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-slate-900">{p.module_key}</span>
                <div className="flex flex-wrap gap-1">
                  {p.can_create === 1 && <Badge tone="emerald">Create</Badge>}
                  {p.can_view === 1 && <Badge tone="sky">View</Badge>}
                  {p.can_edit === 1 && <Badge tone="indigo">Edit</Badge>}
                  {p.can_manage === 1 && <Badge tone="amber">Manage</Badge>}
                  {p.can_delete === 1 && <Badge tone="rose">Delete</Badge>}
                  {p.can_import === 1 && <Badge tone="slate">Import</Badge>}
                  {p.can_export === 1 && <Badge tone="slate">Export</Badge>}
                  {p.can_print === 1 && <Badge tone="slate">Print</Badge>}
                </div>
              </div>
            ))}
          </div>
        )}
      </DetailDrawer>

      <ConfirmDeleteModal
        open={Boolean(deleting)}
        itemLabel={deleting?.name ?? 'Role'}
        busy={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}

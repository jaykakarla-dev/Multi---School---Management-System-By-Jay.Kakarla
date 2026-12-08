import { SchoolReference } from '../../components/SchoolReference';
import { IconAction } from '../../components/ui/IconAction';
import { Minus } from 'lucide-react';
import { WorkspaceLink as Link } from '../../lib/workspaceNavigation';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import React, { useCallback, useEffect, useState } from 'react';

import { ExternalLink, Lock, Plus, Users } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDeleteModal } from '../../components/ui/ConfirmDeleteModal';
import { DataTable } from '../../components/ui/DataTable';
import { DetailDrawer } from '../../components/ui/DetailDrawer';
import { RecordActions } from '../../components/ui/RecordActions';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

interface UserBinding {
  workspace_id: number;
  workspace_name: string;
  role_id: number;
  role_name: string;
  is_default: number;
}

interface UserRow {
  id: number;
  school_id: number | null;
  school_name: string | null;
  user_type: 'super_admin' | 'school_admin' | 'staff' | 'teacher' | 'parent' | 'student' | 'driver';
  full_name: string;
  email: string;
  phone: string | null;
  department: string | null;
  designation: string | null;
  status: 'active' | 'inactive' | 'suspended';
  workspaces?: UserBinding[];
}

interface UserDetail extends UserRow {
  govId?: string | null;
  emergencyContact?: string | null;
}

interface WorkspaceOpt {
  id: number;
  name: string;
  school_id: number | null;
}

interface RoleOpt {
  id: number;
  name: string;
  school_id?: number | null;
}

interface SchoolOpt {
  id: number;
  name: string;
  code: string;
}

export function UsersAccessPage() {
  const { can, user: currentUser } = useAuth();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [schools, setSchools] = useState<SchoolOpt[]>([]);
  const [workspaces, setWorkspaces] = useState<WorkspaceOpt[]>([]);
  const [roles, setRoles] = useState<RoleOpt[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [viewing, setViewing] = useState<UserDetail | null>(null);
  const [managing, setManaging] = useState<UserRow | null>(null);
  const [deleting, setDeleting] = useState<UserRow | null>(null);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    schoolId: null as number | null,
    fullName: '',
    email: '',
    phone: '',
    userType: 'staff' as UserRow['user_type'],
    department: '',
    designation: '',
    password: '',
    govId: '',
    emergencyContact: '',
    status: 'active' as UserRow['status'],
    workspaceId: 0,
    roleId: 0,
  });

  const [manageSchoolId, setManageSchoolId] = useState<number | null>(null);
  const [wsBindings, setWsBindings] = useState<Array<{ workspaceId: number; roleId: number; schoolId?: number | null; isDefault: boolean }>>([]);

  const loadData = useCallback(async () => {
    try {
      const [uRes, wRes, rRes, sRes] = await Promise.all([
        apiRequest<{ users: UserRow[] }>('/api/v1/users'),
        apiRequest<{ workspaces: WorkspaceOpt[] }>('/api/v1/workspaces').catch(() => ({ workspaces: [] })),
        apiRequest<{ roles: RoleOpt[] }>('/api/v1/roles').catch(() => ({ roles: [] })),
        currentUser?.userType === 'super_admin'
          ? apiRequest<{ schools: SchoolOpt[] }>('/api/v1/admin/schools').catch(() => ({ schools: [] }))
          : Promise.resolve({ schools: [] }),
      ]);
      setUsers(uRes.users);
      setWorkspaces(wRes.workspaces);
      setRoles(rRes.roles);
      setSchools(sRes.schools);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users');
    }
  }, [currentUser?.userType]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    const defaultSchool = currentUser?.schoolId ?? schools[0]?.id ?? null;
    const schoolWs = workspaces.find((w) => !defaultSchool || !w.school_id || w.school_id === defaultSchool) ?? workspaces[0];
    const schoolRole = roles.find((r) => !defaultSchool || !r.school_id || r.school_id === defaultSchool) ?? roles[0];
    setForm({
      schoolId: defaultSchool,
      fullName: '',
      email: '',
      phone: '',
      userType: 'staff',
      department: '',
      designation: '',
      password: 'User@2026!',
      govId: '',
      emergencyContact: '',
      status: 'active',
      workspaceId: schoolWs?.id ?? 0,
      roleId: schoolRole?.id ?? 0,
    });
    setFormOpen(true);
  };

  const openEdit = (r: UserRow) => {
    setEditing(r);
    setForm({
      schoolId: r.school_id ?? null,
      fullName: r.full_name,
      email: r.email,
      phone: r.phone ?? '',
      userType: r.user_type,
      department: r.department ?? '',
      designation: r.designation ?? '',
      password: '',
      govId: '',
      emergencyContact: '',
      status: r.status,
      workspaceId: r.workspaces?.[0]?.workspace_id ?? workspaces[0]?.id ?? 0,
      roleId: r.workspaces?.[0]?.role_id ?? roles[0]?.id ?? 0,
    });
    setFormOpen(true);
  };

  const openView = async (r: UserRow) => {
    const res = await apiRequest<{ user: UserDetail }>(`/api/v1/users/${r.id}`);
    setViewing(res.user);
  };

  const openManage = (r: UserRow) => {
    setManaging(r);
    setManageSchoolId(r.school_id ?? currentUser?.schoolId ?? schools[0]?.id ?? null);
    const existing = (r.workspaces ?? []).map((w) => ({
      workspaceId: w.workspace_id,
      roleId: w.role_id,
      schoolId: r.school_id ?? currentUser?.schoolId ?? null,
      isDefault: w.is_default === 1,
    }));
    setWsBindings(
      existing.length > 0
        ? existing
        : [{ workspaceId: workspaces[0]?.id ?? 1, roleId: roles[0]?.id ?? 1, schoolId: r.school_id ?? null, isDefault: true }]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      if (editing) {
        await apiRequest(`/api/v1/users/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            schoolId: form.schoolId,
            fullName: form.fullName,
            phone: form.phone || null,
            userType: form.userType,
            department: form.department || null,
            designation: form.designation || null,
            status: form.status,
            password: form.password || undefined,
            govId: form.govId || undefined,
            emergencyContact: form.emergencyContact || undefined,
          }),
        });
        setMsg(`Updated user account "${form.fullName}".`);
      } else {
        const res = await apiRequest<{ user: UserRow; adminLicenseKey?: { id: number; maskedKey: string } }>('/api/v1/users', {
          method: 'POST',
          body: JSON.stringify({
            schoolId: form.schoolId,
            fullName: form.fullName,
            email: form.email,
            phone: form.phone || null,
            userType: form.userType,
            department: form.department || null,
            designation: form.designation || null,
            password: form.password,
            govId: form.govId || undefined,
            emergencyContact: form.emergencyContact || undefined,
            workspaceAssignments:
              form.workspaceId && form.roleId
                ? [{ workspaceId: form.workspaceId, roleId: form.roleId, schoolId: form.schoolId, isDefault: true }]
                : [],
          }),
        });
        setMsg(
          res.adminLicenseKey
            ? `Created "${form.fullName}" & auto-saved AES-256 key ${res.adminLicenseKey.maskedKey} (Admin Vault only).`
            : `Created user "${form.fullName}" and bound workspace permissions.`
        );
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveWorkspaces = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managing) return;
    setBusy(true);
    setMsg(null);
    try {
      await apiRequest(`/api/v1/users/${managing.id}/workspaces`, {
        method: 'PATCH',
        body: JSON.stringify({
          assignments: wsBindings.map((b) => ({
            ...b,
            schoolId: b.schoolId ?? manageSchoolId ?? managing.school_id ?? null,
          })),
        }),
      });
      setManaging(null);
      setMsg(`Updated workspace permissions for ${managing.full_name}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update workspaces');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await apiRequest(`/api/v1/users/${deleting.id}`, { method: 'DELETE' });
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
          <h1 className="text-2xl font-extrabold text-slate-900">Users, Employees & Parents Access</h1>
          <p className="text-sm text-slate-500">Create accounts with AES-256 encrypted identity fields and assign users/parents across multiple workspaces.</p>
        </div>
        {can('users', 'create') && (
          <IconAction icon={Plus} label="Create User" tone="primary" onClick={openCreate}/>
        )}
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
      {msg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{msg}</div>}

      <DataTable
        title="Directory & Workspace Access"
        subtitle={`${users.length} accounts across staff, faculty, parents & drivers`}
        rows={users}
        rowKey={(r) => r.id}
        columns={[
          {
            key: 'name',
            header: 'User Profile',
            exportValue: (r) => `${r.full_name} <${r.email}>`,
            render: (r) => (
              <div className="flex items-center gap-2.5">
                <div className="rounded-xl bg-indigo-50 p-2 text-indigo-600"><Users className="h-4 w-4" /></div>
                <div>
                  <Link to={`/app/users/${r.id}`} className="font-bold text-slate-900 hover:text-teal-600 hover:underline transition">{r.full_name}</Link>
                  <div className="text-xs font-mono text-slate-500">{r.email}</div>
                  {r.school_id && (
                    <SchoolReference id={r.school_id} name={r.school_name} className="text-[11px] font-semibold text-teal-700 hover:underline"/>
                  )}
                </div>
              </div>
            ),
          },
          {
            key: 'type',
            header: 'Account Type',
            exportValue: (r) => `${r.user_type} (${r.designation ?? ''})`,
            render: (r) => (
              <div>
                <Badge tone="indigo">{r.user_type.replace('_', ' ')}</Badge>
                {r.designation && <div className="mt-1 text-xs text-slate-500">{r.designation}</div>}
              </div>
            ),
          },
          {
            key: 'workspaces',
            header: 'Assigned Workspaces',
            exportValue: (r) => (r.workspaces ?? []).map((w) => w.workspace_name).join('; '),
            render: (r) => (
              <div className="flex flex-wrap gap-1 max-w-xs">
                {(r.workspaces ?? []).slice(0, 3).map((w) => (
                  <Badge key={w.workspace_id} tone="sky">{w.workspace_name}</Badge>
                ))}
                {(r.workspaces?.length ?? 0) > 3 && <Badge tone="slate">+{(r.workspaces?.length ?? 0) - 3} more</Badge>}
              </div>
            ),
          },
          {
            key: 'status',
            header: 'Status',
            exportValue: (r) => r.status,
            render: (r) => <Badge tone={r.status === 'active' ? 'emerald' : 'rose'}>{r.status}</Badge>,
          },
          {
            key: 'actions',
            header: 'Actions',
            render: (r) => (
              <RecordActions
                onView={() => void openView(r)}
                onEdit={() => openEdit(r)}
                onManage={() => openManage(r)}
                onDelete={r.id !== currentUser?.userId ? () => setDeleting(r) : undefined}
                canEdit={can('users', 'edit')}
                canManage={can('users', 'manage')}
                canDelete={can('users', 'delete') && r.id !== currentUser?.userId}
                manageLabel="Workspaces"
              />
            ),
          },
        ]}
      />

      <DetailDrawer open={formOpen} title={editing ? `Edit User: ${editing.full_name}` : 'Create User / Employee / Parent'} onClose={() => setFormOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          {currentUser?.userType === 'super_admin' && schools.length > 0 && (
            <div className="rounded-2xl border border-teal-200 bg-teal-50/40 p-4">
              <label className="block text-xs font-bold text-slate-700 mb-1">1. Assign Primary School First</label>
              <SearchableSelect
                value={form.schoolId ?? ''}
                onChange={(e) => {
                  const nextSchool = e.target.value ? Number(e.target.value) : null;
                  const matchWs = workspaces.find((w) => !nextSchool || !w.school_id || w.school_id === nextSchool);
                  const matchRole = roles.find((r) => !nextSchool || !r.school_id || r.school_id === nextSchool);
                  setForm({
                    ...form,
                    schoolId: nextSchool,
                    workspaceId: matchWs?.id ?? form.workspaceId,
                    roleId: matchRole?.id ?? form.roleId,
                  });
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Global Platform Account (All Schools)</option>
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
                ))}
              </SearchableSelect>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
              <input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Email</label>
              <input type="email" required disabled={Boolean(editing)} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">User Type</label>
              <SearchableSelect value={form.userType} onChange={(e) => setForm({ ...form, userType: e.target.value as UserRow['user_type'] })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
                <option value="school_admin">School Admin</option>
                <option value="staff">Staff / Employee</option>
                <option value="teacher">Teacher / Faculty</option>
                <option value="parent">Parent / Guardian</option>
                <option value="student">Student</option>
                <option value="driver">Bus Driver</option>
                {currentUser?.userType === 'super_admin' && <option value="super_admin">Super Admin</option>}
              </SearchableSelect>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Phone</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Department</label>
              <input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Designation</label>
              <input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </div>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
              <Lock className="h-3.5 w-3.5" /> AES-256 Encrypted Sensitive Fields
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input value={form.govId} onChange={(e) => setForm({ ...form, govId: e.target.value })} placeholder="Govt / Aadhaar / PAN / DL" className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" />
              <input value={form.emergencyContact} onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })} placeholder="Emergency Contact Phone" className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">{editing ? 'New Password (optional)' : 'Initial Password'}</label>
            <input type="password" required={!editing} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>

          {!editing && workspaces.length > 0 && roles.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Primary Workspace</label>
                <SearchableSelect value={form.workspaceId} onChange={(e) => setForm({ ...form, workspaceId: Number(e.target.value) })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
                  {workspaces
                    .filter((w) => !form.schoolId || !w.school_id || w.school_id === form.schoolId)
                    .map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </SearchableSelect>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Workspace Role</label>
                <SearchableSelect value={form.roleId} onChange={(e) => setForm({ ...form, roleId: Number(e.target.value) })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
                  {roles
                    .filter((r) => !form.schoolId || !r.school_id || r.school_id === form.schoolId)
                    .map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </SearchableSelect>
              </div>
            </div>
          )}

          <button type="submit" disabled={busy} className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700">
            {busy ? 'Saving...' : 'Save User Account'}
          </button>
        </form>
      </DetailDrawer>

      <DetailDrawer open={Boolean(viewing)} title={viewing?.full_name ?? 'User Profile'} subtitle={viewing?.email ?? ''} onClose={() => setViewing(null)}>
        {viewing && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <IconAction icon={ExternalLink} label="Open Full User Profile Page" to={`/app/users/${viewing.id}`}/>
            </div>
            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
              <div><span className="text-xs text-slate-500 block">Type</span><Badge tone="indigo">{viewing.user_type}</Badge></div>
              <div><span className="text-xs text-slate-500 block">Status</span><Badge tone="emerald">{viewing.status}</Badge></div>
              <div><span className="text-xs text-slate-500 block">Department</span><strong>{viewing.department ?? '—'}</strong></div>
              <div><span className="text-xs text-slate-500 block">Designation</span><strong>{viewing.designation ?? '—'}</strong></div>
              <div><span className="text-xs text-slate-500 block">Govt ID (Decrypted)</span><strong className="font-mono">{viewing.govId ?? '—'}</strong></div>
              <div><span className="text-xs text-slate-500 block">Emergency Contact</span><strong className="font-mono">{viewing.emergencyContact ?? '—'}</strong></div>
            </div>
            <h3 className="text-sm font-bold text-slate-900">Workspace Bindings ({viewing.workspaces?.length ?? 0})</h3>
            <div className="space-y-2">
              {(viewing.workspaces ?? []).map((w) => (
                <div key={w.workspace_id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs">
                  <span className="font-bold">{w.workspace_name}</span>
                  <Badge tone="sky">{w.role_name}</Badge>
                </div>
              ))}
            </div>
          </div>
        )}
      </DetailDrawer>

      <DetailDrawer open={Boolean(managing)} title={`Manage Workspaces: ${managing?.full_name ?? ''}`} subtitle="Select target school first, then assign workspaces & roles" onClose={() => setManaging(null)}>
        <form onSubmit={handleSaveWorkspaces} className="space-y-4">
          {currentUser?.userType === 'super_admin' && schools.length > 0 && (
            <div className="rounded-2xl border border-teal-200 bg-teal-50/40 p-4">
              <label className="block text-xs font-bold text-slate-700 mb-1">1. Target School First</label>
              <SearchableSelect
                value={manageSchoolId ?? ''}
                onChange={(e) => setManageSchoolId(e.target.value ? Number(e.target.value) : null)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Platform / Multi-School</option>
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
                ))}
              </SearchableSelect>
            </div>
          )}
          {wsBindings.map((b, idx) => (
            <div key={idx} className="rounded-xl border border-slate-200 p-3 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <SearchableSelect
                  value={b.workspaceId}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setWsBindings((prev) => prev.map((x, i) => (i === idx ? { ...x, workspaceId: v } : x)));
                  }}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                >
                  {workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </SearchableSelect>
                <SearchableSelect
                  value={b.roleId}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setWsBindings((prev) => prev.map((x, i) => (i === idx ? { ...x, roleId: v } : x)));
                  }}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                >
                  {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </SearchableSelect>
              </div>
              <div className="flex items-center justify-between text-xs">
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={b.isDefault}
                    onChange={() => setWsBindings((prev) => prev.map((x, i) => ({ ...x, isDefault: i === idx })))}
                  />
                  Default Workspace
                </label>
                {wsBindings.length > 1 && (
                  <IconAction icon={Minus} label="Remove" onClick={() => setWsBindings((prev) => prev.filter((_, i) => i !== idx))}/>
                )}
              </div>
            </div>
          ))}
          <IconAction icon={Plus} label="+ Add Another Workspace Binding" tone="primary" onClick={() => setWsBindings((prev) => [...prev, { workspaceId: workspaces[0]?.id ?? 1, roleId: roles[0]?.id ?? 1, isDefault: false }])}/>
          <button type="submit" disabled={busy} className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700">
            {busy ? 'Applying...' : 'Apply Workspace Permissions'}
          </button>
        </form>
      </DetailDrawer>

      <ConfirmDeleteModal open={Boolean(deleting)} itemLabel={deleting?.full_name ?? 'User'} busy={busy} onCancel={() => setDeleting(null)} onConfirm={() => void handleDelete()} />
    </div>
  );
}

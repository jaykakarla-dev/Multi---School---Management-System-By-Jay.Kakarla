import { WorkspaceLink as Link } from '../../lib/workspaceNavigation';
import { IconAction } from '../../components/ui/IconAction';
import { StudentRosterImport } from '../../components/StudentRosterImport';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { localDateInput } from '../../lib/localDateInput';
import React, { useCallback, useEffect, useState } from 'react';

import { Check, ExternalLink, FileText, GraduationCap, Plus, UserCheck, X } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDeleteModal } from '../../components/ui/ConfirmDeleteModal';
import { DataTable } from '../../components/ui/DataTable';
import { DetailDrawer } from '../../components/ui/DetailDrawer';
import { RecordActions } from '../../components/ui/RecordActions';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

interface StudentRow {
  id: number;
  admission_no: string;
  full_name: string;
  class_name: string;
  section: string;
  roll_no: string;
  gender: 'Female' | 'Male' | 'Other';
  parent_name: string;
  parent_email: string;
  parent_phone: string;
  lifecycle_stage: 'admitted' | 'active' | 'promoted' | 'alumni' | 'transferred';
  biometric_uid: string | null;
  address: string | null;
}

interface StudentDetailResponse {
  student: StudentRow & { medicalNotes: string | null };
  invoices: Array<{ id: number; invoice_no: string; title: string; amount_due: number; amount_paid: number; status: string }>;
  marks: Array<{ id: number; exam_title: string; subject_name: string; marks_obtained: number; max_marks: number; grade: string }>;
  certificates: Array<{ id: number; certificate_no: string; cert_type: string; title: string; issue_date: string }>;
}

interface AdmissionRow {
  id: number;
  application_no: string;
  applicant_name: string;
  parent_name: string;
  parent_email: string;
  parent_phone: string;
  target_class: string;
  previous_school: string | null;
  status: 'inquiry' | 'under_review' | 'approved' | 'enrolled' | 'rejected';
  source: string;
}

interface StudentLeaveRow {
  id: number;
  student_id: number;
  student_name: string;
  admission_no: string;
  class_name: string;
  section: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  reason: string;
  letter_body: string;
  status: 'pending' | 'approved' | 'rejected';
  school_remarks: string | null;
}

export function StudentsAdmissionsPage() {
  const { can,user } = useAuth();
  const [tab, setTab] = useState<'students' | 'admissions' | 'leaves'>('students');
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [admissions, setAdmissions] = useState<AdmissionRow[]>([]);
  const [leaves, setLeaves] = useState<StudentLeaveRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [editing, setEditing] = useState<StudentRow | null>(null);
  const [viewing, setViewing] = useState<StudentDetailResponse | null>(null);
  const [managing, setManaging] = useState<StudentRow | null>(null);
  const [deleting, setDeleting] = useState<StudentRow | null>(null);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    admissionNo: '',
    fullName: '',
    className: 'Grade 8',
    section: 'A',
    rollNo: '',
    gender: 'Female' as StudentRow['gender'],
    parentName: '',
    parentEmail: '',
    parentPhone: '',
    lifecycleStage: 'active' as StudentRow['lifecycle_stage'],
    biometricUid: '',
    medicalNotes: '',
    address: '',
  });

  const [manageStage, setManageStage] = useState<StudentRow['lifecycle_stage']>('promoted');
  const [manageClass, setManageClass] = useState('Grade 9');
  const [leaveForm, setLeaveForm] = useState({
    studentId: 0,
    leaveType: 'Sick' as 'Sick' | 'Casual' | 'Family Event' | 'Medical' | 'Travel',
    startDate: localDateInput(),
    endDate: localDateInput(),
    reason: '',
    letterBody: '',
  });

  const loadData = useCallback(async () => {
    try {
      const [sRes, aRes, lRes] = await Promise.all([
        apiRequest<{ students: StudentRow[] }>('/api/v1/students'),
        apiRequest<{ admissions: AdmissionRow[] }>('/api/v1/admissions').catch(() => ({ admissions: [] })),
        apiRequest<{ leaves: StudentLeaveRow[] }>('/api/v1/student-leaves').catch(() => ({ leaves: [] })),
      ]);
      setStudents(sRes.students);
      setAdmissions(aRes.admissions);
      setLeaves(lRes.leaves);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load students');
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      admissionNo: `HIA-${new Date().getFullYear()}-${Math.floor(300 + Math.random() * 699)}`,
      fullName: '',
      className: 'Grade 8',
      section: 'A',
      rollNo: `8A-${Math.floor(10 + Math.random() * 89)}`,
      gender: 'Female',
      parentName: '',
      parentEmail: '',
      parentPhone: '',
      lifecycleStage: 'active',
      biometricUid: '',
      medicalNotes: '',
      address: '',
    });
    setFormOpen(true);
  };

  const openEdit = (s: StudentRow) => {
    setEditing(s);
    setForm({
      admissionNo: s.admission_no,
      fullName: s.full_name,
      className: s.class_name,
      section: s.section,
      rollNo: s.roll_no,
      gender: s.gender,
      parentName: s.parent_name,
      parentEmail: s.parent_email,
      parentPhone: s.parent_phone,
      lifecycleStage: s.lifecycle_stage,
      biometricUid: s.biometric_uid ?? '',
      medicalNotes: '',
      address: s.address ?? '',
    });
    setFormOpen(true);
  };

  const openView = async (s: StudentRow) => {
    const detail = await apiRequest<StudentDetailResponse>(`/api/v1/students/${s.id}`);
    setViewing(detail);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (editing) {
        await apiRequest(`/api/v1/students/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
      } else {
        await apiRequest('/api/v1/students', {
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

  const handleManageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managing) return;
    setBusy(true);
    try {
      await apiRequest(`/api/v1/students/${managing.id}/manage`, {
        method: 'PATCH',
        body: JSON.stringify({ lifecycleStage: manageStage, className: manageClass }),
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
      await apiRequest(`/api/v1/students/${deleting.id}`, { method: 'DELETE' });
      setDeleting(null);
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const handleEnrollAdmission = async (adm: AdmissionRow, nextStatus: AdmissionRow['status']) => {
    await apiRequest(`/api/v1/admissions/${adm.id}/manage`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    setMsg(nextStatus === 'enrolled' ? `Enrolled ${adm.applicant_name} into active student roster.` : `Updated application ${adm.application_no} to ${nextStatus}.`);
    await loadData();
  };

  const handleLeaveDecision = async (lv: StudentLeaveRow, status: 'approved' | 'rejected') => {
    await apiRequest(`/api/v1/student-leaves/${lv.id}/manage`, {
      method: 'PATCH',
      body: JSON.stringify({ status, schoolRemarks: `Marked ${status} by school` }),
    });
    setMsg(`Leave application for ${lv.student_name} ${status}.`);
    await loadData();
  };

  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/v1/student-leaves', {
        method: 'POST',
        body: JSON.stringify({ ...leaveForm, studentId: leaveForm.studentId || students[0]?.id }),
      });
      setLeaveOpen(false);
      setLeaveForm({ ...leaveForm, reason: '', letterBody: '' });
      setMsg('Student leave letter submitted to school office.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit leave request');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Student Lifecycle & Admissions</h1>
          <p className="text-sm text-slate-500">Student profiles, admission applications and leave requests.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            <button type="button" onClick={() => setTab('students')} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${tab === 'students' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>
              Students ({students.length})
            </button>
            <button type="button" onClick={() => setTab('admissions')} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${tab === 'admissions' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>
              Admissions ({admissions.length})
            </button>
            <button type="button" onClick={() => setTab('leaves')} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${tab === 'leaves' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>
              Leave Letters ({leaves.length})
            </button>
          </div>
          <div className="inline-flex items-center gap-2">
          {students.length > 0 && (
            <IconAction icon={FileText} label="Submit Leave Letter"
              onClick={() => {
                setLeaveForm((f) => ({ ...f, studentId: students[0]?.id ?? 0 }));
                setLeaveOpen(true);
              }}/>
          )}
          {can('students', 'create') && (
            <IconAction icon={Plus} label="Enroll Student" tone="primary" onClick={openCreate}/>
          )}
          </div>
        </div>
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
      {msg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{msg}</div>}

      {tab === 'students' ? (
        <DataTable
          headerActions={can('students','import') && can('students','create') ? <StudentRosterImport schoolName={user?.activeWorkspace?.schoolName} onImported={count=>{setMsg('Imported '+count+' students.');void loadData();}}/> : undefined}
          title="Student Roster"
          subtitle="Find students by name, class or admission number."
          rows={students}
          rowKey={(r) => r.id}
          columns={[
            {
              key: 'student',
              header: 'Student',
              exportValue: (r) => `${r.admission_no} - ${r.full_name}`,
              render: (r) => (
                <div className="flex items-center gap-2.5">
                  <div className="rounded-xl bg-indigo-50 p-2 text-indigo-600"><GraduationCap className="h-4 w-4" /></div>
                  <div>
                    <Link to={`/app/students/${r.id}`} className="font-bold text-slate-900 hover:text-teal-700 hover:underline">{r.full_name}</Link>
                    <div className="text-xs font-mono text-slate-500">{r.admission_no} • Roll {r.roll_no}</div>
                  </div>
                </div>
              ),
            },
            { key: 'class', header: 'Class / Section', exportValue: (r) => `${r.class_name} ${r.section}`, render: (r) => <span className="font-semibold text-slate-800">{r.class_name} - {r.section}</span> },
            { key: 'parent', header: 'Parent / Guardian', exportValue: (r) => `${r.parent_name} (${r.parent_phone})`, render: (r) => <div className="text-xs"><div className="font-semibold">{r.parent_name}</div><div className="text-slate-500">{r.parent_email}</div></div> },
            { key: 'stage', header: 'Lifecycle Stage', exportValue: (r) => r.lifecycle_stage, render: (r) => <Badge tone={r.lifecycle_stage === 'active' ? 'emerald' : r.lifecycle_stage === 'alumni' ? 'indigo' : 'sky'}>{r.lifecycle_stage.toUpperCase()}</Badge> },
            {
              key: 'actions',
              header: 'Actions',
              render: (r) => (
                <RecordActions
                  onView={() => void openView(r)}
                  onEdit={() => openEdit(r)}
                  onManage={() => { setManaging(r); setManageStage(r.lifecycle_stage); setManageClass(r.class_name); }}
                  onDelete={() => setDeleting(r)}
                  canEdit={can('students', 'edit')}
                  canManage={can('students', 'manage')}
                  canDelete={can('students', 'delete')}
                  manageLabel="Promote"
                />
              ),
            },
          ]}
        />
      ) : (
        <DataTable
          title="Admissions & Demo Website Inquiries"
          subtitle="Convert approved admission leads directly into enrolled students"
          rows={admissions}
          rowKey={(r) => r.id}
          columns={[
            { key: 'app', header: 'Application', exportValue: (r) => r.application_no, render: (r) => <div className="text-xs"><div className="font-mono font-bold">{r.application_no}</div><Badge tone="sky">{r.source}</Badge></div> },
            { key: 'applicant', header: 'Applicant & Target Class', exportValue: (r) => `${r.applicant_name} (${r.target_class})`, render: (r) => <div><div className="font-bold text-slate-900">{r.applicant_name}</div><div className="text-xs text-slate-500">Applying for {r.target_class}</div></div> },
            { key: 'parent', header: 'Parent Contact', exportValue: (r) => r.parent_name, render: (r) => <div className="text-xs"><div>{r.parent_name}</div><div className="text-slate-500">{r.parent_email} • {r.parent_phone}</div></div> },
            { key: 'status', header: 'Status', exportValue: (r) => r.status, render: (r) => <Badge tone={r.status === 'enrolled' ? 'emerald' : r.status === 'approved' ? 'indigo' : 'amber'}>{r.status}</Badge> },
            {
              key: 'actions',
              header: 'Pipeline Action',
              render: (r) => (
                <div className="inline-flex gap-1.5">
                  {r.status !== 'enrolled' && can('students', 'manage') && (
                    <IconAction icon={UserCheck} label="Enroll Now" onClick={() => void handleEnrollAdmission(r, 'enrolled')}/>
                  )}
                </div>
              ),
            },
          ]}
        />
      )}

      {tab === 'leaves' && (
        <DataTable
          title="Student Leave Letters & Parent Requests"
          subtitle="Review parent leave requests, view full formal leave letters & approve/decline cleanly"
          rows={leaves}
          rowKey={(r) => r.id}
          columns={[
            {
              key: 'student',
              header: 'Student',
              exportValue: (r) => r.student_name,
              render: (r) => (
                <div>
                  <Link to={`/app/students/${r.student_id}`} className="font-bold text-slate-900 hover:text-teal-600 hover:underline transition">
                    {r.student_name}
                  </Link>
                  <div className="text-xs text-slate-500">{r.class_name} ({r.section}) • {r.admission_no}</div>
                </div>
              ),
            },
            {
              key: 'reason',
              header: 'Leave Letter & Dates',
              exportValue: (r) => `${r.leave_type}: ${r.reason}`,
              render: (r) => (
                <div>
                  <Link to={`/app/student-leaves/${r.id}`} className="font-bold text-slate-900 hover:text-teal-600 hover:underline transition">
                    {r.reason}
                  </Link>
                  <div className="text-xs font-mono text-slate-500">
                    {r.leave_type} • {String(r.start_date).slice(0, 10)} → {String(r.end_date).slice(0, 10)}
                  </div>
                </div>
              ),
            },
            { key: 'status', header: 'Status', exportValue: (r) => r.status, render: (r) => <Badge tone={r.status === 'approved' ? 'emerald' : r.status === 'rejected' ? 'rose' : 'amber'}>{r.status.toUpperCase()}</Badge> },
            {
              key: 'actions',
              header: 'Actions',
              render: (r) => (
                <div className="inline-flex flex-wrap items-center gap-1.5">
                  <IconAction icon={ExternalLink} label="View Letter" to={`/app/student-leaves/${r.id}`}/>
                  {r.status === 'pending' && can('students', 'manage') && (
                    <>
                      <IconAction icon={Check} label="Approve" onClick={() => void handleLeaveDecision(r, 'approved')}/>
                      <IconAction icon={X} label="Decline" tone="danger" onClick={() => void handleLeaveDecision(r, 'rejected')}/>
                    </>
                  )}
                </div>
              ),
            },
          ]}
        />
      )}

      <DetailDrawer open={leaveOpen} title="Submit Student Leave Letter" subtitle="Dispatches formal parent leave request to school office" onClose={() => setLeaveOpen(false)}>
        <form onSubmit={handleSubmitLeave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Student</label>
              <SearchableSelect value={leaveForm.studentId} onChange={(e) => setLeaveForm({ ...leaveForm, studentId: Number(e.target.value) })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
                {students.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.class_name})</option>)}
              </SearchableSelect>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Leave Type</label>
              <SearchableSelect value={leaveForm.leaveType} onChange={(e) => setLeaveForm({ ...leaveForm, leaveType: e.target.value as typeof leaveForm.leaveType })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
                <option value="Sick">Sick</option>
                <option value="Medical">Medical</option>
                <option value="Family Event">Family Event</option>
                <option value="Travel">Travel</option>
                <option value="Casual">Casual</option>
              </SearchableSelect>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">From Date</label>
              <input type="date" required value={leaveForm.startDate} onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">To Date</label>
              <input type="date" required value={leaveForm.endDate} onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </div>
          </div>
          <input required value={leaveForm.reason} onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })} placeholder="Leave Subject / Reason" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <textarea rows={4} required value={leaveForm.letterBody} onChange={(e) => setLeaveForm({ ...leaveForm, letterBody: e.target.value })} placeholder="Formal Leave Letter Body..." className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <button type="submit" disabled={busy} className="w-full rounded-xl bg-teal-600 py-2.5 text-sm font-bold text-white hover:bg-purple-700">
            Submit Leave Letter
          </button>
        </form>
      </DetailDrawer>

      {/* Create / Edit Student */}
      <DetailDrawer open={formOpen} title={editing ? `Edit Student: ${editing.full_name}` : 'Enroll New Student'} onClose={() => setFormOpen(false)}>
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <input required disabled={Boolean(editing)} value={form.admissionNo} onChange={(e) => setForm({ ...form, admissionNo: e.target.value })} placeholder="Admission No" className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono" />
            <input required value={form.rollNo} onChange={(e) => setForm({ ...form, rollNo: e.target.value })} placeholder="Roll No" className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>
          <input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} placeholder="Student Full Name" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <div className="grid grid-cols-3 gap-3">
            <input required value={form.className} onChange={(e) => setForm({ ...form, className: e.target.value })} placeholder="Grade 8" className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <input required value={form.section} onChange={(e) => setForm({ ...form, section: e.target.value })} placeholder="Section A" className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <SearchableSelect value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as StudentRow['gender'] })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <option value="Female">Female</option>
              <option value="Male">Male</option>
              <option value="Other">Other</option>
            </SearchableSelect>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input required value={form.parentName} onChange={(e) => setForm({ ...form, parentName: e.target.value })} placeholder="Parent Name" className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <input required value={form.parentPhone} onChange={(e) => setForm({ ...form, parentPhone: e.target.value })} placeholder="Parent Phone" className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>
          <input type="email" required value={form.parentEmail} onChange={(e) => setForm({ ...form, parentEmail: e.target.value })} placeholder="Parent Email" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <input value={form.biometricUid} onChange={(e) => setForm({ ...form, biometricUid: e.target.value })} placeholder="ZKTeco Biometric UID" className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono" />
            <input value={form.medicalNotes} onChange={(e) => setForm({ ...form, medicalNotes: e.target.value })} placeholder="AES-256 Medical Notes" className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>
          <button type="submit" disabled={busy} className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700">
            Save Student Record
          </button>
        </form>
      </DetailDrawer>

      {/* Detailed 360° View */}
      <DetailDrawer open={Boolean(viewing)} title={viewing?.student.full_name ?? 'Student 360° Profile'} subtitle={`Admission ${viewing?.student.admission_no ?? ''} • ${viewing?.student.class_name ?? ''} ${viewing?.student.section ?? ''}`} onClose={() => setViewing(null)}>
        {viewing && (
          <div className="space-y-5">
            <div className="flex justify-end">
              <IconAction icon={ExternalLink} label="Open Full View Page" to={`/app/students/${viewing.student.id}`}/>
            </div>
            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs">
              <div><span className="text-slate-500 block">Lifecycle</span><Badge tone="emerald">{viewing.student.lifecycle_stage}</Badge></div>
              <div><span className="text-slate-500 block">Biometric UID</span><strong className="font-mono">{viewing.student.biometric_uid ?? '—'}</strong></div>
              <div><span className="text-slate-500 block">Parent</span><strong>{viewing.student.parent_name}</strong></div>
              <div><span className="text-slate-500 block">Phone / Email</span><strong>{viewing.student.parent_phone}</strong></div>
              <div className="col-span-2"><span className="text-slate-500 block">Medical Notes (AES-256 Decrypted)</span><strong>{viewing.student.medicalNotes ?? '—'}</strong></div>
            </div>

            <div>
              <h3 className="text-sm font-bold text-slate-900 mb-2">Fee Invoices ({viewing.invoices.length})</h3>
              <div className="space-y-1.5">
                {viewing.invoices.map((i) => (
                  <Link key={i.id} to={`/app/invoices/${i.id}`} className="flex items-center justify-between rounded-xl border border-slate-200 p-2.5 text-xs hover:border-teal-400 hover:bg-slate-50 transition">
                    <span className="font-mono font-bold text-slate-900 hover:text-teal-600 hover:underline">{i.invoice_no}</span>
                    <span>₹{Number(i.amount_paid).toLocaleString()} / ₹{Number(i.amount_due).toLocaleString()}</span>
                    <Badge tone={i.status === 'paid' ? 'emerald' : 'amber'}>{i.status}</Badge>
                  </Link>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-bold text-slate-900 mb-2">Exam Results ({viewing.marks.length})</h3>
              <div className="space-y-1.5">
                {viewing.marks.map((m) => (
                  <Link key={m.id} to="/app/exams" className="flex items-center justify-between rounded-xl border border-slate-200 p-2.5 text-xs hover:border-teal-400 hover:bg-slate-50 transition">
                    <span className="font-semibold text-slate-900 hover:text-teal-600 hover:underline">{m.exam_title}</span>
                    <span>{m.marks_obtained} / {m.max_marks}</span>
                    <Badge tone="indigo">{m.grade}</Badge>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        )}
      </DetailDrawer>

      {/* Promote / Lifecycle Manage */}
      <DetailDrawer open={Boolean(managing)} title={`Promote / Lifecycle: ${managing?.full_name ?? ''}`} onClose={() => setManaging(null)}>
        <form onSubmit={handleManageSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Lifecycle Stage</label>
            <SearchableSelect value={manageStage} onChange={(e) => setManageStage(e.target.value as StudentRow['lifecycle_stage'])} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <option value="admitted">Admitted</option>
              <option value="active">Active</option>
              <option value="promoted">Promoted</option>
              <option value="alumni">Alumni</option>
              <option value="transferred">Transferred</option>
            </SearchableSelect>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Target Class</label>
            <input value={manageClass} onChange={(e) => setManageClass(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>
          <button type="submit" disabled={busy} className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white">Apply Lifecycle Update</button>
        </form>
      </DetailDrawer>

      <ConfirmDeleteModal open={Boolean(deleting)} itemLabel={deleting?.full_name ?? 'Student'} busy={busy} onCancel={() => setDeleting(null)} onConfirm={() => void handleDelete()} />
    </div>
  );
}

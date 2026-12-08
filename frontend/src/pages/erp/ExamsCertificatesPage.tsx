import { IconAction } from '../../components/ui/IconAction';
import { ClipboardCheck } from 'lucide-react';
import { WorkspaceLink as Link } from '../../lib/workspaceNavigation';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { localDateInput } from '../../lib/localDateInput';
import React, { useCallback, useEffect, useState } from 'react';

import { Award, BookOpenCheck, Clock, ExternalLink, Plus, Printer } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDeleteModal } from '../../components/ui/ConfirmDeleteModal';
import { DataTable } from '../../components/ui/DataTable';
import { DetailDrawer } from '../../components/ui/DetailDrawer';
import { PrintPreviewModal } from '../../components/ui/PrintPreviewModal';
import { RecordActions } from '../../components/ui/RecordActions';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

interface ExamRow {
  id: number;
  exam_code: string;
  title: string;
  class_name: string;
  subject_name: string;
  exam_mode: 'offline' | 'online';
  exam_date: string;
  max_marks: number;
  pass_marks: number;
  duration_minutes: number;
  status: string;
}

interface OnlineQuestion {
  id: string;
  question: string;
  options: string[];
  marks: number;
}

interface CertificateRow {
  id: number;
  certificate_no: string;
  student_id: number;
  student_name: string;
  admission_no: string;
  class_name: string;
  cert_type: 'TC' | 'Bonafide' | 'Character' | 'Merit' | 'Custom';
  title: string;
  body_text: string;
  issued_by: string;
  issue_date: string;
}

interface TimetableRow {
  id: number;
  class_name: string;
  section: string;
  day_of_week: string;
  period_time: string;
  subject_name: string;
  teacher_name: string;
  room_no: string;
}

interface StudentOpt {
  class_name: string;
  id: number;
  full_name: string;
  admission_no: string;
}

export function ExamsCertificatesPage() {
  const { can, user } = useAuth();
  const [tab, setTab] = useState<'exams' | 'certificates' | 'timetable'>('exams');
  const [exams, setExams] = useState<ExamRow[]>([]);
  const [certificates, setCertificates] = useState<CertificateRow[]>([]);
  const [timetable, setTimetable] = useState<TimetableRow[]>([]);
  const [students, setStudents] = useState<StudentOpt[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  const [examDrawer, setExamDrawer] = useState(false);
  const [certPrintOpen, setCertPrintOpen] = useState(false);
  const [marksheetPrintOpen, setMarksheetPrintOpen] = useState(false);
  const [certDrawer, setCertDrawer] = useState(false);
  const [viewExam, setViewExam] = useState<{ exam: ExamRow & { questions: OnlineQuestion[] }; marks: Array<{ id: number; student_id?: number; student_name: string; marks_obtained: number; grade: string }> } | null>(null);
  const [viewCert, setViewCert] = useState<CertificateRow | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizStudentId, setQuizStudentId] = useState(0);
  const [deletingExam, setDeletingExam] = useState<ExamRow | null>(null);
  const [busy, setBusy] = useState(false);

  const [examForm, setExamForm] = useState({
    examCode: '',
    title: '',
    className: 'Grade 8',
    subjectName: 'Science',
    examMode: 'offline' as 'offline' | 'online',
    examDate: localDateInput(),
    maxMarks: 100,
    passMarks: 35,
  });

  const [certForm, setCertForm] = useState({
    studentId: 0,
    certType: 'Bonafide' as CertificateRow['cert_type'],
    title: 'Bonafide Student Certificate',
    bodyText: 'This certifies that the student is enrolled in good standing at Horizon International Academy.',
    issuedBy: 'Dr. Meera Deshmukh (Principal)',
    issueDate: localDateInput(),
  });

  const loadData = useCallback(async () => {
    const [eRes, cRes, tRes, sRes] = await Promise.all([
      apiRequest<{ exams: ExamRow[] }>('/api/v1/exams'),
      apiRequest<{ certificates: CertificateRow[] }>('/api/v1/certificates'),
      apiRequest<{ timetable: TimetableRow[] }>('/api/v1/academics/timetable'),
      apiRequest<{ students: StudentOpt[] }>('/api/v1/students').catch(() => ({ students: [] })),
    ]);
    setExams(eRes.exams);
    setCertificates(cRes.certificates);
    setTimetable(tRes.timetable);
    setStudents(sRes.students);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleOpenExam = async (e: ExamRow) => {
    const detail = await apiRequest<{ exam: ExamRow & { questions: OnlineQuestion[] }; marks: Array<{ id: number; student_id?: number; student_name: string; marks_obtained: number; grade: string }> }>(`/api/v1/exams/${e.id}`);
    setQuizAnswers({});
    const eligible = students.filter(student => student.class_name === detail.exam.class_name && !detail.marks.some(mark => mark.student_id === student.id));
    setQuizStudentId(eligible[0]?.id ?? 0);
    setViewExam(detail);
  };

  const handleSubmitOnlineQuiz = async () => {
    if (!viewExam || !quizStudentId) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ marksObtained: number; maxMarks: number; grade: string }>(
        `/api/v1/exams/${viewExam.exam.id}/submit-online`,
        {
          method: 'POST',
          body: JSON.stringify({ studentId: quizStudentId, answers: quizAnswers }),
        }
      );
      setMsg(`Online Exam Auto-Graded: ${res.marksObtained}/${res.maxMarks} (Grade ${res.grade})`);
      await handleOpenExam(viewExam.exam);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/v1/exams', { method: 'POST', body: JSON.stringify(examForm) });
      setExamDrawer(false);
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCert = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/v1/certificates', {
        method: 'POST',
        body: JSON.stringify({ ...certForm, studentId: certForm.studentId || students[0]?.id }),
      });
      setCertDrawer(false);
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteExam = async () => {
    if (!deletingExam) return;
    setBusy(true);
    try {
      await apiRequest(`/api/v1/exams/${deletingExam.id}`, { method: 'DELETE' });
      setDeletingExam(null);
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Exams, Report Cards, Timetable & Certificates</h1>
          <p className="text-sm text-slate-500">Schedule exams, conduct auto-graded online tests, print report cards & issue TC/Bonafide certificates.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            <button type="button" onClick={() => setTab('exams')} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${tab === 'exams' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>Exams ({exams.length})</button>
            <button type="button" onClick={() => setTab('certificates')} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${tab === 'certificates' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>Certificates ({certificates.length})</button>
            <button type="button" onClick={() => setTab('timetable')} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${tab === 'timetable' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>Timetable ({timetable.length})</button>
          </div>
          {can('exams', 'create') && tab === 'exams' && (
            <IconAction icon={Plus} label="Create Exam" tone="primary" onClick={() => { setExamForm({ examCode: `EXM-${Date.now().toString().slice(-4)}`, title: '', className: 'Grade 8', subjectName: 'Science', examMode: 'offline', examDate: localDateInput(), maxMarks: 100, passMarks: 35 }); setExamDrawer(true); }}/>
          )}
          {can('exams', 'create') && tab === 'certificates' && students.length > 0 && (
            <IconAction icon={Award} label="Issue Certificate" onClick={() => { setCertForm({ ...certForm, studentId: students[0]?.id ?? 0 }); setCertDrawer(true); }}/>
          )}
        </div>
      </div>

      {msg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{msg}</div>}

      {tab === 'exams' && (
        <DataTable
          title="Examinations & Online Tests"
          rows={exams}
          rowKey={(r) => r.id}
          columns={[
            { key: 'exam', header: 'Exam', exportValue: (r) => r.title, render: (r) => <div className="flex items-center gap-2"><BookOpenCheck className="h-4 w-4 text-indigo-600" /><div><Link to={`/app/exams/${r.id}`} className="font-bold text-slate-900 hover:text-teal-600 hover:underline transition">{r.title}</Link><div className="text-xs font-mono text-slate-500">{r.exam_code} • {r.class_name} • {r.subject_name}</div></div></div> },
            { key: 'mode', header: 'Mode', exportValue: (r) => r.exam_mode, render: (r) => <Badge tone={r.exam_mode === 'online' ? 'emerald' : 'sky'}>{r.exam_mode.toUpperCase()}</Badge> },
            { key: 'marks', header: 'Marks / Date', exportValue: (r) => `${r.max_marks} (${r.exam_date})`, render: (r) => <div className="text-xs"><strong>{r.max_marks} marks</strong> • {String(r.exam_date).slice(0, 10)}</div> },
            { key: 'status', header: 'Status', exportValue: (r) => r.status, render: (r) => <Badge tone="indigo">{r.status}</Badge> },
            {
              key: 'actions',
              header: 'Actions',
              render: (r) => (
                <RecordActions
                  onView={() => void handleOpenExam(r)}
                  onDelete={() => setDeletingExam(r)}
                  canDelete={can('exams', 'delete')}
                />
              ),
            },
          ]}
        />
      )}

      {tab === 'certificates' && (
        <DataTable
          title="Issued Certificates (TC, Bonafide, Merit, Character)"
          rows={certificates}
          rowKey={(r) => r.id}
          columns={[
            { key: 'no', header: 'Certificate No', exportValue: (r) => r.certificate_no, render: (r) => <span className="font-mono text-xs font-bold">{r.certificate_no}</span> },
            { key: 'type', header: 'Type', exportValue: (r) => r.cert_type, render: (r) => <Badge tone="indigo">{r.cert_type}</Badge> },
            { key: 'stu', header: 'Student', exportValue: (r) => r.student_name, render: (r) => <div><div className="font-bold">{r.student_name}</div><div className="text-xs text-slate-500">{r.admission_no} • {r.class_name}</div></div> },
            { key: 'title', header: 'Title', exportValue: (r) => r.title, render: (r) => <span className="text-xs font-semibold">{r.title}</span> },
            { key: 'actions', header: 'Actions', render: (r) => <RecordActions onView={() => setViewCert(r)} /> },
          ]}
        />
      )}

      {tab === 'timetable' && (
        <DataTable
          title="Weekly Class Timetable"
          rows={timetable}
          rowKey={(r) => r.id}
          columns={[
            { key: 'day', header: 'Day & Slot', exportValue: (r) => `${r.day_of_week} ${r.period_time}`, render: (r) => <div className="flex items-center gap-1.5 text-xs"><Clock className="h-3.5 w-3.5 text-indigo-600" /><strong>{r.day_of_week}</strong> • {r.period_time}</div> },
            { key: 'cls', header: 'Class', exportValue: (r) => `${r.class_name} ${r.section}`, render: (r) => <Badge tone="sky">{r.class_name} - {r.section}</Badge> },
            { key: 'sub', header: 'Subject', exportValue: (r) => r.subject_name, render: (r) => <span className="font-bold text-slate-900">{r.subject_name}</span> },
            { key: 'teacher', header: 'Faculty & Room', exportValue: (r) => `${r.teacher_name} (${r.room_no})`, render: (r) => <span className="text-xs">{r.teacher_name} • <code className="font-mono">{r.room_no}</code></span> },
          ]}
        />
      )}

      {/* Exam Detail / Interactive Online Test Drawer */}
      <DetailDrawer open={Boolean(viewExam)} title={viewExam?.exam.title ?? 'Exam Detail'} subtitle={`${viewExam?.exam.subject_name ?? ''} • Max ${viewExam?.exam.max_marks ?? 0} marks`} onClose={() => setViewExam(null)}>
        {viewExam && (
          <div className="space-y-6">
            {viewExam.exam.exam_mode === 'online' && viewExam.exam.status === 'live' && !!quizStudentId && (['parent','student'].includes(user?.userType ?? '') || can('exams','manage')) && viewExam.exam.questions.length > 0 && (
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-indigo-900">Interactive Online Exam Portal</h3>
                  <SearchableSelect aria-label="Student taking this exam" value={quizStudentId} onChange={(e) => setQuizStudentId(Number(e.target.value))} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs">
                    {students.filter(s => s.class_name === viewExam.exam.class_name && !viewExam.marks.some(mark => mark.student_id === s.id)).map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
                  </SearchableSelect>
                </div>
                {viewExam.exam.questions.map((q, idx) => (
                  <div key={q.id} className="rounded-xl bg-white p-3 border border-slate-200 space-y-2 text-xs">
                    <div className="font-bold text-slate-900">{idx + 1}. {q.question} ({q.marks} pts)</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {q.options.map((opt, oi) => (
                        <label key={oi} className={`flex items-center gap-2 rounded-lg border p-2 cursor-pointer ${quizAnswers[q.id] === oi ? 'border-indigo-600 bg-indigo-50 font-semibold' : 'border-slate-200'}`}>
                          <input type="radio" name={q.id} checked={quizAnswers[q.id] === oi} onChange={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: oi }))} />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
                <IconAction icon={ClipboardCheck} label="Submit & Auto-Grade Online Exam"
                  disabled={busy || viewExam.exam.questions.some(q => quizAnswers[q.id] === undefined)}
                  onClick={() => void handleSubmitOnlineQuiz()}/>
              </div>
            )}

            <div>
                <div className="flex items-center justify-between mb-2 gap-2">
                <h3 className="text-sm font-bold text-slate-900">Published Results & Grades ({viewExam.marks.length})</h3>
                <div className="flex items-center gap-2">
                  <IconAction icon={ExternalLink} label="Full Marksheet Page" to={`/app/exams/${viewExam.exam.id}`}/>
                  <IconAction icon={Printer} label="Print Preview Sheet" onClick={() => setMarksheetPrintOpen(true)}/>
                </div>
              </div>
              <div className="space-y-1.5">
                {viewExam.marks.map((m) => (
                  <div key={m.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs">
                    {m.student_id ? (
                      <Link to={`/app/students/${m.student_id}`} className="font-bold text-slate-900 hover:text-teal-600 hover:underline transition">{m.student_name}</Link>
                    ) : (
                      <span className="font-bold">{m.student_name}</span>
                    )}
                    <span>{m.marks_obtained} / {viewExam.exam.max_marks}</span>
                    <Badge tone="emerald">Grade {m.grade}</Badge>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </DetailDrawer>

      <PrintPreviewModal
        open={marksheetPrintOpen}
        title={`${viewExam?.exam.title ?? 'Exam'} — Official Marks Register`}
        subtitle={`${viewExam?.exam.class_name ?? ''} • ${viewExam?.exam.subject_name ?? ''} • Max ${viewExam?.exam.max_marks ?? 0}`}
        onClose={() => setMarksheetPrintOpen(false)}
      >
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b-2 border-slate-300 uppercase">
              <th className="py-1.5">Student Name</th>
              <th className="py-1.5 text-right">Marks Obtained</th>
              <th className="py-1.5 text-right">Grade</th>
            </tr>
          </thead>
          <tbody>
            {(viewExam?.marks ?? []).map((m) => (
              <tr key={m.id} className="border-b border-slate-200">
                <td className="py-1.5 font-bold">{m.student_name}</td>
                <td className="py-1.5 text-right font-mono">{m.marks_obtained} / {viewExam?.exam.max_marks}</td>
                <td className="py-1.5 text-right font-bold">{m.grade}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </PrintPreviewModal>

      {/* Certificate Printable View */}
      <DetailDrawer open={Boolean(viewCert)} title={viewCert?.title ?? 'Certificate'} subtitle={viewCert?.certificate_no ?? ''} onClose={() => setViewCert(null)}>
        {viewCert && (
          <div className="space-y-4">
            <div className="rounded-2xl border-4 border-double border-indigo-900 bg-gradient-to-br from-slate-50 to-indigo-50/40 p-8 text-center space-y-4">
              <div className="text-xs font-bold uppercase tracking-widest text-indigo-700">Horizon International Academy</div>
              <h2 className="text-2xl font-extrabold text-slate-900">{viewCert.title}</h2>
              <div className="text-xs font-mono text-slate-500">Certificate No: {viewCert.certificate_no} • Type: {viewCert.cert_type}</div>
              <p className="text-sm text-slate-700 leading-relaxed py-4">{viewCert.body_text}</p>
              <div className="flex items-center justify-between pt-6 border-t border-slate-300 text-xs text-slate-600">
                <span>Date: {String(viewCert.issue_date).slice(0, 10)}</span>
                <span className="font-bold text-slate-900">{viewCert.issued_by}</span>
              </div>
            </div>
            <IconAction icon={Printer} label="Open Official Print Preview" onClick={() => setCertPrintOpen(true)}/>
            <PrintPreviewModal
              open={certPrintOpen}
              title={viewCert.title}
              subtitle={`Certificate ${viewCert.certificate_no} • ${viewCert.cert_type}`}
              onClose={() => setCertPrintOpen(false)}
            >
              <div className="space-y-4 text-center py-6">
                <p className="text-base leading-relaxed text-slate-800">{viewCert.body_text}</p>
                <div className="text-xs font-mono text-slate-500 pt-4">
                  Issued: {String(viewCert.issue_date).slice(0, 10)} • Signatory: {viewCert.issued_by}
                </div>
              </div>
            </PrintPreviewModal>
          </div>
        )}
      </DetailDrawer>

      <PrintPreviewModal
        open={marksheetPrintOpen}
        title={`${viewExam?.exam.title ?? 'Exam'} — Official Marks Register`}
        subtitle={`${viewExam?.exam.class_name ?? ''} • ${viewExam?.exam.subject_name ?? ''} • Max ${viewExam?.exam.max_marks ?? 0}`}
        onClose={() => setMarksheetPrintOpen(false)}
      >
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b-2 border-slate-300 uppercase">
              <th className="py-1.5">Student Name</th>
              <th className="py-1.5 text-right">Marks Obtained</th>
              <th className="py-1.5 text-right">Grade</th>
            </tr>
          </thead>
          <tbody>
            {(viewExam?.marks ?? []).map((m) => (
              <tr key={m.id} className="border-b border-slate-200">
                <td className="py-1.5 font-bold">{m.student_name}</td>
                <td className="py-1.5 text-right font-mono">{m.marks_obtained} / {viewExam?.exam.max_marks}</td>
                <td className="py-1.5 text-right font-bold">{m.grade}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </PrintPreviewModal>

      {/* Create Exam Drawer */}
      <DetailDrawer open={examDrawer} title="Schedule Exam" onClose={() => setExamDrawer(false)}>
        <form onSubmit={handleCreateExam} className="space-y-3">
          <input required value={examForm.examCode} onChange={(e) => setExamForm({ ...examForm, examCode: e.target.value })} placeholder="Exam Code" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono" />
          <input required value={examForm.title} onChange={(e) => setExamForm({ ...examForm, title: e.target.value })} placeholder="Exam Title" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <input required value={examForm.className} onChange={(e) => setExamForm({ ...examForm, className: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <input required value={examForm.subjectName} onChange={(e) => setExamForm({ ...examForm, subjectName: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <SearchableSelect value={examForm.examMode} onChange={(e) => setExamForm({ ...examForm, examMode: e.target.value as 'offline' | 'online' })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <option value="offline">Offline</option>
              <option value="online">Online</option>
            </SearchableSelect>
            <input type="date" value={examForm.examDate} onChange={(e) => setExamForm({ ...examForm, examDate: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>
          <button type="submit" disabled={busy} className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white">Save Exam</button>
        </form>
      </DetailDrawer>

      {/* Issue Certificate Drawer */}
      <DetailDrawer open={certDrawer} title="Issue Certificate" onClose={() => setCertDrawer(false)}>
        <form onSubmit={handleCreateCert} className="space-y-3">
          <SearchableSelect value={certForm.studentId} onChange={(e) => setCertForm({ ...certForm, studentId: Number(e.target.value) })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
            {students.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.admission_no})</option>)}
          </SearchableSelect>
          <SearchableSelect value={certForm.certType} onChange={(e) => setCertForm({ ...certForm, certType: e.target.value as CertificateRow['cert_type'] })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
            <option value="Bonafide">Bonafide Certificate</option>
            <option value="TC">Transfer Certificate (TC)</option>
            <option value="Character">Character Certificate</option>
            <option value="Merit">Merit Award</option>
            <option value="Custom">Custom Certificate</option>
          </SearchableSelect>
          <input required value={certForm.title} onChange={(e) => setCertForm({ ...certForm, title: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <textarea rows={4} required value={certForm.bodyText} onChange={(e) => setCertForm({ ...certForm, bodyText: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <button type="submit" disabled={busy} className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white">Issue & Sign Certificate</button>
        </form>
      </DetailDrawer>

      <ConfirmDeleteModal open={Boolean(deletingExam)} itemLabel={deletingExam?.title ?? 'Exam'} busy={busy} onCancel={() => setDeletingExam(null)} onConfirm={() => void handleDeleteExam()} />
    </div>
  );
}

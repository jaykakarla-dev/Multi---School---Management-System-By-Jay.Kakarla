import { IconAction } from '../../components/ui/IconAction';
import { WorkspaceLink as Link } from '../../lib/workspaceNavigation';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ArrowLeft, Award, CreditCard, Download, FileText, GraduationCap, Printer } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { PrintPreviewModal } from '../../components/ui/PrintPreviewModal';
import { DownloadPreviewModal } from '../../components/ui/DownloadPreviewModal';
import { apiRequest } from '../../lib/api';

interface StudentDetailResponse {
  student: {
    id: number;
    admission_no: string;
    full_name: string;
    class_name: string;
    section: string;
    roll_no: string;
    gender: string;
    parent_name: string;
    parent_email: string;
    parent_phone: string;
    lifecycle_stage: string;
    biometric_uid: string | null;
    address: string | null;
    medicalNotes: string | null;
  };
  invoices: Array<{ id: number; invoice_no: string; title: string; amount_due: number; amount_paid: number; status: string }>;
  marks: Array<{ id: number; exam_id?: number; exam_title: string; subject_name: string; marks_obtained: number; max_marks: number; grade: string }>;
  certificates: Array<{ id: number; certificate_no: string; cert_type: string; title: string; issue_date: string }>;
}

export function StudentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<StudentDetailResponse | null>(null);
  const [error, setError] = useState('');
  const [printOpen, setPrintOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);

  useEffect(() => {
    if (!id) return;
    apiRequest<StudentDetailResponse>(`/api/v1/students/${id}`)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'Unable to load student'));
  }, [id]);

  if (error) {
    return (
      <div className="space-y-4">
        <IconAction icon={ArrowLeft} label="Back to Students" to="/app/students"/>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">{error}</div>
      </div>
    );
  }

  if (!data) {
    return <div className="p-8 text-sm text-slate-500">Loading Student 360° dossier...</div>;
  }

  const { student, invoices, marks, certificates } = data;
  const exportRows = [
    {
      AdmissionNo: student.admission_no,
      FullName: student.full_name,
      ClassSection: `${student.class_name} - ${student.section}`,
      RollNo: student.roll_no,
      Lifecycle: student.lifecycle_stage,
      Parent: student.parent_name,
      Email: student.parent_email,
      Phone: student.parent_phone,
      BiometricUID: student.biometric_uid ?? '',
      InvoicesCount: invoices.length,
      ExamsCount: marks.length,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <IconAction icon={ArrowLeft} label="Back to Student Directory" to="/app/students"/>
        <div className="flex items-center gap-2">
          <IconAction icon={Printer} label="Print Preview Dossier"
            action="print"
            onClick={() => setPrintOpen(true)}/>
          <IconAction icon={Download} label="Download Preview"
            action="export"
            onClick={() => setDownloadOpen(true)}/>
        </div>
      </div>

      {/* Header Card */}
      <div className="rounded-3xl border border-slate-200 bg-white p-4 md:p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="grid h-16 w-16 place-items-center rounded-2xl bg-teal-50 text-teal-700">
              <GraduationCap className="h-8 w-8" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold text-teal-700">{student.admission_no}</span>
                <Badge tone="emerald">{student.lifecycle_stage}</Badge>
              </div>
              <h1 className="mt-1 text-2xl sm:text-3xl font-black text-slate-900">{student.full_name}</h1>
              <p className="text-xs text-slate-500">
                {student.class_name} ({student.section}) • Roll #{student.roll_no || '—'} • Gender: {student.gender}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs space-y-1">
            <div>Parent: <strong>{student.parent_name}</strong></div>
            <div>Contact: <strong className="font-mono">{student.parent_phone}</strong> • {student.parent_email}</div>
            <div>Biometric UID: <strong className="font-mono">{student.biometric_uid ?? 'Unassigned'}</strong></div>
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50/50 p-4 text-xs text-slate-800">
          <strong>Encrypted Medical & Emergency Notes (AES-256 Decrypted):</strong>{' '}
          <span>{student.medicalNotes || 'No medical alerts recorded.'}</span>
          {student.address && <div className="mt-1 text-slate-600"><strong>Address:</strong> {student.address}</div>}
        </div>
      </div>

      {/* 3 Sub-Panels: Fee Invoices, Exam Results, Certificates */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2 text-sm font-black text-slate-900 mb-4">
            <CreditCard className="h-4 w-4 text-teal-700" /> Fee Invoices ({invoices.length})
          </div>
          <div className="space-y-2.5">
            {invoices.length === 0 ? (
              <div className="text-xs text-slate-400">No invoices billed yet.</div>
            ) : (
              invoices.map((inv) => (
                <Link
                  key={inv.id}
                  to={`/app/invoices/${inv.id}`}
                  className="block rounded-2xl border border-slate-200 p-3 hover:border-teal-400 hover:bg-teal-50/30 transition"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-bold text-slate-900">{inv.invoice_no}</span>
                    <Badge tone={inv.status === 'paid' ? 'emerald' : 'amber'}>{inv.status}</Badge>
                  </div>
                  <div className="mt-1 text-xs text-slate-600">{inv.title}</div>
                  <div className="mt-1 text-xs font-mono font-bold text-slate-900">
                    Paid ₹{Number(inv.amount_paid).toLocaleString()} / ₹{Number(inv.amount_due).toLocaleString()}
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2 text-sm font-black text-slate-900 mb-4">
            <FileText className="h-4 w-4 text-indigo-600" /> Academic Exam Marks ({marks.length})
          </div>
          <div className="space-y-2.5">
            {marks.length === 0 ? (
              <div className="text-xs text-slate-400">No exam marks recorded yet.</div>
            ) : (
              marks.map((m) => (
                <div key={m.id} className="rounded-2xl border border-slate-200 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <Link to={m.exam_id ? `/app/exams/${m.exam_id}` : '/app/exams'} className="font-bold text-slate-900 hover:text-teal-600 hover:underline transition">{m.exam_title}</Link>
                    <Badge tone="indigo">Grade {m.grade}</Badge>
                  </div>
                  <div className="mt-1 text-slate-500">{m.subject_name}</div>
                  <div className="mt-1 font-mono font-bold text-slate-800">{m.marks_obtained} / {m.max_marks}</div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2 text-sm font-black text-slate-900 mb-4">
            <Award className="h-4 w-4 text-amber-600" /> Certificates Issued ({certificates.length})
          </div>
          <div className="space-y-2.5">
            {certificates.length === 0 ? (
              <div className="text-xs text-slate-400">No certificates issued yet.</div>
            ) : (
              certificates.map((c) => (
                <div key={c.id} className="rounded-2xl border border-slate-200 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-slate-900">{c.certificate_no}</span>
                    <Badge tone="sky">{c.cert_type}</Badge>
                  </div>
                  <div className="mt-1 font-semibold text-slate-800">{c.title}</div>
                  <div className="mt-1 text-slate-500">Issued: {String(c.issue_date).slice(0, 10)}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <PrintPreviewModal
        open={printOpen}
        title={`Student 360° Record — ${student.full_name}`}
        subtitle={`${student.admission_no} • ${student.class_name} ${student.section}`}
        onClose={() => setPrintOpen(false)}
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div><strong>Student:</strong> {student.full_name}</div>
            <div><strong>Admission No:</strong> {student.admission_no}</div>
            <div><strong>Class:</strong> {student.class_name} ({student.section})</div>
            <div><strong>Lifecycle Stage:</strong> {student.lifecycle_stage}</div>
            <div><strong>Parent:</strong> {student.parent_name}</div>
            <div><strong>Phone:</strong> {student.parent_phone}</div>
          </div>
          {marks.length > 0 && (
            <div>
              <h3 className="font-bold mb-1">Academic Transcript Summary</h3>
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b border-slate-300 text-left">
                    <th className="py-1">Exam</th>
                    <th className="py-1">Subject</th>
                    <th className="py-1 text-right">Score</th>
                    <th className="py-1 text-right">Grade</th>
                  </tr>
                </thead>
                <tbody>
                  {marks.map((m) => (
                    <tr key={m.id} className="border-b border-slate-200">
                      <td className="py-1">{m.exam_title}</td>
                      <td className="py-1">{m.subject_name}</td>
                      <td className="py-1 text-right font-mono">{m.marks_obtained}/{m.max_marks}</td>
                      <td className="py-1 text-right font-bold">{m.grade}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </PrintPreviewModal>

      <DownloadPreviewModal
        open={downloadOpen}
        baseFilename={`student-${student.admission_no.toLowerCase()}`}
        columns={['AdmissionNo', 'FullName', 'ClassSection', 'RollNo', 'Lifecycle', 'Parent', 'Email', 'Phone', 'BiometricUID', 'InvoicesCount', 'ExamsCount']}
        rows={exportRows}
        onClose={() => setDownloadOpen(false)}
      />
    </div>
  );
}

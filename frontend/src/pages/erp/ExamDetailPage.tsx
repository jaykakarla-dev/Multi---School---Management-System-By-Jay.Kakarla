import { IconAction } from '../../components/ui/IconAction';
import { WorkspaceLink as Link } from '../../lib/workspaceNavigation';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ArrowLeft, BookOpenCheck, Download, Printer } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { PrintPreviewModal } from '../../components/ui/PrintPreviewModal';
import { DownloadPreviewModal } from '../../components/ui/DownloadPreviewModal';
import { apiRequest } from '../../lib/api';

interface ExamDetailResponse {
  exam: {
    id: number;
    exam_code: string;
    title: string;
    class_name: string;
    subject_name: string;
    exam_mode: string;
    exam_date: string;
    max_marks: number;
    pass_marks: number;
    duration_minutes: number;
    status: string;
  };
  marks: Array<{
    id: number;
    student_id: number;
    student_name: string;
    admission_no: string;
    roll_no: string;
    marks_obtained: number;
    grade: string;
  }>;
}

export function ExamDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<ExamDetailResponse | null>(null);
  const [error, setError] = useState('');
  const [printOpen, setPrintOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);

  useEffect(() => {
    if (!id) return;
    apiRequest<ExamDetailResponse>(`/api/v1/exams/${id}`)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'Unable to load exam record'));
  }, [id]);

  if (error) {
    return (
      <div className="space-y-4">
        <IconAction icon={ArrowLeft} label="Back to Exams" to="/app/exams"/>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">{error}</div>
      </div>
    );
  }

  if (!data) {
    return <div className="p-8 text-sm text-slate-500">Loading Exam Marksheet Register...</div>;
  }

  const { exam, marks } = data;
  const exportRows = marks.map((m) => ({
    ExamCode: exam.exam_code,
    AdmissionNo: m.admission_no,
    StudentName: m.student_name,
    MarksObtained: m.marks_obtained,
    MaxMarks: exam.max_marks,
    Grade: m.grade,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <IconAction icon={ArrowLeft} label="Back to Exams & Certificates" to="/app/exams"/>
        <div className="flex items-center gap-2">
          <IconAction icon={Printer} label="Print Preview Marksheet"
            action="print"
            onClick={() => setPrintOpen(true)}/>
          <IconAction icon={Download} label="Download Preview"
            action="export"
            onClick={() => setDownloadOpen(true)}/>
        </div>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-4 md:p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-6 mb-6">
          <div className="flex items-center gap-4">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-indigo-50 text-indigo-700">
              <BookOpenCheck className="h-7 w-7" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-teal-700">{exam.exam_code}</span>
                <Badge tone="indigo">{exam.exam_mode.toUpperCase()}</Badge>
                <Badge tone="emerald">{exam.status.toUpperCase()}</Badge>
              </div>
              <h1 className="mt-1 text-2xl font-black text-slate-900">{exam.title}</h1>
              <p className="text-xs text-slate-500">
                {exam.class_name} • {exam.subject_name} • Date {String(exam.exam_date).slice(0, 10)}
              </p>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-mono">
            Max: <strong>{exam.max_marks}</strong> • Pass: <strong>{exam.pass_marks}</strong> • {exam.duration_minutes} min
          </div>
        </div>

        <h2 className="text-sm font-black text-slate-900 mb-3">Student Score Register ({marks.length})</h2>
        <div className="overflow-x-auto rounded-2xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 font-bold uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Admission No</th>
                <th className="px-4 py-3">Student Name</th>
                <th className="px-4 py-3 text-right">Marks Obtained</th>
                <th className="px-4 py-3 text-right">Grade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {marks.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50 transition">
                  <td className="px-4 py-3 font-mono text-slate-500">{m.admission_no}</td>
                  <td className="px-4 py-3">
                    <Link
                      to={`/app/students/${m.student_id}`}
                      className="font-bold text-slate-900 hover:text-teal-700 hover:underline transition"
                    >
                      {m.student_name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                    {m.marks_obtained} / {exam.max_marks}
                  </td>
                  <td className="px-4 py-3 text-right"><Badge tone="emerald">Grade {m.grade}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <PrintPreviewModal
        open={printOpen}
        title={`${exam.title} — Official Marksheet`}
        subtitle={`${exam.class_name} • ${exam.subject_name} • Code ${exam.exam_code}`}
        onClose={() => setPrintOpen(false)}
      >
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b-2 border-slate-300 uppercase">
              <th className="py-1.5">Adm No</th>
              <th className="py-1.5">Student Name</th>
              <th className="py-1.5 text-right">Score</th>
              <th className="py-1.5 text-right">Grade</th>
            </tr>
          </thead>
          <tbody>
            {marks.map((m) => (
              <tr key={m.id} className="border-b border-slate-200">
                <td className="py-1.5 font-mono">{m.admission_no}</td>
                <td className="py-1.5 font-bold">{m.student_name}</td>
                <td className="py-1.5 text-right font-mono">{m.marks_obtained} / {exam.max_marks}</td>
                <td className="py-1.5 text-right font-bold">{m.grade}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </PrintPreviewModal>

      <DownloadPreviewModal
        open={downloadOpen}
        baseFilename={`exam-${exam.exam_code.toLowerCase()}`}
        columns={['ExamCode', 'AdmissionNo', 'StudentName', 'MarksObtained', 'MaxMarks', 'Grade']}
        rows={exportRows}
        onClose={() => setDownloadOpen(false)}
      />
    </div>
  );
}

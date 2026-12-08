import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, CheckCircle2, Clock, Download, Printer, Sparkles, Users } from 'lucide-react';
import { CLASS_PROGRAMS } from './schoolData';
import { PrintPreviewModal } from '../../components/ui/PrintPreviewModal';
import { DownloadPreviewModal } from '../../components/ui/DownloadPreviewModal';

export function SchoolClassDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [printOpen, setPrintOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);

  const cls = CLASS_PROGRAMS.find((c) => c.slug === slug) ?? CLASS_PROGRAMS[0];

  const routineRows = cls.dailyRoutine.map((r) => ({
    Program: cls.name,
    TimeSlot: r.time,
    Activity: r.activity,
    LeadTeacher: cls.teacher,
  }));

  return (
    <div className="py-10">
      <div className="mx-auto school-site-width px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <Link
            to="/demo-school/classes"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to All Classes
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPrintOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5 text-teal-700" /> Print Syllabus
            </button>
            <button
              type="button"
              onClick={() => setDownloadOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-600"
            >
              <Download className="h-3.5 w-3.5" /> Download Routine
            </button>
          </div>
        </div>

        {/* Hero Detail Banner */}
        <div className="grid lg:grid-cols-12 gap-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
          <div className="lg:col-span-5 overflow-hidden rounded-2xl">
            <img src={cls.image} alt={cls.name} className="h-72 lg:h-full w-full object-cover" />
          </div>
          <div className="lg:col-span-7 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full border px-3 py-1 text-xs font-extrabold ${cls.badgeColor}`}>{cls.ageGroup}</span>
                <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800">{cls.category}</span>
              </div>
              <h1 className="mt-3 text-3xl sm:text-4xl font-black text-slate-900">{cls.name}</h1>
              <p className="mt-3 text-slate-600 leading-relaxed">{cls.summary}</p>

              <div className="mt-6 grid sm:grid-cols-3 gap-3">
                <div className="rounded-2xl bg-[#FFFBEB] border border-amber-200 p-4">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                    <Calendar className="h-3.5 w-3.5" /> Schedule
                  </div>
                  <div className="mt-1 text-xs font-semibold text-slate-800">{cls.schedule}</div>
                </div>
                <div className="rounded-2xl bg-teal-50 border border-teal-200 p-4">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-teal-800">
                    <Users className="h-3.5 w-3.5" /> Class Ratio
                  </div>
                  <div className="mt-1 text-xs font-semibold text-slate-800">{cls.batchSize}</div>
                </div>
                <div className="rounded-2xl bg-sky-50 border border-sky-200 p-4">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-sky-800">
                    <Sparkles className="h-3.5 w-3.5" /> Tuition Fee
                  </div>
                  <div className="mt-1 text-sm font-black text-slate-900">₹{cls.quarterlyFee.toLocaleString('en-IN')} / qtr</div>
                </div>
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
              <div className="text-xs text-slate-600">
                Lead Class Educator: <strong className="text-slate-900">{cls.teacher}</strong>
              </div>
              <Link
                to={`/demo-school/admissions?class=${encodeURIComponent(cls.name)}`}
                className="rounded-full bg-amber-400 px-6 py-2.5 text-xs font-extrabold text-slate-900 hover:bg-amber-300 transition shadow-sm"
              >
                Enroll in {cls.name}
              </Link>
            </div>
          </div>
        </div>

        {/* Curriculum & Daily Routine */}
        <div className="mt-8 grid md:grid-cols-2 gap-8">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-black text-slate-900">Core Curriculum Pillars</h2>
            <ul className="mt-4 space-y-3">
              {cls.curriculum.map((item) => (
                <li key={item} className="flex items-start gap-3 rounded-2xl bg-slate-50 p-3.5 text-sm font-medium text-slate-800">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-black text-slate-900">Sample Daily Timetable</h2>
            <div className="mt-4 space-y-3">
              {cls.dailyRoutine.map((slot) => (
                <div key={slot.time} className="flex items-center gap-4 rounded-2xl border border-slate-100 bg-amber-50/40 p-3.5">
                  <div className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-extrabold text-teal-800 shadow-xs shrink-0">
                    <Clock className="h-3.5 w-3.5" /> {slot.time}
                  </div>
                  <div className="text-sm font-semibold text-slate-800">{slot.activity}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <PrintPreviewModal
        open={printOpen}
        title={`${cls.name} — Syllabus & Routine`}
        subtitle={`${cls.ageGroup} • Lead Educator: ${cls.teacher}`}
        onClose={() => setPrintOpen(false)}
      >
        <div className="space-y-4 text-xs">
          <p className="text-slate-700">{cls.summary}</p>
          <div className="grid grid-cols-2 gap-4 rounded-lg bg-slate-50 p-3 border border-slate-200">
            <div><strong>Schedule:</strong> {cls.schedule}</div>
            <div><strong>Batch Size:</strong> {cls.batchSize}</div>
            <div><strong>Quarterly Fee:</strong> ₹{cls.quarterlyFee.toLocaleString('en-IN')}</div>
            <div><strong>Category:</strong> {cls.category}</div>
          </div>
          <div>
            <h3 className="font-bold text-slate-900 mb-2">Curriculum Highlights</h3>
            <ul className="list-disc pl-5 space-y-1">
              {cls.curriculum.map((c) => <li key={c}>{c}</li>)}
            </ul>
          </div>
          <div>
            <h3 className="font-bold text-slate-900 mb-2">Daily Routine</h3>
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-slate-300 text-left">
                  <th className="py-1.5">Time</th>
                  <th className="py-1.5">Session Activity</th>
                </tr>
              </thead>
              <tbody>
                {cls.dailyRoutine.map((r) => (
                  <tr key={r.time} className="border-b border-slate-200">
                    <td className="py-1.5 font-mono font-bold">{r.time}</td>
                    <td className="py-1.5">{r.activity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </PrintPreviewModal>

      <DownloadPreviewModal
        open={downloadOpen}
        baseFilename={`syllabus-${cls.slug}`}
        columns={['Program', 'TimeSlot', 'Activity', 'LeadTeacher']}
        rows={routineRows}
        onClose={() => setDownloadOpen(false)}
      />
    </div>
  );
}

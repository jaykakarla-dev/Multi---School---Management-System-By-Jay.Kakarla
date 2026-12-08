import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, BookOpen, Calendar, Download, Printer, Users } from 'lucide-react';
import { CLASS_PROGRAMS } from './schoolData';
import { PrintPreviewModal } from '../../components/ui/PrintPreviewModal';
import { DownloadPreviewModal } from '../../components/ui/DownloadPreviewModal';

const CATEGORIES = ['All', 'Kindergarten', 'Primary', 'STEM & Senior'] as const;

export function SchoolClassesPage() {
  const [filter, setFilter] = useState<(typeof CATEGORIES)[number]>('All');
  const [printOpen, setPrintOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const reduced = useReducedMotion();

  const items = filter === 'All' ? CLASS_PROGRAMS : CLASS_PROGRAMS.filter((c) => c.category === filter);

  const exportRows = items.map((c) => ({
    Program: c.name,
    Category: c.category,
    AgeGroup: c.ageGroup,
    Schedule: c.schedule,
    BatchSize: c.batchSize,
    LeadTeacher: c.teacher,
    QuarterlyFeeINR: c.quarterlyFee,
  }));

  return (
    <div className="py-12">
      <section className="mx-auto school-site-width px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-8">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-800">
              <BookOpen className="h-3.5 w-3.5" /> Programs & Classrooms
            </span>
            <h1 className="mt-3 text-4xl font-black text-slate-900">Our Classes & Learning Tracks</h1>
            <p className="mt-2 max-w-2xl text-slate-600">
              Explore age-tailored programs from Play Group to Grade 12 STEM. Open any program to view its detailed daily timetable, curriculum, or preview printable schedules.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPrintOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 shadow-xs transition"
            >
              <Printer className="h-3.5 w-3.5 text-teal-700" /> Print Preview
            </button>
            <button
              type="button"
              onClick={() => setDownloadOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-600 shadow-xs transition"
            >
              <Download className="h-3.5 w-3.5" /> Download Preview
            </button>
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="mt-8 flex flex-wrap items-center gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={`rounded-full px-4 py-2 text-xs font-extrabold transition ${
                filter === cat
                  ? 'bg-[#0D6E7D] text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-600 hover:border-teal-300 hover:text-teal-700'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Class Cards Grid */}
        <div className="mt-8 grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((cls, i) => (
            <motion.article
              key={cls.slug}
              initial={reduced ? undefined : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: i * 0.04 }}
              className="group overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all flex flex-col"
            >
              <div className="relative h-52 overflow-hidden">
                <img
                  src={cls.image}
                  alt={cls.name}
                  className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <span className={`absolute top-4 left-4 rounded-full border px-3 py-1 text-xs font-extrabold ${cls.badgeColor}`}>
                  {cls.ageGroup}
                </span>
                <span className="absolute bottom-4 right-4 rounded-full bg-white/95 px-3 py-1 text-xs font-extrabold text-slate-900 shadow">
                  ₹{cls.quarterlyFee.toLocaleString('en-IN')} / qtr
                </span>
              </div>

              <div className="p-6 flex-1 flex flex-col">
                <div className="text-[11px] font-bold uppercase tracking-wider text-teal-700">{cls.category}</div>
                <h2 className="mt-1 text-xl font-black text-slate-900">{cls.name}</h2>
                <p className="mt-2 text-sm text-slate-600 line-clamp-2 flex-1">{cls.summary}</p>

                <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-4 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-3.5 w-3.5 text-teal-600" />
                    <span>{cls.schedule}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="h-3.5 w-3.5 text-amber-500" />
                    <span>{cls.batchSize} • Lead: {cls.teacher}</span>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between gap-3">
                  <Link
                    to={`/demo-school/classes/${cls.slug}`}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-slate-900 hover:bg-amber-300 transition"
                  >
                    <span>View Full Curriculum</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link
                    to={`/demo-school/admissions?class=${encodeURIComponent(cls.name)}`}
                    className="rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                  >
                    Apply
                  </Link>
                </div>
              </div>
            </motion.article>
          ))}
        </div>
      </section>

      <PrintPreviewModal
        open={printOpen}
        title="Academic Programs & Fee Directory"
        subtitle={`Horizon International Academy • ${items.length} Programs`}
        onClose={() => setPrintOpen(false)}
      >
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b-2 border-slate-300 text-slate-700 uppercase">
              <th className="py-2 pr-3">Program</th>
              <th className="py-2 pr-3">Age</th>
              <th className="py-2 pr-3">Schedule</th>
              <th className="py-2 pr-3">Lead Educator</th>
              <th className="py-2 text-right">Quarterly Fee</th>
            </tr>
          </thead>
          <tbody>
            {items.map((c) => (
              <tr key={c.slug} className="border-b border-slate-200">
                <td className="py-2.5 pr-3 font-bold text-slate-900">{c.name}</td>
                <td className="py-2.5 pr-3">{c.ageGroup}</td>
                <td className="py-2.5 pr-3">{c.schedule}</td>
                <td className="py-2.5 pr-3">{c.teacher}</td>
                <td className="py-2.5 text-right font-mono font-bold">₹{c.quarterlyFee.toLocaleString('en-IN')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </PrintPreviewModal>

      <DownloadPreviewModal
        open={downloadOpen}
        baseFilename="horizon-academy-classes"
        columns={['Program', 'Category', 'AgeGroup', 'Schedule', 'BatchSize', 'LeadTeacher', 'QuarterlyFeeINR']}
        rows={exportRows}
        onClose={() => setDownloadOpen(false)}
      />
    </div>
  );
}

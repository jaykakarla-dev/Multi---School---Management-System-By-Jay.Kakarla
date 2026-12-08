import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Award, GraduationCap, Mail } from 'lucide-react';
import { FacultyPortrait } from './FacultyPortrait';
import { TEACHERS_LIST } from './schoolData';

const departments = ['All', 'Kindergarten', 'STEM', 'Arts & Sports'] as const;
export function SchoolTeachersPage() {
  const { teacherId } = useParams();
  const [department, setDepartment] = useState<string>('All');
  const selected = TEACHERS_LIST.find(t => t.id === teacherId);
  if (teacherId) return <section className="mx-auto max-w-5xl px-5 py-9 sm:py-14">
    <Link to="/demo-school/teachers" className="mb-6 inline-flex items-center gap-2 text-sm font-bold text-teal-800"><ArrowLeft size={16} /> Our faculty</Link>
    {selected ? <article className="faculty-profile grid items-center gap-7 rounded-3xl border border-slate-200 bg-white p-5 sm:grid-cols-[minmax(180px,32%)_1fr] sm:p-8">
      <FacultyPortrait teacher={selected} />
      <div><p className="text-sm font-bold text-teal-800">{selected.department}</p><h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">{selected.name}</h1>
        <p className="mt-1 font-semibold">{selected.role}</p><p className="my-5 text-slate-600">{selected.bio}</p>
        <dl className="space-y-3 text-sm">
          <div><dt className="font-bold">Qualifications</dt><dd>{selected.qualification}</dd></div>
          <div><dt className="font-bold">Experience</dt><dd>{selected.experience}</dd></div>
          <div><dt className="font-bold">Parent consultation hours</dt><dd>{selected.officeHours}</dd></div>
        </dl>
        <Link to={'/demo-school/contact?teacher=' + encodeURIComponent(selected.name)} className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-teal-800 px-5 text-sm font-bold text-white"><Mail size={16} />Request a consultation</Link>
      </div></article> : <h1 className="text-2xl font-bold">Faculty profile unavailable</h1>}
  </section>;
  return <section className="mx-auto school-site-width px-5 py-10 sm:py-14">
    <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">Meet our educators</h1>
    <div className="my-6 flex flex-wrap gap-2" aria-label="Filter faculty by department">{departments.map(d =>
      <button key={d} aria-pressed={department === d} onClick={() => setDepartment(d)} className="min-h-11 rounded-full border border-slate-200 bg-white px-4 text-sm font-bold aria-pressed:bg-teal-800 aria-pressed:text-white">{d}</button>)}</div>
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{TEACHERS_LIST.filter(t => department === 'All' || t.department === department).map(t =>
      <Link key={t.id} to={'/demo-school/teachers/' + t.id} className="depth-card group rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
        <FacultyPortrait teacher={t} /><div className="px-1 pt-4"><p className="flex items-center gap-2 text-xs font-bold text-teal-800"><GraduationCap size={16} />{t.department}</p>
          <h2 className="mt-2 text-xl font-extrabold">{t.name}</h2><p className="mt-1 min-h-10 text-sm text-slate-600">{t.role}</p>
          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-sm"><span className="inline-flex items-center gap-2"><Award size={16} />{t.experience}</span><ArrowRight size={18} className="text-teal-800" /></div>
        </div></Link>)}</div>
  </section>;
}

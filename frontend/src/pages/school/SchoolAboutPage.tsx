import { Link } from 'react-router-dom';
import { Award, Building2, CheckCircle2, HeartHandshake, ShieldCheck, Sparkles } from 'lucide-react';

export function SchoolAboutPage() {
  return (
    <div className="bg-[#FFFDF7]">
      {/* Page Header Banner */}
      <section className="bg-[#0D6E7D] text-white py-12 px-4 sm:px-6">
        <div className="mx-auto school-site-width">
          <h1 className="mt-2 text-3xl sm:text-4xl font-extrabold">About Horizon International Academy</h1>
          <p className="mt-2 max-w-2xl text-sm text-teal-100">
            Nurturing joyful learners from Play Group through Grade 12 with Montessori warmth, STEM curiosity, outdoor play, and modern ERP safety.
          </p>
        </div>
      </section>

      <section className="py-14 px-4 sm:px-6 mx-auto school-site-width grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
        <div className="space-y-4">
          <span className="text-xs font-extrabold uppercase tracking-wider text-amber-600">Our Philosophy</span>
          <h2 className="text-3xl font-extrabold text-slate-900">A Safe, Inspiring Second Home for Every Child</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Founded to bridge joyful early-childhood discovery with future-ready STEM education, our campus brings sunlit classrooms, soft-turf adventure playgrounds, robotics labs, and real-time parent transparency together under one roof.
          </p>
          <ul className="space-y-2.5 text-sm text-slate-700 pt-2">
            {[
              'ZKTeco ProFace Biometric Campus Entry & Instant Parent Check-In Alerts',
              'Live GPS-Tracked School Buses with Speed & Stop ETA Monitoring',
              'Cushioned EPDM Kids Playground, FIFA Turf Field & Splash Pool',
              'Qualified Early-Childhood Specialists & STEM Olympiad Mentors',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-3xl border-4 border-white shadow-xl overflow-hidden">
          <img src="/images/campus-building.jpg" alt="Modern eco-friendly school campus" className="w-full h-96 object-cover" />
        </div>
      </section>

      <section className="py-14 px-4 sm:px-6 bg-white border-y border-amber-100">
        <div className="mx-auto school-site-width grid grid-cols-1 md:grid-cols-4 gap-5">
          {[
            { to:'/demo-school/gallery', title: 'Safe Environment', desc: 'Biometric gates, CCTV zones, and nurse care on duty.', icon: ShieldCheck, bg: 'bg-emerald-50 text-emerald-700' },
            { to:'/demo-school/teachers', title: 'Qualified Teachers', desc: 'AMI Montessori & M.Ed/M.Tech specialized faculty.', icon: Award, bg: 'bg-amber-50 text-amber-700' },
            { to:'/demo-school/gallery', title: 'Smart Buildings', desc: 'Interactive 4K classrooms, AI lab & scholars library.', icon: Building2, bg: 'bg-sky-50 text-sky-700' },
            { to:'/demo-school/contact', title: 'Happy Community', desc: 'Direct parent chat, transparent fees & joyful events.', icon: HeartHandshake, bg: 'bg-rose-50 text-rose-700' },
          ].map((c) => {
            const Icon = c.icon;
            return (
              <Link to={c.to} key={c.title} className="atlas-feature-link rounded-3xl border border-slate-200 p-6 space-y-2">
                <div className={`inline-flex rounded-2xl p-3 ${c.bg}`}><Icon className="h-6 w-6" /></div>
                <h3 className="text-base font-extrabold text-slate-900">{c.title}</h3>
                <p className="text-xs text-slate-600">{c.desc}</p>
              </Link>
            );
          })}
        </div>
        <div className="mt-10 text-center">
          <Link to="/demo-school/admissions" className="inline-flex items-center gap-2 rounded-full bg-[#0D6E7D] px-6 py-3 text-sm font-extrabold text-white hover:bg-teal-700">
            <Sparkles className="h-4 w-4 text-amber-300" /> Schedule a Guided Campus Tour
          </Link>
        </div>
      </section>
    </div>
  );
}

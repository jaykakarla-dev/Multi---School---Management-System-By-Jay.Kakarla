import { ThemeSwitch } from '../../context/AppearanceContext';
import { LoginPage } from '../LoginPage';
import { BreadcrumbTrail,pageLabel } from '../../components/ui/BreadcrumbTrail';
import { PrintSchoolContext, WorkspaceLayerContext } from '../../components/ui/WorkspaceLayer';
import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useMatch } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Clock,
  GraduationCap,
  LayoutDashboard,
  Mail,
  MapPin,
  Menu,
  Phone,
  ShieldCheck,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';

export interface PublicSchoolInfo {
  id: number;
  code: string;
  name: string;
  slug: string;
  email: string;
  phone: string;
  address: string | null;
}

const MENU_LINKS = [
  { to: '/demo-school', label: 'Home', end: true },
  { to: '/demo-school/about', label: 'About Us' },
  { to: '/demo-school/classes', label: 'Classes' },
  { to: '/demo-school/teachers', label: 'Teachers' },
  { to: '/demo-school/gallery', label: 'Gallery' },
  { to: '/demo-school/fees', label: 'Fees' },
  { to: '/demo-school/news', label: 'News' },
  { to: '/demo-school/downloads', label: 'Apps' },
  { to: '/demo-school/contact', label: 'Contact Us' },
];

export function SchoolSiteLayout() {
  const [school, setSchool] = useState<PublicSchoolInfo | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const schoolLogin = useMatch('/demo-school/login');
  const reduced = useReducedMotion();
  const header = useRef<HTMLElement>(null);
  const [host,setHost] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!host || !header.current) return;
    const place = () => { if (header.current) host.style.top = Math.max(0,header.current.getBoundingClientRect().bottom) + 'px'; };
    const observer = new ResizeObserver(place);
    observer.observe(header.current); place();
    window.addEventListener('scroll',place,{passive:true});
    return () => {observer.disconnect(); window.removeEventListener('scroll',place);};
  },[host]);

  useEffect(() => {
    apiRequest<{ schools: PublicSchoolInfo[] }>('/api/v1/public/school-showcase')
      .then((res) => {
        setSchool(res.schools.find(s=>s.code === 'HORIZON') ?? null);
      })
      .catch(() => null);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFDF7] text-slate-900">
      {/* Top Teal Info Bar matching Kiden Header */}
      <div className="bg-[#0D6E7D] text-white text-xs py-2 px-4 sm:px-6 no-print">
        <div className="mx-auto school-site-width flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-amber-300" />
              <span>{school?.address ?? 'Plot 14, Knowledge Park Phase II, Pune'}</span>
            </span>
            <span className="hidden sm:inline-flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 text-amber-300" />
              <span>{school?.phone ?? '+91-98200-11223'}</span>
            </span>
            <span className="hidden md:inline-flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 text-amber-300" />
              <span>{school?.email ?? 'admissions@horizonacademy.edu'}</span>
            </span>
            <span className="hidden xl:inline-flex items-center gap-1.5 text-teal-100">
              <Clock className="h-3.5 w-3.5 text-amber-300" />
              <span>Mon–Sat: 8:00 AM – 3:30 PM</span>
            </span>
          </div>
          <div className="flex items-center gap-3 font-semibold">
            <Link to="/" className="text-teal-100 hover:text-white underline-offset-2 hover:underline">
              ERP Product Site
            </Link>
            <Link to="/demo-school/login" className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-0.5 text-white hover:bg-white/25 transition">
              <LayoutDashboard className="h-3 w-3" />
              <span>School sign-in</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Main White Navigation Bar */}
      <header ref={header} className="sticky top-0 z-40 border-b border-amber-100 bg-white/95 backdrop-blur-md shadow-2xs no-print">
        <div className="mx-auto school-site-width flex items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link to="/demo-school" className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0D6E7D] to-teal-500 text-white shadow-sm">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <div className="text-base font-extrabold tracking-tight text-[#0D6E7D]">
                {school?.name ?? 'Horizon Kids & Academy'}
              </div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-600">
                Kindergarten • Primary • STEM High
              </div>
            </div>
          </Link>

          <nav aria-label="School navigation" className="hidden xl:flex items-center gap-1">
            {MENU_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `rounded-full px-3.5 py-2 text-xs font-bold transition ${
                    isActive
                      ? 'bg-[#0D6E7D] text-white shadow-xs'
                      : 'text-slate-700 hover:bg-amber-50 hover:text-[#0D6E7D]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <ThemeSwitch/>
            <Link
              to="/demo-school/admissions"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-xs hover:bg-amber-300 transition"
            >
              <span>Book a Visit</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle school menu" aria-expanded={mobileOpen} aria-controls="school-mobile-menu"
              className="xl:hidden size-11 grid place-items-center rounded-xl border border-slate-200 p-2 text-slate-700"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Animated Mobile Drawer */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={reduced ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={reduced ? undefined : { opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              id="school-mobile-menu" data-lenis-prevent className="xl:hidden max-h-[calc(100dvh-5rem)] overflow-y-auto border-t border-slate-100 bg-white px-4 py-3 space-y-1"
            >
              {MENU_LINKS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `block rounded-xl px-3 py-2 text-sm font-bold ${
                      isActive ? 'bg-[#0D6E7D] text-white' : 'text-slate-700 hover:bg-amber-50'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              <Link
                to="/demo-school/admissions"
                onClick={() => setMobileOpen(false)}
                className="mt-2 block rounded-xl bg-amber-400 px-4 py-2.5 text-center text-sm font-extrabold text-slate-950"
              >
                Book a Visit & Apply
              </Link>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <main className="flex-1">
        {location.pathname !== '/demo-school' && <div className="mx-auto school-site-width px-5 pt-3"><BreadcrumbTrail items={[{label:school?.name || 'School',to:'/demo-school'},...location.pathname.split('/').filter(Boolean).slice(1).map((slug,i,all)=>({label:pageLabel(slug),to:'/demo-school/'+all.slice(0,i+1).join('/')}))]}/></div>}
        <motion.div
          key={location.pathname}
          initial={reduced ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        >
          <PrintSchoolContext.Provider value={school?.name ?? null}><WorkspaceLayerContext.Provider value={host}><Suspense fallback={<p role="status" className="mx-auto school-site-width p-6">Loading school page…</p>}>{schoolLogin ? school ? <LoginPage showBreadcrumb={false} school={{id:school.id,name:school.name,home:'/demo-school',email:school.email}}/> : <p role="status">School sign-in is loading. <Link to="/login">Open platform sign-in</Link></p> : <Outlet />}</Suspense></WorkspaceLayerContext.Provider></PrintSchoolContext.Provider>
        </motion.div>
      </main>

      <div ref={setHost} className="erp-overlay-host pointer-events-none fixed inset-x-0 bottom-0 z-30" />
      {/* Rich Multi-Column Footer */}
      <footer className="bg-[#0B4F5C] text-white pt-14 pb-8 px-4 sm:px-6 no-print">
        <div className="mx-auto school-site-width grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 pb-10 border-b border-teal-700/60">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400 text-slate-950 font-extrabold">
                <GraduationCap className="h-5 w-5" />
              </div>
              <div className="text-base font-extrabold">{school?.name ?? 'Horizon Kids & Academy'}</div>
            </div>
            <p className="text-xs text-teal-100 leading-relaxed">
              A warm, safe, joyful place to learn and grow — from Play Group & Nursery to STEM High School, powered by Multi-School ERP.
            </p>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-900/60 px-3 py-1 text-[11px] font-semibold text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" /> ZKTeco Gates & Live Bus GPS Protected
            </div>
          </div>

          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-amber-300 mb-3">School Pages</h3>
            <ul className="space-y-2 text-xs text-teal-100">
              <li><Link to="/demo-school/about" className="hover:text-white">About Our School</Link></li>
              <li><Link to="/demo-school/classes" className="hover:text-white">Classes & Programs</Link></li>
              <li><Link to="/demo-school/teachers" className="hover:text-white">Our Teachers</Link></li>
              <li><Link to="/demo-school/gallery" className="hover:text-white">Playground & Gallery</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-amber-300 mb-3">Parents & Admissions</h3>
            <ul className="space-y-2 text-xs text-teal-100">
              <li><Link to="/demo-school/fees" className="hover:text-white">Fee Structure & Calculator</Link></li>
              <li><Link to="/demo-school/admissions" className="hover:text-white">Apply for Admission</Link></li>
              <li><Link to="/demo-school/news" className="hover:text-white">Latest News & Circulars</Link></li>
              <li><Link to="/demo-school/contact" className="hover:text-white">Contact Us</Link></li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-amber-300">School panel</h3>
            <p className="text-xs text-teal-100">Parents, Faculty, Drivers & Administrators can sign in to manage attendance, UPI fees, exams, and GPS buses.</p>
            <Link to="/demo-school/login" className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300">
              <span>Open school panel</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
        <div className="mx-auto school-site-width pt-6 flex flex-wrap items-center justify-between gap-2 text-xs text-teal-200">
          <span>© 2026 {school?.name ?? 'Horizon International Academy'}. All rights reserved.</span>
          <span>Powered by Multi-School ERP V3.7.0</span>
        </div>
      </footer>
    </div>
  );
}

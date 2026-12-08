import { useAuth } from '../context/AuthContext';
import { workspaceName, workspaceEntrance } from '../lib/workspaceEntrance';
import { AppDownloads } from '../components/AppDownloads';
import { PlatformHeader } from '../components/PlatformHeader';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, useScroll } from 'framer-motion';
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Briefcase,
  Bus,
  CreditCard,
  ExternalLink,
  FileCheck2,
  Fingerprint,
  Globe,
  GraduationCap,
  Hotel,
  Layers,
  Lock,
  MessageSquareHeart,
  Monitor,
  Navigation,
  Package,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

const WHY_SCHOOLS_LOVE_IT = [
  { title: 'Multi-Tenant SaaS', desc: 'Unlimited Schools & Workspaces on one unified DB', icon: Layers },
  { title: 'Student Lifecycle', desc: 'Admission to Alumni 360° Student View pages', icon: GraduationCap },
  { title: 'Online Fee Collection', desc: 'Invoices, UPI/Cards, Print & Download Previews', icon: CreditCard },
  { title: 'Biometric Attendance', desc: 'ZKTeco ADMS + Windows .EXE real-time punch sync', icon: Fingerprint },
  { title: 'AI Assistant', desc: 'Smart natural-language insights over ERP records', icon: Sparkles },
  { title: 'Live GPS Tracking', desc: 'Real-time bus driver location, speed & ETA', icon: Navigation },
  { title: 'Exams & Report Cards', desc: 'Marks entry, grades, report card Print Preview', icon: FileCheck2 },
  { title: 'Communication Hub', desc: 'SMS, Email SMTP, Push & Public Inquiries', icon: MessageSquareHeart },
  { title: 'Inventory & Assets', desc: 'Stock, Assets, Maintenance & Barcode tracking', icon: Package },
  { title: 'HR & Payroll', desc: 'Staff Workspaces, Leaves & Salary Payslips', icon: Briefcase },
  { title: 'Library Management', desc: 'Books, ISBN Catalog, Issuing & Returns', icon: BookOpen },
  { title: 'Transport Fleet', desc: 'Routes, Vehicles, Stops & GPS logs', icon: Bus },
  { title: 'Hostel Management', desc: 'Buildings, Rooms, Bed Allotments & Fees', icon: Hotel },
  { title: 'LMS & Online Classes', desc: 'Courses, Study Materials, Assignments & Tests', icon: Monitor },
  { title: 'Certificates & Reports', desc: 'Import, Export, Download & Print Previews', icon: Award },
  { title: 'Multi-Language Ready', desc: 'Clean UTF-8 schema & localized templates', icon: Globe },
  { title: 'Enterprise Security', desc: 'AES-256-GCM secrets + scrypt + RBAC Workspaces', icon: Lock },
];

const POWERFUL_HIGHLIGHTS = [
  { title: 'AI Assistant', sub: 'Ask anything, get smart campus answers', icon: Sparkles, accent: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { title: 'Live GPS Tracking', sub: 'Real-time driver telemetry & bus ETAs', icon: Navigation, accent: 'bg-amber-50 text-amber-800 border-amber-200' },
  { title: 'Online Fee Collection', sub: 'UPI, Cards, Wallets & Auto Receipts', icon: CreditCard, accent: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  { title: 'Biometric Attendance', sub: 'ZKTeco multi-device ADMS + .EXE agent', icon: Fingerprint, accent: 'bg-sky-50 text-sky-800 border-sky-200' },
  { title: 'Exams & Results', sub: 'Grading, timetables & printable marksheets', icon: FileCheck2, accent: 'bg-rose-50 text-rose-700 border-rose-200' },
  { title: 'Parent Communication', sub: 'Encrypted SMTP, notices & contact desk', icon: MessageSquareHeart, accent: 'bg-teal-50 text-teal-800 border-teal-200' },
  { title: 'Inventory & Assets', sub: 'Stock levels, assets & barcode ledger', icon: Package, accent: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { title: 'Reports & Analytics', sub: 'Import, Export, Download & Print Preview', icon: BarChart3, accent: 'bg-amber-50 text-amber-800 border-amber-200' },
];

const SCHOOL_ROUTES = [
  { label: 'School Home', path: '/demo-school', desc: 'Kiden Hero, Programs & Highlights' },
  { label: 'About Us', path: '/demo-school/about', desc: 'Safe Campus, Mission & Facilities' },
  { label: 'Classes & Syllabus', path: '/demo-school/classes', desc: '6 Programs + Class Detail Views' },
  { label: 'Our Teachers', path: '/demo-school/teachers', desc: 'Certified Educators & Drawers' },
  { label: 'Campus Gallery', path: '/demo-school/gallery', desc: 'Playgrounds, Building & Classrooms' },
  { label: 'Tuition & Fees', path: '/demo-school/fees', desc: 'Calculator + Print/Download Previews' },
  { label: 'Apply Online', path: '/demo-school/admissions', desc: 'Live MariaDB Admission Pipeline' },
  { label: 'Contact Campus', path: '/demo-school/contact', desc: 'Live Inquiry Ticket + SMTP Dispatch' },
];

export function LandingShowcasePage() {
  const {user} = useAuth();
  const entrance = user ? workspaceEntrance(user) : '/login';
  const entranceLabel = user ? workspaceName(user) : 'Sign in';
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const [activeTab, setActiveTab] = useState<'features' | 'highlights' | 'routes'>('features');

  return (
    <div className="min-h-screen bg-[#FFFDF8] text-slate-900 selection:bg-amber-300 selection:text-slate-900">
      <motion.div
        style={{ scaleX: scrollYProgress, transformOrigin: '0%' }}
        className="fixed top-0 left-0 right-0 z-50 h-1 bg-gradient-to-r from-[#0D6E7D] via-amber-400 to-teal-500"
      />

      <PlatformHeader />

      {/* Hero Section */}
      <section className="atlas-public-hero relative overflow-hidden bg-gradient-to-b from-[#FFFDF8] via-white to-[#F4F9FA] py-14 sm:py-20">
        <div className="mx-auto school-site-width px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-10 items-center">
          <motion.div
            initial={reduceMotion ? undefined : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="min-w-0 lg:col-span-6"
          >
            <span className="inline-flex items-center gap-2 rounded-full bg-teal-50 border border-teal-200 px-3.5 py-1.5 text-xs font-extrabold text-teal-800">
              <ShieldCheck className="h-4 w-4 text-teal-700" /> School management platform
            </span>
            <h1 className="mt-5 text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight text-slate-900 leading-[1.08]">
              Complete <span className="text-[#0D6E7D]">Multi-School ERP</span> & Campus Platform
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed">
              Manage admissions, attendance, fees and transport across your schools. Give staff and families a shared place to follow student progress.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to={entrance}
                className="inline-flex items-center gap-2 rounded-full bg-[#0D6E7D] px-7 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-teal-900/15 hover:bg-teal-700 transition"
              >
                <span>{entranceLabel}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/demo-school"
                className="inline-flex items-center gap-2 rounded-full bg-amber-400 px-7 py-3.5 text-sm font-extrabold text-slate-900 shadow hover:bg-amber-300 transition"
              >
                <span>Visit demo school</span>
                <ExternalLink className="h-4 w-4" />
              </Link>
              <Link
                to="/websites"
                className="inline-flex items-center gap-2 rounded-full px-3 py-3.5 text-sm font-bold text-teal-800 underline-offset-4 hover:underline"
              >
                <span>School directory</span>
                <Globe className="h-4 w-4" />
              </Link>
            </div>

            <div className="mt-8 grid grid-cols-3 gap-4 border-t border-slate-200 pt-6">
              <div>
                <div className="text-2xl font-black text-slate-900">6 Apps</div>
                <div className="text-xs font-semibold text-slate-500">Web + 3 APKs + .EXE + AI</div>
              </div>
              <div>
                <div className="text-2xl font-black text-[#0D6E7D]">AES-256</div>
                <div className="text-xs font-semibold text-slate-500">RBAC + Workspace Scoped</div>
              </div>
              <div>
                <div className="text-2xl font-black text-amber-600">8+ Pages</div>
                <div className="text-xs font-semibold text-slate-500">Multi-Page School Site</div>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={reduceMotion ? undefined : { opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45, delay: 0.08 }}
            className="min-w-0 lg:col-span-6 grid grid-cols-2 gap-4"
          >
            <div className="col-span-2 overflow-hidden rounded-3xl border-4 border-white shadow-xl bg-white">
              <img src="/images/campus-building.jpg" alt="Multi-School Campus Building" className="h-60 w-full object-cover" />
              <div className="p-4 flex items-center justify-between bg-white">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-teal-700">External School Portal</div>
                  <div className="text-sm font-black text-slate-900">Horizon International Academy Website</div>
                </div>
                <Link to="/demo-school" className="rounded-full bg-teal-50 px-3.5 py-1.5 text-xs font-extrabold text-teal-800 hover:bg-teal-100">
                  Open →
                </Link>
              </div>
            </div>
            <div className="overflow-hidden rounded-3xl border-4 border-white shadow-lg bg-white">
              <img src="/images/hero-kids.jpg" alt="Kindergarten Classroom" className="h-40 w-full object-cover" />
            </div>
            <div className="overflow-hidden rounded-3xl border-4 border-white shadow-lg bg-white">
              <img src="/images/playground-kids.jpg" alt="Campus Playground" className="h-40 w-full object-cover" />
            </div>
          </motion.div>
        </div>
      </section>

      <section id="apps" className="border-y border-slate-200 bg-white"><AppDownloads compact/></section>

      {/* Interactive Explore Tabs */}
      <section id="explore" className="py-16 bg-[#F8FAFB]">
        <div className="mx-auto school-site-width px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
            <div>
              <h2 className="text-3xl font-black text-slate-900">Architecture & Feature Explorer</h2>
              <p className="mt-1 text-sm text-slate-600">Switch views to inspect every ERP module, highlight card, or live demo school page.</p>
            </div>
            <div className="inline-flex max-w-full flex-wrap rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs">
              {(
                [
                  { id: 'features', label: '17 Core Pillars' },
                  { id: 'highlights', label: 'Powerful Highlights' },
                  { id: 'routes', label: 'Demo School Pages' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                    activeTab === tab.id ? 'bg-[#0D6E7D] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {activeTab === 'features' && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {WHY_SCHOOLS_LOVE_IT.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="rounded-2xl border border-slate-200 bg-white p-5 hover:border-teal-300 hover:shadow-md transition">
                    <div className="grid h-10 w-10 place-items-center rounded-xl bg-teal-50 text-teal-700">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-3 text-sm font-black text-slate-900">{item.title}</h3>
                    <p className="mt-1 text-xs text-slate-600">{item.desc}</p>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'highlights' && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {POWERFUL_HIGHLIGHTS.map((h) => {
                const Icon = h.icon;
                return (
                  <div key={h.title} className={`rounded-3xl border p-6 shadow-xs ${h.accent}`}>
                    <Icon className="h-7 w-7 mb-3" />
                    <h3 className="text-base font-black">{h.title}</h3>
                    <p className="mt-1 text-xs opacity-90">{h.sub}</p>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'routes' && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {SCHOOL_ROUTES.map((r) => (
                <Link
                  key={r.path}
                  to={r.path}
                  className="group rounded-2xl border border-slate-200 bg-white p-5 hover:border-amber-400 hover:shadow-md transition flex flex-col justify-between"
                >
                  <div>
                    <div className="text-xs font-mono text-teal-700">{r.path}</div>
                    <h3 className="mt-1.5 text-base font-black text-slate-900 group-hover:text-[#0D6E7D]">{r.label}</h3>
                    <p className="mt-1 text-xs text-slate-600">{r.desc}</p>
                  </div>
                  <div className="mt-4 inline-flex items-center gap-1 text-xs font-extrabold text-amber-700">
                    <span>Open Page</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#084C57] text-white py-10">
        <div className="mx-auto school-site-width px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-4 text-xs text-teal-100">
          <div>
            <strong className="text-white">Multi-School ERP V3.7.0</strong> • TypeScript + Fastify + React + Java Android + Python AI + .NET 10 .EXE + XAMPP MariaDB
          </div>
          <div className="flex flex-wrap gap-5 font-bold">
            <Link to="/demo-school" className="hover:text-amber-300">Demo School Site</Link>
            <Link to="/demo-school/about" className="hover:text-amber-300">About</Link>
            <Link to="/demo-school/contact" className="hover:text-amber-300">Contact</Link>
            <Link to={entrance} className="hover:text-amber-300">{entranceLabel}</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

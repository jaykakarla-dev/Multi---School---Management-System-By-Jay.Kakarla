import { ThemeSwitch, useAppearance } from '../../context/AppearanceContext';
import { useAuth } from '../../context/AuthContext';
import { workspaceBase } from '../../lib/workspaceEntrance';
import { chartPoint } from '../../components/ui/ChartTooltip';
import { LoginPage } from '../LoginPage';
import { BreadcrumbTrail,pageLabel } from '../../components/ui/BreadcrumbTrail';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { schoolMetadata } from '../../lib/schoolMetadata';
import { AppDownloads } from '../../components/AppDownloads';
import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  Briefcase,
  Bus,
  CheckCircle2,
  Clock,
  GraduationCap,
  HeartHandshake,
  LayoutDashboard,
  Lightbulb,
  Mail,
  MapPin,
  Megaphone,
  Menu,
  Phone,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';

interface MenuItem {
  id: string;
  label: string;
  slug: string;
  href: string;
  visible: boolean;
  sortOrder: number;
}

interface HeaderConfig {
  logoText: string;
  logoSubtext?: string;
  announcementText?: string;
  ctaLabel?: string;
  ctaHref?: string;
  secondaryCtaLabel?: string;
  secondaryCtaHref?: string;
  showLoginButton?: boolean;
  menuItems: MenuItem[];
}

interface FooterColumn {
  id: string;
  title: string;
  links: Array<{ label: string; href: string }>;
}

interface FooterConfig {
  brandWordmark: string;
  tagline?: string;
  ctaBannerTitle?: string;
  ctaBannerSubtitle?: string;
  ctaBannerBtnLabel?: string;
  ctaBannerBtnHref?: string;
  newsletterEnabled?: boolean;
  newsletterTitle?: string;
  newsletterPlaceholder?: string;
  contactAddress?: string;
  contactPhone?: string;
  contactEmail?: string;
  copyrightText?: string;
  columns: FooterColumn[];
}

interface WebCard {
  id: number;
  card_key: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  badge_text: string | null;
  stat_value: string | null;
  stat_label: string | null;
  image_url: string | null;
  icon_name: string;
  accent_color: string;
  link_label: string | null;
  link_href: string | null;
}

interface WebSection {
  id: number;
  section_key: string;
  section_type: string;
  title: string;
  subtitle: string | null;
  badge_text: string | null;
  cta_label: string | null;
  cta_href: string | null;
  secondary_cta_label: string | null;
  secondary_cta_href: string | null;
  content: Record<string, unknown>;
  cards: WebCard[];
}

interface WebPage {
  id: number;
  slug: string;
  title: string;
  nav_label: string;
  hero_badge: string | null;
  hero_title: string | null;
  hero_subtitle: string | null;
  sections: WebSection[];
}

interface HydratedWebsite {
  school_email?:string;
  id: number;
  school_id: number | null;
  school_name: string | null;
  school_slug: string | null;
  slug: string;
  name: string;
  template_key: 'edukids' | 'discovery-house' | 'little-minds' | 'kiden';
  tagline: string | null;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  background_color: string;
  header: HeaderConfig;
  footer: FooterConfig;
  pages: WebPage[];
}

interface SiteDirectoryItem {
  id: number;
  slug: string;
  name: string;
  template_key: string;
  school_name: string | null;
}

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Sparkles,
  GraduationCap,
  Users,
  Zap,
  Briefcase,
  Megaphone,
  CheckCircle2,
  Lightbulb,
  ShieldCheck,
  Star,
  HeartHandshake,
  Sun,
  Bus,
  Award,
  Clock,
};

function RenderIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? Sparkles;
  return <Icon className={className} />;
}

function SmartLink({
  href,
  className,
  style,
  children,
  onClick,
}: {
  href: string;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
  onClick?: () => void;
}) {
  if (!href) return <span className={className}>{children}</span>;
  if (href.startsWith('http://') || href.startsWith('https://')) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={className} style={style} onClick={onClick}>
        {children}
      </a>
    );
  }
  return (
    <Link to={href} className={className} style={style} onClick={onClick}>
      {children}
    </Link>
  );
}

function EmbeddedAdmissionForm({ schoolId, primaryColor }: { schoolId: number | null; primaryColor: string }) {
  const [form, setForm] = useState({
    applicantName: '',
    parentName: '',
    parentEmail: '',
    parentPhone: '',
    targetClass: 'Grade 1',
    notes: '',
  });
  const [busy, setBusy] = useState(false);
  const [appNo, setAppNo] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const res = await apiRequest<{ applicationNo: string }>('/api/v1/public/admissions', {
        method: 'POST',
        body: JSON.stringify({ ...form, schoolId: schoolId ?? undefined }),
      });
      setAppNo(res.applicationNo);
      setForm({ applicantName: '', parentName: '', parentEmail: '', parentPhone: '', targetClass: 'Grade 1', notes: '' });
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to submit application');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm text-slate-900">
      <h3 className="text-xl font-black">Online Student Admission Application</h3>
      <p className="mt-1 text-xs text-slate-500">Submitted directly to school admissions office inside Multi-School ERP.</p>
      {appNo && (
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-bold text-emerald-800">
          Application Received! Reference No: <span className="font-mono">{appNo}</span>
        </div>
      )}
      {err && <div className="mt-4 rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-700">{err}</div>}
      <form onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <label className="text-xs font-bold text-slate-700">Student Full Name *</label>
          <input value={form.applicantName} onChange={(e) => setForm({ ...form, applicantName: e.target.value })} placeholder="Student Name" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" required />
        </div>
        <div>
          <label className="text-xs font-bold text-slate-700">Parent / Guardian *</label>
          <input value={form.parentName} onChange={(e) => setForm({ ...form, parentName: e.target.value })} placeholder="Parent Name" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" required />
        </div>
        <div>
          <label className="text-xs font-bold text-slate-700">Parent Email *</label>
          <input type="email" value={form.parentEmail} onChange={(e) => setForm({ ...form, parentEmail: e.target.value })} placeholder="parent@example.edu" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" required />
        </div>
        <div>
          <label className="text-xs font-bold text-slate-700">Phone *</label>
          <input value={form.parentPhone} onChange={(e) => setForm({ ...form, parentPhone: e.target.value })} placeholder="+91 98765 43210" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" required />
        </div>
        <div>
          <label className="text-xs font-bold text-slate-700">Applying Class</label>
          <SearchableSelect value={form.targetClass} onChange={(e) => setForm({ ...form, targetClass: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm">
            {['Play Group', 'Nursery', 'LKG', 'UKG', 'Grade 1', 'Grade 3', 'Grade 6'].map((c) => <option key={c} value={c}>{c}</option>)}
          </SearchableSelect>
        </div>
        <div>
          <label className="text-xs font-bold text-slate-700">Preferred Bus Route / Notes</label>
          <input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional pickup point or question" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-2xl py-3 text-sm font-black text-white shadow-md transition hover:opacity-95"
            style={{ backgroundColor: primaryColor }}
          >
            {busy ? 'Submitting...' : 'Submit Admission Application'}
          </button>
        </div>
      </form>
    </div>
  );
}

function EmbeddedContactForm({ schoolId, primaryColor }: { schoolId: number | null; primaryColor: string }) {
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', subject: 'Campus Tour Inquiry', message: '' });
  const [busy, setBusy] = useState(false);
  const [ticket, setTicket] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const res = await apiRequest<{ ticketNo: string }>('/api/v1/public/contact', {
        method: 'POST',
        body: JSON.stringify({ ...form, schoolId: schoolId ?? undefined }),
      });
      setTicket(res.ticketNo);
      setForm({ fullName: '', email: '', phone: '', subject: 'Campus Tour Inquiry', message: '' });
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to send inquiry');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm text-slate-900">
      <h3 className="text-xl font-black">Send a Direct Message to School Office</h3>
      <p className="mt-1 text-xs text-slate-500">Saved to XAMPP MariaDB with automatic SMTP confirmation receipt.</p>
      {ticket && (
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-bold text-emerald-800">
          Inquiry Sent! Ticket: <span className="font-mono">{ticket}</span>
        </div>
      )}
      {err && <div className="mt-4 rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-700">{err}</div>}
      <form onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <label className="text-xs font-bold text-slate-700">Your Name *</label>
          <input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} placeholder="Full Name" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" required />
        </div>
        <div>
          <label className="text-xs font-bold text-slate-700">Email *</label>
          <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" required />
        </div>
        <div>
          <label className="text-xs font-bold text-slate-700">Phone</label>
          <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91 98765 00000" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" />
        </div>
        <div>
          <label className="text-xs font-bold text-slate-700">Subject *</label>
          <input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" required />
        </div>
        <div className="sm:col-span-2">
          <label className="text-xs font-bold text-slate-700">Message *</label>
          <textarea rows={3} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="How can our admissions team help?" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" required />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-2xl py-3 text-sm font-black text-white shadow-md transition hover:opacity-95"
            style={{ backgroundColor: primaryColor }}
          >
            {busy ? 'Sending...' : 'Send Inquiry'}
          </button>
        </div>
      </form>
    </div>
  );
}

export function DynamicWebsiteRenderer() {
  const {user, can} = useAuth();
  const { slug = 'edukids', pageSlug } = useParams<{ slug?: string; pageSlug?: string }>();
  const navigate = useNavigate();
  const reduced = useReducedMotion();

  const {dark} = useAppearance();
  const [website, setWebsite] = useState<HydratedWebsite | null>(null);
  const [directory, setDirectory] = useState<SiteDirectoryItem[]>([]);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterStatus, setNewsletterStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [activeProgramIdx, setActiveProgramIdx] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    setMobileMenu(false);
    setNewsletterStatus('idle');
    setNewsletterEmail('');
    const controller = new AbortController();
    Promise.all([
      apiRequest<{ website: HydratedWebsite }>(`/api/v1/public/websites/${slug}`, { signal: controller.signal }),
      apiRequest<{ websites: SiteDirectoryItem[] }>('/api/v1/public/websites').catch(() => ({ websites: [] })),
    ])
      .then(([siteRes, dirRes]) => {
        if (controller.signal.aborted) return;
        setWebsite(siteRes.website);
        setDirectory(dirRes.websites);
      })
      .catch((err) => { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Website not found'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [slug]);

  useEffect(() => {
    if (loading || !website || error) return;
    const meta = schoolMetadata(website,pageSlug || 'home',location.origin);
    const prior = document.title;
    document.title = meta.title;
    const entries = [
      ['meta','name','description','content',meta.description], ['meta','name','robots','content',meta.found && pageSlug!=='login' ? 'index,follow' : 'noindex'],
      ['meta','property','og:title','content',meta.title], ['meta','property','og:description','content',meta.description],
      ['meta','property','og:url','content',meta.canonical],['link','rel','canonical','href',meta.canonical]
    ];
    const nodes = entries.map(([tag,attr,key,valueAttr,value]) => {
      const node = document.head.querySelector(tag + '[' + attr + '="' + key + '"]') ?? document.createElement(tag);
      node.setAttribute(attr,key); node.setAttribute(valueAttr,value); if(!node.isConnected) document.head.appendChild(node);
      return node;
    });
    return () => { document.title = prior === meta.title ? 'Multi-School ERP' : prior; nodes.forEach(node=>node.remove()); };
  },[website,pageSlug,error,loading]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FFFFFF] text-sm font-bold text-slate-600">
        Loading school website from CMS...
      </div>
    );
  }

  if (error || !website) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-[#FFFFFF] p-6 text-center">
        <div className="text-xl font-black text-slate-900">{error || 'Website not found'}</div>
        <Link to="/websites" className="rounded-xl bg-[#116849] px-5 py-2.5 text-xs font-bold text-white">
          Browse Available School Websites
        </Link>
      </div>
    );
  }

  const targetPageSlug = pageSlug || 'home';
  const activePage = website.pages.find(p => p.slug === targetPageSlug);

  const tpl = website.template_key;
  const publishedMenus = (website.header.menuItems ?? []).filter(m => m.visible !== false);
  const visibleMenus = publishedMenus.some(m => m.href.endsWith('/downloads')) ? publishedMenus : [...publishedMenus, { id:'school-downloads',slug:'downloads',sortOrder:999,label:'Apps', href:'/sites/' + website.slug + '/downloads', visible:true }];

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim() || newsletterStatus === 'sending') return;
    setNewsletterStatus('sending');
    try {
    await apiRequest('/api/v1/public/contact', {
      method: 'POST',
      body: JSON.stringify({
        schoolId: website.school_id ?? undefined,
        fullName: 'Newsletter Subscriber',
        email: newsletterEmail,
        phone: '+91-00000-00000',
        subject: `E-Book & Prospectus Request (${website.name})`,
        message: 'Requested downloadable prospectus via website footer form.',
      }),
    });
    setNewsletterEmail('');
    setNewsletterStatus('sent');
    } catch {
      setNewsletterStatus('error');
    }
  };

  // Theme-specific styling presets while obeying CMS palette overrides
  const isLittleMinds = tpl === 'little-minds';
  const isDiscovery = tpl === 'discovery-house';
  const pageCanvas = dark ? 'var(--erp-canvas)' : website.background_color || (isLittleMinds ? '#FFF8E6' : isDiscovery ? '#FCFCFE' : '#FFFFFF');

  const brandInk = (color: string) => dark ? `color-mix(in srgb, ${color} 30%, white)` : `color-mix(in srgb, ${color} 72%, #14251f)`;
  const renderSection = (sec: WebSection) => {
    const type = sec.section_type;

    if (type === 'admissions_form') {
      return (
        <section key={sec.id} className="mx-auto school-site-width px-4 py-12 sm:px-6">
          <EmbeddedAdmissionForm schoolId={website.school_id} primaryColor={website.primary_color} />
        </section>
      );
    }

    if (type === 'contact_form') {
      return (
        <section key={sec.id} className="mx-auto school-site-width px-4 py-12 sm:px-6">
          <EmbeddedContactForm schoolId={website.school_id} primaryColor={website.primary_color} />
        </section>
      );
    }

    // HERO TEMPLATES ON HOME
    if (type === 'hero' && activePage?.slug === 'home') {
      if (isDiscovery) {
        const bullets = Array.isArray(sec.content?.bullets)
          ? (sec.content.bullets as string[])
          : ['Montessori-based curriculum', 'Caring and qualified teachers', 'Safe and stimulating environment'];
        const heroImg = String(sec.content?.heroImage || '/images/montessori-classroom.jpg');
        const words = sec.title.split(' ');

        return (
          <section key={sec.id} className="mx-auto school-site-width px-4 pt-8 pb-12 sm:px-6">
            <div className="grid items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-6 space-y-6">
                <h1 className="text-5xl font-black tracking-tight leading-[1.05] sm:text-6xl">
                  {words.length === 3 ? (
                    <>
                      <span style={{ color: brandInk(website.primary_color) }}>{words[0]} </span>
                      <span style={{ color: brandInk(website.secondary_color) }}>{words[1]}</span>
                      <br />
                      <span style={{ color: brandInk(website.accent_color) }}>{words[2]}</span>
                    </>
                  ) : (
                    <span style={{ color: brandInk(website.primary_color) }}>{sec.title}</span>
                  )}
                </h1>
                {sec.subtitle && <p className="max-w-md text-lg text-slate-600 leading-relaxed">{sec.subtitle}</p>}
                <div className="flex flex-wrap gap-3">
                  {sec.cta_label && (
                    <SmartLink
                      href={sec.cta_href || `/sites/${website.slug}/about`}
                      className="inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-sm font-black text-white shadow-lg transition hover:opacity-95"
                      style={{ backgroundColor: website.primary_color }}
                    >
                      {sec.cta_label}
                    </SmartLink>
                  )}
                  {sec.secondary_cta_label && (
                    <SmartLink
                      href={sec.secondary_cta_href || `/sites/${website.slug}/gallery`}
                      className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-6 py-3.5 text-sm font-bold text-slate-800 shadow-xs hover:bg-slate-50"
                    >
                      {sec.secondary_cta_label}
                    </SmartLink>
                  )}
                </div>
                <div className="space-y-2.5 pt-2">
                  {bullets.map((b, i) => (
                    <div key={i} className="flex items-center gap-2.5 text-sm font-semibold text-slate-700">
                      <CheckCircle2 className="h-5 w-5 shrink-0" style={{ color: brandInk(website.accent_color) }} />
                      <span>{b}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Organic undulating classroom cutout matching Discovery House Montessori */}
              <div className="lg:col-span-6 relative flex justify-center">
                <div
                  className="relative w-full max-w-xl p-2 shadow-2xl"
                  style={{
                    borderRadius: '44% 56% 62% 38% / 42% 36% 64% 58%',
                    background: `linear-gradient(135deg, ${website.secondary_color}, #FBBF24, ${website.accent_color})`,
                  }}
                >
                  <img
                    src={heroImg}
                    alt={sec.title}
                    className="h-[340px] sm:h-[410px] w-full object-cover"
                    style={{ borderRadius: '44% 56% 62% 38% / 42% 36% 64% 58%' }}
                  />
                  {sec.badge_text && (
                    <div className="absolute bottom-6 left-1/4 -rotate-3 rounded-2xl border border-amber-200 bg-white px-4 py-2.5 text-center shadow-lg">
                      <div className="text-xs font-black text-amber-500 leading-tight">{sec.badge_text}</div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>
        );
      }

      if (isLittleMinds) {
        const centerImg = String(sec.content?.centerImage || '/images/little-minds-kids.jpg');
        const leftImg = String(sec.content?.leftImage || '/images/edukids-students.jpg');
        const rightImg = String(sec.content?.rightImage || '/images/playground-kids.jpg');
        return (
          <section key={sec.id} className="relative overflow-hidden text-white pt-10 pb-20" style={{ backgroundColor: website.primary_color }}>
            <div className="mx-auto school-site-width px-4 text-center sm:px-6 relative z-10">
              {sec.badge_text && (
                <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-1.5 text-xs font-bold backdrop-blur-sm">
                  <Star className="h-3.5 w-3.5 text-amber-300 fill-amber-300" />
                  <span>{sec.badge_text}</span>
                </div>
              )}
              <h1 className="mx-auto mt-5 max-w-3xl text-4xl font-black tracking-tight sm:text-6xl leading-[1.08]">
                {sec.title}
              </h1>
              {sec.subtitle && <p className="mx-auto mt-4 max-w-2xl text-sm sm:text-base text-white/85">{sec.subtitle}</p>}
              <div className="mt-7 flex flex-wrap justify-center gap-3">
                {sec.cta_label && (
                  <SmartLink
                    href={sec.cta_href || `/sites/${website.slug}/admissions`}
                    className="rounded-xl px-6 py-3 text-sm font-black text-white shadow-lg transition hover:opacity-95"
                    style={{ backgroundColor: website.accent_color }}
                  >
                    {sec.cta_label}
                  </SmartLink>
                )}
                {sec.secondary_cta_label && (
                  <SmartLink
                    href={sec.secondary_cta_href || `/sites/${website.slug}/programs`}
                    className="rounded-xl border border-white/30 bg-white/10 px-6 py-3 text-sm font-bold text-white hover:bg-white/20"
                  >
                    {sec.secondary_cta_label}
                  </SmartLink>
                )}
              </div>

              {/* 3 framed smiling kids overlapping scalloped bottom cloud wave */}
              <div className="mt-10 grid grid-cols-3 gap-4 items-end max-w-3xl mx-auto">
                <img src={leftImg} alt="Students" className="h-36 sm:h-48 w-full rounded-3xl object-cover border-4 border-white/25 -rotate-2 shadow-xl" />
                <img src={centerImg} alt="Little Minds" className="h-44 sm:h-60 w-full rounded-3xl object-cover border-4 border-[#FFD23F] shadow-2xl scale-105 z-10" />
                <img src={rightImg} alt="Play" className="h-36 sm:h-48 w-full rounded-3xl object-cover border-4 border-white/25 rotate-2 shadow-xl" />
              </div>
            </div>

            {/* Scalloped cloud divider matching Little Minds screenshot */}
            <svg viewBox="0 0 1440 80" preserveAspectRatio="none" className="absolute bottom-0 left-0 w-full h-12 sm:h-16" style={{ fill: pageCanvas }}>
              <path d="M0,48 C60,12 120,12 180,48 C240,12 300,12 360,48 C420,12 480,12 540,48 C600,12 660,12 720,48 C780,12 840,12 900,48 C960,12 1020,12 1080,48 C1140,12 1200,12 1260,48 C1320,12 1380,12 1440,48 L1440,80 L0,80 Z" />
            </svg>
          </section>
        );
      }

      // DEFAULT: EDUKIDS HERO (matching media_1796509078857_2f6be6d5.jpg)
      const leftImg = String(sec.content?.leftImage || '/images/edukids-students.jpg');
      const rightImg = String(sec.content?.rightImage || '/images/hero-kids.jpg');
      const storyCopy = String(sec.content?.storyCopy || '');
      return (
        <section key={sec.id} className="mx-auto school-site-width px-4 pt-10 pb-14 sm:px-6 text-center">
          <h1 className="mx-auto max-w-2xl text-4xl font-black tracking-tight sm:text-6xl leading-[1.06]" style={{ color: brandInk(website.secondary_color) }}>
            {sec.title}
          </h1>
          {sec.subtitle && (
            <div className="mt-4 inline-block rounded-full border border-emerald-200 bg-white px-5 py-2 text-xs font-bold text-slate-600 shadow-2xs">
              {sec.subtitle}
            </div>
          )}

          <div className="mt-10 grid items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-4 flex justify-center">
              <div className="relative h-64 w-64 rounded-full p-2.5 shadow-xl" style={{ backgroundColor: website.accent_color }}>
                <img src={leftImg} alt="Edukids Spotlight" className="h-full w-full rounded-full object-cover border-4 border-white" />
              </div>
            </div>

            <div className="lg:col-span-4 space-y-6">
              {sec.cta_label && (
                <div>
                  <SmartLink
                    href={sec.cta_href || `/sites/${website.slug}/admissions`}
                    className="inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-sm font-black text-white shadow-lg transition hover:scale-[1.02]"
                    style={{ backgroundColor: website.primary_color }}
                  >
                    {sec.cta_label}
                  </SmartLink>
                </div>
              )}
              {storyCopy && <p className="text-sm text-slate-600 leading-relaxed">{storyCopy}</p>}
              <div className="grid grid-cols-2 gap-3 text-left">
                {sec.cards.map((c) => (
                  <div key={c.id} {...chartPoint(c.stat_label || c.subtitle || c.title,[c.stat_value || c.title,c.description].filter(Boolean).join(' · '))} className="rounded-2xl border border-emerald-100 bg-white p-3.5 shadow-xs">
                    <div className="flex items-center gap-2">
                      <span className="grid h-7 w-7 place-items-center rounded-full text-white" style={{ backgroundColor: c.accent_color || website.primary_color }}>
                        <RenderIcon name={c.icon_name} className="h-3.5 w-3.5" />
                      </span>
                      <span className="text-xl font-black" style={{ color: brandInk(website.secondary_color) }}>{c.stat_value || c.title}</span>
                    </div>
                    <div className="mt-1.5 text-[11px] font-medium text-slate-500">{c.subtitle || c.stat_label}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-4 flex justify-center">
              <div className="relative h-64 w-64 rounded-full bg-amber-300 p-2.5 shadow-xl">
                <img src={rightImg} alt="Edukids Explorer" className="h-full w-full rounded-full object-cover border-4 border-white" />
              </div>
            </div>
          </div>
        </section>
      );
    }

    // PROGRAMS DEEP PLUM BENTO (Edukids signature)
    if (type === 'programs_bento') {
      return (
        <section key={sec.id} className="mx-auto school-site-width px-4 py-8 sm:px-6">
          <div className="rounded-[2.5rem] p-6 sm:p-10 text-white shadow-2xl" style={{ backgroundColor: website.secondary_color }}>
            <div className="grid gap-6 lg:grid-cols-12 items-center">
              <div className="lg:col-span-3 space-y-3">
                <h2 className="text-3xl font-black">{sec.title}</h2>
                {sec.subtitle && <p className="text-xs text-white/75 leading-relaxed">{sec.subtitle}</p>}
                {sec.cta_label && (
                  <SmartLink href={sec.cta_href || `/sites/${website.slug}/programs`} className="inline-flex items-center gap-1 text-xs font-bold text-amber-300 hover:underline">
                    {sec.cta_label} →
                  </SmartLink>
                )}
              </div>
              <div className="lg:col-span-9 grid gap-4 sm:grid-cols-3">
                {sec.cards.map((c, idx) => {
                  const active = idx === activeProgramIdx;
                  return (
                    <div
                      key={c.id}
                      onMouseEnter={() => setActiveProgramIdx(idx)}
                      className={`rounded-3xl p-5 transition duration-300 cursor-pointer ${
                        active ? 'shadow-xl scale-[1.02]' : 'bg-white/5 hover:bg-white/10'
                      }`}
                      style={active ? { backgroundColor: website.primary_color } : undefined}
                    >
                      <div className="mb-4 grid h-11 w-11 place-items-center rounded-2xl bg-white/15 text-amber-300">
                        <RenderIcon name={c.icon_name} className="h-5 w-5" />
                      </div>
                      <h3 className="text-base font-black">{c.title}</h3>
                      {c.subtitle && <div className="text-[11px] font-bold text-white/70 mt-0.5">{c.subtitle}</div>}
                      {c.description && <p className="mt-2 text-xs text-white/80 line-clamp-2">{c.description}</p>}
                      {c.link_label && (
                        <SmartLink href={c.link_href || `/sites/${website.slug}/programs`} className="mt-4 inline-block text-xs font-bold text-white/90 hover:text-amber-300">
                          {c.link_label}
                        </SmartLink>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      );
    }

    // RESOURCES / STORYBOOKS SHELF
    if (type === 'resources_shelf') {
      return (
        <section key={sec.id} className="mx-auto school-site-width px-4 py-12 sm:px-6">
          <div className="text-center mb-8">
            <h2 className="text-3xl font-black" style={{ color: brandInk(website.secondary_color) }}>{sec.title}</h2>
            {sec.subtitle && <p className="mt-1 text-sm text-slate-600">{sec.subtitle}</p>}
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {sec.cards.map((c) => (
              <div key={c.id} className="group rounded-3xl border border-slate-200/80 bg-white p-3.5 shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
                <div className="relative h-52 overflow-hidden rounded-2xl">
                  <img src={c.image_url || '/images/hero-kids.jpg'} alt={c.title} className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                  {c.badge_text && (
                    <span className="absolute top-2.5 left-2.5 rounded-full px-2.5 py-0.5 text-[10px] font-black text-white shadow" style={{ backgroundColor: c.accent_color || website.primary_color }}>
                      {c.badge_text}
                    </span>
                  )}
                </div>
                <h3 className="mt-3 text-sm font-black text-slate-900">{c.title}</h3>
                {c.subtitle && <div className="text-xs text-slate-500">{c.subtitle}</div>}
                {c.link_label && (
                  <SmartLink href={c.link_href || `/sites/${website.slug}/blog`} className="mt-2 inline-block text-xs font-bold" style={{ color: brandInk(website.primary_color) }}>
                    {c.link_label} →
                  </SmartLink>
                )}
              </div>
            ))}
          </div>
        </section>
      );
    }

    // SPLIT BENEFITS + QUIZ PROMO BANNER
    if (type === 'benefits_split') {
      const portrait = String(sec.content?.image || '/images/edukids-students.jpg');
      return (
        <section key={sec.id} className="mx-auto school-site-width px-4 py-10 sm:px-6">
          <div className="grid items-center gap-8 md:grid-cols-2">
            <div className="space-y-4">
              <h2 className="text-3xl font-black leading-tight" style={{ color: brandInk(website.secondary_color) }}>{sec.title}</h2>
              {sec.subtitle && <p className="text-sm text-slate-600">{sec.subtitle}</p>}
              <div className="space-y-3 pt-2">
                {sec.cards.map((c) => (
                  <div key={c.id} className="flex items-start gap-3">
                    <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-white" style={{ backgroundColor: c.accent_color || website.accent_color }}>
                      <RenderIcon name={c.icon_name} className="h-3.5 w-3.5" />
                    </span>
                    <div>
                      <div className="text-sm font-bold text-slate-900">{c.title}</div>
                      {c.description && <div className="text-xs text-slate-500">{c.description}</div>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex justify-center">
              <div className="h-72 w-72 rounded-full bg-amber-300 p-2.5 shadow-xl">
                <img src={portrait} alt={sec.title} className="h-full w-full rounded-full object-cover border-4 border-white" />
              </div>
            </div>
          </div>
        </section>
      );
    }

    if (type === 'promo_banner') {
      const img = String(sec.content?.image || '/images/teachers-class.jpg');
      return (
        <section key={sec.id} className="mx-auto school-site-width px-4 py-8 sm:px-6">
          <div className="grid overflow-hidden rounded-[2.2rem] shadow-xl md:grid-cols-2">
            <div className="relative p-6 flex items-center justify-center" style={{ backgroundColor: website.accent_color }}>
              <img src={img} alt={sec.title} className="h-60 w-full max-w-sm rounded-3xl object-cover shadow-lg border-4 border-white" />
            </div>
            <div className="flex flex-col justify-center p-8 sm:p-10 text-white" style={{ backgroundColor: website.secondary_color }}>
              <h2 className="text-2xl sm:text-3xl font-black leading-tight">{sec.title}</h2>
              {sec.subtitle && <p className="mt-3 text-sm text-white/80 leading-relaxed">{sec.subtitle}</p>}
              {sec.cta_label && (
                <div className="mt-5">
                  <SmartLink href={sec.cta_href || `/app/lms`} className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-black text-slate-900 hover:bg-amber-300">
                    {sec.cta_label}
                  </SmartLink>
                </div>
              )}
            </div>
          </div>
        </section>
      );
    }

    // SUPERSTARS / TEAM SHOWCASE
    if (type === 'superstars_grid') {
      return (
        <section key={sec.id} className="mx-auto school-site-width px-4 py-12 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-8">
            <div>
              <h2 className="text-3xl font-black" style={{ color: brandInk(website.secondary_color) }}>{sec.title}</h2>
              {sec.subtitle && <p className="text-sm text-slate-600">{sec.subtitle}</p>}
            </div>
            {sec.cta_label && (
              <SmartLink href={sec.cta_href || `/sites/${website.slug}/instructor`} className="rounded-full px-5 py-2 text-xs font-black text-white" style={{ backgroundColor: website.primary_color }}>
                {sec.cta_label}
              </SmartLink>
            )}
          </div>
          <div className="grid gap-6 sm:grid-cols-3">
            {sec.cards.map((c) => (
              <div key={c.id} className="flex items-center gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs hover:shadow-md transition">
                <img src={c.image_url || '/images/hero-kids.jpg'} alt={c.title} className="h-20 w-20 rounded-full object-cover border-4 border-emerald-100 shrink-0" />
                <div>
                  {c.badge_text && <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-black text-emerald-800">{c.badge_text}</span>}
                  <h3 className="mt-1 text-base font-black text-slate-900">{c.title}</h3>
                  {c.subtitle && <div className="text-xs text-slate-500">{c.subtitle}</div>}
                </div>
              </div>
            ))}
          </div>
        </section>
      );
    }

    // PILLARS STRIP (Discovery House bottom 4 cards + generic pillars)
    if (type === 'pillars_strip') {
      return (
        <section key={sec.id} className="mx-auto school-site-width px-4 py-8 sm:px-6">
          {sec.title && (
            <div className="text-center mb-6">
              <h2 className="text-2xl font-black text-slate-900">{sec.title}</h2>
              {sec.subtitle && <p className="text-xs text-slate-500 mt-1">{sec.subtitle}</p>}
            </div>
          )}
          <div className="grid gap-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-md sm:grid-cols-2 lg:grid-cols-4">
            {sec.cards.map((c) => (
              <div key={c.id} className="flex flex-col items-center text-center p-3 rounded-2xl hover:bg-slate-50 transition">
                <div className="grid h-12 w-12 place-items-center rounded-2xl text-white mb-3 shadow-sm" style={{ backgroundColor: c.accent_color || website.primary_color }}>
                  <RenderIcon name={c.icon_name} className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-black text-slate-900">{c.title}</h3>
                {c.description && <p className="mt-1 text-xs text-slate-500">{c.description}</p>}
              </div>
            ))}
          </div>
        </section>
      );
    }

    // LITTLE MINDS STATS STRIP
    if (type === 'stats_strip') {
      return (
        <section key={sec.id} className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-4 text-center">
            {sec.cards.map((c) => (
              <div key={c.id} {...chartPoint(c.stat_label || c.subtitle || c.title,[c.stat_value || c.title,c.description].filter(Boolean).join(' · '))} className="rounded-2xl bg-white/80 p-5 shadow-xs border border-amber-100">
                <div className="text-3xl font-black" style={{ color: c.accent_color || website.primary_color }}>
                  {c.stat_value || c.title}
                </div>
                <div className="mt-1 text-xs font-semibold text-slate-600">{c.stat_label || c.subtitle}</div>
              </div>
            ))}
          </div>
        </section>
      );
    }

    // LITTLE MINDS JOYFUL PLAY + SAFE SPACE
    if (type === 'joyful_play' || type === 'safe_space') {
      const img = String(sec.content?.image || sec.content?.centerImage || '/images/teachers-class.jpg');
      return (
        <section key={sec.id} className="mx-auto school-site-width px-4 py-12 sm:px-6">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-6 space-y-5">
              <h2 className="text-3xl sm:text-4xl font-black text-slate-900 leading-tight">{sec.title}</h2>
              {sec.subtitle && <p className="text-sm text-slate-600 leading-relaxed">{sec.subtitle}</p>}
              <div className="grid gap-3 sm:grid-cols-2">
                {sec.cards.map((c) => (
                  <div key={c.id} className="rounded-2xl bg-white p-4 border border-amber-100 shadow-xs">
                    <div className="grid h-9 w-9 place-items-center rounded-xl text-white mb-2" style={{ backgroundColor: c.accent_color || website.primary_color }}>
                      <RenderIcon name={c.icon_name} className="h-4 w-4" />
                    </div>
                    <div className="text-sm font-black text-slate-900">{c.title}</div>
                    {c.description && <p className="mt-1 text-xs text-slate-600">{c.description}</p>}
                  </div>
                ))}
              </div>
              {sec.cta_label && (
                <div className="pt-2">
                  <SmartLink href={sec.cta_href || `/sites/${website.slug}/programs`} className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-black text-white" style={{ backgroundColor: website.accent_color }}>
                    {sec.cta_label}
                  </SmartLink>
                </div>
              )}
            </div>
            <div className="lg:col-span-6">
              <img src={img} alt={sec.title} className="h-80 w-full rounded-[2rem] object-cover border-4 border-white shadow-xl" />
            </div>
          </div>
        </section>
      );
    }

    // MILESTONES GRID (Toddler / Preschool / K-Prep / Programs)
    if (type === 'milestones_grid') {
      return (
        <section key={sec.id} className="mx-auto school-site-width px-4 py-12 sm:px-6">
          <div className="text-center mb-8">
            <h2 className="text-3xl font-black text-slate-900">{sec.title}</h2>
            {sec.subtitle && <p className="mt-1.5 text-sm text-slate-600">{sec.subtitle}</p>}
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {sec.cards.map((c) => (
              <div key={c.id} className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm flex flex-col">
                <img src={c.image_url || '/images/hero-kids.jpg'} alt={c.title} className="h-48 w-full object-cover" />
                <div className="p-5 flex-1 flex flex-col justify-between text-white" style={{ backgroundColor: c.accent_color || website.primary_color }}>
                  <div>
                    {c.badge_text && <span className="inline-block rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-black">{c.badge_text}</span>}
                    <h3 className="mt-2 text-lg font-black">{c.title}</h3>
                    {c.description && <p className="mt-1 text-xs text-white/85">{c.description}</p>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      );
    }

    // GALLERY COLLAGE
    if (type === 'gallery_collage') {
      return (
        <section key={sec.id} className="mx-auto school-site-width px-4 py-12 sm:px-6">
          <div className="text-center mb-8">
            <h2 className="text-3xl font-black text-slate-900">{sec.title}</h2>
            {sec.subtitle && <p className="mt-1.5 text-sm text-slate-600">{sec.subtitle}</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {sec.cards.map((c) => (
              <div key={c.id} className="group relative overflow-hidden rounded-3xl shadow-sm border border-white">
                <img src={c.image_url || '/images/playground-kids.jpg'} alt={c.title} className="h-56 w-full object-cover transition duration-500 group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                <div className="absolute bottom-3 left-3 right-3 text-white">
                  {c.badge_text && <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold">{c.badge_text}</span>}
                  <div className="mt-1 text-sm font-black">{c.title}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      );
    }

    // TESTIMONIALS GRID (Dark Forest Green Cards for Little Minds)
    if (type === 'testimonials_grid') {
      return (
        <section key={sec.id} className="mx-auto school-site-width px-4 py-12 sm:px-6">
          <div className="text-center mb-8">
            <h2 className="text-3xl font-black text-slate-900">{sec.title}</h2>
            {sec.subtitle && <p className="mt-1 text-sm text-slate-600">{sec.subtitle}</p>}
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            {sec.cards.map((c) => (
              <div key={c.id} className="rounded-3xl p-6 text-white shadow-lg" style={{ backgroundColor: website.primary_color }}>
                <div className="flex items-center gap-3 mb-4">
                  <img src={c.image_url || '/images/teachers-class.jpg'} alt={c.title} className="h-12 w-12 rounded-full object-cover border-2 border-amber-300" />
                  <div>
                    <div className="text-sm font-black">{c.title}</div>
                    {c.subtitle && <div className="text-[11px] text-white/75">{c.subtitle}</div>}
                  </div>
                </div>
                {c.stat_value && <div {...chartPoint(c.stat_label || c.title,c.stat_value)} className="text-xs font-bold text-amber-300 mb-2">{c.stat_value}</div>}
                {c.description && <p className="text-xs leading-relaxed text-white/90">“{c.description}”</p>}
              </div>
            ))}
          </div>
        </section>
      );
    }

    // HIGHLIGHT / PRICING / GENERIC CUSTOM GRID
    return (
      <section key={sec.id} className="mx-auto school-site-width px-4 py-10 sm:px-6">
        <div className="mb-6">
          <h2 className="text-2xl font-black text-slate-900">{sec.title}</h2>
          {sec.subtitle && <p className="mt-1 text-sm text-slate-600">{sec.subtitle}</p>}
        </div>
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {sec.cards.map((c) => (
            <div key={c.id} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between">
              <div>
                {c.image_url && <img src={c.image_url} alt={c.title} className="mb-4 h-40 w-full rounded-2xl object-cover" />}
                {c.badge_text && (
                  <span className="inline-block rounded-full px-2.5 py-0.5 text-[10px] font-black text-white mb-2" style={{ backgroundColor: c.accent_color || website.primary_color }}>
                    {c.badge_text}
                  </span>
                )}
                <h3 className="text-lg font-black text-slate-900">{c.title}</h3>
                {c.subtitle && <div className="text-xs font-bold text-slate-500 mt-0.5">{c.subtitle}</div>}
                {c.stat_value && (
                  <div {...chartPoint(c.stat_label || c.title,[c.stat_value,c.subtitle].filter(Boolean).join(' · '))} className="mt-2 text-2xl font-black" style={{ color: brandInk(website.primary_color) }}>
                    {c.stat_value}
                  </div>
                )}
                {c.description && <p className="mt-2 text-xs text-slate-600 leading-relaxed">{c.description}</p>}
              </div>
              {c.link_label && (
                <SmartLink href={c.link_href || `/sites/${website.slug}/admissions`} className="mt-4 inline-flex items-center gap-1 text-xs font-black" style={{ color: brandInk(website.primary_color) }}>
                  {c.link_label}
                </SmartLink>
              )}
            </div>
          ))}
        </div>
      </section>
    );
  };

  return (
    <div className="cms-school min-h-screen flex flex-col overflow-x-clip" style={{ backgroundColor: pageCanvas }}>
      {/* Sleek Visitor Customer / Website Bar (allows switching between 3+ websites cleanly) */}
      <div className="bg-slate-950 text-white text-[11px] py-1.5 px-4 sm:px-6 no-print">
        <div className="mx-auto school-site-width flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
            <span className="font-bold text-amber-300">
              {website.header.announcementText || `School Customer: ${website.school_name ?? website.name}`}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
            <SearchableSelect
              aria-label="Switch School Website"
              value={website.slug}
              onChange={(e) => navigate(`/sites/${e.target.value}`)}
              className="max-w-full sm:max-w-xs truncate rounded-lg bg-white/10 px-2 py-1 text-[11px] font-bold text-white outline-none"
            >
              {directory.map((d) => (
                <option key={d.id} value={d.slug} className="text-slate-900">
                  Website: {d.name} ({d.school_name ?? d.template_key})
                </option>
              ))}
            </SearchableSelect>
        <ThemeSwitch/>
            <Link to="/websites" className="text-slate-300 hover:text-white underline">All Websites</Link>
            <Link to={`/sites/${website.slug}/downloads`} className="text-emerald-300 hover:text-white underline">App downloads</Link>
          </div>
        </div>
      </div>

      {/* HEADER: Theme-faithful + Driven by website.header from backend */}
      <header
        className={`sticky top-0 z-40 transition ${
          isLittleMinds ? 'text-white shadow-md' : 'border-b border-slate-200/70 bg-white/90 backdrop-blur-md'
        }`}
        style={isLittleMinds ? { backgroundColor: website.primary_color } : undefined}
      >
        <div className="mx-auto school-site-width flex items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link to={`/sites/${website.slug}`} className="flex items-center gap-2.5 shrink-0">
            {isDiscovery && (
              <div className="grid h-9 w-9 place-items-center rounded-xl text-white" style={{ backgroundColor: website.primary_color }}>
                <GraduationCap className="h-5 w-5" />
              </div>
            )}
            <div>
              <div className="text-lg font-black tracking-tight" style={{ color: isLittleMinds ? '#FFFFFF' : brandInk(website.secondary_color) }}>
                {website.header.logoText}
              </div>
              {website.header.logoSubtext && (
                <div className={`text-[10px] font-bold uppercase tracking-widest ${isLittleMinds ? 'text-white/75' : 'text-slate-500'}`}>
                  {website.header.logoSubtext}
                </div>
              )}
            </div>
          </Link>

          <nav
            className={`hidden xl:flex items-center gap-1 ${
              isDiscovery ? 'rounded-full border border-slate-200 bg-white px-2 py-1 shadow-xs' : ''
            }`}
          >
            {visibleMenus.map((m) => {
              const targetPath = m.href.startsWith('/sites/') ? m.href : `/sites/${website.slug}/${m.slug}`;
              const isActive =
                targetPath === `/sites/${website.slug}`
                  ? targetPageSlug === 'home'
                  : targetPath.endsWith(`/${targetPageSlug}`);
              return (
                <Link
                  key={m.id}
                  to={targetPath}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    isLittleMinds
                      ? isActive
                        ? 'bg-white/20 text-white'
                        : 'text-white/85 hover:bg-white/10'
                      : isActive
                        ? 'text-white shadow-xs'
                        : 'text-slate-700 hover:bg-slate-100'
                  }`}
                  style={!isLittleMinds && isActive ? { backgroundColor: website.primary_color } : undefined}
                >
                  {m.label}
                </Link>
              );
            })}
          </nav>

          <div className="hidden xl:flex items-center gap-2">
            {website.header.secondaryCtaLabel && (
              <SmartLink
                href={website.header.secondaryCtaHref || '/app/kids-portal'}
                className={`rounded-full border px-3.5 py-2 text-xs font-bold ${
                  isLittleMinds ? 'border-white/30 text-white hover:bg-white/10' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {website.header.secondaryCtaLabel}
              </SmartLink>
            )}
            {website.header.ctaLabel && (
              <SmartLink
                href={website.header.ctaHref || `/sites/${website.slug}/admissions`}
                className="inline-flex items-center gap-1 rounded-full px-4 py-2 text-xs font-black text-white shadow-sm transition hover:opacity-95"
                style={{ backgroundColor: isLittleMinds ? website.accent_color : website.primary_color }}
              >
                {website.header.ctaLabel}
              </SmartLink>
            )}
            {(
              <Link
                to={'/sites/'+website.slug+'/login'}
                className={`inline-flex items-center gap-1 rounded-full border px-3 py-2 text-xs font-bold ${
                  isLittleMinds ? 'border-white/25 text-white' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <LayoutDashboard className="h-3.5 w-3.5" /> School panel
              </Link>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenu((o) => !o)}
            aria-expanded={mobileMenu} aria-controls="cms-mobile-menu"
            className="xl:hidden grid size-11 shrink-0 place-items-center rounded-xl border border-current/20 p-2"
            aria-label="Toggle site menu"
          >
            {mobileMenu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileMenu && (
          <nav aria-label="School navigation" id="cms-mobile-menu" data-lenis-prevent className="xl:hidden max-h-[calc(100dvh-5rem)] overflow-y-auto border-t border-slate-200/20 px-4 py-3 space-y-1.5 bg-white text-slate-900">
            {visibleMenus.map((m) => (
              <Link
                key={m.id}
                to={m.href.startsWith('/sites/') ? m.href : `/sites/${website.slug}/${m.slug}`}
                onClick={() => setMobileMenu(false)}
                className="block rounded-xl px-3 py-2 text-xs font-bold hover:bg-slate-100"
              >
                {m.label}
              </Link>
            ))}
            <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-2" onClick={() => setMobileMenu(false)}>
              {website.header.secondaryCtaLabel && <SmartLink className="px-3 py-3 text-sm font-bold" href={website.header.secondaryCtaHref || '/app/kids-portal'}>{website.header.secondaryCtaLabel}</SmartLink>}
              {website.header.ctaLabel && <SmartLink className="px-3 py-3 text-sm font-bold" href={website.header.ctaHref || `/sites/${website.slug}/admissions`}>{website.header.ctaLabel}</SmartLink>}
              {<Link to={'/sites/'+website.slug+'/login'} className="px-3 py-3 text-sm font-bold">School sign-in</Link>}
            </div>
          </nav>
        )}
      </header>

      {/* SUBPAGE HEADER WHEN NOT HOME */}
      <main className="flex-1">{pageSlug && <div className="mx-auto school-site-width px-5 pt-3"><BreadcrumbTrail items={[{label:website.name,to:'/sites/'+website.slug},{label:activePage?.title || pageLabel(pageSlug)}]}/></div>}
        {pageSlug === 'login' ? (website.school_id ? <LoginPage showBreadcrumb={false} school={{id:website.school_id,name:website.school_name || website.name,home:'/sites/'+website.slug,email:website.school_email}}/> : <p>School sign-in is unavailable.</p>) : pageSlug === 'downloads' ? <AppDownloads site={website}/> : !activePage ? <section className="mx-auto max-w-5xl p-10"><h1 className="text-3xl font-bold">Page unavailable</h1><Link to={'/sites/' + website.slug} className="underline">School home</Link></section> : <>
        <AnimatePresence mode="wait">
          <motion.div
            key={`${website.slug}:${activePage?.slug ?? 'home'}`}
            initial={reduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: reduced ? 0 : 0.24 }}
          >
            {activePage && activePage.slug !== 'home' && (
              <section
                className="py-12 px-4 sm:px-6 text-white"
                style={{ backgroundColor: isLittleMinds || isDiscovery ? website.primary_color : website.secondary_color }}
              >
                <div className="mx-auto school-site-width">
                  {activePage.hero_badge && (
                    <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-amber-300">
                      {activePage.hero_badge}
                    </span>
                  )}
                  <h1 className="mt-2 text-3xl sm:text-5xl font-black">{activePage.hero_title || activePage.title}</h1>
                  {activePage.hero_subtitle && <p className="mt-3 max-w-2xl text-sm text-white/85">{activePage.hero_subtitle}</p>}
                </div>
              </section>
            )}

            {(activePage?.sections ?? []).map(renderSection)}

            {activePage?.slug === 'admissions' && !(activePage.sections ?? []).some((s) => s.section_type === 'admissions_form') && (
              <section className="mx-auto school-site-width px-4 py-10 sm:px-6">
                <EmbeddedAdmissionForm schoolId={website.school_id} primaryColor={website.primary_color} />
              </section>
            )}
            {activePage?.slug === 'contact' && !(activePage.sections ?? []).some((s) => s.section_type === 'contact_form') && (
              <section className="mx-auto school-site-width px-4 py-10 sm:px-6">
                <EmbeddedContactForm schoolId={website.school_id} primaryColor={website.primary_color} />
              </section>
            )}
          </motion.div>
        </AnimatePresence>
        </>}
      </main>

      {/* FOOTER: Editable CTA Banner + Newsletter + Multi-Column Menu + Oversized Brand Wordmark */}
      <footer className="mt-16">
        {website.footer.ctaBannerTitle && (
          <div className="mx-auto school-site-width px-4 sm:px-6 -mb-10 relative z-10">
            <div
              className={`rounded-[2rem] p-7 sm:p-10 shadow-2xl flex flex-col gap-5 md:flex-row md:items-center md:justify-between ${
                isLittleMinds ? 'text-white' : 'text-slate-950'
              }`}
              style={{ backgroundColor: isLittleMinds ? website.accent_color : '#FBBF24' }}
            >
              <div className="max-w-lg">
                <h2 className="text-2xl sm:text-3xl font-black">{website.footer.ctaBannerTitle}</h2>
                {website.footer.ctaBannerSubtitle && (
                  <p className={`mt-1.5 text-sm ${isLittleMinds ? 'text-white/90' : 'text-slate-900/80'}`}>
                    {website.footer.ctaBannerSubtitle}
                  </p>
                )}
              </div>

              {website.footer.newsletterEnabled ? (
                <form onSubmit={handleNewsletter} className="flex flex-wrap gap-2">
                  <input
                    type="email"
                    required
                    value={newsletterEmail}
                    onChange={(e) => { setNewsletterEmail(e.target.value); setNewsletterStatus('idle'); }}
                      disabled={newsletterStatus === 'sending'}
                    placeholder={website.footer.newsletterPlaceholder || 'Your E-mail'}
                    className="rounded-full bg-white px-4 py-2.5 text-xs font-semibold text-slate-900 outline-none w-56"
                  />
                  <button
                    type="submit"
                    className="rounded-full px-5 py-2.5 text-xs font-black text-white shadow"
                    style={{ backgroundColor: website.secondary_color }}
                  >
                    {newsletterStatus === 'sent' ? 'Request received' : newsletterStatus === 'sending' ? 'Sending…' : 'Request prospectus'}
                  </button>
                  {newsletterStatus === 'error' && <p role="alert" className="basis-full text-sm font-semibold">Your request could not be sent. Please try again.</p>}
                </form>
              ) : (
                website.footer.ctaBannerBtnLabel && (
                  <SmartLink
                    href={website.footer.ctaBannerBtnHref || `/sites/${website.slug}/admissions`}
                    className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-6 py-3 text-xs font-black text-white hover:bg-slate-800"
                  >
                    {website.footer.ctaBannerBtnLabel}
                  </SmartLink>
                )
              )}
            </div>
          </div>
        )}

        <div
          className="pt-16 pb-10 px-4 sm:px-6 text-white"
          style={{ backgroundColor: isLittleMinds ? website.primary_color : isDiscovery ? '#142F25' : website.secondary_color }}
        >
          <div className="mx-auto school-site-width space-y-10">
            {isLittleMinds && (
              <div className="text-center text-5xl sm:text-7xl md:text-8xl font-black tracking-tight text-white/20 select-none">
                {website.footer.brandWordmark}
              </div>
            )}

            <div className="grid gap-8 md:grid-cols-12">
              <div className="md:col-span-4 space-y-3">
                <div className="text-2xl font-black">{website.footer.brandWordmark}</div>
                {website.footer.tagline && <p className="text-xs text-white/75 leading-relaxed">{website.footer.tagline}</p>}
                <div className="space-y-1.5 text-xs text-white/80 pt-2">
                  {website.footer.contactAddress && (
                    <div className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5 text-amber-300" /> {website.footer.contactAddress}</div>
                  )}
                  {website.footer.contactPhone && (
                    <div className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 text-amber-300" /> {website.footer.contactPhone}</div>
                  )}
                  {website.footer.contactEmail && (
                    <div className="flex items-center gap-2"><Mail className="h-3.5 w-3.5 text-amber-300" /> {website.footer.contactEmail}</div>
                  )}
                </div>
              </div>

              <div className="md:col-span-8 grid gap-6 sm:grid-cols-3">
                {(website.footer.columns ?? []).map((col) => (
                  <div key={col.id}>
                    <div className="text-xs font-black uppercase tracking-wider text-amber-300 mb-3">{col.title}</div>
                    <ul className="space-y-2 text-xs text-white/80">
                      {col.links.map((l, i) => (
                        <li key={i}>
                          <SmartLink href={l.href} className="hover:text-white hover:underline inline-flex items-center gap-1">
                            <ArrowRight className="h-3 w-3 opacity-60" /> {l.label}
                          </SmartLink>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-white/15 pt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-white/65">
              <span>{website.footer.copyrightText}</span>
              {user && (user.userType === 'super_admin' || can('websites','view') || (user.websiteGrantsCount ?? 0) > 0) &&
                <Link to={workspaceBase(user) + '/websites'} className="text-amber-300 hover:underline">Website management</Link>}
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

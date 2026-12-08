import { DeveloperCredit } from '../components/DeveloperCredit';
import { WorkspaceLink as Link, useWorkspaceNavigate as useNavigate } from '../lib/workspaceNavigation';
import { WorkspaceNavigation } from '../components/WorkspaceNavigation';
import {workspaceEntrance, workspaceName} from '../lib/workspaceEntrance';
import {PageModule} from '../components/ui/PageAccess';
import { WorkspacePageGuide } from '../components/WorkspacePageGuide';
import { CampusBrand } from '../components/CampusBrand';
import { BreadcrumbTrail, pageLabel } from '../components/ui/BreadcrumbTrail';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Bell,
  BookOpenCheck,
  Briefcase,
  Building2,
  Bus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cpu,
  CreditCard,
  Fingerprint,
  Globe,
  GraduationCap,
  HeartHandshake,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessageSquareHeart,
  Moon,
  Navigation,
  School,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SUPPORTED_LANGUAGES } from '../i18n/translations';
import { DetailDrawer } from '../components/ui/DetailDrawer';
import { apiRequest } from '../lib/api';

import { Download } from 'lucide-react';
import { PrintSchoolContext, WorkspaceLayerContext } from '../components/ui/WorkspaceLayer';
import { readAccents, workspacePalette } from '../lib/appearance';

interface NavItem {
  to: string;
  label: string;
  group: 'OVERVIEW' | 'PEOPLE' | 'ACADEMICS' | 'ATTENDANCE' | 'FINANCE' | 'ADMIN';
  moduleKey: string;
  icon: React.ComponentType<{ className?: string; size?:number }>;
  superAdminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/app/dashboard', label: 'Overview', group: 'OVERVIEW', moduleKey: '*', icon: LayoutDashboard },
  { to: '/app/kids-portal', label: 'Edukids Parent & Kid App', group: 'PEOPLE', moduleKey: 'students', icon: HeartHandshake },
  { to: '/app/students', label: 'Students & Admissions', group: 'PEOPLE', moduleKey: 'students', icon: GraduationCap },
  { to: '/app/hr', label: 'HR & Payroll', group: 'PEOPLE', moduleKey: 'hr', icon: Briefcase },
  { to: '/app/users', label: 'Users, Staff & Parents', group: 'PEOPLE', moduleKey: 'users', icon: Users },
  { to: '/app/communication', label: 'Communication Hub', group: 'PEOPLE', moduleKey: 'communication', icon: MessageSquareHeart },

  { to: '/app/exams', label: 'Exams & Certificates', group: 'ACADEMICS', moduleKey: 'exams', icon: BookOpenCheck },
  { to: '/app/lms', label: 'LMS & Online Classes', group: 'ACADEMICS', moduleKey: 'lms', icon: BookOpenCheck },
  { to: '/app/operations', label: 'Inventory, Library & Hostel', group: 'ACADEMICS', moduleKey: 'inventory', icon: Bus },

  { to: '/app/attendance', label: 'Biometric Attendance', group: 'ATTENDANCE', moduleKey: 'attendance', icon: Fingerprint },
  { to: '/app/transport', label: 'Transport & Live GPS', group: 'ATTENDANCE', moduleKey: 'gps', icon: Navigation },
  { to: '/app/devices', label: 'Biometric & GPS Devices', group: 'ATTENDANCE', moduleKey: 'devices', icon: Fingerprint },

  { to: '/app/fees', label: 'Fees & Online Payments', group: 'FINANCE', moduleKey: 'fees', icon: CreditCard },
  { to: '/app/reports', label: 'Reports & Analytics', group: 'FINANCE', moduleKey: 'reports', icon: Sparkles },
  { to: '/app/ai', label: 'AI Assistant', group: 'FINANCE', moduleKey: 'ai_assistant', icon: Sparkles },

  { to: '/app/saas', label: 'SaaS Admin', group: 'ADMIN', moduleKey: 'schools', icon: LayoutDashboard, superAdminOnly: true },
  { to: '/app/schools', label: 'Schools & SaaS Billing', group: 'ADMIN', moduleKey: 'schools', icon: Building2, superAdminOnly: true },
  { to: '/app/websites', label: 'Websites & CMS', group: 'ADMIN', moduleKey: 'websites', icon: Globe },
  { to: '/app/workspaces', label: 'Workspaces Manager', group: 'ADMIN', moduleKey: 'workspaces', icon: Cpu },
  { to: '/app/roles', label: 'Roles & Permissions', group: 'ADMIN', moduleKey: 'roles', icon: ShieldCheck },
  { to: '/app/downloads', label: 'School app downloads', group: 'ADMIN', moduleKey: '*', icon: Download },
  { to: '/app/settings', label: 'Settings', group: 'ADMIN', moduleKey: '*', icon: Settings },
  { to: '/app/smtp', label: 'Email SMTP & Outbox', group: 'ADMIN', moduleKey: 'smtp', icon: Mail },
  { to: '/app/licenses', label: '16-Digit & Developer Keys', group: 'ADMIN', moduleKey: 'security', icon: KeyRound, superAdminOnly: true },
  { to: '/app/security', label: 'Security, Audit & Backups', group: 'ADMIN', moduleKey: 'security', icon: ShieldAlert },
];

const GROUP_LABELS: Record<NavItem['group'], string> = {
  OVERVIEW: 'OVERVIEW',
  PEOPLE: 'People',
  ACADEMICS: 'Academics',
  ATTENDANCE: 'Attendance & fleet',
  FINANCE: 'Finance & analytics',
  ADMIN: 'Platform administration',
};

export function ErpLayout() {
  const { user, can, logout, switchWorkspace, language, setLanguage, t, refreshUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const reduced = useReducedMotion();
  const schoolId = user?.activeWorkspace?.schoolId ?? user?.schoolId;
  const [site, setSite] = useState<{id: number; slug: string} | null>(null);
  useEffect(() => {
    if (!schoolId) return;
    const controller = new AbortController();
    apiRequest<{schools: {id: number; primary_website_slug: string | null}[]}>('/api/v1/public/websites', {signal: controller.signal})
      .then(({schools}) => {
        const slug = schools.find(s => s.id === schoolId)?.primary_website_slug;
        if (!controller.signal.aborted) setSite(slug ? {id: schoolId, slug} : null);
      }).catch(() => { if (!controller.signal.aborted) setSite(null); });
    return () => controller.abort();
  }, [schoolId]);
  const schoolSite = schoolId && site?.id === schoolId
    ? {path: '/sites/' + encodeURIComponent(site.slug), label: 'School website'}
    : !schoolId && user?.userType === 'super_admin'
      ? {path: '/demo-school', label: 'Demo school site'}
      : {path: '/websites', label: 'School directory'};

  const [mobileOpen, setMobileOpen] = useState(false);
  const [railCollapsed, setCollapsed] = useState(() => localStorage.getItem('ms_erp_rail') === 'collapsed');
  const collapsed = railCollapsed && !mobileOpen;
  const [accents, setAccents] = useState(readAccents);
  const [layerHost, setLayerHost] = useState<HTMLDivElement | null>(null);
  const scrollPane = useRef<HTMLElement>(null);
  const toolbarRef=useRef<HTMLElement>(null);
  const [autoHeader,setAutoHeader]=useState(()=>localStorage.getItem('atlas-auto-header')!=='off');
  const [headerHidden,setHeaderHidden]=useState(false);
  const switchBusy = useRef(false);
  const [switching,setSwitching] = useState(false);
  useEffect(()=>{localStorage.setItem('atlas-auto-header',autoHeader?'on':'off');},[autoHeader]);
  useEffect(()=>{
    const pane=scrollPane.current,bar=toolbarRef.current;
    if(!pane||!bar)return;
    let last=pane.scrollTop,travel=0;
    const size=()=>bar.style.setProperty('--bar-height',bar.offsetHeight+'px');
    const resize=new ResizeObserver(size);resize.observe(bar);size();
    const scroll=()=>{
      const current=pane.scrollTop,delta=current-last;last=current;
      if(Math.sign(delta)!==Math.sign(travel))travel=0;
      travel+=delta;
      if(current<10||travel < -9) setHeaderHidden(false);
      else if(autoHeader && current>90 && travel>20 && !layerHost?.children.length && !bar.contains(document.activeElement))setHeaderHidden(true);
    };
    const reveal=()=>{if(layerHost?.children.length)setHeaderHidden(false);};
    const observer=new MutationObserver(reveal);if(layerHost)observer.observe(layerHost,{childList:true});
    pane.addEventListener('scroll',scroll,{passive:true});
    return ()=>{pane.removeEventListener('scroll',scroll);observer.disconnect();resize.disconnect();};
  },[autoHeader,layerHost,user?.userId]);
  useEffect(() => { localStorage.setItem('ms_erp_accents', JSON.stringify(accents)); }, [accents]);
  useEffect(() => { localStorage.setItem('ms_erp_rail', railCollapsed ? 'collapsed' : 'expanded'); }, [railCollapsed]);
  const [workspaceQuery,setWorkspaceQuery]=useState('');
  const [wsOpen, setWsOpen] = useState(false);
  useEffect(()=>{if(!wsOpen)setWorkspaceQuery('');},[wsOpen]);
  const [workspaceError, setWorkspaceError] = useState('');
  useEffect(() => {
    const pane = scrollPane.current;
    if (!layerHost || !pane) return;
    let previousFocus: HTMLElement | null = null;
    const update = () => {
      const top = layerHost.lastElementChild;
      const wasOpen = pane.inert;
      pane.inert = Boolean(top);
      if (top instanceof HTMLElement) {
        if (!wasOpen) previousFocus = document.activeElement as HTMLElement | null;
        top.setAttribute('aria-modal', 'false');
        if (!top.contains(document.activeElement)) {
          top.querySelector<HTMLElement>('button, input, select, textarea, [tabindex="0"]')?.focus({ preventScroll: true });
        }
      } else if (wasOpen && previousFocus?.isConnected && document.activeElement === document.body) {
        previousFocus.focus({ preventScroll: true });
      }
    };
    const observer = new MutationObserver(update);
    observer.observe(layerHost, { childList: true });
    update();
    return () => { observer.disconnect(); pane.inert = false; };
  }, [layerHost]);
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 64rem)');
    const closeDrawer = () => { if (desktop.matches) setMobileOpen(false); };
    desktop.addEventListener('change', closeDrawer);
    return () => desktop.removeEventListener('change', closeDrawer);
  }, []);
  const [profileOpen, setProfileOpen] = useState(false);
  const [darkTheme, setDarkTheme] = useState(() => localStorage.getItem('ms_erp_theme') === 'dark');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [billing,setBilling] = useState<Array<{id:string;title:string;school:string;reference:string;dueDate:string}>>([]);
  const [billingError,setBillingError] = useState(false);
  useEffect(() => {
    setBilling([]); setBillingError(false);
    if (!user || !['super_admin','school_admin'].includes(user.userType)) return;
    const controller = new AbortController();
    const refresh = () => apiRequest<{alerts:typeof billing}>('/api/v1/admin/subscription-alerts',{signal:controller.signal})
      .then(r => { if(!controller.signal.aborted){setBilling(r.alerts);setBillingError(false);} })
      .catch(() => { if(!controller.signal.aborted) setBillingError(true); });
    void refresh(); const timer = window.setInterval(refresh,60000);
    window.addEventListener('focus',refresh);
    return () => { controller.abort();window.clearInterval(timer);window.removeEventListener('focus',refresh); };
  },[user?.userType,user?.userId,user?.activeWorkspaceId]);
  const [alerts, setAlerts] = useState<Array<{ id: string; title: string; meta: string }>>([]);

  useEffect(() => {
    if (!wsOpen) return;
    const close = (event: Event) => {
      if (event.target instanceof Element && !event.target.closest('[data-workspace-picker]')) setWsOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('focusin', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('focusin', close);
    };
  }, [wsOpen]);

  const [editName, setEditName] = useState(user?.fullName ?? '');
  const [editPhone, setEditPhone] = useState('');
  const [picture,setPicture]=useState<{owner:number;url:string|null}|null>(null);
  const [photoBusy,setPhotoBusy]=useState(false);
  const photoVersion=useRef(0);
  useEffect(()=>{
    const controller=new AbortController();
    const owner=user?.userId;
    const version=++photoVersion.current;
    if(owner) apiRequest<{photo:string|null}>('/api/v1/auth/profile/photo',{signal:controller.signal})
      .then(({photo})=>{if(version===photoVersion.current)setPicture({owner,url:photo});}).catch(()=>{});
    return ()=>controller.abort();
  },[user?.userId]);
  const photo=picture?.owner===user?.userId ? picture?.url : null;
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
        setMobileOpen(false);
        setWsOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    localStorage.setItem('ms_erp_theme', darkTheme ? 'dark' : 'light');
    document.documentElement.classList.toggle('erp-dark', darkTheme);
  }, [darkTheme]);

  useEffect(() => {
    return () => {
      document.documentElement.classList.remove('erp-dark');
    };
  }, []);

  useEffect(() => {
    setHeaderHidden(false);
    setNotifOpen(false);
    setWsOpen(false);
    setMobileOpen(false);
    setAlerts([]);
    setProfileOpen(false);
    scrollPane.current?.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname, user?.activeWorkspaceId]);

  useEffect(() => {
    if (searchOpen) {
      setSearchQuery('');
      setMobileOpen(false);
      setNotifOpen(false);
      setWsOpen(false);
    }
  }, [searchOpen]);

  useEffect(() => {
    if (!notifOpen || !user || !['super_admin','school_admin'].includes(user.userType)) return;
    const controller = new AbortController();
    apiRequest<{
      recentBiometric?: Array<{ id: number; person_name: string; device_code: string; punch_time: string }>;
      recentPayments?: Array<{ id: number; receipt_no: string; student_name: string; amount: number }>;
    }>('/api/v1/dashboard/advanced', {signal: controller.signal})
      .then((d) => {
        const next: Array<{ id: string; title: string; meta: string }> = [];
        for (const b of d.recentBiometric ?? []) {
          next.push({ id: `bio-${b.id}`, title: `Biometric Punch: ${b.person_name}`, meta: `${b.device_code} • ${new Date(b.punch_time).toLocaleTimeString()}` });
        }
        for (const p of d.recentPayments ?? []) {
          next.push({ id: `pay-${p.id}`, title: `Fee Received: ₹${Number(p.amount).toLocaleString()} (${p.student_name})`, meta: `Receipt ${p.receipt_no}` });
        }
        setAlerts(next.slice(0, 6));
      })
      .catch(() => {});
    return () => controller.abort();
  }, [notifOpen, user?.activeWorkspaceId, user?.userType]);

  const visibleNav = useMemo(() => {
    if (!user) return [];
    return NAV_ITEMS.filter((item) => {
      if (item.superAdminOnly && user.userType !== 'super_admin') return false;
      if (item.moduleKey === '*') return true;
      if (item.moduleKey === 'websites' && (user.websiteGrantsCount ?? 0) > 0) return true;
      return can(item.moduleKey, 'view');
    }).map(item => item.to === '/app/security' && user.userType !== 'super_admin' ? {...item, label: 'School audit trail'} : item);
  }, [user, can]);

  if (!user) return null;

  const [, section, record] = location.pathname.split('/').filter(Boolean);
  if (!section) return <Navigate to={workspaceEntrance(user)} replace />;
  const parentPath = '/app/' + (section === 'install' ? 'settings' : section === 'invoices' ? 'fees' : section === 'student-leaves' ? 'students' : section);
  const activeNavItem = section === 'install' && user.userType !== 'super_admin' ? undefined : visibleNav.find(n => n.to === parentPath);
  const routeKey = user.activeWorkspaceId + ':' + location.pathname;
  const records: Record<string, string> = { schools: 'School', websites: 'Website', users: 'User', students: 'Student', 'student-leaves': 'Leave request', invoices: 'Invoice', exams: 'Exam', transport: 'Route', reports: 'Report' };
  const panelName = workspaceName(user);
  const crumbs = [{label: panelName, to: '/app/dashboard'}];
  if (activeNavItem) crumbs.push({label: activeNavItem.label, to: activeNavItem.to});
  if (section === 'install') crumbs.push({label: 'Installation', to: '/app/install'});
  if (record) crumbs.push({label: section==='roles' && record==='new' ? 'Create role' : records[section] ? records[section] + ' #' + record : pageLabel(record), to: location.pathname});
  const filteredSearch = visibleNav.filter((n) => n.label.toLowerCase().includes(searchQuery.trim().toLowerCase()));

  const handleWorkspaceChange = async (wsId: number) => {
    if (switchBusy.current) return;
    switchBusy.current = true;
    setSwitching(true);
    try {
      const account = await switchWorkspace(wsId);
      navigate(workspaceEntrance(account));
      setWsOpen(false);
      setMobileOpen(false);
      setWorkspaceError('');
    } catch (error) {
      setWorkspaceError(error instanceof Error ? error.message : 'Unable to switch workspace');
    } finally {
      switchBusy.current = false;
      setSwitching(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg(null);
    try {
      await apiRequest('/api/v1/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: editName || user.fullName,
          phone: editPhone || undefined,
        }),
      });
      await refreshUser();
      setProfileMsg('Profile saved.');
    } catch (err) {
      setProfileMsg(err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const changePhoto = async (file: File | null) => {
    if(photoBusy)return;
    if(file && file.size>4*1024*1024){setProfileMsg('Choose a photo under 4 MB.');return;}
    ++photoVersion.current;
    setPhotoBusy(true);setProfileMsg(null);
    try{
      const body=new FormData();if(file)body.append('photo',file);
      const res=await apiRequest<{photo:string|null}>('/api/v1/auth/profile/photo',file?{method:'PUT',body}:{method:'DELETE'});
      setPicture({owner:user.userId,url:res.photo});setProfileMsg(file?'Profile photo saved.':'Profile photo removed.');
    }catch(error){setProfileMsg(error instanceof Error?error.message:'Photo update failed.');}
    finally{setPhotoBusy(false);}
  };
  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const initials = user.fullName
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  const groupedNav = (['OVERVIEW', 'PEOPLE', 'ACADEMICS', 'ATTENDANCE', 'FINANCE', 'ADMIN'] as const)
    .map((groupKey) => ({
      groupKey,
      title: groupKey === 'ADMIN' && user.userType !== 'super_admin' ? 'Panel settings' : GROUP_LABELS[groupKey],
      items: visibleNav.filter((i) => i.group === groupKey),
    }))
    .filter((g) => g.items.length > 0);

  const sidebarContent = (
    <div
      className={`flex h-full flex-col select-none border-r transition-colors ${
        darkTheme ? 'bg-black border-zinc-800 text-zinc-100' : 'bg-white border-slate-200/90 text-slate-800'
      }`}
    >
      {/* TOP OF SIDEBAR: BRAND + COLLAPSE + WORKSPACES SWITCHER */}
      <div className={`shrink-0 border-b p-3 space-y-3 ${darkTheme ? 'border-zinc-800' : 'border-slate-100'}`}>
        <div className={collapsed ? "flex justify-center" : "flex items-center justify-between gap-2"}>
          <Link to="/app/dashboard" aria-label={panelName + " overview"} className="flex items-center gap-2.5 min-w-0">
            <CampusBrand size={36}/>
            {!collapsed && (
              <div className="truncate">
                <div className={`text-sm font-black tracking-tight ${darkTheme ? 'text-white' : 'text-slate-900'}`}>{panelName}</div>
                <div className="text-[11px] text-slate-400">{user.activeWorkspace?.schoolName ?? 'Campus Atlas'}</div>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* TOP WORKSPACES SWITCHER */}
        <div data-workspace-picker className="relative">
          {!collapsed && (
            <div className="mb-1 flex items-center justify-between px-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {t('workspaces')} ({user.workspaces.length})
              </span>
            </div>
          )}
          <button
            type="button"
            aria-label="Switch workspace"
            onClick={() => { if (collapsed) setCollapsed(false); setWsOpen(collapsed || !wsOpen); }}
            aria-expanded={wsOpen}
            className={`flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-start transition ${
              darkTheme
                ? 'border-zinc-800 bg-zinc-950 hover:border-teal-500/60'
                : 'border-teal-200/80 bg-teal-50 hover:border-teal-400'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-teal-600 text-white">
                <Cpu className="h-3.5 w-3.5" />
              </div>
              {!collapsed && (
                <div className="min-w-0">
                  <div className={`truncate text-xs font-bold ${darkTheme ? 'text-white' : 'text-slate-900'}`}>
                    {user.activeWorkspace?.workspaceName ?? 'Select Workspace'}
                  </div>
                  <div className={`truncate text-[10px] ${darkTheme ? 'text-teal-300' : 'text-teal-700'}`}>
                    {user.activeWorkspace?.schoolName ?? 'Global Platform'} • {user.activeWorkspace?.roleName}
                  </div>
                </div>
              )}
            </div>
            {!collapsed && <ChevronDown className={`h-4 w-4 shrink-0 text-teal-600 transition ${wsOpen ? 'rotate-180' : ''}`} />}
          </button>

            {wsOpen && !collapsed && (
              <motion.div
                initial={reduced ? false : { opacity: 0, y: -6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reduced ? undefined : { opacity: 0, y: -6, scale: 0.98 }}
                transition={{ duration: 0.16 }}
                data-workspace-options data-lenis-prevent
                className={`mt-2 max-h-[min(16rem,32dvh)] overflow-y-auto overscroll-contain rounded-xl border p-1.5 shadow-xl min-w-0 ${
                  darkTheme ? 'border-zinc-800 bg-zinc-950' : 'border-slate-200 bg-white'
                }`}
              >
                <input type="search" aria-label="Find workspace" placeholder="Find workspace…" value={workspaceQuery} onChange={e=>setWorkspaceQuery(e.target.value)} className="w-full rounded-lg border bg-transparent px-2 py-2 text-sm"/>
                {!user.workspaces.some(ws=>[ws.workspaceName,ws.schoolName,ws.roleName].join(' ').toLowerCase().includes(workspaceQuery.trim().toLowerCase())) && <p role="status" className="p-2 text-xs">No matching workspaces</p>}
                {workspaceError && <p role="alert" className="px-2 py-1 text-xs text-rose-700">{workspaceError}</p>}
                {user.workspaces.filter(ws=>[ws.workspaceName,ws.schoolName,ws.roleName].join(' ').toLowerCase().includes(workspaceQuery.trim().toLowerCase())).map((ws) => {
                  const active = ws.workspaceId === user.activeWorkspaceId;
                  return (
                    <button
                      key={ws.workspaceId}
                      disabled={switching}
                      type="button"
                      onClick={() => void handleWorkspaceChange(ws.workspaceId)}
                      className={`flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-xs transition ${
                        active
                          ? 'bg-teal-600 text-white'
                          : darkTheme
                            ? 'text-zinc-200 hover:bg-zinc-900'
                            : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{ws.workspaceName}</div>
                        <div className={`text-[10px] truncate ${active ? 'text-teal-100' : 'text-slate-400'}`}>
                          {ws.schoolName ?? 'Platform'} • {ws.roleName}
                        </div>
                      </div>
                      {active && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-emerald-400" />}
                    </button>
                  );
                })}
              </motion.div>
            )}
        </div>
      </div>

      {/* MIDDLE: CATEGORIZED ROLE & WORKSPACE NAVIGATION */}
      <WorkspaceNavigation key={routeKey + ':' + collapsed + ':' + mobileOpen} groups={groupedNav}
        active={activeNavItem} collapsed={collapsed} drawer={mobileOpen} onNavigate={() => setMobileOpen(false)}/>

      {/* BOTTOM OF SIDEBAR: USER PROFILES & QUICK SESSION */}
      <div className={`border-t p-3 space-y-2 ${darkTheme ? 'border-zinc-800 bg-black' : 'border-slate-100 bg-slate-50/70'}`}>
        {!collapsed && (
          <div className="flex items-center justify-between px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <span>{t('profiles')}</span>
            <span className="text-emerald-600 font-extrabold">AES-256</span>
          </div>
        )}
        <div
          className={`flex items-center gap-2.5 rounded-xl border p-2 ${
            darkTheme ? 'border-zinc-800 bg-zinc-950' : 'border-slate-200 bg-white shadow-2xs'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              setEditName(user.fullName); setEditPhone(user.phone ?? ''); setProfileMsg(null);
              setMobileOpen(false);
              setProfileOpen(true);
            }}
            className="flex flex-1 items-center gap-2.5 min-w-0 text-start hover:opacity-85 transition"
            title="View & edit profile"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 border border-slate-200 text-xs font-black text-teal-600">
              {photo ? <img src={photo} alt="" className="h-full w-full rounded-[inherit] object-cover"/> : initials}
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className={`truncate text-xs font-bold ${darkTheme ? 'text-white' : 'text-slate-900'}`}>{user.fullName}</div>
                <div className="truncate text-[10px] text-slate-400">{user.email}</div>
              </div>
            )}
          </button>
          {!collapsed && (
            <button
              type="button"
              onClick={handleLogout}
              title={t('signOut')}
              aria-label={t('signOut')}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
        {collapsed && (
          <button
            type="button"
            onClick={handleLogout}
            title={t('signOut')}
            className="flex w-full items-center justify-center rounded-xl border border-slate-200 p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
          >
            <LogOut className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <PageModule.Provider value={activeNavItem?.moduleKey ?? null}><PrintSchoolContext.Provider value={user.activeWorkspace?.schoolName ?? null}><WorkspaceLayerContext.Provider value={layerHost}>
    <div data-theme={darkTheme ? 'dark' : 'light'} style={workspacePalette(accents[darkTheme ? 'dark' : 'light'], darkTheme)} className={`erp-shell flex h-dvh overflow-hidden transition-colors ${darkTheme ? 'bg-black text-zinc-100' : 'bg-white text-slate-900'}`}>
      {/* Desktop Collapsible Sidebar (smooth Framer Motion width transition) */}
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 80 : 256 }}
        transition={{ duration: reduced ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="relative hidden h-full shrink-0 lg:block"
      >
        <div className="h-full overflow-hidden">{sidebarContent}</div>
          <button
            type="button"
            onClick={() => { setWsOpen(false); setNotifOpen(false); setCollapsed(c => !c); }}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`atlas-rail-handle hidden lg:inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
              darkTheme
                ? 'border-zinc-800 text-zinc-400 hover:bg-zinc-900 hover:text-white'
                : 'border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>

      </motion.aside>

      {/* Mobile Drawer Sidebar with Slide Animation */}
      <AnimatePresence>
        {mobileOpen && (
          <dialog ref={el => { if (el && !el.open) el.showModal(); }} onCancel={() => setMobileOpen(false)} aria-label="Workspace navigation" className="fixed inset-0 m-0 flex h-dvh max-h-none w-full max-w-none bg-transparent p-0 lg:hidden">
            <motion.div
              initial={reduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={reduced ? undefined : { opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-black/75"
              onClick={() => setMobileOpen(false)}
            />
            <motion.div
              initial={reduced ? false : { x: -288 }}
              animate={{ x: 0 }}
              exit={reduced ? undefined : { x: -288 }}
              transition={{ duration: reduced ? 0 : 0.26, ease: [0.22, 1, 0.36, 1] }}
              className="relative w-72 max-w-[85vw] h-full z-10"
            >
              {sidebarContent}
            </motion.div>
          </dialog>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header ref={toolbarRef} data-hidden={autoHeader && headerHidden && !notifOpen && !searchOpen} onFocusCapture={()=>setHeaderHidden(false)}
          className={`atlas-toolbar sticky top-0 z-30 flex items-center justify-between gap-3 border-b px-4 py-2.5 backdrop-blur-md sm:px-6 no-print ${
            darkTheme ? 'border-zinc-800 bg-black/95' : 'border-slate-200/80 bg-white/95'
          }`}
        >
          <div className="atlas-toolbar-location flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => { setWsOpen(false); setMobileOpen(true); }}
              className="lg:hidden rounded-xl border border-slate-200 p-2 text-slate-700 hover:bg-slate-100"
              aria-label="Open menu" aria-expanded={mobileOpen}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="atlas-toolbar-crumbs min-w-0">
              <BreadcrumbTrail items={crumbs}/>
            </div>
          </div>

          <div className="atlas-toolbar-tools flex items-center gap-2">
            {/* Search Ctrl+K Trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Quick search modules"
              className={`inline-flex min-h-11 min-w-11 justify-center items-center gap-3 rounded-xl border px-3 py-1.5 text-xs transition ${
                darkTheme
                  ? 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-teal-500'
                  : 'border-slate-200 bg-slate-50 text-slate-500 hover:border-teal-400 hover:bg-white'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Search className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">Search…</span>
              </span>
              <kbd className="hidden xl:inline rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-500 border border-slate-200">
                Ctrl K
              </kbd>
            </button>

            {/* Light / Dark Toggle */}
            <button
              type="button"
              onClick={() => setDarkTheme((d) => !d)}
              aria-label="Toggle theme"
              title={darkTheme ? 'Switch to light theme' : 'Switch to dark shell'}
              className={`rounded-xl border p-2 transition ${
                darkTheme ? 'border-zinc-800 bg-zinc-950 text-amber-300 hover:bg-zinc-900' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {darkTheme ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notifications Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((n) => !n)}
                aria-label="Open notifications"
                className={`relative rounded-xl border p-2 transition ${
                  darkTheme ? 'border-zinc-800 bg-zinc-950 text-zinc-200 hover:bg-zinc-900' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Bell className="h-4 w-4" />
                {billing.length > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-rose-700 px-1 text-[9px] font-bold text-white">{billing.length}</span>}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={reduced ? false : { opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={reduced ? undefined : { opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.16 }}
                    className="fixed inset-x-3 top-full mt-2 sm:absolute sm:inset-x-auto sm:end-0 sm:w-80 rounded-2xl border border-slate-200 bg-white p-3 text-slate-900 shadow-2xl z-50"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2">
                      <span className="text-xs font-black">Live Activity Alerts</span>
                      <button type="button" onClick={() => setNotifOpen(false)} className="text-xs text-slate-400 hover:text-slate-700">Close</button>
                    </div>
                    <div className="space-y-1.5 max-h-64 overflow-y-auto">
                      {billingError && <p role="status" className="p-2 text-xs">Subscription reminders unavailable.</p>}
                      {billing.map(a => <div key={a.id} className="rounded-xl border border-slate-200 p-2.5 text-xs"><b>{a.title}</b><p>{a.school} · {a.dueDate}</p>{a.reference && <span>{a.reference}</span>}</div>)}
                      {alerts.length === 0 && billing.length === 0 && !billingError ? (
                        <div className="py-4 text-center text-xs text-slate-400">No recent activity.</div>
                      ) : (
                        alerts.map((a) => (
                          <div key={a.id} className="rounded-xl bg-slate-50 p-2.5 text-xs">
                            <div className="font-bold text-slate-900">{a.title}</div>
                            <div className="text-[11px] text-slate-500">{a.meta}</div>
                          </div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <Link
              to="/websites"
              className="hidden md:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Globe className="h-3.5 w-3.5 text-violet-600" />
              <span>All Websites</span>
            </Link>
            <Link
              to={schoolSite.path}
              className="hidden md:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <School className="h-3.5 w-3.5 text-teal-600" />
              <span>{schoolSite.label}</span>
            </Link>

            <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2 py-1.5">
              <Globe className="h-3.5 w-3.5 text-slate-500" />
              <SearchableSelect
                aria-label="Select Language"
                value={language}
                onChange={(e) => void setLanguage(e.target.value)}
                className="max-w-14 bg-transparent text-xs font-semibold text-slate-800 sm:max-w-28"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeName} ({l.code.toUpperCase()}){l.rtl ? ' RTL' : ''}
                  </option>
                ))}
              </SearchableSelect>
            </div>
          </div>
        </header>

        <div className="erp-content-frame relative min-h-0 flex-1">
        <main ref={scrollPane} data-lenis-prevent aria-label="Workspace content" className="erp-page-scroll h-full overflow-y-auto overscroll-contain">
          <div className="mx-auto w-full max-w-[1600px] p-4 sm:p-6">
          <motion.div
            key={`${user.userId}:${user.activeWorkspaceId}:${section === 'install' ? 'install' : location.pathname}`}
            style={{ transformPerspective: 1100, transformOrigin: "50% 0%" }}
            initial={reduced ? false : { opacity: 0, y: 10, rotateX: 1.2 }}
            animate={{ opacity: 1, y: 0, rotateX: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          >
            {activeNavItem && section && user.activeWorkspace?.schoolId && <WorkspacePageGuide section={section} label={activeNavItem.label}/>}
            {section === 'dashboard' && !['super_admin', 'school_admin'].includes(user.userType) ?
              <section aria-label={panelName} className="atlas-panel-home"><h1>{panelName}</h1>
                <p>{user.activeWorkspace?.schoolName ?? user.activeWorkspace?.workspaceName}</p>
                <div>{visibleNav.filter(n => n.group !== 'OVERVIEW').map(n => <Link to={n.to} key={n.to}><n.icon size={20}/><span>{n.label}</span><ChevronRight size={15}/></Link>)}</div>
              </section> : activeNavItem ? <Suspense fallback={<p role="status" className="py-6 text-sm">Loading module…</p>}><Outlet context={{ schoolSite, autoHeader,setAutoHeader, dark: darkTheme, setDark: setDarkTheme, accents, setAccents, openProfile: () => { setEditName(user.fullName); setEditPhone(user.phone ?? ''); setProfileMsg(null); setProfileOpen(true); } }} /></Suspense> : <div className="rounded-2xl border border-slate-200 bg-white p-6"><h1 className="font-bold">This module is unavailable in your workspace</h1><Link to="/app/dashboard" className="mt-3 inline-block text-teal-700 underline">Return to overview</Link></div>}
          </motion.div>
          <DeveloperCredit/>
          </div>
        </main>
        <div ref={setLayerHost} className="erp-overlay-host pointer-events-none absolute inset-0 z-20" />
        </div>
      </div>

      {/* Ctrl+K Command Palette Modal */}
      {searchOpen && (
        <dialog ref={el => { if (el && !el.open) el.showModal(); }} onCancel={() => setSearchOpen(false)}
          className="fixed inset-0 m-0 flex h-dvh max-h-none w-full max-w-none items-start justify-center bg-slate-950/60 p-4 pt-20 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Quick Module Search"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search workspace modules"
                placeholder="Search workspace modules"
                className="min-w-0 flex-1 text-sm focus:outline-hidden"
              />
              <button type="button" onClick={() => setSearchOpen(false)} className="text-xs font-bold text-slate-400 hover:text-slate-700">ESC</button>
            </div>
            <div className="max-h-72 overflow-y-auto p-2 space-y-1">
              {filteredSearch.length === 0 && <p role="status" className="p-3 text-sm text-slate-500">No matching modules.</p>}
              {filteredSearch.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.to}
                    type="button"
                    onClick={() => {
                      navigate(item.to);
                      setSearchOpen(false);
                      setSearchQuery('');
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-bold text-slate-800 hover:bg-teal-100 hover:text-teal-600 transition"
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">{item.to}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </dialog>
      )}

      {/* Bottom Profile Editor Drawer */}
      <DetailDrawer
        open={profileOpen}
        title="Profile & Active Workspaces"
        subtitle={`${user.email} • ${user.userType}`}
        onClose={() => setProfileOpen(false)}
      >
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-600 text-base font-extrabold text-white">
              {photo ? <img src={photo} alt="" className="h-full w-full rounded-[inherit] object-cover"/> : initials}
            </div>
            <div>
              <div className="font-bold text-slate-900">{user.fullName}</div>
              <div className="text-xs text-slate-500">{user.email}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="app-panel cursor-pointer relative focus-within:outline">{photoBusy?'Updating…':photo?'Replace photo':'Upload photo'}
              <input type="file" aria-label={photo?'Replace photo':'Upload photo'} accept="image/jpeg,image/png,image/webp" disabled={photoBusy}
                className="absolute inset-0 w-full cursor-pointer opacity-0" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void changePhoto(file);}}/>
            </label>
            {photo && <button type="button" disabled={photoBusy} className="app-panel" onClick={()=>void changePhoto(null)}>Remove photo</button>}
            <small>JPEG, PNG or WebP · Up to 4 MB</small>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
            <input
              type="text"
              value={editPhone}
              onChange={(e) => setEditPhone(e.target.value)}
              placeholder="+91-..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          {profileMsg && <p className="text-xs font-semibold text-emerald-700">{profileMsg}</p>}

          <button
            type="submit"
            disabled={savingProfile}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
          >
            <UserCog className="h-4 w-4" />
            {savingProfile ? 'Saving...' : 'Save Profile'}
          </button>
        </form>

        <div className="mt-8">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Assigned Workspaces ({user.workspaces.length})</h3>
          <div className="space-y-2">
            {user.workspaces.map((ws) => (
              <div
                key={ws.workspaceId}
                className="flex items-center justify-between rounded-xl border border-slate-200 p-3"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900">{ws.workspaceName}</div>
                  <div className="text-xs text-slate-500">
                    {ws.schoolName ?? 'Platform'} • Role: {ws.roleName}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void handleWorkspaceChange(ws.workspaceId);
                    setProfileOpen(false);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    ws.workspaceId === user.activeWorkspaceId
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-teal-600 text-white hover:bg-teal-700'
                  }`}
                >
                  {ws.workspaceId === user.activeWorkspaceId ? 'Active' : 'Switch'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </DetailDrawer>
    </div>
    </WorkspaceLayerContext.Provider></PrintSchoolContext.Provider></PageModule.Provider>
  );
}

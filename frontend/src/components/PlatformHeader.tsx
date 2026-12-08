import { ThemeSwitch } from '../context/AppearanceContext';
import { useAuth } from '../context/AuthContext';
import { workspaceEntrance, workspaceName } from '../lib/workspaceEntrance';
import { CampusBrand } from './CampusBrand';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Blocks, Building2, Calculator, ChevronDown, GraduationCap, LayoutGrid, Mail, Menu, Settings2, X } from 'lucide-react';

const groups = [
  { label: 'Platform', links: [
    { to: '/#explore', label: 'ERP modules', icon: LayoutGrid },
    { to: '/downloads', label: 'School app downloads', icon: Blocks },
    { to: '/install', label: 'Licensed installer', icon: Settings2 },
  ] },
  { label: 'Schools', links: [
    { to: '/websites', label: 'School directory', icon: Building2 },
    { to: '/demo-school', label: 'Horizon demo school', icon: GraduationCap },
    { to: '/demo-school/fees', label: 'Fee calculator', icon: Calculator },
    { to: '/demo-school/contact', label: 'Contact the school', icon: Mail },
  ] },
];

export function PlatformHeader() {
  const {user} = useAuth();
  const [open, setOpen] = useState<string | null>(null);
  const header = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const dismissOutside = (event: Event) => {
      if (event.target instanceof Node && !header.current?.contains(event.target)) setOpen(null);
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(null);
        trigger.current?.focus();
      }
    };
    const breakpoint = window.matchMedia('(min-width: 48rem)');
    const dismiss = () => setOpen(null);
    document.addEventListener('pointerdown', dismissOutside);
    document.addEventListener('focusin', dismissOutside);
    document.addEventListener('keydown', dismissOnEscape);
    breakpoint.addEventListener('change', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside);
      document.removeEventListener('focusin', dismissOutside);
      document.removeEventListener('keydown', dismissOnEscape);
      breakpoint.removeEventListener('change', dismiss);
    };
  }, [open]);

  const toggle = (name: string, button: HTMLButtonElement) => {
    trigger.current = button;
    setOpen(current => current === name ? null : name);
  };

  function links(group: typeof groups[number]) {
    return group.links.map(({ to, label, icon: Icon }) => (
      <Link key={to} to={to} onClick={() => setOpen(null)}
        className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-semibold text-slate-700 hover:bg-teal-50 hover:text-teal-900">
        <Icon aria-hidden="true" className="size-4 shrink-0 text-teal-700" />{label}
      </Link>
    ));
  }

  return (
    <header ref={header} className="sticky top-0 z-40 border-b border-slate-200 bg-white">
      <div className="mx-auto flex min-h-16 school-site-width items-center gap-1.5 px-2 sm:gap-4 sm:px-6 lg:px-8">
        <Link to="/" onClick={() => setOpen(null)} className="me-auto flex items-center gap-2 whitespace-nowrap">
          <CampusBrand size={38}/>
          <span className="text-xs font-extrabold tracking-tight text-slate-900 sm:text-base">Multi-School ERP</span>
        </Link>
        <nav aria-label="Platform navigation" className="hidden items-center gap-1 md:flex">
          {groups.map(group => (
            <div className="relative" key={group.label}>
              <button type="button" aria-expanded={open === group.label} aria-controls={'nav-' + group.label}
                onClick={event => toggle(group.label, event.currentTarget)}
                className="flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-bold text-slate-700 hover:bg-teal-50 aria-expanded:bg-teal-50">
                {group.label}<ChevronDown aria-hidden="true" className="size-4" />
              </button>
              <div id={'nav-' + group.label} hidden={open !== group.label} className="absolute end-0 top-full mt-1 w-60 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
                {links(group)}
              </div>
            </div>
          ))}
        </nav>
        <ThemeSwitch/>
        <Link to={user ? workspaceEntrance(user) : "/login"} className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full bg-[#0D6E7D] px-3.5 text-xs font-bold text-white hover:bg-teal-800 sm:px-5 sm:text-sm">
          {user ? workspaceName(user) : 'Sign in'}<ArrowRight aria-hidden="true" className="hidden size-4 sm:block" />
        </Link>
        <button type="button" aria-label={open === 'mobile' ? 'Close navigation' : 'Open navigation'} aria-expanded={open === 'mobile'} aria-controls="platform-mobile"
          onClick={event => toggle('mobile', event.currentTarget)} className="grid size-10 shrink-0 place-items-center rounded-xl border border-slate-200 md:hidden">
          {open === 'mobile' ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>
      <nav id="platform-mobile" aria-label="Mobile navigation" hidden={open !== 'mobile'} data-lenis-prevent
        className="absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-auto border-y border-slate-200 bg-white p-3 shadow-xl md:hidden">
        {groups.map(group => (
          <div key={group.label} className="mx-auto max-w-lg pb-2">
            <p className="px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-teal-800">{group.label}</p>
            {links(group)}
          </div>
        ))}
      </nav>
    </header>
  );
}

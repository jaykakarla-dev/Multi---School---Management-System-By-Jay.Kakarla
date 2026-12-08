import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentType } from 'react';
import { BookOpenCheck, Bus, ChartColumn, ChevronDown, ChevronRight, Settings, Users } from 'lucide-react';
import { WorkspaceLink } from '../lib/workspaceNavigation';

export interface WorkspaceDestination {
  to: string;
  label: string;
  group: 'OVERVIEW' | 'PEOPLE' | 'ACADEMICS' | 'ATTENDANCE' | 'FINANCE' | 'ADMIN';
  icon: ComponentType<{size?: number; className?: string}>;
}
type Group = {groupKey: WorkspaceDestination['group']; title: string; items: WorkspaceDestination[]};
const icons = {PEOPLE: Users, ACADEMICS: BookOpenCheck, ATTENDANCE: Bus, FINANCE: ChartColumn, ADMIN: Settings};

export function WorkspaceNavigation({groups, active, collapsed, drawer, onNavigate}: {
  groups: Group[]; active?: WorkspaceDestination; collapsed: boolean; drawer: boolean; onNavigate: () => void;
}) {
  const id = useId();
  const [open, setOpen] = useState<string | null>(drawer ? active?.group ?? null : null);
  const [position, setPosition] = useState({left: 0, top: 0});
  const nav = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const pinned = useRef(false);
  const close = () => { window.clearTimeout(timer.current); pinned.current = false; setOpen(null); };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useLayoutEffect(() => {
    if (!open || drawer || !trigger.current) return;
    const button = trigger.current;
    const rail = button.closest('aside');
    const menu = nav.current?.querySelector<HTMLElement>('.atlas-flyout');
    if (!rail || !menu) return;
    const place = () => {
      const rect = rail.getBoundingClientRect(), row = button.getBoundingClientRect();
      const left = getComputedStyle(button).direction === 'rtl' ? rect.left - menu.offsetWidth - 4 : rect.right + 4;
      setPosition({left: Math.max(6, Math.min(left, innerWidth - menu.offsetWidth - 6)),
        top: Math.max(6, Math.min(row.top, innerHeight - menu.offsetHeight - 6))});
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(rail); observer.observe(menu);
    window.addEventListener('resize', place);
    const scroller = nav.current;
    scroller?.addEventListener('scroll', close);
    return () => { observer.disconnect(); window.removeEventListener('resize', place); scroller?.removeEventListener('scroll', close); };
  }, [open, drawer]);
  useEffect(() => {
    if (!open || drawer) return;
    const outside = (e: Event) => { if (!nav.current?.contains(e.target as Node)) close(); };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (nav.current?.contains(document.activeElement)) trigger.current?.focus();
      close();
    };
    document.addEventListener('pointerdown', outside); document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('focusin', outside); document.removeEventListener('keydown', escape); };
  }, [open, drawer]);
  const visit = () => { close(); onNavigate(); };
  const link = (item: WorkspaceDestination, compact = false) =>
    <WorkspaceLink key={item.to} to={item.to} className="atlas-destination" aria-label={item.label}
      title={compact ? item.label : undefined} aria-current={active?.to === item.to ? 'page' : undefined} onClick={visit}>
      <item.icon size={17}/>{!compact && <span>{item.label}</span>}
    </WorkspaceLink>;
  return <nav ref={nav} aria-label="Workspace modules" data-lenis-prevent className="atlas-module-nav min-h-0 flex-1 overflow-y-auto overscroll-contain">
    {groups.map(({groupKey, title, items}) => {
      if (groupKey === 'OVERVIEW' || items.length === 1) return <div key={groupKey} onPointerEnter={close}>{link(items[0], collapsed)}</div>;
      const Icon = icons[groupKey], expanded = open === groupKey, current = active?.group === groupKey;
      const menuId = id + groupKey;
      return <div className="atlas-nav-section" key={groupKey}
        onPointerLeave={() => { if (!drawer && !pinned.current) { window.clearTimeout(timer.current); timer.current = window.setTimeout(close, 200); } }}
        onBlur={e => { if (!drawer && expanded && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) close(); }}>
        <button type="button" className="atlas-section-trigger" data-active={current} aria-label={title}
          aria-expanded={expanded} aria-controls={expanded ? menuId : undefined}
          onPointerEnter={e => {
            if (drawer || e.pointerType !== 'mouse') return;
            window.clearTimeout(timer.current);
            if (!expanded) pinned.current = false;
            trigger.current = e.currentTarget; setOpen(groupKey);
          }}
          onClick={e => {
            trigger.current = e.currentTarget;
            if (expanded && (drawer || pinned.current)) { close(); return; }
            window.clearTimeout(timer.current); pinned.current = true; setOpen(groupKey);
            if (!drawer && e.detail === 0) requestAnimationFrame(() => document.getElementById(menuId)?.querySelector('a')?.focus());
          }}>
          <Icon size={18}/>{!collapsed && <><span>{title}{current && <small>{active.label}</small>}</span>
            {drawer ? <ChevronDown size={14} className={expanded ? 'rotate-180' : ''}/> : <ChevronRight size={14} className="rtl:rotate-180"/>}</>}
        </button>
        {expanded && <div id={menuId} role="navigation" aria-label="Related workspace modules"
          className={drawer ? 'atlas-section-links' : 'atlas-flyout'} style={drawer ? undefined : position}
          onPointerEnter={() => window.clearTimeout(timer.current)}>
          {!drawer && <strong>{title}</strong>}{items.map(item => link(item))}
        </div>}
      </div>;
    })}
  </nav>;
}

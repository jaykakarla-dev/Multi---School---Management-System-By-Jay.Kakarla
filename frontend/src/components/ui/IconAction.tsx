import { useEffect, useState, type ButtonHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import type { LucideIcon } from 'lucide-react';
import type { LinkProps } from 'react-router-dom';
import { WorkspaceLink } from '../../lib/workspaceNavigation';
import { usePageAccess } from './PageAccess';
import type { PermissionAction } from '../../context/AuthContext';

type Props = {icon: LucideIcon; label: string; action?: PermissionAction; tone?: 'primary' | 'danger'} &
  (ButtonHTMLAttributes<HTMLButtonElement> & {to?: never} | LinkProps);

export function IconAction({icon: Icon, label, action, tone, className = '', ...props}: Props) {
  const allows = usePageAccess();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!anchor) return;
    const dismiss = () => setAnchor(null);
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    return () => { window.removeEventListener('scroll', dismiss, true); window.removeEventListener('resize', dismiss); };
  }, [anchor]);
  if (action && !allows(action)) return null;
  const reveal = (element: HTMLElement) => setAnchor(element);
  const hide = () => setAnchor(null);
  const shared = {
    className: 'atlas-icon-action ' + className, 'aria-label': label, 'data-tone': tone,
    onFocus: (e: React.FocusEvent<HTMLElement>) => reveal(e.currentTarget),
    onBlur: hide, onPointerEnter: (e: React.PointerEvent<HTMLElement>) => { if (e.pointerType === 'mouse') reveal(e.currentTarget); },
    onPointerLeave: hide, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Escape') hide(); },
  };
  const rect = anchor?.getBoundingClientRect();
  return <>{props.to !== undefined
    ? <WorkspaceLink {...props as LinkProps} {...shared}><Icon size={17} aria-hidden="true"/></WorkspaceLink>
    : <button type="button" {...props as ButtonHTMLAttributes<HTMLButtonElement>} {...shared}><Icon size={17} aria-hidden="true"/></button>}
    {anchor && rect && createPortal(<span aria-hidden="true" className="atlas-action-hint" ref={el => {
      if (!el) return;
      el.style.left = Math.max(6, Math.min(innerWidth - el.offsetWidth - 6, rect.left + (rect.width - el.offsetWidth) / 2)) + 'px';
      el.style.top = (rect.top > el.offsetHeight + 10 ? rect.top - el.offsetHeight - 6 : rect.bottom + 6) + 'px';
    }}>{label}</span>, anchor.closest('dialog[open]') ?? document.body)}
  </>;
}

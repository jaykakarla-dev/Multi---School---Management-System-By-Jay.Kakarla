import { IconAction } from './IconAction';
import { WorkspaceLayer } from './WorkspaceLayer';
import React, { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, X } from 'lucide-react';

export function DetailDrawer({
  open,
  title,
  subtitle,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <WorkspaceLayer>
    <AnimatePresence>
      {open && (
        <motion.div
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduced ? undefined : { opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex flex-col bg-white overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          {/* Full Left-to-Right Sticky Detailed Page Header */}
          <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur-md">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 sm:px-8 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <IconAction icon={ArrowLeft} label="Back" onClick={onClose}/>
                <div className="min-w-0">
                  <h2 className="text-base leading-tight sm:text-lg sm:text-xl font-black text-slate-900">{title}</h2>
                  {subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}
                </div>
              </div>
              <IconAction icon={X} label="Close detail view" onClick={onClose}/>
            </div>
          </header>

          {/* Spacious Left-to-Right Canvas Body */}
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="flex-1"
          >
            <div className="mx-auto w-full max-w-6xl px-4 sm:px-8 py-6">
              <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
                {children}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
    </WorkspaceLayer>
  );
}

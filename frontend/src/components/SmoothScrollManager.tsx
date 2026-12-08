import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

/**
 * Global smooth-scrolling controller powered by Lenis across every page,
 * nested scrollable container, anchor link, and React Router transition.
 */
export function SmoothScrollManager() {
  const { pathname, hash } = useLocation();
  const inWorkspace = /^\/(?:app|panel)(?:\/|$)/.test(pathname);
  const lenisRef = useRef<Lenis | null>(null);
  const firstRenderRef = useRef(true);

  useEffect(() => {
    if (inWorkspace) return;
    const lenis = new Lenis({
      autoRaf: true,
      smoothWheel: true,
      syncTouch: true,
      lerp: 0.1,
      duration: 1.05,
      anchors: { offset: -72 },
      allowNestedScroll: 'smooth',
      stopInertiaOnNavigate: true,
      respectReducedMotion: true,
      prevent: (node) =>
        node.tagName === 'SELECT' ||
        node.tagName === 'TEXTAREA' ||
        Boolean(node.closest('[data-lenis-prevent]')),
    });

    lenisRef.current = lenis;
    return () => {
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [inWorkspace]);

  useEffect(() => {
    if (inWorkspace) return;
    const lenis = lenisRef.current;
    const isInitial = firstRenderRef.current;
    firstRenderRef.current = false;

    const rafId = window.requestAnimationFrame(() => {
      lenis?.resize();

      if (hash) {
        const target = document.getElementById(hash.slice(1));
        if (target) {
          if (lenis) {
            lenis.scrollTo(target, { offset: -72, duration: 0.7 });
          } else {
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
          return;
        }
      }

      if (!isInitial && window.scrollY > 0) {
        if (lenis) {
          lenis.scrollTo(0, { duration: 0.5 });
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [pathname, hash, inWorkspace]);

  return null;
}

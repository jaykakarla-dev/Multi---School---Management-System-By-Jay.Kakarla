import { createContext, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { Moon, Sun } from 'lucide-react';
import { readAccents, workspacePalette, type AccentColors } from '../lib/appearance';

const query = '(prefers-color-scheme: dark)';
function savedMode(): boolean | null {
  try {
    const mode = localStorage.getItem('ms_erp_theme');
    return mode === 'dark' ? true : mode === 'light' ? false : null;
  } catch { return null; }
}
type Appearance = {
  dark: boolean;
  setDark: (value: boolean) => void;
  followsDevice: boolean;
  followDevice: () => void;
  accents: AccentColors;
  setAccents: (value: AccentColors) => void;
};
const Context = createContext<Appearance | null>(null);
export function useAppearance() {
  const state = useContext(Context);
  if (!state) throw new Error('AppearanceProvider is required');
  return state;
}
export function AppearanceProvider({children}: {children: ReactNode}) {
  const [mode, setMode] = useState(savedMode);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(query).matches);
  const [accents, updateAccents] = useState(readAccents);
  const dark = mode ?? systemDark;
  useEffect(() => {
    const media = window.matchMedia(query);
    const system = () => setSystemDark(media.matches);
    const stored = (event: StorageEvent) => {
      if (!event.key || event.key === 'ms_erp_theme') setMode(savedMode());
      if (!event.key || event.key === 'ms_erp_accents') updateAccents(readAccents());
    };
    system(); media.addEventListener('change',system); window.addEventListener('storage',stored);
    return () => {media.removeEventListener('change',system); window.removeEventListener('storage',stored);};
  }, []);
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('erp-dark', dark);
    root.dataset.theme = dark ? 'dark' : 'light';
    for (const [key, value] of Object.entries(workspacePalette(accents[dark ? 'dark' : 'light'], dark)))
      root.style.setProperty(key, String(value));
  }, [accents,dark]);
  const setDark = (value: boolean) => {
    setMode(value);
    try {localStorage.setItem('ms_erp_theme',value ? 'dark' : 'light');} catch { /* Session-only preference */ }
  };
  const followDevice = () => {
    setMode(null);
    try {localStorage.removeItem('ms_erp_theme');} catch { /* Session-only preference */ }
  };
  const setAccents = (value: AccentColors) => {
    updateAccents(value);
    try {localStorage.setItem('ms_erp_accents',JSON.stringify(value));} catch { /* Session-only preference */ }
  };
  return <Context.Provider value={{dark,setDark,accents,setAccents,followsDevice:mode===null,followDevice}}>{children}</Context.Provider>;
}
export function ThemeSwitch() {
  const {dark,setDark} = useAppearance();
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode';
  return <button type="button" className="atlas-theme-switch no-print" title={label} aria-label={label}
    onClick={()=>setDark(!dark)}>{dark ? <Sun size={18} aria-hidden/> : <Moon size={18} aria-hidden/>}</button>;
}

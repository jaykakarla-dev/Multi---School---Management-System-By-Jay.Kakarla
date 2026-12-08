import { WorkspaceLink as Link } from '../../lib/workspaceNavigation';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useOutletContext } from 'react-router-dom';
import { ChevronRight, Monitor, Moon, Sun } from 'lucide-react';
import { useAppearance } from '../../context/AppearanceContext';
import { useAuth } from '../../context/AuthContext';
import { SUPPORTED_LANGUAGES } from '../../i18n/translations';
import { defaultAccents, type AccentColors } from '../../lib/appearance';

export interface SettingsControls {
  autoHeader:boolean; setAutoHeader:(v:boolean)=>void;
  dark: boolean;
  setDark: (dark: boolean) => void;
  accents: AccentColors;
  setAccents: (colors: AccentColors) => void;
  openProfile: () => void;
}

export function SettingsPage() {
  const { autoHeader,setAutoHeader, dark, setDark, accents, setAccents, openProfile } = useOutletContext<SettingsControls>();
  const {followsDevice,followDevice} = useAppearance();
  const { user, language, setLanguage, can } = useAuth();
  const links = [
    ['Workspaces', 'workspaces', 'workspaces'], ['Roles and permissions', 'roles', 'roles'],
    ['Users and access', 'users', 'users'], ['Email and outbox', 'smtp', 'smtp'],
    ['Biometric and GPS devices', 'devices', 'devices'], [user?.userType === 'super_admin' ? 'Security and backups' : 'School audit trail', 'security', 'security'],
  ].filter(([, permission]) => can(permission, 'view'));
  if (user?.userType === 'super_admin') links.push(['Installation setup', 'security', 'install'], ['License keys', 'security', 'licenses']);
  const panel = 'rounded-2xl border border-slate-200 bg-white p-5 sm:p-6';
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <h1 className="text-2xl font-extrabold tracking-tight">Settings</h1>
      <section className={panel}>
        <h2 className="text-base font-bold">Campus Atlas appearance</h2><label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={autoHeader} onChange={e=>setAutoHeader(e.target.checked)}/>Hide the header when scrolling down</label>
        <p className="mt-1 text-sm text-slate-600">Appearance preferences are saved in this browser.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {([{ name: 'Use device setting', value: null, icon: Monitor }, { name: 'Light', value: false, icon: Sun }, { name: 'Dark', value: true, icon: Moon }]).map(({ name, value, icon: Icon }) =>
            <button key={name} aria-pressed={value===null ? followsDevice : !followsDevice && dark===value} onClick={() => value===null ? followDevice() : setDark(value)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-bold aria-pressed:border-teal-600 aria-pressed:bg-teal-50 aria-pressed:text-teal-800"><Icon className="size-4" />{name}</button>
          )}
        </div>
        <div className="my-4 grid gap-3 sm:grid-cols-2">
          {(['light', 'dark'] as const).map(mode =>
            <label key={mode} className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 text-sm font-semibold">
              {mode === 'light' ? 'Light mode accent' : 'Dark mode accent'}
              <input aria-label={mode + ' accent color'} type="color" value={accents[mode]} onChange={event => setAccents({ ...accents, [mode]: event.target.value })} className="size-9 cursor-pointer rounded border-0 bg-transparent" />
            </label>
          )}
        </div>
        <button className="min-h-11 text-sm font-semibold text-teal-700 underline underline-offset-4" onClick={() => setAccents({ ...defaultAccents })}>Restore default colors</button>
      </section>
      <section className={panel}>
        <h2 className="text-base font-bold">Account and language</h2>
        <button onClick={openProfile} className="mt-3 flex min-h-11 w-full items-center gap-3 text-start text-sm font-semibold"><Monitor className="size-4 text-teal-700" />{user?.fullName}<ChevronRight className="ms-auto size-4" /></button>
        <label className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">Interface language
          <SearchableSelect className="min-h-11 rounded-lg border border-slate-200 bg-white px-3" value={language} onChange={event => void setLanguage(event.target.value)}>
            {SUPPORTED_LANGUAGES.map(l => <option key={l.code} value={l.code}>{l.nativeName}</option>)}
          </SearchableSelect>
        </label>
      </section>
      {links.length > 0 && <section className={panel}><h2 className="mb-2 text-base font-bold">Administration</h2>
        <div className="grid gap-x-6 sm:grid-cols-2">{links.map(([label, , path]) =>
          <Link key={path} to={'/app/' + path} className="flex min-h-12 items-center justify-between border-b border-slate-100 text-sm font-semibold hover:text-teal-700">{label}<ChevronRight className="size-4" /></Link>
        )}</div>
      </section>}
    </div>
  );
}

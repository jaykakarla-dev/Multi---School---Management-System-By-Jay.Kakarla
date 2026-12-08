import { ThemeSwitch } from '../context/AppearanceContext';
import {workspaceEntrance} from '../lib/workspaceEntrance';
import { CampusBrand } from '../components/CampusBrand';
import { BreadcrumbTrail } from '../components/ui/BreadcrumbTrail';
import './login.css';
import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, KeyRound, Lock, Mail, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';

interface DemoAccount {
  role: string;
  email: string;
  workspace: string;
  encryptedMode?: boolean;
}

type SchoolLogin = {id:number;name:string;home:string;email?:string};
export function LoginPage({school, showBreadcrumb = true}:{school?:SchoolLogin; showBreadcrumb?:boolean}) {
  const { login, demoLogin, user, logout } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();
  const next = typeof state?.from === 'string' && /^\/(?:app|panel)(?:\/|[?#]|$)/.test(state.from) ? state.from : user ? workspaceEntrance(user) : '/app/dashboard';

  const [email, setEmail] = useState('');
  const [reveal,setReveal] = useState(false);
  const canEnter = !school || user?.activeWorkspace?.schoolId === school.id;
  const [password, setPassword] = useState('');
  const [licenseKey, setLicenseKey] = useState('');
  const [installMode, setInstallMode] = useState<'demo_preview' | 'installed_licensed'>('demo_preview');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlightRef = useRef(false);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);

  useEffect(() => {
    if (user && canEnter) {
      navigate(next, { replace: true });
    }
  }, [user, canEnter, navigate, next]);

  useEffect(() => {
    if(!school) apiRequest<{ accounts: DemoAccount[] }>('/api/v1/auth/demo-accounts')
      .then((res) => setDemoAccounts(res.accounts))
      .catch(() => setDemoAccounts([]));
    apiRequest<{ installMode: 'demo_preview' | 'installed_licensed' }>('/api/v1/install/status')
      .then((res) => setInstallMode(res.installMode))
      .catch(() => {});
  }, [school?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setError(null);
    setBusy(true);
    try {
      await login(email.trim(), password, licenseKey || undefined,school?.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  };

  const quickLogin = async (acc: DemoAccount) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setError(null);
    setBusy(true);
    try {
      await demoLogin(acc.email);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Quick demo login failed');
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  };

  return (
    <div className={'atlas-login'+(school?' school-login':'')}>
      <div className="login-top"><Link to={school?.home || '/'} className="setup-brand"><CampusBrand/><span>Campus Atlas<small>{school?.name || 'Multi-School ERP'}</small></span></Link>
        <ThemeSwitch/>
        <Link to="/install" className="setup-return"><KeyRound size={16}/> Installation</Link></div>
      <div className="login-grid"><aside className="login-photo">
        <div><h2>{school?.name || 'Your school workspace'}</h2>
        <p>{school ? 'Access classes, attendance and school services with your assigned account.' : 'Open the school, staff or family workspace assigned to your account.'}</p></div>
      </aside>
      <section className="login-form">
        {showBreadcrumb && <BreadcrumbTrail items={[{label:school?.name||'Home',to:school?.home||'/'},{label:'Sign in'}]}/>}
        <h1>Sign in</h1>
        <p>{school ? 'Use your '+school.name+' account.' : 'Use your school or platform account.'}</p>
        {user && !canEnter ? <div role="status"><p>You are signed in to {user.activeWorkspace?.workspaceName}. Switch accounts to open this school.</p><button className="app-panel" onClick={()=>void logout()}>Switch account</button></div> : <>
          {error && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-bold text-slate-700 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-email" autoComplete="username" placeholder="you@school.edu"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 ps-10 pe-4 py-2.5 text-sm focus:border-indigo-600 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-bold text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-password" autoComplete="current-password"
                  type={reveal ? "text" : "password"}
                  required
                  style={{paddingInlineEnd:"3rem"}} value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 ps-10 pe-4 py-2.5 text-sm focus:border-indigo-600 focus:bg-white focus:outline-none"
                />
                <button className="login-reveal" type="button" aria-label={reveal?'Hide password':'Show password'} onClick={()=>setReveal(!reveal)}>{reveal?<EyeOff size={17}/>:<Eye size={17}/>}</button></div>
            </div>

            <details><summary className="text-sm cursor-pointer font-semibold">Use a license key</summary>
              <label htmlFor="login-license" className="block text-xs font-bold text-slate-700 mb-1.5">
                16-Digit User License Key <span className="text-slate-400 font-normal">(Optional key match check)</span>
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-license"
                  type="text"
                  value={licenseKey}
                  onChange={(e) => setLicenseKey(e.target.value)}
                  placeholder="XXXX-XXXX-XXXX-XXXX"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 ps-10 pe-4 py-2.5 text-sm font-mono focus:border-indigo-600 focus:bg-white focus:outline-none"
                />
              </div>
            </details>

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50 transition"
            >
              <KeyRound className="h-4 w-4" />
              <span>{busy ? 'Signing in…' : 'Sign in'}</span>
            </button>
          </form>

</>}
        {school?.email && <p className="text-sm">School support <a href={'mailto:'+school.email}>{school.email}</a></p>}
        {!school && demoAccounts.length > 0 && installMode==='demo_preview' && <section className="login-demos">
          <h2>Try a demo workspace</h2><div>{demoAccounts.map(acc=><button type="button" disabled={busy} key={acc.email} onClick={()=>void quickLogin(acc)}><span><strong>{acc.role}</strong><small>{acc.email}</small></span><ArrowRight size={15}/></button>)}</div></section>}
      </section></div>
    </div>
  );
}

export function SchoolLoginDirectory(){
  const {schoolSlug}=useParams();
  const [school,setSchool]=useState<SchoolLogin|null>(null);
  const [error,setError]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    setError(false);setSchool(null);
    apiRequest<{schools:{id:number;name:string;slug:string;email:string}[]}>('/api/v1/public/school-showcase',{signal:controller.signal}).then(response=>{
      if(controller.signal.aborted)return;
      const match=response.schools.find(item=>item.slug===schoolSlug);
      if(match)setSchool({id:match.id,name:match.name,email:match.email,home:'/schools/'+match.slug+'/downloads'});else setError(true);
    }).catch(()=>{if(!controller.signal.aborted)setError(true);});
    return ()=>controller.abort();
  },[schoolSlug]);
  return school ? <LoginPage school={school}/> : <section className="p-8" role="status">{error?'School unavailable.':'Loading school sign-in…'} {error && <Link to="/downloads" className="underline">School directory</Link>}</section>;
}

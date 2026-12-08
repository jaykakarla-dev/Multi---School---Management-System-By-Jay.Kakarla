import { SearchableSelect } from './ui/SearchableSelect';
import { useEffect, useState, type CSSProperties } from 'react';
import { WorkspaceLink as Link } from '../lib/workspaceNavigation';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, BookOpen, BriefcaseBusiness, BusFront, Download, Fingerprint, Globe, LayoutDashboard, Smartphone, UserRound, UsersRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { PlatformHeader } from './PlatformHeader';

type Site = { slug: string; name: string; school_name?: string | null; school_code?: string; school_slug?:string; school_id: number | null; custom_domain?: string; school_domain?: string; schoolOnly?: boolean };
const apps = [
  { role: 'Families', name: 'Parent & student', text: 'Schoolwork, attendance and bus updates for your family.', icon: UsersRound, detail: BookOpen, color: '#17684e', wash: '#d9f4e7', file: 'apk/parent-student', scheme: 'family' },
  { role: 'School team', name: 'Staff & admin', text: 'Class registers, school records and staff workspaces.', icon: BriefcaseBusiness, detail: UserRound, color: '#185c7d', wash: '#dceff8', file: 'apk/staff-admin', scheme: 'staff' },
  { role: 'Transport', name: 'Driver GPS', text: 'Share bus location from the driver’s phone during a trip.', icon: BusFront, detail: Smartphone, color: '#985315', wash: '#ffedcf', file: 'apk/driver-gps', scheme: 'driver' },
  { role: 'Attendance', name: 'Biometric agent', text: 'Send attendance records from a Windows workstation.', icon: Fingerprint, detail: LayoutDashboard, color: '#9a4150', wash: '#fae3e6', file: 'biometric-agent.exe', scheme: '' },
];

function downloadPath(site:Pick<Site,'slug'|'schoolOnly'>) { return (site.schoolOnly ? '/schools/' : '/sites/') + encodeURIComponent(site.slug) + '/downloads'; }
export function AppDownloads({ site, compact = false, chooseSchool }: { site?: Pick<Site,'slug'|'name'|'school_name'|'schoolOnly'>; compact?: boolean; chooseSchool?:()=>void }) {
  const {user,can}=useAuth();
  const [restricted,setRestricted]=useState<string[]|null>(null),[error,setError]=useState(''),[retry,setRetry]=useState(0);
  useEffect(()=>{const c=new AbortController();setError('');
    apiRequest<{restricted:string[]}>('/api/v1/downloads/policy',{signal:c.signal}).then(r=>setRestricted(r.restricted)).catch(e=>{if(!c.signal.aborted)setError(e.message);});return ()=>c.abort();
  },[retry]);
  const download = async(file:string) => {
    try{
      const res=await apiRequest<Response>('/api/v1/downloads/'+file,{raw:true});
      const url=URL.createObjectURL(await res.blob()),a=document.createElement('a');
      a.href=url;a.download=file.endsWith('.exe')?'MultiSchoolBiometricAgent.exe':'multischoolerp-'+file.slice(4)+'.apk';a.click();
      window.setTimeout(()=>URL.revokeObjectURL(url),30000);
    }catch(e){setError(e instanceof Error?e.message:'Download failed.');}
  };
  const Heading = compact ? 'h2' : 'h1';
  const schoolUrl = site ? new URL(downloadPath(site), window.location.origin).href : '';
  return <div className="mx-auto school-site-width px-5 py-9 sm:py-14">
    <Heading className="text-3xl font-extrabold tracking-tight sm:text-4xl">{compact ? 'Apps for your school' : 'School app downloads'}</Heading>
    <p className="mb-6 mt-2 text-slate-600">{site ? site.school_name || site.name : 'Choose the app for your role.'}</p>
    {error && <p role="alert">{error} <button onClick={()=>setRetry(v=>v+1)}>Retry</button></p>}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{apps.map(a => <article key={a.file} style={{'--tile-color':a.color,'--tile-wash':a.wash} as CSSProperties} className="app-tile depth-card flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white">
      <div className="app-art" aria-hidden="true"><div className="app-emblem"><a.icon size={44} strokeWidth={1.65}/><span><a.detail size={16}/></span></div></div>
      <div className="flex flex-1 flex-col p-5"><p className="text-xs font-bold text-slate-600">{a.role} · {a.scheme ? 'Android' : 'Windows x64'}</p><h2 className="mt-1 text-xl font-extrabold">{a.name}</h2><p className="mb-5 mt-2 flex-1 text-sm text-slate-600">{a.text}</p>
        {site ? <>{restricted===null ? <small>Checking download access…</small> : restricted.includes(a.file.replace('apk/','').replace('.exe','')) ?
          !user ? <Link className="app-action" to={downloadPath(site).replace(/downloads$/,'login')} state={{from:'/app/downloads'}}>Sign in to download</Link>
          : can('app_'+a.file.replace('apk/','').replace('.exe',''),'export') ? <button className="app-action" onClick={()=>void download(a.file)}><Download size={16}/>Download {a.scheme?'APK':'EXE'}</button> : <span>Download permission required</span>
          : <a download href={'/api/v1/downloads/' + a.file} className="app-action"><Download size={16}/>Download {a.scheme ? 'APK' : 'EXE'}</a>}
          {a.scheme && <a className="mt-3 text-center text-sm font-bold underline underline-offset-4" href={'multischool-' + a.scheme + '://connect?school=' + encodeURIComponent(schoolUrl)}>Connect installed app</a>}{!a.scheme && <a className="mt-3 text-center text-sm font-bold underline underline-offset-4" href="#school-app-connection">Windows setup details</a>}</> : chooseSchool ? <button className="app-action" onClick={chooseSchool}>Choose school <ArrowRight size={16}/></button> : <Link className="app-action" to="/downloads">Choose school <ArrowRight size={16}/></Link>}
      </div></article>)}</div>
    {site && <div id="school-app-connection" className="mt-5 rounded-2xl border border-slate-200 p-5 text-sm"><h2 className="font-bold">Connect to this school</h2><p className="mt-1 text-slate-600">On Android, install the APK, then open “Connect installed app” on the phone. On Windows, enter the server address and the device key issued to this school.</p>{user?.userType==='super_admin' && <Link className="underline" to="/app/licenses#windows-device-key">Open Windows device keys</Link>}<div className="mt-2 break-all font-mono">{window.location.origin}</div>
      {['localhost','127.0.0.1'].includes(location.hostname) && <p className="mt-2 text-slate-600">This address is local to this computer. On a phone, open the school’s reachable HTTPS domain to connect.</p>}</div>}
    <div className="mt-5 flex flex-wrap gap-3"><Link className="app-panel" to={site?.schoolOnly ? '/websites' : site ? '/sites/' + site.slug : '/demo-school'}><Globe size={18}/>{site?.schoolOnly ? "School directory" : "School website"}</Link><Link className="app-panel" to={site ? (site.schoolOnly?'/schools/':'/sites/')+site.slug+'/login' : '/app/dashboard'} state={{from:'/app/dashboard'}}><LayoutDashboard size={18}/>Staff workspace</Link><Link className="app-panel" to={site ? (site.schoolOnly?'/schools/':'/sites/')+site.slug+'/login' : '/app/kids-portal'} state={{from:'/app/kids-portal'}}><UsersRound size={18}/>Family portal</Link></div>
  </div>;
}

export function DownloadDirectory({ mode = 'public' }: { mode?: 'public'|'erp'|'demo' }) {
  const {user} = useAuth();
  const navigate = useNavigate();
  const {schoolSlug} = useParams();
  const [sites,setSites] = useState<Site[]>([]);
  const [state,setState] = useState('loading');
  const [retry,setRetry] = useState(0);
  const schoolId = mode === 'erp' ? user?.activeWorkspace?.schoolId ?? user?.schoolId : null;
  useEffect(() => {
    const controller = new AbortController();
    setState('loading');
    fetch('/api/v1/public/websites', {signal:controller.signal}).then(async r => {
      if (!r.ok) throw Error();
      const { websites,schools } = await r.json() as {websites:Site[];schools:Array<{id:number;name:string;code:string;slug:string;domain:string|null}>};
      const standalone:Site[]=schools.filter(sc=>!websites.some(w=>w.school_id===sc.id)).map(sc=>({slug:sc.slug,name:sc.name,school_id:sc.id,school_code:sc.code,school_domain:sc.domain ?? undefined,schoolOnly:true}));
      const available = [...websites,...standalone].filter(s => s.school_id && (!schoolId || s.school_id === schoolId) && (mode !== 'demo' || s.school_code === 'HORIZON'));
      const host=location.hostname.toLowerCase();
      const matching=available.find(s=>s.custom_domain?.toLowerCase() === host) || available.find(s=>s.school_domain?.toLowerCase() === host);
      const destination = schoolSlug ? available.find(s=>!s.schoolOnly && s.school_slug===schoolSlug) : matching;
      if (mode === 'public' && destination && !controller.signal.aborted) navigate(downloadPath(destination),{replace:true});
      if (!controller.signal.aborted) {setSites(available);setState('ready');}
    }).catch(() => {if (!controller.signal.aborted) setState('error')});
    return () => controller.abort();
  },[schoolId,mode,retry,navigate,schoolSlug]);
  const [selected,setSelected] = useState('');
  const site = (schoolSlug ? sites.find(s=>s.slug===schoolSlug && s.schoolOnly) : sites.find(s => s.slug === selected)) || (mode !== 'public' ? sites[0] : undefined);
  const chooseSchool = () => document.getElementById('download-school')?.focus();
  return <>{mode === 'public' && <PlatformHeader/>}<div className="mx-auto school-site-width px-5 pt-8"><label htmlFor="download-school" className="block text-sm font-bold">School website</label><SearchableSelect id="download-school" aria-label="School website" className="mt-2 block w-full max-w-xl rounded-xl border border-slate-300 bg-white p-3" value={site?.slug ?? ''} onChange={e => mode === 'public' ? navigate(downloadPath(sites.find(s=>s.slug===e.target.value)!)) : setSelected(e.target.value)}><option value="" disabled>Choose a school website</option>{sites.map(s => <option key={s.slug} value={s.slug}>{s.school_name || s.name} · {s.name}</option>)}</SearchableSelect></div>
    {state === 'error' ? <p role="alert" className="mx-auto school-site-width p-5">School directory unavailable. <button className="underline" onClick={() => setRetry(v=>v+1)}>Retry</button></p> : state === 'loading' ? <p role="status" className="mx-auto school-site-width p-5">Loading schools…</p> : sites.length === 0 ? <p className="mx-auto school-site-width p-5">No schools are available for this workspace.</p> : site ? <AppDownloads site={site}/> : schoolSlug ? <p className="p-5">School unavailable.</p> : <AppDownloads chooseSchool={chooseSchool}/>}</>;
}

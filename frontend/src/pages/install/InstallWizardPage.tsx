import { ThemeSwitch } from '../../context/AppearanceContext';
import { WorkspaceLink as Link, useWorkspaceNavigate as useNavigate } from '../../lib/workspaceNavigation';
import './install.css';
import { CampusBrand } from '../../components/CampusBrand';
import { BreadcrumbTrail } from '../../components/ui/BreadcrumbTrail';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import React, { useEffect, useState } from 'react';
import { useMatch, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2, Fingerprint, Network, Server, CircleAlert, LoaderCircle, BadgeCheck,
  CheckCircle2,
  Database,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';

type StepSlug = 'welcome' | 'database' | 'school' | 'license' | 'developer-key' | 'complete';

const STEPS: Array<{ slug: StepSlug; num: number; title: string; path: string }> = [
  { slug: 'welcome', num: 1, title: 'System checks', path: '/install' },
  { slug: 'database', num: 2, title: 'Database', path: '/install/database' },
  { slug: 'school', num: 3, title: 'School details', path: '/install/school' },
  { slug: 'license', num: 4, title: 'Customer license', path: '/install/license' },
  { slug: 'developer-key', num: 5, title: 'Developer approval', path: '/install/developer-key' },
  { slug: 'complete', num: 6, title: 'Review & activate', path: '/install/complete' },
];

interface InstallStatusResponse {
  installMode: 'demo_preview' | 'installed_licensed';
  organizationName: string;
  domainHost: string;
  installedByEmail: string | null;
  installedAt: string | null;
  sealValid: boolean;
  developerKeyPresent: boolean;
  checks: {
    databaseConnected: boolean;
    databaseVersion: string;
    aes256GcmReady: boolean;
    scryptKdfReady: boolean;
    rsaOaepLoginReady: boolean;
    bruteForceGuardActive: boolean;
    developerKeyPresent: boolean;
  };
}

export function InstallWizardPage() {
  const { step } = useParams<{ step?: string }>();
  const routerNavigate = useNavigate();
  const embedded = Boolean(useMatch('/:area/install/:step?'));
  const setupPath = (path: string) => embedded && path.startsWith('/install') ? '/app' + path : path;
  const navigate = (path: string) => routerNavigate(setupPath(path));

  const currentSlug: StepSlug =
    STEPS.some((s) => s.slug === step) ? (step as StepSlug) : 'welcome';
  const currentIdx = STEPS.findIndex((s) => s.slug === currentSlug);

  const [status, setStatus] = useState<InstallStatusResponse | null>(null);
  const [dbTest, setDbTest] = useState<{ connected: boolean; databaseName: string; serverVersion: string; tablesCount: number } | null>(null);

  const [schoolForm, setSchoolForm] = useState({
    organizationName: '',
    schoolCode: '',
    officialEmail: '',
    phone: '',
    domainHost: window.location.host,
    websiteTemplate: 'edukids' as 'edukids' | 'discovery-house' | 'little-minds' | 'kiden',
    adminName: '',
  });

  const [licenseForm, setLicenseForm] = useState({
    boundEmail: '',
    licenseKey: '',
  });
  const [licenseVerified, setLicenseVerified] = useState<{
    licenseKeyId: number;
    boundEmail: string;
    schoolName: string;
    maskedKey: string;
  } | null>(null);

  const [devKeyInput, setDevKeyInput] = useState('');
  const [devVerified, setDevVerified] = useState<{
    developerKeyId: number;
    maskedKey: string;
    installAuthToken: string;
  } | null>(null);

  const [completedCert, setCompletedCert] = useState<{
    organizationName: string;
    maskedLicenseKey: string;
    maskedDeveloperKey: string;
    verifiedSeal: boolean;
  } | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [checking, setChecking] = useState(true);
  const [statusError, setStatusError] = useState(false);
  const [schoolReviewed,setSchoolReviewed] = useState(false);
  useEffect(() => { setInfo(null); setError(null); }, [currentSlug]);
  const refreshStatus = () => {
    setStatusError(false);
    setChecking(true);
    apiRequest<InstallStatusResponse>('/api/v1/install/status')
      .then(setStatus)
      .catch(() => { setStatus(null); setStatusError(true); }).finally(() => setChecking(false));
  };

  useEffect(() => {
    refreshStatus();
  }, []);

  const handleTestDb = async () => {
    setBusy(true);
    setError(null);
    setDbTest(null);
    setInfo(null);
    try {
      const res = await apiRequest<{ connected: boolean; databaseName: string; serverVersion: string; tablesCount: number }>(
        '/api/v1/install/test-db',
        { method: 'POST', body: JSON.stringify({}) }
      );
      setDbTest(res);
      setInfo(`Database "${res.databaseName}" connected cleanly (${res.tablesCount} tables).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Database connection check failed');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const res = await apiRequest<{
        verified: boolean;
        licenseKeyId: number;
        boundEmail: string;
        schoolName: string;
        maskedKey: string;
      }>('/api/v1/install/verify-license', {
        method: 'POST',
        body: JSON.stringify(licenseForm),
      });
      setLicenseVerified(res);
      setInfo(`Matched 16-digit key ${res.maskedKey} for ${res.boundEmail}. Proceed to Developer Key.`);
    } catch (err) {
      setLicenseVerified(null);
      setError(err instanceof Error ? err.message : '16-digit license verification failed');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyDeveloperKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (!licenseVerified) {
        throw new Error('Verify your User-Matched 16-Digit Key on Step 4 before verifying Developer Key.');
      }
      const res = await apiRequest<{
        verified: boolean;
        developerKeyId: number;
        maskedKey: string;
        installAuthToken: string | null;
      }>('/api/v1/install/verify-developer-key', {
        method: 'POST',
        body: JSON.stringify({
          developerKey: devKeyInput,
          boundEmail: licenseVerified.boundEmail,
          licenseKeyId: licenseVerified.licenseKeyId,
        }),
      });
      if (!res.installAuthToken) {
        throw new Error('Signed installation authorization token was not issued.');
      }
      setDevVerified({
        developerKeyId: res.developerKeyId,
        maskedKey: res.maskedKey,
        installAuthToken: res.installAuthToken,
      });
      setInfo(`Developer Key verified (${res.maskedKey}). Installation unlocked.`);
    } catch (err) {
      setDevVerified(null);
      setError(err instanceof Error ? err.message : 'Developer Key verification failed');
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteInstall = async () => {
    if (!licenseVerified || !devVerified) {
      setError('Both a valid 16-Digit User License Key and Developer Key are mandatory before installation.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{
        installed: boolean;
        organizationName: string;
        maskedLicenseKey: string;
        maskedDeveloperKey: string;
        verifiedSeal: boolean;
      }>('/api/v1/install/complete', {
        method: 'POST',
        body: JSON.stringify({
          ...schoolForm,
          boundEmail: licenseForm.boundEmail,
          licenseKey: licenseForm.licenseKey,
          developerKey: devKeyInput,
          installAuthToken: devVerified.installAuthToken,
        }),
      });
      setCompletedCert(res);
      setInfo('Installation sealed cleanly in XAMPP MariaDB with HMAC-SHA512 integrity verification!');
      refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Installation failed');
    } finally {
      setBusy(false);
    }
  };

  const checks = [
    {label:'Database connection', icon:Database, ok:status?.checks.databaseConnected, sub:status?.checks.databaseVersion || 'MariaDB'},
    {label:'Data encryption', icon:Lock, ok:status?.checks.aes256GcmReady, sub:'AES-256-GCM'},
    {label:'Password protection', icon:Fingerprint, ok:status?.checks.scryptKdfReady, sub:'Scrypt key derivation'},
    {label:'Secure sign-in', icon:ShieldCheck, ok:status?.checks.rsaOaepLoginReady, sub:'RSA-OAEP credentials'},
    {label:'Sign-in rate limit', icon:Network, ok:status?.checks.bruteForceGuardActive, sub:'Repeated attempt protection'},
    {label:'Developer key', icon:KeyRound, ok:status?.checks.developerKeyPresent, sub:'Platform registration'}
  ];
  const verified = checks.filter(c=>c.ok).length;
  const complete = [verified === checks.length, !!dbTest?.connected, schoolReviewed, !!licenseVerified, !!devVerified, !!completedCert];
  return (
    <div className="erp-setup">
      <header className="setup-header">
        <div><Link to="/" className="setup-brand"><CampusBrand/><span>Campus Atlas<small>Multi-School ERP</small></span></Link>
        {!embedded && <ThemeSwitch/>}<Link className="setup-return" to={embedded ? '/app/dashboard' : '/login'}>{embedded ? 'Back to workspace' : 'Sign in'} <ArrowRight size={16}/></Link></div>
      </header>
      <main className="setup-main">
        {!embedded && <BreadcrumbTrail items={[{label:'Home',to:'/'},{label:'Installation',to:'/install'},{label:STEPS[currentIdx].title}]}/>}
        <div className="setup-layout">
          <aside className="setup-rail">
            <div className="setup-rail-title"><span><Server size={19}/></span><h2>Installation guide</h2></div>
            <p>Connect your school and activate its workspace.</p>
            <nav aria-label="Installation steps"><ol>{STEPS.map((item,i)=><li key={item.slug}>
              <Link aria-current={i===currentIdx?'step':undefined} to={setupPath(item.path)}><span className="step-index">{complete[i] ? <CheckCircle2 size={18} aria-label="Verified"/> : String(i+1).padStart(2,'0')}</span>{item.title}</Link>
            </li>)}</ol></nav>
            <div className="setup-mode"><ShieldCheck size={16}/>{status ? status.installMode==='installed_licensed' ? status.sealValid ? 'Licensed installation' : 'Review installation integrity' : 'Preview workspace' : 'Checking installation'}</div>
          </aside>
          <section className="setup-stage" aria-label={STEPS[currentIdx].title}>
            <div className="setup-progress"><span>Step {currentIdx+1} of {STEPS.length}</span><progress aria-label="Current installation step" value={currentIdx+1} max={STEPS.length}/></div>
            {statusError && <div role="alert" className="setup-warning">Couldn’t reach the setup service. <button type="button" onClick={refreshStatus}>Retry connection</button></div>}
        {info && (
          <div role="status" className="rounded-2xl border border-emerald-500/40 bg-emerald-950/40 px-4 py-3 text-xs font-bold text-emerald-300">
            {info}
          </div>
        )}
        {error && (
          <div role="alert" className="rounded-2xl border border-rose-500/50 bg-rose-950/50 px-4 py-3 text-xs font-bold text-rose-200 flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <div key={currentSlug} className="setup-panel">
          {/* PAGE 1: SYSTEM & SECURITY CHECK */}
          {currentSlug === 'welcome' && (
            <div className="space-y-5">
              <div>
                <h1>System readiness</h1>
                <p className="setup-lead">Check the connection and security services your school needs before continuing.</p>
              </div>
              <div className="setup-result"><BadgeCheck size={28}/><div><strong>{checking ? 'Checking your environment…' : statusError ? 'Checks unavailable' : verified===checks.length ? 'Your environment is ready' : 'Review the checks below'}</strong><small>{checking||statusError?'Waiting for the setup service':verified+' of '+checks.length+' checks passed'}</small></div></div>
              <div className="setup-checks">{checks.map(({label,icon:Icon,ok,sub})=>
                <article key={label}><Icon className="check-icon" size={20}/><div><strong>{label}</strong><small>{sub}</small></div>
                {checking ? <LoaderCircle size={16} aria-label="Checking"/> : ok ? <CheckCircle2 size={17} aria-label="Passed"/> : <CircleAlert size={17} aria-label="Unverified"/>}</article>)}</div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => navigate('/install/database')}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-xs font-black text-white hover:bg-indigo-500"
                >
                  Continue to database <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* PAGE 2: DATABASE & SERVICES CONNECTION */}
          {currentSlug === 'database' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-2xl font-black text-white">Database connection</h1>
                <p className="mt-1 text-sm text-zinc-400">Test the database configured for this ERP. The server reports its schema and table count after a successful connection.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-zinc-800 bg-black p-4 text-xs space-y-2">
                  <div className="font-black text-indigo-300 flex items-center gap-2"><Database className="h-4 w-4" /> Primary MariaDB Engine</div>
                  <div>Schema: <strong>{dbTest?.databaseName ?? 'Awaiting test'}</strong></div>
                  <div>Server: <strong>{dbTest?.serverVersion ?? 'Awaiting test'}</strong></div>
                  <div>{dbTest?.connected ? dbTest.tablesCount+' tables available' : 'Run the connection test below.'}</div>
                </div>
                <div className="rounded-2xl border border-zinc-800 bg-black p-4 text-xs space-y-2">
                  <div className="font-black text-teal-300 flex items-center gap-2"><ShieldCheck size={16}/> Application connection</div>
                  <div>Portal host: <strong>{window.location.host}</strong></div>
                  <div>Setup service: <strong>{checking?'Checking':status?'Connected':'Unavailable'}</strong></div>
                </div>
              </div>
              <div className="flex flex-wrap justify-between gap-3">
                <button type="button" onClick={() => navigate('/install')} className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 px-4 py-2.5 text-xs font-bold text-zinc-200">
                  <ArrowLeft className="h-4 w-4" /> Back
                </button>
                <div className="flex gap-2">
                  <button type="button" disabled={busy} onClick={() => void handleTestDb()} className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-4 py-2.5 text-xs font-bold text-emerald-300">
                    {busy ? 'Testing...' : 'Test MariaDB Connection'}
                  </button>
                  <button type="button" onClick={() => navigate('/install/school')} className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-black text-white">
                    Next: School Setup <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* PAGE 3: ORGANIZATION / SCHOOL NAME & SETUP */}
          {currentSlug === 'school' && (
            <form className="space-y-5" onChange={()=>setSchoolReviewed(false)} onSubmit={e=>{e.preventDefault();setSchoolReviewed(true);navigate('/install/license');}}>
              <div>
                <h1 className="text-2xl font-black text-white">School details</h1>
                <p className="mt-1 text-sm text-zinc-400">Set the installation institution name, unique tenant code, contact email, and default website template.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="setup-school-organization-name" className="text-xs font-bold text-zinc-300">School / Organization Name *</label>
                  <input required minLength={2} maxLength={180} placeholder="School name" id="setup-school-organization-name" value={schoolForm.organizationName} onChange={(e) => setSchoolForm({ ...schoolForm, organizationName: e.target.value })} className="mt-1 w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white" />
                </div>
                <div>
                  <label htmlFor="setup-tenant-school-code" className="text-xs font-bold text-zinc-300">Tenant School Code *</label>
                  <input required minLength={2} maxLength={32} pattern={"[A-Z0-9_\\-]+"} placeholder="School code" id="setup-tenant-school-code" value={schoolForm.schoolCode} onChange={(e) => setSchoolForm({ ...schoolForm, schoolCode: e.target.value.toUpperCase() })} className="mt-1 w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm font-mono text-white" />
                </div>
                <div>
                  <label htmlFor="setup-official-school-email" className="text-xs font-bold text-zinc-300">Official School Email *</label>
                  <input required id="setup-official-school-email" type="email" value={schoolForm.officialEmail} onChange={(e) => setSchoolForm({ ...schoolForm, officialEmail: e.target.value })} className="mt-1 w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white" />
                </div>
                <div>
                  <label htmlFor="setup-support-phone" className="text-xs font-bold text-zinc-300">Support Phone *</label>
                  <input required type="tel" minLength={5} maxLength={40} id="setup-support-phone" value={schoolForm.phone} onChange={(e) => setSchoolForm({ ...schoolForm, phone: e.target.value })} className="mt-1 w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white" />
                </div>
                <div>
                  <label htmlFor="setup-primary-administrator-name" className="text-xs font-bold text-zinc-300">Primary Administrator Name</label>
                  <input required minLength={2} maxLength={160} id="setup-primary-administrator-name" value={schoolForm.adminName} onChange={(e) => setSchoolForm({ ...schoolForm, adminName: e.target.value })} className="mt-1 w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white" />
                </div>
                <div>
                  <label htmlFor="setup-selected-website-theme" className="text-xs font-bold text-zinc-300">Selected Website Theme</label>
                  <SearchableSelect id="setup-selected-website-theme" value={schoolForm.websiteTemplate} onChange={(e) => setSchoolForm({ ...schoolForm, websiteTemplate: e.target.value as typeof schoolForm.websiteTemplate })} className="mt-1 w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white">
                    <option value="edukids">Edukids. Academy</option>
                    <option value="discovery-house">Discovery House Montessori</option>
                    <option value="little-minds">Little Minds Early Learning</option>
                    <option value="kiden">Kiden Preschool Classic</option>
                  </SearchableSelect>
                </div>
              </div>
              <div className="flex justify-between">
                <button type="button" onClick={() => navigate('/install/database')} className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 px-4 py-2.5 text-xs font-bold text-zinc-200">
                  <ArrowLeft className="h-4 w-4" /> Back
                </button>
                <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-6 py-2.5 text-xs font-black text-white">
                  Next: 16-Digit User License Key <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          )}

          {/* PAGE 4: USER-BOUND 16-DIGIT ENCRYPTED LICENSE KEY */}
          {currentSlug === 'license' && (
            <form onSubmit={handleVerifyLicense} className="space-y-5">
              <div>
                <h1 className="text-2xl font-black text-white flex items-center gap-2">
                  <KeyRound className="h-6 w-6 text-amber-400" /> Verify your customer license
                </h1>
                <p className="mt-1 text-sm text-zinc-400">
                  Enter the customer email and the encrypted <strong>16-digit key</strong> (`XXXX-XXXX-XXXX-XXXX`) generated in the Backend Admin Panel specifically for that user. Keys issued to another user are rejected.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="setup-matched-user-email" className="text-xs font-bold text-zinc-300">Matched User Email *</label>
                  <input id="setup-matched-user-email"
                    type="email"
                    required
                    value={licenseForm.boundEmail}
                    onChange={(e) => {
                      setLicenseVerified(null);
                      setDevVerified(null);
                      setLicenseForm({ ...licenseForm, boundEmail: e.target.value });
                    }}
                    placeholder="principal@horizon.local"
                    className="mt-1 w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm font-mono text-white"
                  />
                </div>
                <div>
                  <label htmlFor="setup--digit-license-key" className="text-xs font-bold text-zinc-300">16-Digit License Key *</label>
                  <input id="setup--digit-license-key"
                    required
                    value={licenseForm.licenseKey}
                    onChange={(e) => {
                      setLicenseVerified(null);
                      setDevVerified(null);
                      setLicenseForm({ ...licenseForm, licenseKey: e.target.value });
                    }}
                    placeholder="1234-5678-9012-3456"
                    className="mt-1 w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm font-mono tracking-wider text-white"
                  />
                </div>
              </div>

              {licenseVerified && (
                <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/30 p-4 text-xs text-emerald-300 flex items-center justify-between">
                  <div>
                    <div className="font-black">16-Digit Key Matched &amp; Verified ✓</div>
                    <div>Bound Email: {licenseVerified.boundEmail} • Key: {licenseVerified.maskedKey}</div>
                  </div>
                  <Building2 className="h-5 w-5" />
                </div>
              )}

              <div className="flex flex-wrap justify-between gap-3">
                <button type="button" onClick={() => navigate('/install/school')} className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 px-4 py-2.5 text-xs font-bold text-zinc-200">
                  <ArrowLeft className="h-4 w-4" /> Back
                </button>
                <div className="flex gap-2">
                  <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-black text-slate-950 hover:bg-amber-400">
                    {busy ? 'Checking HMAC & Scrypt...' : 'Verify 16-Digit Key Match'}
                  </button>
                  {licenseVerified && (
                    <button type="button" onClick={() => navigate('/install/developer-key')} className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-black text-white">
                      Next: Developer Key <ArrowRight className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </form>
          )}

          {/* PAGE 5: ENCRYPTED DEVELOPER KEY GATE */}
          {currentSlug === 'developer-key' && (
            <form onSubmit={handleVerifyDeveloperKey} className="space-y-5">
              <div>
                <h1 className="text-2xl font-black text-white flex items-center gap-2">
                  <Lock className="h-6 w-6 text-indigo-400" /> Developer approval
                </h1>
                <p className="mt-1 text-sm text-zinc-400">
                  Enter the encrypted <strong className="text-white">Developer Key</strong> from the platform administrator’s <Link className="underline" to="/app/licenses">installation key vault</Link>. Brute-force lockout activates automatically after 5 wrong attempts.
                </p>
              </div>

              <div className="rounded-2xl border border-zinc-800 bg-black p-4 text-xs flex items-center justify-between">
                <div>
                  <div className="font-bold text-zinc-300">Developer Key Check on Backend</div>
                  <div className="text-zinc-500">Server-side Scrypt + HMAC-SHA512 + Constant-Time Verification</div>
                </div>
                <span className={`rounded-full px-3 py-1 font-black ${status?.developerKeyPresent ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}`}>
                  {status?.developerKeyPresent ? 'Developer Key Registered ✓' : 'No Active Key'}
                </span>
              </div>

              <div>
                <label htmlFor="setup-developer-key" className="text-xs font-bold text-zinc-300">Developer Key *</label>
                <input id="setup-developer-key"
                  type="password"
                  required
                  value={devKeyInput}
                  onChange={(e) => {
                    setDevVerified(null);
                    setDevKeyInput(e.target.value);
                  }}
                  placeholder="DEV-XXXX-XXXX-XXXX-XXXX"
                  className="mt-1 w-full rounded-xl border border-zinc-700 bg-black px-3 py-3 text-sm font-mono tracking-wider text-white"
                />
              </div>

              {devVerified && (
                <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/30 p-4 text-xs text-emerald-300">
                  <div className="font-black">Developer Key Authenticated ✓ ({devVerified.maskedKey})</div>
                  <div className="mt-0.5 text-emerald-200/80">Signed Install Authorization Token issued cleanly.</div>
                </div>
              )}

              <div className="flex flex-wrap justify-between gap-3">
                <button type="button" onClick={() => navigate('/install/license')} className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 px-4 py-2.5 text-xs font-bold text-zinc-200">
                  <ArrowLeft className="h-4 w-4" /> Back
                </button>
                <div className="flex gap-2">
                  <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-black text-slate-950 hover:bg-amber-400">
                    {busy ? 'Verifying...' : 'Verify Developer Key'}
                  </button>
                  {devVerified && (
                    <button type="button" onClick={() => navigate('/install/complete')} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-black text-white">
                      Next: Finalize Install <ArrowRight className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </form>
          )}

          {/* PAGE 6: FINALIZE & CRYPTOGRAPHICALLY SEAL INSTALLATION */}
          {currentSlug === 'complete' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-2xl font-black text-white">Review and activate</h1>
                <p className="mt-1 text-sm text-zinc-400">
                  Install completes only when BOTH Step 4 (User 16-Digit Key) and Step 5 (Developer Key) are verified.
                </p>
              </div>

              <div className="rounded-2xl border border-zinc-800 bg-black p-5 text-xs space-y-2">
                <div><span className="text-zinc-400">Organization Name:</span> <strong className="text-white">{schoolForm.organizationName} ({schoolForm.schoolCode})</strong></div>
                <div><span className="text-zinc-400">Bound Customer Email:</span> <strong className="font-mono text-indigo-300">{licenseForm.boundEmail}</strong></div>
                <div><span className="text-zinc-400">16-Digit License Key:</span> <strong className={licenseVerified ? 'text-emerald-400' : 'text-rose-400'}>{licenseVerified ? `Verified (${licenseVerified.maskedKey})` : 'Not Verified — Return to Step 4'}</strong></div>
                <div><span className="text-zinc-400">Developer Key:</span> <strong className={devVerified ? 'text-emerald-400' : 'text-rose-400'}>{devVerified ? `Verified (${devVerified.maskedKey})` : 'Not Verified — Return to Step 5'}</strong></div>
              </div>

              {!schoolReviewed && <Link className="block underline" to={setupPath('/install/school')}>Complete school details before activation</Link>}
              {completedCert ? (
                <div className="rounded-2xl border border-emerald-500/50 bg-emerald-950/40 p-6 text-center space-y-3">
                  <Sparkles className="mx-auto h-10 w-10 text-emerald-400" />
                  <div className="text-xl font-black text-white">Licensed Installation Complete!</div>
                  <p className="text-xs text-emerald-200">
                    {completedCert.organizationName} activated &amp; sealed with HMAC-SHA512 + AES-256-GCM in MariaDB.
                  </p>
                  <div className="pt-2 flex justify-center gap-3">
                    <Link to="/login" className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-black text-white">
                      Sign In to Production ERP
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap justify-between gap-3">
                  <button type="button" onClick={() => navigate('/install/developer-key')} className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 px-4 py-2.5 text-xs font-bold text-zinc-200">
                    <ArrowLeft className="h-4 w-4" /> Back
                  </button>
                  <button
                    type="button"
                    disabled={busy || !schoolReviewed || !licenseVerified || !devVerified}
                    onClick={() => void handleCompleteInstall()}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-xs font-black text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    <ShieldCheck className="h-4 w-4" /> {busy ? 'Sealing Installation...' : 'Activate & Seal Production Installation'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
          </section>
        </div>
      </main>
    </div>
  );
}

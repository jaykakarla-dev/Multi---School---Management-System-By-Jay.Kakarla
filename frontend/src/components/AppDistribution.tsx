import {useEffect,useState} from 'react';
import {apiRequest} from '../lib/api';
export const artifacts:Record<string,string>={'parent-student':'Parent & Student APK','staff-admin':'Staff & Admin APK','driver-gps':'Driver GPS APK','biometric-agent':'Windows biometric EXE'};
export function AppDistribution(){
  const [rules,setRules]=useState<string[]|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  useEffect(()=>{const c=new AbortController();apiRequest<{restricted:string[]}>('/api/v1/downloads/policy',{signal:c.signal}).then(r=>setRules(r.restricted)).catch(e=>{if(!c.signal.aborted)setError(e.message);});return ()=>c.abort();},[]);
  const change=async(artifact:string,restricted:boolean)=>{setBusy(true);setError('');
    try{await apiRequest('/api/v1/admin/download-policy',{method:'PUT',body:JSON.stringify({artifact,restricted})});
      setRules(old=>restricted?[...(old??[]),artifact]:(old??[]).filter(a=>a!==artifact));}
    catch(e){setError(e instanceof Error?e.message:'Could not change download access');}finally{setBusy(false);}
  };
  return <details className="atlas-summary"><summary className="cursor-pointer font-bold">App download permissions</summary>
    <p className="my-3 text-sm">Restrict a download across school sites. Grant Download for that app in the workspace role below. App sign-in still controls access to school records.</p>
    {error && <p role="alert">{error}</p>}
    {Object.entries(artifacts).map(([key,name])=><label key={key} className="atlas-ledger-row">{name}<span><input type="checkbox" checked={!!rules?.includes(key)} disabled={!rules || busy} onChange={e=>void change(key,e.target.checked)}/> Restricted</span></label>)}
  </details>;
}

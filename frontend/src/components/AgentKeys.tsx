import {useState,useEffect} from 'react';
import {apiRequest} from '../lib/api';
import {SearchableSelect} from './ui/SearchableSelect';
export function AgentKeys({schools}:{schools:{id:number;name:string}[]}){
  const [active,setActive]=useState<number[]|null>(null),[school,setSchool]=useState(''),[key,setKey]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0);
  useEffect(()=>{const c=new AbortController();apiRequest<{schools:number[]}>('/api/v1/admin/agent-keys',{signal:c.signal}).then(r=>setActive(r.schools)).catch(e=>{if(!c.signal.aborted)setError(e.message);});return ()=>c.abort();},[retry]);
  const id=Number(school),exists=active?.includes(id);
  async function update(){
    if(exists&&!window.confirm('Revoke the device key for this school? Connected Windows agents using it will need a replacement.'))return;
    setBusy(true);setError('');setKey('');
    try{if(exists){await apiRequest('/api/v1/admin/agent-keys/'+id,{method:'DELETE'});setActive(a=>a!.filter(i=>i!==id));}
      else{const r=await apiRequest<{key:string}>('/api/v1/admin/agent-keys',{method:'POST',body:JSON.stringify({schoolId:id})});setActive(a=>[...a!,id]);setKey(r.key);}}
    catch(e){setError(e instanceof Error?e.message:'Key update failed');setRetry(n=>n+1);}finally{setBusy(false);}
  }
  return <section id="windows-device-key" className="atlas-summary space-y-3"><h2>Windows biometric agent key</h2>
    <p className="text-sm">Choose the school that owns the terminal. Issue a device key and paste it into the Windows EXE’s Device Key field. Use the customer and developer keys above for web installation.</p>
    <SearchableSelect aria-label="Device key school" value={school} disabled={busy} onChange={e=>{setSchool(e.target.value);setKey('');setError('');}}><option value="">Choose school</option>{schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</SearchableSelect>
    {error && <p role="alert">{error}</p>}
    <button className="app-panel" disabled={!id || !active || busy} onClick={()=>void update()}>{busy?'Saving…':exists?'Revoke device key':'Issue device key'}</button>
    {key && <div className="space-y-2" role="status"><label className="block text-sm">Copy this key now. Closing this view hides it.<input readOnly value={key} className="block w-full rounded border p-2 font-mono" onFocus={e=>e.target.select()}/></label><button onClick={()=>setKey('')} className="app-panel">Hide key</button></div>}</section>;
}

import { IconAction } from './ui/IconAction';
import { useEffect, useState } from 'react';
import { PencilLine } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { DetailDrawer } from './ui/DetailDrawer';

type Guide={title:string;instructions:string};
type Result={page:Guide|null;editable:boolean};

export function WorkspacePageGuide({section,label}:{section:string;label:string}){
  const [result,setResult]=useState<Result|null>(null);
  const [editing,setEditing]=useState(false);
  const [draft,setDraft]=useState<Guide>({title:label,instructions:''});
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const path='/api/v1/workspace-pages/'+encodeURIComponent(section);
  useEffect(()=>{
    const controller=new AbortController();
    apiRequest<Result>(path,{signal:controller.signal}).then(setResult).catch(()=>{});
    return ()=>controller.abort();
  },[path]);
  if(!result || (!result.editable && !result.page))return null;
  const edit=()=>{setDraft(result.page || {title:label,instructions:''});setError('');setEditing(true);};
  const save=async(e:React.FormEvent)=>{
    e.preventDefault();setBusy(true);setError('');
    try{setResult(await apiRequest<Result>(path,{method:'PUT',body:JSON.stringify(draft)}));setEditing(false);}
    catch(err){setError(err instanceof Error?err.message:'Could not save this page.');}
    finally{setBusy(false);}
  };
  return <section aria-label="School page guide" className="mb-3 flex flex-wrap items-start justify-between gap-2">
    {result.page && <div className="min-w-0 max-w-prose break-words"><h2 className="text-lg font-bold">{result.page.title}</h2><p className="whitespace-pre-line text-sm">{result.page.instructions}</p></div>}
    {result.editable && <IconAction icon={PencilLine} label="Edit school page" className="ms-auto no-print" onClick={edit}/>}
    <DetailDrawer open={editing} title={'Edit '+label} subtitle="The title and guidance are visible to this school’s workspace users." onClose={()=>{if(!busy)setEditing(false);}}>
      <form onSubmit={save} className="grid gap-4">
        <label className="grid gap-1 text-sm font-semibold">Page title<input value={draft.title} required maxLength={96} onChange={e=>setDraft({...draft,title:e.target.value})} className="rounded-lg border p-3"/></label>
        <label className="grid gap-1 text-sm font-semibold">School guidance<textarea value={draft.instructions} maxLength={1500} rows={5} onChange={e=>setDraft({...draft,instructions:e.target.value})} className="rounded-lg border p-3"/></label>
        {error && <p role="alert">{error}</p>}<button type="submit" className="app-action" disabled={busy}>{busy?'Saving…':'Save school page'}</button>
      </form>
    </DetailDrawer>
  </section>;
}

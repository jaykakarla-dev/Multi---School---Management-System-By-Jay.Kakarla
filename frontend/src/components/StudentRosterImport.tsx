import { IconAction } from './ui/IconAction';
import { useRef,useState } from 'react';
import { Upload } from 'lucide-react';
import { DetailDrawer } from './ui/DetailDrawer';
import { apiRequest } from '../lib/api';
const headers='admissionNo,fullName,className,section,rollNo,gender,parentName,parentEmail,parentPhone';
type Preview={count:number;sample:Array<{name:string;admission:string;className:string}>};

export function StudentRosterImport({schoolName,onImported}:{schoolName?:string|null;onImported:(count:number)=>void}){
  const [open,setOpen]=useState(false),[csv,setCsv]=useState(''),[preview,setPreview]=useState<Preview|null>(null);
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const revision=useRef(0);
  const update=(value:string)=>{revision.current++;setCsv(value);setPreview(null);setError('');};
  const submit=async()=>{
    setBusy(true);setError('');const current=revision.current;
    try{
      const result=await apiRequest<Preview>('/api/v1/students/import',{method:'POST',body:JSON.stringify({csv,preview:!preview})});
      if(current!==revision.current)return;
      if(!preview)setPreview(result);
      else{setOpen(false);update('');onImported(result.count);}
    }catch(err){setError(err instanceof Error?err.message:'Import failed.');}
    finally{setBusy(false);}
  };
  return <><IconAction icon={Upload} label="Import roster" onClick={()=>setOpen(true)}/>
    <DetailDrawer open={open} onClose={()=>{if(!busy)setOpen(false);}} title="Import student roster" subtitle={schoolName || 'Select a school workspace to import its students.'}>
      <form className="grid gap-4" onSubmit={e=>{e.preventDefault();void submit();}}>
      <a className="underline" href={'data:text/csv;charset=utf-8,'+encodeURIComponent(headers+'\r\n')} download="student-roster-template.csv">Download the CSV template</a>
      <label className="grid gap-1">Roster CSV<input type="file" accept=".csv,text/csv" disabled={busy} onChange={async e=>{
        const file=e.target.files?.[0];if(!file)return;update('');const current=revision.current;
        if(file.size>1000000){setError('Choose a file up to 1 MB.');return;}
        try{const content=await file.text();if(current===revision.current)update(content);}catch{setError('Could not read this file.');}
      }}/></label>
      <label className="grid gap-1">CSV contents<textarea rows={7} required disabled={busy} value={csv} onChange={e=>update(e.target.value)} placeholder={headers} className="w-full rounded-lg border p-3 text-xs font-mono"/></label>
      {preview && <div role="status"><strong>{preview.count} {preview.count === 1 ? 'student' : 'students'} ready to import</strong><ul>{preview.sample.map(s=><li key={s.admission}>{s.name} · {s.className} · {s.admission}</li>)}</ul></div>}
      {error && <p role="alert">{error}</p>}<button className="app-action" disabled={busy||!csv.trim()||!schoolName}>{busy?'Working…':preview?'Confirm import':'Preview roster'}</button>
      </form>
    </DetailDrawer></>;
}

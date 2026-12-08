import { IconAction } from '../../components/ui/IconAction';
import { RotateCw } from 'lucide-react';
import { WorkspaceLink as Link } from '../../lib/workspaceNavigation';
import { useEffect, useState } from 'react';

import { Building2, KeyRound, ShieldCheck, Download, ArrowUpRight } from 'lucide-react';
import { apiRequest } from '../../lib/api';

type Totals = {
  campuses: {status:string;count:number}[];
  billing: {currency:string;status:string;amount:string;count:number}[];
  renewals: {id:number;name:string;dueDate:string}[];
};
const sections = [
  {to:'schools',title:'Schools & billing',detail:'Manage campuses and subscriptions',icon:Building2},
  {to:'roles',title:'Roles & permissions',detail:'Create roles and assign module access',icon:ShieldCheck},
  {to:'licenses',title:'Installation keys',detail:'Customer, developer and Windows device keys',icon:KeyRound},
  {to:'downloads',title:'App downloads',detail:'Distribute school apps and the biometric agent',icon:Download},
];
export default function SaasAdminPage(){
  const [data,setData]=useState<Totals|null>(null),[error,setError]=useState(''),[retry,setRetry]=useState(0);
  useEffect(()=>{const ctrl=new AbortController();setError('');
    apiRequest<Totals>('/api/v1/admin/saas',{signal:ctrl.signal}).then(setData).catch(e=>{if(!ctrl.signal.aborted)setError(e.message);});
    return ()=>ctrl.abort();
  },[retry]);
  return <div className="space-y-5"><header><h1 className="text-3xl font-extrabold">SaaS Admin</h1>
    <p className="text-sm text-slate-500">Platform administration across all schools</p></header>
    <nav aria-label="Platform administration" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{sections.map(s=><Link key={s.to} to={'/app/'+s.to} className="atlas-command-card">
      <s.icon size={22}/><strong>{s.title}</strong><small>{s.detail}</small><ArrowUpRight size={15}/></Link>)}</nav>
    {error?<p role="alert">{error} <IconAction icon={RotateCw} label="Retry" onClick={()=>setRetry(v=>v+1)}/></p>:!data?<p role="status">Loading platform totals…</p>:<>
    <section className="atlas-summary"><h2>School portfolio</h2><div className="flex flex-wrap gap-5">{data.campuses.map(c=><div key={c.status}><strong className="block text-3xl">{c.count}</strong><span className="capitalize">{c.status}</span></div>)}{!data.campuses.length && 'No schools registered.'}</div></section>
    <div className="grid gap-4 lg:grid-cols-2"><section className="atlas-summary"><h2>Subscription invoices</h2>{data.billing.length?data.billing.map(b=><div className="atlas-ledger-row" key={b.currency+b.status}><span className="capitalize">{b.status} · {b.count} {Number(b.count)===1?'invoice':'invoices'}</span><b>{b.currency} {Number(b.amount).toLocaleString()}</b></div>):<p>No subscription invoices recorded.</p>}</section>
    <section className="atlas-summary"><h2>Renewals due or expired</h2>{data.renewals.length?data.renewals.map(r=><Link className="atlas-ledger-row" key={r.id} to={'/app/schools/'+r.id}><span>{r.name}</span><time>{r.dueDate}</time></Link>):<p>No renewals due within 30 days.</p>}</section></div></>}</div>;
}

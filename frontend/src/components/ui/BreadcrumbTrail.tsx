import { WorkspaceLink as Link } from '../../lib/workspaceNavigation';

import { ChevronRight } from 'lucide-react';
export type Crumb={label:string;to?:string};
export function BreadcrumbTrail({items}:{items:Crumb[]}) {
  return <nav aria-label="Breadcrumb" className="atlas-crumb"><ol>{items.map((item,i)=>
    <li key={i}>{i>0 && <ChevronRight aria-hidden="true" size={13}/>}
      {i<items.length-1 && item.to ? <Link to={item.to}>{item.label}</Link> : <span aria-current={i===items.length-1?'page':undefined}>{item.label}</span>}</li>)}</ol></nav>;
}
export function pageLabel(slug:string) { let text=slug;try{text=decodeURIComponent(slug);}catch{/* Keep malformed URL segments readable. */}return text.replace(/[-_]/g,' ').replace(/\b\w/g,c=>c.toUpperCase()); }

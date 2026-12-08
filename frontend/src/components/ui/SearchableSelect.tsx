import { useEffect, useId, useLayoutEffect, useRef, useState, type SelectHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

type Choice = {value:string; label:string; disabled:boolean};
export function SearchableSelect({ children, id, className='', style, disabled, title, ...props }:SelectHTMLAttributes<HTMLSelectElement>) {
  const uid=useId(), listId=uid+'-options';
  const native=useRef<HTMLSelectElement>(null), field=useRef<HTMLInputElement>(null);
  const popup=useRef<HTMLDivElement>(null);
  const [open,setOpen]=useState(false), [query,setQuery]=useState(''), [index,setIndex]=useState(0);
  const [box,setBox]=useState({left:0,top:0,width:200,maxHeight:240});
  const [choices,setChoices]=useState<Choice[]>([]), [selected,setSelected]=useState('');
  const sync=() => {
    if (!native.current) return;
    setChoices(Array.from(native.current.options,o=>({value:o.value,label:o.label,disabled:o.disabled})));
    setSelected(native.current.value);
  };
  useLayoutEffect(sync,[children,props.value,props.defaultValue]);
  const visible=choices.filter(o=>!o.disabled && o.label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const active=Math.min(index,visible.length-1);
  const close=()=>{setOpen(false);setQuery('');};
  const show=()=>{if(!disabled){setIndex(Math.max(0,choices.filter(o=>!o.disabled).findIndex(o=>o.value===selected)));setQuery('');setOpen(true);}};
  const choose=(option:Choice)=>{
    if(!native.current) return;
    native.current.value=option.value;
    native.current.dispatchEvent(new Event('change',{bubbles:true}));
    setSelected(native.current.value);close();
  };
  useLayoutEffect(()=>{
    if(!open || !field.current) return;
    const place=()=>{
      const rect=field.current!.getBoundingClientRect(), h=window.visualViewport?.height ?? innerHeight;
      const below=h-rect.bottom-8, above=rect.top-8, flip=below<160 && above>below;
      const maxHeight=Math.max(42,Math.min(280,flip?above:below));
      const width=Math.min(Math.max(rect.width,210),innerWidth-16);
      setBox({left:Math.min(Math.max(8,rect.left),innerWidth-width-8),top:flip ? Math.max(4,rect.top-Math.min(maxHeight,(visible.length || 1)*42+8)-4) : rect.bottom+4,width,maxHeight});
    };
    const outside=(event:PointerEvent)=>{if(event.target!==field.current && !popup.current?.contains(event.target as Node)) close();};
    place();window.addEventListener('resize',place);document.addEventListener('scroll',place,true);
    window.visualViewport?.addEventListener('resize',place);document.addEventListener('pointerdown',outside);
    return ()=>{window.removeEventListener('resize',place);document.removeEventListener('scroll',place,true);window.visualViewport?.removeEventListener('resize',place);document.removeEventListener('pointerdown',outside);};
  },[open,visible.length]);
  useEffect(()=>{ if(open) popup.current?.querySelector('[data-active="true"]')?.scrollIntoView({block:'nearest'});},[open,active]);
  const host=field.current?.closest('dialog[open],.erp-shell,.erp-entry') ?? document.body;
  const label=props['aria-label'] || title || (field.current?.parentElement?.previousElementSibling?.previousElementSibling?.tagName==='LABEL' ? field.current.parentElement.previousElementSibling.previousElementSibling.textContent || undefined : undefined);
  return <>
    <select {...props} ref={native} disabled={disabled} hidden aria-hidden="true" tabIndex={-1} onInvalid={e=>{e.preventDefault();field.current?.focus();show();}}>{children}</select>
    <span className={'campus-select '+(className.includes('w-full')?'campus-select-wide':'')} style={style}>
      <input ref={field} id={id || uid} type="text" role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={open?listId:undefined}
        aria-activedescendant={open && active>=0 ? uid+'-'+active:undefined} aria-label={label} aria-labelledby={props['aria-labelledby']} aria-required={props.required} disabled={disabled}
        title={title} autoComplete="off" placeholder={open?'Search options…':undefined} className={className+' campus-select-field'} value={open?query:(choices.find(o=>o.value===selected)?.label ?? '')}
        onClick={()=>{if(!open)show();}} onFocus={()=>{if(!open)show();}} onBlur={close}
        onChange={e=>{setOpen(true);setQuery(e.target.value);setIndex(0);}} onKeyDown={e=>{
          if(e.key==='Escape' && open){e.preventDefault();e.stopPropagation();close();}
          else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(!open)show();else setIndex(n=>Math.max(0,Math.min(visible.length-1,n+(e.key==='ArrowDown'?1:-1))));}
          else if(e.key==='Enter' && open){e.preventDefault();if(visible[active])choose(visible[active]);}
          else if(e.key==='Tab')close();
        }}/>
      <ChevronDown aria-hidden="true" size={14} className="campus-select-arrow"/>
    </span>
    {open && createPortal(<div ref={popup} id={listId} role="listbox" aria-label={label || 'Options'} className="campus-options" style={box} data-lenis-prevent>
      {visible.map((o,i)=><div role="option" id={uid+'-'+i} key={i} aria-selected={o.value===selected} data-active={i===active} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(o)}>
        <span>{o.label}</span>{o.value===selected && <Check size={15}/>}
      </div>)}{visible.length===0 && <p role="status">No matching options</p>}
    </div>,host)}</>;
}

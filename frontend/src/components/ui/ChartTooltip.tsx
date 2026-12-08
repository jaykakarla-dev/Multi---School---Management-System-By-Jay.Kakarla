import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export function chartPoint(label:string, detail:string, key?:string) {
  return {'data-chart-label':label,'data-chart-detail':detail,'data-chart-key':key,
    tabIndex:0,role:'button','aria-label':label+', '+detail};
}
type Target=HTMLElement|SVGElement;
type Selection={target:Target;x?:number;y?:number};
const selector='[data-chart-label]';
function targetOf(node:EventTarget|null) {return node instanceof Element ? node.closest<Target>(selector) : null;}

export function ChartTooltip(){
  const [selection,setSelection]=useState<Selection|null>(null);
  const tooltip=useRef<HTMLDivElement>(null);
  const [position,setPosition]=useState({left:0,top:0});
  useEffect(()=>{
    let pending=0, frame=0;
    let pinned:Target|null=null;
    let touchStart:{target:Target;x:number;y:number}|null=null;
    let lastTap:{target:Target;at:number}|null=null;
    const clear=()=>{window.clearTimeout(pending);pinned=null;setSelection(null);};
    const delay=()=>{window.clearTimeout(pending);pending=window.setTimeout(clear,180);};
    const over=(e:PointerEvent)=>{
      if(e.pointerType==='touch')return;
      if(tooltip.current?.contains(e.target as Node)){window.clearTimeout(pending);return;}
      const target=targetOf(e.target);
      if(!target)return;
      window.clearTimeout(pending);
      if(targetOf(e.relatedTarget)===target)return;
      pinned=null;setSelection({target,x:e.clientX,y:e.clientY});
    };
    const out=(e:PointerEvent)=>{
      if(e.pointerType==='touch')return;
      if(!targetOf(e.target) && !tooltip.current?.contains(e.target as Node))return;
      if(targetOf(e.relatedTarget)||tooltip.current?.contains(e.relatedTarget as Node))return;
      if(!pinned)delay();
    };
    const focus=(e:FocusEvent)=>{
      const target=targetOf(e.target);
      if(lastTap && target===lastTap.target && performance.now()-lastTap.at<700)return;
      window.clearTimeout(pending);pinned=null;
      if(target)setSelection({target});else clear();
    };
    const blur=(e:FocusEvent)=>{if(targetOf(e.target) && !targetOf(e.relatedTarget))clear();};
    const click=(e:MouseEvent)=>{
      if(lastTap && performance.now()-lastTap.at<700 && e.detail>0)return;
      const target=targetOf(e.target);
      if(!target || target===pinned){clear();return;}
      window.clearTimeout(pending);pinned=target;setSelection({target});
    };
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){clear();return;}
      const target=targetOf(e.target);
      if(target && (e.key==='Enter'||e.key===' ') && !(target instanceof HTMLButtonElement)){
        e.preventDefault();if(pinned===target)clear();else{pinned=target;setSelection({target});}
      }
    };
    const outside=(e:PointerEvent)=>{
      const target=targetOf(e.target);
      touchStart=e.pointerType==='touch' && target ? {target,x:e.clientX,y:e.clientY} : null;
      lastTap=null;
      if(!target&&!tooltip.current?.contains(e.target as Node))clear();
    };
    const tap=(e:PointerEvent)=>{
      const start=touchStart;touchStart=null;
      if(!start || e.pointerType!=='touch' || Math.hypot(e.clientX-start.x,e.clientY-start.y)>10)return;
      lastTap={target:start.target,at:performance.now()};
      if(pinned===start.target){clear();return;}
      window.clearTimeout(pending);pinned=start.target;setSelection({target:start.target});
    };
    const reposition=()=>{
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>setSelection(current=>{
        if(!current)return null;
        const rect=current.target.getBoundingClientRect();
        const pane=current.target.closest('.erp-page-scroll')?.getBoundingClientRect();
        if(!current.target.isConnected || rect.bottom<Math.max(0,pane?.top ?? 0) || rect.top>Math.min(innerHeight,pane?.bottom ?? innerHeight))return null;
        return {target:current.target};
      }));
    };
    document.addEventListener('pointerover',over);document.addEventListener('pointerout',out);
    document.addEventListener('focusin',focus);document.addEventListener('focusout',blur);document.addEventListener('click',click);
    document.addEventListener('keydown',key);document.addEventListener('pointerdown',outside);document.addEventListener('pointerup',tap);
    document.addEventListener('scroll',reposition,true);window.addEventListener('resize',reposition);window.addEventListener('blur',clear);
    return ()=>{cancelAnimationFrame(frame);window.clearTimeout(pending);
      document.removeEventListener('pointerover',over);document.removeEventListener('pointerout',out);
      document.removeEventListener('focusin',focus);document.removeEventListener('focusout',blur);document.removeEventListener('click',click);
      document.removeEventListener('keydown',key);document.removeEventListener('pointerdown',outside);document.removeEventListener('pointerup',tap);
      document.removeEventListener('scroll',reposition,true);window.removeEventListener('resize',reposition);window.removeEventListener('blur',clear);};
  },[]);
  useLayoutEffect(()=>{
    if(!selection || !tooltip.current)return;
    const {target}=selection;
    const peers=Array.from(target.closest('[data-chart-group]')?.querySelectorAll<Target>('[data-chart-key]') || []).filter(node=>node.dataset.chartKey===target.dataset.chartKey);
    const active=new Set([target,...peers]);
    active.forEach(node=>node.setAttribute('data-inspected','true'));
    target.setAttribute('aria-describedby','atlas-chart-tooltip');
    const tip=tooltip.current.getBoundingClientRect(), rect=target.getBoundingClientRect();
    const x=selection.x ?? rect.left+rect.width/2, y=selection.y ?? rect.top;
    const left=Math.max(8,Math.min(innerWidth-tip.width-8,x-tip.width/2));
    const ring = target.closest('.metric-ring')?.getBoundingClientRect();
    const above = (ring?.top ?? y) - tip.height - 10;
    const below = (ring?.bottom ?? selection.y ?? rect.bottom) + 10;
    setPosition({left, top:Math.max(8,Math.min(innerHeight-tip.height-8,above>=8?above:below))});
    const observer=new MutationObserver(records=>{
      if(!target.isConnected)setSelection(null);
      else if(records.some(record=>record.type==='attributes'))setSelection(current=>current?.target===target?{...current}:current);
    });
    observer.observe(document.getElementById('root')!,{subtree:true,childList:true});
    observer.observe(target,{attributes:true,attributeFilter:['data-chart-label','data-chart-detail']});
    return ()=>{observer.disconnect();target.removeAttribute('aria-describedby');active.forEach(node=>node.removeAttribute('data-inspected'));};
  },[selection]);
  if(!selection)return null;
  return createPortal(<div ref={tooltip} id="atlas-chart-tooltip" role="tooltip" data-dark={!!selection.target.closest('[data-theme="dark"]')} className="atlas-chart-tooltip" style={position}>
    <strong>{selection.target.dataset.chartLabel}</strong><span>{selection.target.dataset.chartDetail}</span>
  </div>,document.body);
}

import { AnimatePresence,motion,useReducedMotion } from 'framer-motion';
import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export const PrintSchoolContext = createContext<string | null>(null);
export const WorkspaceLayerContext = createContext<HTMLElement | null>(null);

export function WorkspaceLayer({ children }: { children: ReactNode }) {
  const host = useContext(WorkspaceLayerContext);
  return host ? createPortal(children, host) : children;
}

export function ModalSurface({open,label,className,onClose,children}:{open:boolean;label:string;className:string;onClose:()=>void;children:ReactNode}){
  const reduced=useReducedMotion();
  return <WorkspaceLayer><AnimatePresence>{open && <motion.div role="dialog" aria-modal="true" aria-label={label} className={className}
    initial={reduced?false:{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:reduced?0:.18}}
    onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();onClose();}}}
    ref={node=>{if(node && !node.contains(document.activeElement))node.focus({preventScroll:true});}} tabIndex={-1}>
    {children}
  </motion.div>}</AnimatePresence></WorkspaceLayer>;
}

import { createContext, useContext, type ButtonHTMLAttributes } from 'react';
import {useAuth, type PermissionAction} from '../../context/AuthContext';
export const PageModule=createContext<string|null>(null);
export function usePageAccess(){
 const module=useContext(PageModule),{can}=useAuth();
 return (action:PermissionAction)=>!module || module==='*' || can(module,action);
}

export function PageActionButton({action,...props}:ButtonHTMLAttributes<HTMLButtonElement> & {action:PermissionAction}){
  const allows=usePageAccess();
  return allows(action)?<button {...props}/>:null;
}

import { useCallback } from 'react';
import { Link, useLocation, useNavigate, type LinkProps, type NavigateOptions, type To } from 'react-router-dom';

function destination(to: To, inPanel: boolean): To {
  if (!inPanel) return to;
  const local = (path: string) => path.replace(/^\/app(?=[/?#]|$)/, '/panel');
  return typeof to === 'string' ? local(to) : {...to, pathname: to.pathname && local(to.pathname)};
}
function usePanelRoute() {
  return /^\/panel(?:\/|$)/.test(useLocation().pathname);
}
export function WorkspaceLink({to, ...props}: LinkProps) {
  return <Link to={destination(to, usePanelRoute())} {...props}/>;
}
export function useWorkspaceNavigate() {
  const navigate = useNavigate();
  const inPanel = usePanelRoute();
  return useCallback((to: To | number, options?: NavigateOptions) =>
    typeof to === 'number' ? navigate(to) : navigate(destination(to, inPanel), options), [navigate, inPanel]);
}

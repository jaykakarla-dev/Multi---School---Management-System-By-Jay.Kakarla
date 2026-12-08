import { useAuth } from '../context/AuthContext';
import { WorkspaceLink } from '../lib/workspaceNavigation';

export function SchoolReference({id, name, className}: {id: number; name?: string | null; className?: string}) {
  const {user} = useAuth();
  const label = name ?? `School #${id}`;
  return user?.userType === 'super_admin'
    ? <WorkspaceLink to={`/app/schools/${id}`} className={className}>{label}</WorkspaceLink>
    : <span>{label}</span>;
}

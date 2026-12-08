import { IconAction } from './IconAction';
import {usePageAccess} from './PageAccess';
import { Eye, Pencil, Settings2, Trash2 } from 'lucide-react';

export function RecordActions({
  onView,
  onEdit,
  onManage,
  onDelete,
  canView = true,
  canEdit = true,
  canManage = true,
  canDelete = true,
  manageLabel = 'Manage',
}: {
  onView?: () => void;
  onEdit?: () => void;
  onManage?: () => void;
  onDelete?: () => void;
  canView?: boolean;
  canEdit?: boolean;
  canManage?: boolean;
  canDelete?: boolean;
  manageLabel?: string;
}) {
  const allows=usePageAccess();
  return (
    <div className="inline-flex items-center gap-1">
      {onView && canView && allows('view') && (
        <IconAction icon={Eye} label="View" onClick={onView}/>
      )}
      {onEdit && canEdit && allows('edit') && (
        <IconAction icon={Pencil} label="Edit" onClick={onEdit}/>
      )}
      {onManage && canManage && allows('manage') && (
        <IconAction icon={Settings2} label={manageLabel} onClick={onManage}/>
      )}
      {onDelete && canDelete && allows('delete') && (
        <IconAction icon={Trash2} label="Delete" tone="danger" onClick={onDelete}/>
      )}
    </div>
  );
}

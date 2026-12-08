import { ModalSurface } from './WorkspaceLayer';
import { AlertTriangle, Trash2 } from 'lucide-react';

export function ConfirmDeleteModal({
  open,
  itemLabel,
  description,
  busy,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  itemLabel: string;
  description?: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {


  return (
    <ModalSurface open={open} onClose={()=>{if(!busy)onCancel();}} label={'Confirm deletion'} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">Delete {itemLabel}?</h3>
            <p className="mt-1 text-sm text-slate-600">
              {description ?? 'This action permanently removes the selected record and logs the deletion in the security audit trail.'}
            </p>
          </div>
        </div>
        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
            {busy ? 'Deleting...' : 'Confirm Delete'}
          </button>
        </div>
      </div>
    </ModalSurface>
  );
}

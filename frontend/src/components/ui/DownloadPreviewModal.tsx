import { IconAction } from './IconAction';
import {downloadPdf,rowsForPdf} from '../../lib/downloadPdf';
import {usePageAccess} from './PageAccess';
import { ModalSurface } from './WorkspaceLayer';
import { useMemo, useState } from 'react';
import { FileDown, Download, FileCode, FileSpreadsheet, X } from 'lucide-react';

function csvCell(value:unknown) {
  let text=String(value ?? '');
  if(typeof value==='string' && /^[\s\uFEFF]*[=+@-]/.test(text))text="'"+text;
  return '"'+text.replaceAll('"','""')+'"';
}
export function DownloadPreviewModal({
  open,
  baseFilename,
  columns,
  rows,
  onClose,
}: {
  open: boolean;
  baseFilename: string;
  columns: string[];
  rows: Record<string, unknown>[];
  onClose: () => void;
}) {
  const allows=usePageAccess();
  const [pdfBusy,setPdfBusy]=useState(false),[error,setError]=useState('');
  const savePdf=async()=>{setPdfBusy(true);setError('');try{await downloadPdf(baseFilename.replaceAll('_',' '),rowsForPdf(columns,rows),columns.length>4 && columns.length<=6);}catch{setError('Could not create PDF. Please retry.');}finally{setPdfBusy(false);}};
  const [format, setFormat] = useState<'csv' | 'json'>('csv');

  const previewContent = useMemo(() => {
    if (format === 'json') {
      return JSON.stringify({ exportedAt: new Date().toISOString(), count: rows.length, rows }, null, 2);
    }
    return [columns.map(csvCell).join(','),...rows.map(row=>columns.map(column=>csvCell(row[column])).join(','))].join('\r\n');
  }, [columns, rows, format]);



  const filename = `${baseFilename}.${format}`;
  const sizeKb = (new Blob([previewContent]).size / 1024).toFixed(2);

  const handleConfirmDownload = () => {
    const mime = format === 'json' ? 'application/json;charset=utf-8;' : 'text/csv;charset=utf-8;';
    const blob = new Blob([previewContent], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
    onClose();
  };

  if(!allows('export'))return null;
  return (
    <ModalSurface open={open} onClose={onClose} label={'Download Preview'} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Download Preview — {filename}</h2>
            <p className="text-xs text-slate-500">
              {rows.length} rows • {columns.length} columns • Estimated size {sizeKb} KB
            </p>
          </div>
          <IconAction icon={X} label="Close download preview" onClick={onClose}/>
        </div>

        {error && <p role="alert">{error}</p>}
        <div className="p-4 border-b border-slate-100 flex flex-wrap gap-2 items-center justify-between gap-3 bg-white">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setFormat('csv')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${format === 'csv' ? 'bg-teal-700 text-white' : 'text-slate-600'}`}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> CSV Spreadsheet
            </button>
            <button
              type="button"
              onClick={() => setFormat('json')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${format === 'json' ? 'bg-teal-700 text-white' : 'text-slate-600'}`}
            >
              <FileCode className="h-3.5 w-3.5" /> JSON Data
            </button>
          </div>
          <IconAction icon={FileDown} label={pdfBusy ? 'Preparing PDF…' : 'Download PDF'} disabled={pdfBusy} onClick={() => void savePdf()}/>
          <IconAction icon={Download} label={`Save ${format.toUpperCase()}`} tone="primary" onClick={handleConfirmDownload}/>
        </div>

        <div className="flex-1 overflow-auto p-4 bg-slate-950 text-emerald-300 font-mono text-xs leading-relaxed">
          <pre className="whitespace-pre-wrap break-all">{previewContent.slice(0, 12000)}</pre>
        </div>
      </div>
    </ModalSurface>
  );
}

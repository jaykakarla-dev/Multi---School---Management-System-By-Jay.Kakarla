import { IconAction } from './IconAction';
import { useAuth } from '../../context/AuthContext';
import { workspaceName } from '../../lib/workspaceEntrance';
import {downloadPdf} from '../../lib/downloadPdf';
import {usePageAccess} from './PageAccess';
import { ModalSurface, PrintSchoolContext } from './WorkspaceLayer';
import React, { useState } from 'react';
import { FileDown, Maximize2, Minimize2, Printer, X } from 'lucide-react';

export function PrintPreviewModal({
  open,
  title,
  subtitle,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const schoolName = React.useContext(PrintSchoolContext);
  const {user} = useAuth();
  const panel = user && user.userType !== 'super_admin' ? workspaceName(user) : 'Multi-School ERP';
  const allows=usePageAccess();
  const sheet=React.useRef<HTMLDivElement>(null);
  const [pdfBusy,setPdfBusy]=useState(false),[error,setError]=useState('');
  const savePdf=async()=>{
    if(!sheet.current)return;
    setPdfBusy(true);setError('');
    try{await downloadPdf(title,sheet.current.innerText,landscape);}catch{setError('PDF creation failed. Please retry.');}finally{setPdfBusy(false);}
  };
  const [landscape, setLandscape] = useState(false);



  if(!allows('print'))return null;
  return (
    <ModalSurface open={open} onClose={onClose} label={'Print Preview: '+title} className="fixed inset-0 z-50 flex flex-col bg-slate-900/75 backdrop-blur-sm">
      {/* Preview Toolbar (hidden when printing) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700 bg-slate-900 px-6 py-3 text-white no-print">
        <div>
          <div className="text-sm font-bold">Print Preview — {title}</div>
          <div className="text-xs text-slate-400">{panel} print preview • {landscape ? 'A4 Landscape' : 'A4 Portrait'}</div>
        </div>
        <div className="flex items-center gap-2">
          <IconAction icon={landscape ? Minimize2 : Maximize2} label={landscape ? 'Switch to Portrait' : 'Switch to Landscape'} onClick={() => setLandscape(v => !v)}/>
          {error && <span role="alert">{error}</span>}
          <IconAction icon={FileDown} action="export" label={pdfBusy ? 'Preparing PDF…' : 'Download PDF'} disabled={pdfBusy} onClick={() => void savePdf()}/>
          <IconAction icon={Printer} label="Print Document" tone="primary" onClick={() => window.print()}/>
          <IconAction icon={X} label="Close print preview" onClick={onClose}/>
        </div>
      </div>

      {/* Realistic Paper Sheet */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-8 flex justify-center">
        <div ref={sheet} className={`print-sheet-paper bg-white text-slate-900 shadow-2xl rounded-sm border border-slate-200 p-8 sm:p-10 w-full ${landscape ? 'max-w-5xl' : 'max-w-3xl'} h-fit print:shadow-none print:border-none print:p-0`}>
          {/* Official School / ERP Print Letterhead */}
          <header className="flex items-start justify-between border-b-2 border-teal-700 pb-4 mb-6">
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-teal-700">{schoolName ?? 'Campus Atlas'} • {panel}</div>
              <h1 className="mt-1 text-xl font-extrabold text-slate-900">{title}</h1>
              {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
            </div>
            <div className="text-end text-[11px] text-slate-500 font-mono">
              <div>Generated: {new Date().toLocaleDateString()}</div>
              <div>{new Date().toLocaleTimeString()}</div>
            </div>
          </header>

          {children}

          <div className="mt-10 pt-4 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
            <span>Campus Atlas • {panel}</span>
            <span>Authorized Signatory ______________________</span>
          </div>
        </div>
      </div>
    </ModalSurface>
  );
}

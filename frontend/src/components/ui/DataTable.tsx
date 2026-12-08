import { IconAction } from './IconAction';
import {usePageAccess} from './PageAccess';
import React, { useMemo, useState } from 'react';
import { Download, Printer, Search, Upload } from 'lucide-react';
import { DownloadPreviewModal } from './DownloadPreviewModal';
import { PrintPreviewModal } from './PrintPreviewModal';

export interface ColumnDef<T> {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
  exportValue?: (row: T) => string | number;
}

export function DataTable<T>({
  title,
  subtitle,
  rows,
  columns,
  rowKey,
  searchPlaceholder = 'Search records...',
  filterFn,
  headerActions,
  onImportCsv,
  enableExport = true,
  enablePrint = true,
  emptyMessage = 'No records match your filters.',
}: {
  title: string;
  subtitle?: string;
  rows: T[];
  columns: ColumnDef<T>[];
  rowKey: (row: T) => string | number;
  searchPlaceholder?: string;
  filterFn?: (row: T, query: string) => boolean;
  headerActions?: React.ReactNode;
  onImportCsv?: (csvText: string) => void;
  enableExport?: boolean;
  enablePrint?: boolean;
  emptyMessage?: string;
}) {
  const allows=usePageAccess();
  const fileInput = React.useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [printOpen, setPrintOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);

  const filtered = useMemo(() => {
    if (!query.trim()) return rows;
    const q = query.toLowerCase().trim();
    if (filterFn) return rows.filter((r) => filterFn(r, q));
    return rows.filter((r) => JSON.stringify(r).toLowerCase().includes(q));
  }, [rows, query, filterFn]);

  const exportCols = useMemo(() => columns.filter((c) => c.exportValue), [columns]);
  const exportRows = useMemo(
    () =>
      filtered.map((r) => {
        const rec: Record<string, unknown> = {};
        exportCols.forEach((c) => {
          rec[c.header] = c.exportValue!(r);
        });
        return rec;
      }),
    [filtered, exportCols]
  );

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onImportCsv) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportCsv(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <>
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print">
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-48 sm:w-60 rounded-xl border border-slate-200 bg-slate-50 ps-9 pe-3 py-1.5 text-sm text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
              />
            </div>
            {onImportCsv && allows('import') && (
              <><IconAction icon={Upload} label="Import CSV" onClick={() => fileInput.current?.click()}/>
                <input ref={fileInput} type="file" accept=".csv" hidden onChange={handleFileUpload}/></>
            )}
            {enableExport && allows('export') && exportCols.length > 0 && (
              <IconAction icon={Download} label="Download Preview" onClick={() => setDownloadOpen(true)}/>
            )}
            {enablePrint && allows('print') && (
              <IconAction icon={Printer} label="Print Preview" onClick={() => setPrintOpen(true)}/>
            )}
            {headerActions}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200">
              <tr>
                {columns.map((c) => (
                  <th key={c.key} className="px-4 py-3 text-start whitespace-nowrap">
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={columns.length} className="px-4 py-10 text-center text-sm text-slate-500">
                    {emptyMessage}
                  </td>
                </tr>
              ) : (
                filtered.map((row) => (
                  <tr key={rowKey(row)} className="hover:bg-teal-50/30 transition-colors">
                    {columns.map((c) => (
                      <td key={c.key} className="px-4 py-3 align-middle">
                        {c.render(row)}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <PrintPreviewModal
        open={printOpen}
        title={title}
        subtitle={`${filtered.length} record(s)`}
        onClose={() => setPrintOpen(false)}
      >
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-slate-100 text-slate-700">
              {(exportCols.length > 0 ? exportCols : columns.filter((c) => c.key !== 'actions')).map((c) => (
                <th key={c.key} className="border border-slate-300 px-3 py-2 text-start font-bold">
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => (
              <tr key={rowKey(row)}>
                {(exportCols.length > 0 ? exportCols : columns.filter((c) => c.key !== 'actions')).map((c) => (
                  <td key={c.key} className="border border-slate-200 px-3 py-2">
                    {c.exportValue ? c.exportValue(row) : c.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </PrintPreviewModal>

      <DownloadPreviewModal
        open={downloadOpen}
        baseFilename={title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}
        columns={exportCols.map((c) => c.header)}
        rows={exportRows}
        onClose={() => setDownloadOpen(false)}
      />
    </>
  );
}

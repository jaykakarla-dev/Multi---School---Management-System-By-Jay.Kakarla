import { IconAction } from '../../components/ui/IconAction';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ArrowLeft, Download, FileSpreadsheet, Printer } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { PrintPreviewModal } from '../../components/ui/PrintPreviewModal';
import { DownloadPreviewModal } from '../../components/ui/DownloadPreviewModal';
import { apiRequest } from '../../lib/api';

interface ReportPayload {
  report: {
    id: number;
    report_code: string;
    title: string;
    domain_key: string;
    description: string | null;
    schedule_cron: string;
    visibility: string;
  };
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
}

export function ReportDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<ReportPayload | null>(null);
  const [error, setError] = useState('');
  const [printOpen, setPrintOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);

  useEffect(() => {
    if (!id) return;
    apiRequest<ReportPayload>(`/api/v1/reports/${id}`)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'Unable to load report'));
  }, [id]);

  if (error) {
    return (
      <div className="space-y-4">
        <IconAction icon={ArrowLeft} label="Back to Reports" to="/app/reports"/>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">{error}</div>
      </div>
    );
  }

  if (!data) {
    return <div className="p-8 text-sm text-slate-500">Generating live analytical dataset...</div>;
  }

  const { report, columns, rows, rowCount } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <IconAction icon={ArrowLeft} label="Back to Reports Directory" to="/app/reports"/>
        <div className="flex items-center gap-2">
          <IconAction icon={Printer} label="Print Preview Report"
            action="print"
            onClick={() => setPrintOpen(true)}/>
          <IconAction icon={Download} label={`Download Preview (${rowCount} rows)`}
            action="export"
            onClick={() => setDownloadOpen(true)}/>
        </div>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5 mb-5">
          <div className="flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-indigo-50 text-indigo-700">
              <FileSpreadsheet className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-teal-700">{report.report_code}</span>
                <Badge tone="indigo">{report.domain_key}</Badge>
                <Badge tone="sky">{report.visibility}</Badge>
              </div>
              <h1 className="mt-1 text-2xl font-black text-slate-900">{report.title}</h1>
              {report.description && <p className="text-xs text-slate-500">{report.description}</p>}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-2 text-xs font-mono text-slate-700">
            Schedule: {report.schedule_cron} • {rowCount} records
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-bold uppercase border-b border-slate-200">
              <tr>
                {columns.map((c) => (
                  <th key={c} className="px-4 py-3">{c}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50">
                  {columns.map((c) => (
                    <td key={c} className="px-4 py-2.5 font-mono text-slate-800">{String(row[c] ?? '—')}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <PrintPreviewModal
        open={printOpen}
        title={report.title}
        subtitle={`Code: ${report.report_code} • ${rowCount} records • Domain: ${report.domain_key}`}
        onClose={() => setPrintOpen(false)}
      >
        <table className="w-full text-left text-[11px] border-collapse">
          <thead>
            <tr className="border-b-2 border-slate-300 uppercase">
              {columns.map((c) => (
                <th key={c} className="py-1.5 pr-2">{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr key={idx} className="border-b border-slate-200">
                {columns.map((c) => (
                  <td key={c} className="py-1.5 pr-2 font-mono">{String(row[c] ?? '—')}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </PrintPreviewModal>

      <DownloadPreviewModal
        open={downloadOpen}
        baseFilename={report.report_code.toLowerCase()}
        columns={columns}
        rows={rows}
        onClose={() => setDownloadOpen(false)}
      />
    </div>
  );
}

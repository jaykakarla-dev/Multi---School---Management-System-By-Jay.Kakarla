import { IconAction } from '../../components/ui/IconAction';
import { WorkspaceLink as Link } from '../../lib/workspaceNavigation';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ArrowLeft, CreditCard, Download, Printer, Receipt } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { PrintPreviewModal } from '../../components/ui/PrintPreviewModal';
import { DownloadPreviewModal } from '../../components/ui/DownloadPreviewModal';
import { apiRequest } from '../../lib/api';

interface InvoiceDetail {
  invoice: {
    id: number;
    student_id: number;
    student_name: string;
    admission_no: string;
    class_name: string;
    invoice_no: string;
    title: string;
    amount_due: number;
    amount_paid: number;
    due_date: string;
    status: string;
  };
  payments: Array<{
    id: number;
    receipt_no: string;
    amount: number;
    payment_method: string;
    gateway_ref: string;
    payer_reference: string | null;
    paid_at: string;
  }>;
}

export function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<InvoiceDetail | null>(null);
  const [error, setError] = useState('');
  const [printOpen, setPrintOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);

  useEffect(() => {
    if (!id) return;
    apiRequest<InvoiceDetail>(`/api/v1/fees/invoices/${id}`)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'Unable to load invoice'));
  }, [id]);

  if (error) {
    return (
      <div className="space-y-4">
        <IconAction icon={ArrowLeft} label="Back to Fee Invoices" to="/app/fees"/>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">{error}</div>
      </div>
    );
  }

  if (!data) {
    return <div className="p-8 text-sm text-slate-500">Loading Invoice & Payment Receipts...</div>;
  }

  const { invoice, payments } = data;
  const balance = Math.max(0, Number(invoice.amount_due) - Number(invoice.amount_paid));

  const receiptRows = payments.map((p) => ({
    InvoiceNo: invoice.invoice_no,
    Student: invoice.student_name,
    ReceiptNo: p.receipt_no,
    Method: p.payment_method,
    GatewayRef: p.gateway_ref,
    AmountINR: p.amount,
    PaidAt: p.paid_at,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <IconAction icon={ArrowLeft} label="Back to Fees & Payments" to="/app/fees"/>
        <div className="flex items-center gap-2">
          <IconAction icon={Printer} label="Print Preview Receipt"
            action="print"
            onClick={() => setPrintOpen(true)}/>
          <IconAction icon={Download} label="Download Preview"
            action="export"
            onClick={() => setDownloadOpen(true)}/>
        </div>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-4 md:p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-6">
          <div className="flex items-center gap-4">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-emerald-50 text-emerald-700">
              <CreditCard className="h-7 w-7" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-teal-700">{invoice.invoice_no}</span>
                <Badge tone={invoice.status === 'paid' ? 'emerald' : 'amber'}>{invoice.status.toUpperCase()}</Badge>
              </div>
              <h1 className="mt-1 text-2xl font-black text-slate-900">{invoice.title}</h1>
              <p className="text-xs text-slate-500">
                Billed to <Link to={`/app/students/${invoice.student_id}`} className="font-bold text-teal-700 hover:underline">{invoice.student_name}</Link> ({invoice.admission_no} • {invoice.class_name})
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 rounded-2xl bg-slate-50 border border-slate-200 p-4 text-center">
            <div>
              <div className="text-[11px] text-slate-500">Billed</div>
              <div className="font-mono text-sm font-black text-slate-900">₹{Number(invoice.amount_due).toLocaleString()}</div>
            </div>
            <div>
              <div className="text-[11px] text-emerald-700">Collected</div>
              <div className="font-mono text-sm font-black text-emerald-700">₹{Number(invoice.amount_paid).toLocaleString()}</div>
            </div>
            <div>
              <div className="text-[11px] text-amber-700">Balance</div>
              <div className="font-mono text-sm font-black text-amber-700">₹{balance.toLocaleString()}</div>
            </div>
          </div>
        </div>

        <div className="mt-6">
          <h2 className="flex items-center gap-2 text-sm font-black text-slate-900 mb-3">
            <Receipt className="h-4 w-4 text-teal-700" /> Payment Transaction Receipts ({payments.length})
          </h2>
          {payments.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
              No transactions posted against this invoice yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {payments.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 text-xs">
                  <div>
                    <div className="font-mono font-bold text-slate-900">{p.receipt_no}</div>
                    <div className="text-slate-600">{p.payment_method} • Gateway Ref: {p.gateway_ref}</div>
                    {p.payer_reference && <div className="text-slate-500 font-mono">Payer: {p.payer_reference}</div>}
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-base font-black text-emerald-700">₹{Number(p.amount).toLocaleString()}</div>
                    <div className="text-slate-500">{new Date(p.paid_at).toLocaleString()}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <PrintPreviewModal
        open={printOpen}
        title={`Official Fee Receipt — ${invoice.invoice_no}`}
        subtitle={`${invoice.student_name} (${invoice.admission_no}) • Due ${String(invoice.due_date).slice(0, 10)}`}
        onClose={() => setPrintOpen(false)}
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-3 gap-3 rounded-lg bg-slate-50 p-3 border border-slate-200">
            <div><strong>Total Billed:</strong> ₹{Number(invoice.amount_due).toLocaleString()}</div>
            <div><strong>Paid Amount:</strong> ₹{Number(invoice.amount_paid).toLocaleString()}</div>
            <div><strong>Outstanding Balance:</strong> ₹{balance.toLocaleString()}</div>
          </div>
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b-2 border-slate-300 text-left">
                <th className="py-1.5">Receipt No</th>
                <th className="py-1.5">Method</th>
                <th className="py-1.5">Gateway Ref</th>
                <th className="py-1.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id} className="border-b border-slate-200">
                  <td className="py-1.5 font-mono font-bold">{p.receipt_no}</td>
                  <td className="py-1.5">{p.payment_method}</td>
                  <td className="py-1.5 font-mono">{p.gateway_ref}</td>
                  <td className="py-1.5 text-right font-mono font-bold">₹{Number(p.amount).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PrintPreviewModal>

      <DownloadPreviewModal
        open={downloadOpen}
        baseFilename={`receipt-${invoice.invoice_no.toLowerCase()}`}
        columns={['InvoiceNo', 'Student', 'ReceiptNo', 'Method', 'GatewayRef', 'AmountINR', 'PaidAt']}
        rows={receiptRows}
        onClose={() => setDownloadOpen(false)}
      />
    </div>
  );
}

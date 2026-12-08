import { IconAction } from '../../components/ui/IconAction';
import { WorkspaceLink as Link } from '../../lib/workspaceNavigation';
import { chartPoint } from '../../components/ui/ChartTooltip';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { localDateInput } from '../../lib/localDateInput';
import React, { useCallback, useEffect, useState } from 'react';

import { BellRing, CreditCard, Plus, QrCode, Smartphone, Wallet } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDeleteModal } from '../../components/ui/ConfirmDeleteModal';
import { DataTable } from '../../components/ui/DataTable';
import { DetailDrawer } from '../../components/ui/DetailDrawer';
import { RecordActions } from '../../components/ui/RecordActions';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

interface InvoiceRow {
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
  status: 'unpaid' | 'partial' | 'paid' | 'overdue' | 'waived';
  reminder_count: number;
}



interface StudentOpt {
  id: number;
  full_name: string;
  admission_no: string;
}

export function FeesPaymentsPage() {
  const { can, user } = useAuth();
  const isFamily = user?.userType === 'parent' || user?.userType === 'student';
  const [demoCheckout, setDemoCheckout] = useState(false);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [students, setStudents] = useState<StudentOpt[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [payModal, setPayModal] = useState<InvoiceRow | null>(null);
  const [deleting, setDeleting] = useState<InvoiceRow | null>(null);
  const [busy, setBusy] = useState(false);

  const [invForm, setInvForm] = useState({ studentId: 0, title: '', amountDue: 15000, dueDate: localDateInput() });
  const [payForm, setPayForm] = useState({ amount: 0, paymentMethod: 'UPI' as 'UPI' | 'Card' | 'Wallet' | 'NetBanking', payerReference: 'DEMO-REFERENCE' });

  const loadData = useCallback(async () => {
    try {
      const [iRes, sRes] = await Promise.all([
        apiRequest<{ invoices: InvoiceRow[]; demoCheckout: boolean }>('/api/v1/fees/invoices'),
        apiRequest<{ students: StudentOpt[] }>('/api/v1/students').catch(() => ({ students: [] })),
      ]);
      setInvoices(iRes.invoices);
      setDemoCheckout(iRes.demoCheckout);
      setStudents(sRes.students);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load invoices');
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const totalDue = invoices.reduce((acc, i) => acc + Number(i.amount_due), 0);
  const totalPaid = invoices.reduce((acc, i) => acc + Number(i.amount_paid), 0);

  const openPay = (inv: InvoiceRow) => {
    const remaining = Math.max(0, Number(inv.amount_due) - Number(inv.amount_paid));
    setPayModal(inv);
    setPayForm({ amount: remaining, paymentMethod: 'UPI', payerReference: 'DEMO-REFERENCE' });
  };

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModal) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ receiptNo: string; gatewayRef: string }>(`/api/v1/fees/invoices/${payModal.id}/pay`, {
        method: 'POST',
        body: JSON.stringify(payForm),
      });
      setPayModal(null);
      setMsg(`Demo payment recorded. Receipt ${res.receiptNo} • Gateway Ref ${res.gatewayRef}`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment failed');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/v1/fees/invoices', {
        method: 'POST',
        body: JSON.stringify({ ...invForm, studentId: invForm.studentId || students[0]?.id }),
      });
      setFormOpen(false);
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const handleRemind = async (inv: InvoiceRow) => {
    const res = await apiRequest<{ emailStatus: string }>(`/api/v1/fees/invoices/${inv.id}/remind`, { method: 'POST' });
    setMsg(`Fee reminder dispatched to ${inv.student_name}'s parent (${res.emailStatus}).`);
    await loadData();
  };


  const handleDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await apiRequest(`/api/v1/fees/invoices/${deleting.id}`, { method: 'DELETE' });
      setDeleting(null);
      await loadData();
    } catch(err){setError(err instanceof Error?err.message:'Could not delete invoice.');setDeleting(null);}
    finally{setBusy(false);}
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Fee Collection & Online Payments</h1>
          <p className="text-sm text-slate-500">{demoCheckout ? 'Demo checkout records sample receipts. Use a fictional payment reference.' : 'Review invoices and receipts. Contact the school billing office to arrange payment.'}</p>
        </div>
        {!isFamily && can('fees', 'create') && students.length > 0 && (
          <IconAction icon={Plus} label="Create Invoice" tone="primary" onClick={() => { setInvForm({ studentId: students[0]?.id ?? 0, title: '', amountDue: 15000, dueDate: localDateInput() }); setFormOpen(true); }}/>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div {...chartPoint('Total billed','₹'+totalDue.toLocaleString('en-IN')+' across '+invoices.length+' invoices')} className="rounded-2xl border border-slate-200 bg-white p-4"><div className="text-xs font-bold text-slate-500">TOTAL BILLED</div><div className="mt-1 text-2xl font-extrabold text-slate-900">₹{totalDue.toLocaleString()}</div></div>
        <div {...chartPoint('Collected online and cash','₹'+totalPaid.toLocaleString('en-IN')+' paid against the listed invoices')} className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4"><div className="text-xs font-bold text-emerald-700">COLLECTED ONLINE / CASH</div><div className="mt-1 text-2xl font-extrabold text-emerald-900">₹{totalPaid.toLocaleString()}</div></div>
        <div {...chartPoint('Pending receivables','₹'+Math.max(0,totalDue-totalPaid).toLocaleString('en-IN')+' remaining on the listed invoices')} className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4"><div className="text-xs font-bold text-amber-800">PENDING RECEIVABLES</div><div className="mt-1 text-2xl font-extrabold text-amber-900">₹{Math.max(0, totalDue - totalPaid).toLocaleString()}</div></div>
      </div>

      {msg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{msg}</div>}
      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

      <DataTable
        title="Fee Invoices & Online Checkout"
        rows={invoices}
        rowKey={(r) => r.id}
        columns={[
          { key: 'inv', header: 'Invoice', exportValue: (r) => r.invoice_no, render: (r) => <div><Link to={`/app/invoices/${r.id}`} className="font-mono text-xs font-bold text-slate-900 hover:text-teal-700 hover:underline">{r.invoice_no}</Link><div className="text-xs text-slate-500">{r.title}</div></div> },
          { key: 'student', header: 'Student', exportValue: (r) => r.student_name, render: (r) => <div><Link to={`/app/students/${r.student_id}`} className="font-bold text-slate-900 hover:text-teal-600 hover:underline transition">{r.student_name}</Link><div className="text-xs text-slate-500">{r.admission_no} • {r.class_name}</div></div> },
          { key: 'amount', header: 'Paid / Due', exportValue: (r) => `${r.amount_paid}/${r.amount_due}`, render: (r) => <div className="text-xs font-mono"><strong>₹{Number(r.amount_paid).toLocaleString()}</strong> / ₹{Number(r.amount_due).toLocaleString()}</div> },
          { key: 'status', header: 'Status', exportValue: (r) => r.status, render: (r) => <Badge tone={r.status === 'paid' ? 'emerald' : r.status === 'overdue' ? 'rose' : 'amber'}>{r.status.toUpperCase()}</Badge> },
          {
            key: 'actions',
            header: 'Actions',
            render: (r) => (
              <div className="flex flex-wrap items-center gap-1.5">
                {demoCheckout && can('fees', 'create') && r.status !== 'paid' && r.status !== 'waived' && (
                  <IconAction icon={CreditCard} label="Record demo payment" onClick={() => openPay(r)}/>
                )}
                {r.status !== 'paid' && can('fees', 'manage') && (
                  <IconAction icon={BellRing} label={`Remind (${r.reminder_count})`} onClick={() => void handleRemind(r)}/>
                )}
                <RecordActions
                  onDelete={() => setDeleting(r)}
                  canDelete={can('fees', 'delete') && Number(r.amount_paid) === 0 && r.status !== 'paid'}
                />
              </div>
            ),
          },
        ]}
      />

      {/* Online Checkout Drawer */}
      <DetailDrawer open={Boolean(payModal)} title={`Demo checkout · ${payModal?.invoice_no ?? ''}`} subtitle={payModal?.title ?? ''} onClose={() => setPayModal(null)}>
        {payModal && (
          <form onSubmit={handlePaySubmit} className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'UPI', label: 'UPI / QR', icon: QrCode },
                { id: 'Card', label: 'Cards', icon: CreditCard },
                { id: 'Wallet', label: 'Wallets', icon: Wallet },
              ] as const).map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPayForm({ ...payForm, paymentMethod: m.id })}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-xs font-bold transition ${
                      payForm.paymentMethod === m.id ? 'border-teal-600 bg-teal-50 text-teal-700' : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                    {m.label}
                  </button>
                );
              })}
            </div>

            {payForm.paymentMethod === 'UPI' && (
              <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-4 flex items-center gap-4">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-white border border-slate-200 text-teal-700">
                  <Smartphone className="h-8 w-8" />
                </div>
                <div className="text-xs">
                  <div className="font-bold text-slate-900">UPI demonstration</div>
                  <div className="text-slate-600">Use a fictional reference to try the school receipt workflow.</div>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Payment Amount (₹)</label>
              <input type="number" step="0.01" required value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Demo payment reference</label>
              <input required value={payForm.payerReference} onChange={(e) => setPayForm({ ...payForm, payerReference: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono" />
            </div>
            <button type="submit" disabled={busy} className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white hover:bg-emerald-700">
              {busy ? 'Recording sample receipt…' : `Record demo payment of ₹${Number(payForm.amount).toLocaleString()}`}
            </button>
          </form>
        )}
      </DetailDrawer>

      {/* Create Invoice Drawer */}
      <DetailDrawer open={formOpen} title="Create Fee Invoice" onClose={() => setFormOpen(false)}>
        <form onSubmit={handleCreateInvoice} className="space-y-4">
          <SearchableSelect value={invForm.studentId} onChange={(e) => setInvForm({ ...invForm, studentId: Number(e.target.value) })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
            {students.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.admission_no})</option>)}
          </SearchableSelect>
          <input required value={invForm.title} onChange={(e) => setInvForm({ ...invForm, title: e.target.value })} placeholder="Invoice Title (e.g. Q1 Science Lab Fee)" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <input type="number" required value={invForm.amountDue} onChange={(e) => setInvForm({ ...invForm, amountDue: Number(e.target.value) })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <input type="date" required value={invForm.dueDate} onChange={(e) => setInvForm({ ...invForm, dueDate: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>
          <button type="submit" disabled={busy} className="w-full rounded-xl bg-teal-600 py-2.5 text-sm font-bold text-white">Generate Invoice</button>
        </form>
      </DetailDrawer>

      {/* Receipt / Invoice Detailed View */}


      <ConfirmDeleteModal open={Boolean(deleting)} itemLabel={deleting?.invoice_no ?? 'Invoice'} busy={busy} onCancel={() => setDeleting(null)} onConfirm={() => void handleDelete()} />
    </div>
  );
}

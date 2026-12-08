import { IconAction } from '../../components/ui/IconAction';
import { useCallback, useEffect, useState } from 'react';
import { Briefcase, Check, Play, Printer, X } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { DataTable } from '../../components/ui/DataTable';
import { DetailDrawer } from '../../components/ui/DetailDrawer';
import { PrintPreviewModal } from '../../components/ui/PrintPreviewModal';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

interface EmployeeRow {
  id: number;
  emp_code: string;
  full_name: string;
  department: string;
  designation: string;
  basic_salary: number;
  allowances: number;
  deductions: number;
  status: string;
}

interface LeaveRow {
  id: number;
  employee_name: string;
  emp_code: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  reason: string;
  status: string;
}

interface PayrollRow {
  id: number;
  employee_name: string;
  emp_code: string;
  department: string;
  pay_month: string;
  gross_salary: number;
  deductions: number;
  net_salary: number;
  status: string;
}

export function HrPayrollPage() {
  const { can } = useAuth();
  const [tab, setTab] = useState<'employees' | 'leaves' | 'payroll'>('employees');
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [leaves, setLeaves] = useState<LeaveRow[]>([]);
  const [payroll, setPayroll] = useState<PayrollRow[]>([]);
  const [payslip, setPayslip] = useState<PayrollRow | null>(null);
  const [printOpen, setPrintOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const res = await apiRequest<{ employees: EmployeeRow[]; leaves: LeaveRow[]; payroll: PayrollRow[] }>('/api/v1/hr/overview');
    setEmployees(res.employees);
    setLeaves(res.leaves);
    setPayroll(res.payroll);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleLeaveAction = async (id: number, status: 'approved' | 'rejected') => {
    await apiRequest(`/api/v1/hr/leaves/${id}/manage`, { method: 'PATCH', body: JSON.stringify({ status }) });
    setMsg(`Leave request #${id} marked ${status}.`);
    await loadData();
  };

  const handleRunPayroll = async () => {
    const month = new Date().toISOString().slice(0, 7);
    const res = await apiRequest<{ processed: number; payMonth: string }>('/api/v1/hr/payroll/run', {
      method: 'POST',
      body: JSON.stringify({ payMonth: month }),
    });
    setMsg(`Processed payroll for ${res.processed} active employees (${res.payMonth}).`);
    await loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">HR, Leave Management & Payroll</h1>
          <p className="text-sm text-slate-500">Staff roster, leave approvals, and automated monthly salary disbursement with printable payslips.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            <button type="button" onClick={() => setTab('employees')} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${tab === 'employees' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>Staff ({employees.length})</button>
            <button type="button" onClick={() => setTab('leaves')} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${tab === 'leaves' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>Leaves ({leaves.length})</button>
            <button type="button" onClick={() => setTab('payroll')} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${tab === 'payroll' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>Payroll ({payroll.length})</button>
          </div>
          {can('hr', 'manage') && (
            <IconAction icon={Play} label="Run Monthly Payroll" onClick={() => void handleRunPayroll()}/>
          )}
        </div>
      </div>

      {msg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{msg}</div>}

      {tab === 'employees' && (
        <DataTable
          title="Faculty & Staff Directory"
          rows={employees}
          rowKey={(r) => r.id}
          columns={[
            { key: 'emp', header: 'Employee', exportValue: (r) => `${r.emp_code} ${r.full_name}`, render: (r) => <div className="flex items-center gap-2"><Briefcase className="h-4 w-4 text-indigo-600" /><div><div className="font-bold">{r.full_name}</div><div className="text-xs font-mono text-slate-500">{r.emp_code}</div></div></div> },
            { key: 'dept', header: 'Department & Role', exportValue: (r) => `${r.department} - ${r.designation}`, render: (r) => <div className="text-xs"><strong>{r.department}</strong><div className="text-slate-500">{r.designation}</div></div> },
            { key: 'sal', header: 'CTC Breakdown', exportValue: (r) => Number(r.basic_salary) + Number(r.allowances), render: (r) => <span className="font-mono text-xs">₹{(Number(r.basic_salary) + Number(r.allowances)).toLocaleString()}</span> },
            { key: 'st', header: 'Status', exportValue: (r) => r.status, render: (r) => <Badge tone="emerald">{r.status}</Badge> },
          ]}
        />
      )}

      {tab === 'leaves' && (
        <DataTable
          title="Leave Applications"
          rows={leaves}
          rowKey={(r) => r.id}
          columns={[
            { key: 'emp', header: 'Employee', exportValue: (r) => r.employee_name, render: (r) => <div><div className="font-bold">{r.employee_name}</div><div className="text-xs font-mono text-slate-500">{r.emp_code}</div></div> },
            { key: 'type', header: 'Leave & Dates', exportValue: (r) => `${r.leave_type} ${r.start_date}`, render: (r) => <div className="text-xs"><Badge tone="sky">{r.leave_type}</Badge> <span className="ms-1">{String(r.start_date).slice(0, 10)} → {String(r.end_date).slice(0, 10)}</span></div> },
            { key: 'reason', header: 'Reason', exportValue: (r) => r.reason, render: (r) => <span className="text-xs text-slate-600">{r.reason}</span> },
            { key: 'st', header: 'Status', exportValue: (r) => r.status, render: (r) => <Badge tone={r.status === 'approved' ? 'emerald' : r.status === 'rejected' ? 'rose' : 'amber'}>{r.status}</Badge> },
            {
              key: 'act',
              header: 'Manage',
              render: (r) =>
                r.status === 'pending' && can('hr', 'manage') ? (
                  <div className="inline-flex gap-1">
                    <IconAction icon={Check} label="Approve" onClick={() => void handleLeaveAction(r.id, 'approved')}/>
                    <IconAction icon={X} label="Reject" tone="danger" onClick={() => void handleLeaveAction(r.id, 'rejected')}/>
                  </div>
                ) : null,
            },
          ]}
        />
      )}

      {tab === 'payroll' && (
        <DataTable
          title="Salary & Payslips"
          rows={payroll}
          rowKey={(r) => r.id}
          columns={[
            { key: 'emp', header: 'Employee', exportValue: (r) => r.employee_name, render: (r) => <div><div className="font-bold">{r.employee_name}</div><div className="text-xs text-slate-500">{r.department}</div></div> },
            { key: 'mon', header: 'Month', exportValue: (r) => r.pay_month, render: (r) => <span className="font-mono text-xs font-bold">{r.pay_month}</span> },
            { key: 'net', header: 'Net Salary', exportValue: (r) => r.net_salary, render: (r) => <span className="font-mono text-sm font-extrabold text-emerald-700">₹{Number(r.net_salary).toLocaleString()}</span> },
            { key: 'slip', header: 'Payslip', render: (r) => <IconAction icon={Printer} label="View / Print" onClick={() => setPayslip(r)}/> },
          ]}
        />
      )}

      <DetailDrawer open={Boolean(payslip)} title={`Salary Payslip — ${payslip?.pay_month ?? ''}`} subtitle={payslip?.employee_name ?? ''} onClose={() => setPayslip(null)}>
        {payslip && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 p-6 space-y-3 text-sm">
              <div className="font-extrabold text-lg text-slate-900">Horizon International Academy — Salary Slip</div>
              <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-xl">
                <div>Employee: <strong>{payslip.employee_name}</strong></div>
                <div>Code: <strong className="font-mono">{payslip.emp_code}</strong></div>
                <div>Department: <strong>{payslip.department}</strong></div>
                <div>Month: <strong className="font-mono">{payslip.pay_month}</strong></div>
              </div>
              <div className="space-y-1 pt-2 border-t border-slate-200 text-xs">
                <div className="flex justify-between"><span>Gross Earnings</span><span className="font-mono">₹{Number(payslip.gross_salary).toLocaleString()}</span></div>
                <div className="flex justify-between text-rose-700"><span>Deductions</span><span className="font-mono">- ₹{Number(payslip.deductions).toLocaleString()}</span></div>
                <div className="flex justify-between text-base font-extrabold text-emerald-700 pt-2 border-t"><span>Net Paid</span><span className="font-mono">₹{Number(payslip.net_salary).toLocaleString()}</span></div>
              </div>
            </div>
            <IconAction icon={Printer} label="Open Printable Payslip Preview"
              action="print"
              onClick={() => setPrintOpen(true)}/>
            <PrintPreviewModal
              open={printOpen}
              title={`Salary Payslip — ${payslip.pay_month}`}
              subtitle={`${payslip.employee_name} (${payslip.emp_code}) • ${payslip.department}`}
              onClose={() => setPrintOpen(false)}
            >
              <div className="space-y-3 text-xs">
                <div className="flex justify-between py-2 border-b border-slate-200"><span>Gross Earnings</span><span className="font-mono font-bold">₹{Number(payslip.gross_salary).toLocaleString()}</span></div>
                <div className="flex justify-between py-2 border-b border-slate-200 text-rose-700"><span>Deductions</span><span className="font-mono">- ₹{Number(payslip.deductions).toLocaleString()}</span></div>
                <div className="flex justify-between py-2 text-base font-extrabold text-emerald-700"><span>Net Disbursed Salary</span><span className="font-mono">₹{Number(payslip.net_salary).toLocaleString()}</span></div>
              </div>
            </PrintPreviewModal>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}

import { IconAction } from '../../components/ui/IconAction';
import { WorkspaceLink as Link } from '../../lib/workspaceNavigation';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ArrowLeft, Check, Download, FileText, Printer, X } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { PrintPreviewModal } from '../../components/ui/PrintPreviewModal';
import { DownloadPreviewModal } from '../../components/ui/DownloadPreviewModal';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

interface LeaveDetailPayload {
  id: number;
  student_id: number;
  student_name: string;
  admission_no: string;
  class_name: string;
  section: string;
  parent_name: string;
  parent_email: string;
  parent_phone: string;
  school_name: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  reason: string;
  letter_body: string;
  status: 'pending' | 'approved' | 'rejected';
  school_remarks: string | null;
  reviewer_name: string | null;
  created_at: string;
}

export function StudentLeaveDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAuth();
  const [leave, setLeave] = useState<LeaveDetailPayload | null>(null);
  const [remarks, setRemarks] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [printOpen, setPrintOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);

  const loadLeave = useCallback(async () => {
    if (!id) return;
    try {
      const res = await apiRequest<{ leave: LeaveDetailPayload }>(`/api/v1/student-leaves/${id}`);
      setLeave(res.leave);
      setRemarks(res.leave.school_remarks ?? '');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load leave letter');
    }
  }, [id]);

  useEffect(() => {
    void loadLeave();
  }, [loadLeave]);

  const handleDecision = async (status: 'approved' | 'rejected') => {
    if (!leave) return;
    await apiRequest(`/api/v1/student-leaves/${leave.id}/manage`, {
      method: 'PATCH',
      body: JSON.stringify({ status, schoolRemarks: remarks || `Marked ${status} by school office` }),
    });
    setMsg(`Leave application #${leave.id} marked ${status.toUpperCase()}.`);
    await loadLeave();
  };

  if (error) {
    return (
      <div className="space-y-4">
        <IconAction icon={ArrowLeft} label="Back to Students & Leaves" to="/app/students"/>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">{error}</div>
      </div>
    );
  }

  if (!leave) {
    return <div className="p-8 text-sm text-slate-500">Loading Student Leave Letter...</div>;
  }

  const exportRows = [
    {
      LeaveId: leave.id,
      School: leave.school_name,
      Student: leave.student_name,
      AdmissionNo: leave.admission_no,
      Class: `${leave.class_name} ${leave.section}`,
      Parent: leave.parent_name,
      LeaveType: leave.leave_type,
      FromDate: String(leave.start_date).slice(0, 10),
      ToDate: String(leave.end_date).slice(0, 10),
      Status: leave.status,
      Reason: leave.reason,
      SchoolRemarks: leave.school_remarks ?? '',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <IconAction icon={ArrowLeft} label="Back to Student Leave Letters" to="/app/students"/>
        <div className="flex items-center gap-2">
          <IconAction icon={Printer} label="Print Preview Letter"
            action="print"
            onClick={() => setPrintOpen(true)}/>
          <IconAction icon={Download} label="Download Preview"
            action="export"
            onClick={() => setDownloadOpen(true)}/>
        </div>
      </div>

      {msg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">{msg}</div>}

      <div className="rounded-3xl border border-slate-200 bg-white p-4 md:p-5 shadow-xs space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-6">
          <div className="flex items-center gap-4">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-purple-50 text-teal-600">
              <FileText className="h-7 w-7" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <Badge tone="indigo">{leave.leave_type}</Badge>
                <Badge tone={leave.status === 'approved' ? 'emerald' : leave.status === 'rejected' ? 'rose' : 'amber'}>
                  {leave.status.toUpperCase()}
                </Badge>
              </div>
              <h1 className="mt-1.5 text-2xl font-black text-slate-900">{leave.reason}</h1>
              <p className="text-xs text-slate-500">
                Student:{' '}
                <Link to={`/app/students/${leave.student_id}`} className="font-bold text-teal-700 hover:underline">
                  {leave.student_name}
                </Link>{' '}
                ({leave.class_name} - {leave.section} • {leave.admission_no})
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-1">
            <div>Dates: <strong className="font-mono">{String(leave.start_date).slice(0, 10)} → {String(leave.end_date).slice(0, 10)}</strong></div>
            <div>Submitted By: <strong>{leave.parent_name}</strong> ({leave.parent_phone})</div>
            <div>Reviewer: <strong>{leave.reviewer_name ?? 'Pending Review'}</strong></div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 space-y-3">
          <div className="text-xs font-bold uppercase text-slate-400">Official Parent Leave Letter</div>
          <p className="text-sm leading-relaxed text-slate-800 whitespace-pre-line">{leave.letter_body}</p>
        </div>

        {can('students', 'manage') && (
          <div className="rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="text-sm font-black text-slate-900">School Decision & Remarks</div>
            <input
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Enter teacher / principal remarks for the parent..."
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
            />
            <div className="flex flex-wrap gap-3">
              <IconAction icon={Check} label="Approve Leave Letter" onClick={() => void handleDecision('approved')}/>
              <IconAction icon={X} label="Decline Leave Request" onClick={() => void handleDecision('rejected')}/>
            </div>
          </div>
        )}
      </div>

      <PrintPreviewModal
        open={printOpen}
        title={`Official Student Leave Letter #${leave.id}`}
        subtitle={`${leave.school_name} • ${leave.student_name} (${leave.class_name} ${leave.section})`}
        onClose={() => setPrintOpen(false)}
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 border border-slate-200">
            <div><strong>Student:</strong> {leave.student_name} ({leave.admission_no})</div>
            <div><strong>Leave Dates:</strong> {String(leave.start_date).slice(0, 10)} to {String(leave.end_date).slice(0, 10)}</div>
            <div><strong>Type:</strong> {leave.leave_type}</div>
            <div><strong>Status:</strong> {leave.status.toUpperCase()}</div>
          </div>
          <p className="text-sm leading-relaxed whitespace-pre-line py-2">{leave.letter_body}</p>
          {leave.school_remarks && (
            <div className="rounded-lg bg-emerald-50 p-3 border border-emerald-200">
              <strong>School Remarks:</strong> {leave.school_remarks}
            </div>
          )}
        </div>
      </PrintPreviewModal>

      <DownloadPreviewModal
        open={downloadOpen}
        baseFilename={`student-leave-${leave.id}`}
        columns={['LeaveId', 'School', 'Student', 'AdmissionNo', 'Class', 'Parent', 'LeaveType', 'FromDate', 'ToDate', 'Status', 'Reason', 'SchoolRemarks']}
        rows={exportRows}
        onClose={() => setDownloadOpen(false)}
      />
    </div>
  );
}

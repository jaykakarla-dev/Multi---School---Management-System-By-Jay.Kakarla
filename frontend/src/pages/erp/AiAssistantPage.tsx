import { IconAction } from '../../components/ui/IconAction';
import { WorkspaceLink as Link } from '../../lib/workspaceNavigation';
import React, { useCallback, useEffect, useState } from 'react';

import { Activity, AlertTriangle, Download, Printer, Send, ShieldCheck, Sparkles } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { PrintPreviewModal } from '../../components/ui/PrintPreviewModal';
import { DownloadPreviewModal } from '../../components/ui/DownloadPreviewModal';
import { apiRequest } from '../../lib/api';

interface AiResponse {
  engine: string;
  answer: string;
  insights: string[];
  recommendations: string[];
  metrics: {
    studentsCount: number;
    attendanceRate: number;
    feesCollected: number;
    feesPending: number;
    activeBuses: number;
    biometricDevicesOnline: number;
  };
}

interface StudentRisk {
  studentId: number;
  fullName: string;
  className: string;
  attendancePct: number;
  unpaidAmount: number;
  avgMarksPct: number;
  riskScore: number;
  riskLevel: 'HIGH' | 'MEDIUM' | 'LOW';
  reasons: string[];
}

interface RiskAuditResponse {
  engine: string;
  healthScore: number;
  cohortSummary: {
    evaluated: number;
    highRiskCount: number;
    mediumRiskCount: number;
    lowRiskCount: number;
    totalUnpaidINR: number;
  };
  studentRisks: StudentRisk[];
}

const PRESETS = [
  'Analyze fee collection & overdue invoice recovery strategy',
  'What is our biometric attendance & ZKTeco device status?',
  'Check live GPS bus fleet status and route tracking',
  'Give an executive summary of academic & student metrics',
];

export function AiAssistantPage() {
  const [prompt, setPrompt] = useState(PRESETS[0]!);
  const [result, setResult] = useState<AiResponse | null>(null);
  const [riskAudit, setRiskAudit] = useState<RiskAuditResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);

  const loadRiskAudit = useCallback(async () => {
    const res = await apiRequest<RiskAuditResponse>('/api/v1/ai/risk-audit').catch(() => null);
    if (res) setRiskAudit(res);
  }, []);

  useEffect(() => {
    void loadRiskAudit();
  }, [loadRiskAudit]);

  const askAi = async (queryText: string) => {
    setBusy(true);
    try {
      const res = await apiRequest<AiResponse>('/api/v1/ai/ask', {
        method: 'POST',
        body: JSON.stringify({ prompt: queryText }),
      });
      setResult(res);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (prompt.trim()) void askAi(prompt.trim());
  };

  const exportRows = (riskAudit?.studentRisks ?? []).map((s) => ({
    Student: s.fullName,
    Class: s.className,
    AttendancePct: s.attendancePct,
    UnpaidINR: s.unpaidAmount,
    ExamAvgPct: s.avgMarksPct,
    RiskScore: s.riskScore,
    RiskLevel: s.riskLevel,
    Signals: s.reasons.join('; '),
  }));

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <Sparkles className="h-6 w-6 text-indigo-600" /> AI Assistant & Python Risk Engine
          </h1>
          <p className="text-sm text-slate-500">Powered by Python FastAPI Analytics Engine scoring live MariaDB attendance, fees & grades.</p>
        </div>
        {riskAudit && (
          <div className="flex items-center gap-2">
            <IconAction icon={Printer} label="Print Risk Audit"
              action="print"
              onClick={() => setPrintOpen(true)}/>
            <IconAction icon={Download} label="Download Preview"
              action="export"
              onClick={() => setDownloadOpen(true)}/>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => {
              setPrompt(p);
              void askAi(p);
            }}
            className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            {p}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Ask anything about fees, attendance, GPS routes, exams, or campus operations..."
          className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm focus:border-indigo-600 focus:outline-none"
        />
        <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white hover:bg-indigo-700">
          <Send className="h-4 w-4" /> {busy ? 'Analyzing...' : 'Ask AI'}
        </button>
      </form>

      {result && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge tone="indigo">Engine: {result.engine}</Badge>
            <span className="text-xs font-mono text-slate-500">
              {result.metrics.studentsCount} Students • ₹{result.metrics.feesCollected.toLocaleString()} Collected • {result.metrics.activeBuses} Buses
            </span>
          </div>
          <p className="text-base font-bold text-slate-900 leading-relaxed">{result.answer}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl bg-slate-50 p-4 space-y-2">
              <div className="text-xs font-bold uppercase text-slate-500">Key Insights</div>
              <ul className="list-disc ps-4 text-xs text-slate-700 space-y-1">
                {result.insights.map((ins, i) => <li key={i}>{ins}</li>)}
              </ul>
            </div>
            <div className="rounded-xl bg-emerald-50/70 p-4 space-y-2">
              <div className="text-xs font-bold uppercase text-emerald-700">Recommended Actions</div>
              <ul className="list-disc ps-4 text-xs text-emerald-900 space-y-1">
                {result.recommendations.map((rec, i) => <li key={i}>{rec}</li>)}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Live Python Risk & Health Audit Matrix */}
      {riskAudit && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-base font-black text-slate-900">
                <Activity className="h-4 w-4 text-teal-700" /> Python Cohort Retention & Fee Risk Radar
              </div>
              <p className="text-xs text-slate-500">Computed by Python FastAPI (`POST /analytics/risk-audit`) • Engine: {riskAudit.engine}</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone="emerald">Health Score: {riskAudit.healthScore}/100</Badge>
              <Badge tone={riskAudit.cohortSummary.highRiskCount > 0 ? 'rose' : 'sky'}>
                High Risk: {riskAudit.cohortSummary.highRiskCount}
              </Badge>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
              <div className="text-slate-500">Evaluated Students</div>
              <div className="mt-1 text-xl font-black text-slate-900">{riskAudit.cohortSummary.evaluated}</div>
            </div>
            <div className="rounded-xl bg-emerald-50 p-3 border border-emerald-200">
              <div className="flex items-center gap-1 text-emerald-700 font-bold"><ShieldCheck className="h-3.5 w-3.5" /> Low Risk</div>
              <div className="mt-1 text-xl font-black text-emerald-900">{riskAudit.cohortSummary.lowRiskCount}</div>
            </div>
            <div className="rounded-xl bg-amber-50 p-3 border border-amber-200">
              <div className="flex items-center gap-1 text-amber-800 font-bold"><AlertTriangle className="h-3.5 w-3.5" /> Medium Risk</div>
              <div className="mt-1 text-xl font-black text-amber-900">{riskAudit.cohortSummary.mediumRiskCount}</div>
            </div>
            <div className="rounded-xl bg-rose-50 p-3 border border-rose-200">
              <div className="text-rose-700 font-bold">Total Unpaid Balance</div>
              <div className="mt-1 text-xl font-black text-rose-800">₹{riskAudit.cohortSummary.totalUnpaidINR.toLocaleString('en-IN')}</div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 font-bold uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Attendance</th>
                  <th className="px-4 py-3">Exam Avg</th>
                  <th className="px-4 py-3">Unpaid Dues</th>
                  <th className="px-4 py-3">Risk Level</th>
                  <th className="px-4 py-3">Signals</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {riskAudit.studentRisks.slice(0, 12).map((s) => (
                  <tr key={s.studentId} className="hover:bg-slate-50 transition">
                    <td className="px-4 py-3">
                      <Link to={`/app/students/${s.studentId}`} className="font-bold text-slate-900 hover:text-teal-600 hover:underline transition">
                        {s.fullName}
                      </Link>
                      <div className="text-[11px] text-slate-500">{s.className}</div>
                    </td>
                    <td className="px-4 py-3 font-mono">{s.attendancePct}%</td>
                    <td className="px-4 py-3 font-mono">{s.avgMarksPct}%</td>
                    <td className="px-4 py-3 font-mono">₹{s.unpaidAmount.toLocaleString('en-IN')}</td>
                    <td className="px-4 py-3">
                      <Badge tone={s.riskLevel === 'HIGH' ? 'rose' : s.riskLevel === 'MEDIUM' ? 'amber' : 'emerald'}>
                        {s.riskLevel} ({s.riskScore})
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{s.reasons.join(' • ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <PrintPreviewModal
        open={printOpen}
        title="Python AI Cohort Retention & Risk Audit"
        subtitle={`Health Index: ${riskAudit?.healthScore ?? 0}/100 • Evaluated: ${riskAudit?.cohortSummary.evaluated ?? 0} students`}
        onClose={() => setPrintOpen(false)}
      >
        <table className="w-full text-left text-[11px] border-collapse">
          <thead>
            <tr className="border-b-2 border-slate-300 uppercase">
              <th className="py-1.5">Student</th>
              <th className="py-1.5">Attend %</th>
              <th className="py-1.5">Exam Avg</th>
              <th className="py-1.5">Unpaid</th>
              <th className="py-1.5">Risk</th>
            </tr>
          </thead>
          <tbody>
            {(riskAudit?.studentRisks ?? []).map((s) => (
              <tr key={s.studentId} className="border-b border-slate-200">
                <td className="py-1.5 font-bold">{s.fullName} ({s.className})</td>
                <td className="py-1.5 font-mono">{s.attendancePct}%</td>
                <td className="py-1.5 font-mono">{s.avgMarksPct}%</td>
                <td className="py-1.5 font-mono">₹{s.unpaidAmount.toLocaleString('en-IN')}</td>
                <td className="py-1.5 font-bold">{s.riskLevel} ({s.riskScore})</td>
              </tr>
            ))}
          </tbody>
        </table>
      </PrintPreviewModal>

      <DownloadPreviewModal
        open={downloadOpen}
        baseFilename="python-risk-audit"
        columns={['Student', 'Class', 'AttendancePct', 'UnpaidINR', 'ExamAvgPct', 'RiskScore', 'RiskLevel', 'Signals']}
        rows={exportRows}
        onClose={() => setDownloadOpen(false)}
      />
    </div>
  );
}

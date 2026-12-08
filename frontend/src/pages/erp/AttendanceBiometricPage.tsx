import { IconAction } from '../../components/ui/IconAction';
import { WorkspaceLink as Link } from '../../lib/workspaceNavigation';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import React, { useCallback, useEffect, useState } from 'react';

import { Fingerprint, Plus, RefreshCw } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { DataTable } from '../../components/ui/DataTable';
import { DetailDrawer } from '../../components/ui/DetailDrawer';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

interface AttendanceRow {
  id: number;
  person_type: string;
  person_id: number;
  person_name: string;
  attendance_date: string;
  status: 'present' | 'absent' | 'late' | 'half_day' | 'excused';
  source: string;
  device_code: string | null;
  check_in_time: string | null;
}

interface BiometricLogRow {
  id: number;
  device_code: string;
  serial_number: string;
  biometric_uid: string;
  person_name: string;
  punch_time: string;
  verify_mode: string;
  synced_mode: string;
}

export function AttendanceBiometricPage() {
  const { can } = useAuth();
  const [tab, setTab] = useState<'records' | 'biometric'>('records');
  const [records, setRecords] = useState<AttendanceRow[]>([]);
  const [logs, setLogs] = useState<BiometricLogRow[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const [form, setForm] = useState({
    personType: 'student' as 'student' | 'staff',
    personId: 1,
    personName: 'Ananya Sharma',
    attendanceDate: new Date().toISOString().slice(0, 10),
    status: 'present' as AttendanceRow['status'],
    remarks: '',
  });

  const loadData = useCallback(async () => {
    const res = await apiRequest<{ records: AttendanceRow[]; biometricLogs: BiometricLogRow[] }>('/api/v1/attendance');
    setRecords(res.records);
    setLogs(res.biometricLogs);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleMarkAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/v1/attendance', { method: 'POST', body: JSON.stringify(form) });
    setDrawerOpen(false);
    setMsg('Attendance updated cleanly.');
    await loadData();
  };

  const handleSimulateAdms = async () => {
    await apiRequest('/api/v1/biometric/agent-sync', {
      method: 'POST',
      body: JSON.stringify({
        deviceCode: 'ZK-GATE-MAIN-01',
        serialNumber: 'DEMO-TERMINAL-1',
        syncedMode: 'adms_push',
        punches: [
          {
            biometricUid: '101',
            punchTime: new Date().toISOString().slice(0, 19).replace('T', ' '),
            verifyMode: 'Face + Fingerprint',
            punchState: 'Check-In',
          },
        ],
      }),
    });
    setMsg('Simulated ZKTeco ADMS live punch pushed & matched to Ananya Sharma.');
    await loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Biometric Attendance & ZKTeco ADMS Sync</h1>
          <p className="text-sm text-slate-500">Live ZKTeco multi-device ADMS cloud push, Windows .exe agent logs & manual roster marking.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            <button type="button" onClick={() => setTab('records')} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${tab === 'records' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>Daily Roster ({records.length})</button>
            <button type="button" onClick={() => setTab('biometric')} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${tab === 'biometric' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>ZKTeco Logs ({logs.length})</button>
          </div>
          {can('attendance', 'manage') && (
            <IconAction icon={RefreshCw} label="Simulate ZKTeco Punch" onClick={() => void handleSimulateAdms()}/>
          )}
          {can('attendance', 'create') && (
            <IconAction icon={Plus} label="Mark Attendance" tone="primary" onClick={() => setDrawerOpen(true)}/>
          )}
        </div>
      </div>

      {msg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{msg}</div>}

      {tab === 'records' ? (
        <DataTable
          title="Daily Attendance Records"
          rows={records}
          rowKey={(r) => r.id}
          columns={[
            { key: 'person', header: 'Name & Type', exportValue: (r) => `${r.person_name} (${r.person_type})`, render: (r) => <div>{r.person_type === 'student' ? <Link to={`/app/students/${r.person_id}`} className="font-bold text-slate-900 hover:text-teal-600 hover:underline transition">{r.person_name}</Link> : <div className="font-bold text-slate-900">{r.person_name}</div>}<div className="text-xs uppercase text-slate-500">{r.person_type}</div></div> },
            { key: 'date', header: 'Date & Check-In', exportValue: (r) => `${String(r.attendance_date).slice(0, 10)} ${r.check_in_time ?? ''}`, render: (r) => <div className="text-xs font-mono">{String(r.attendance_date).slice(0, 10)} • {r.check_in_time ?? '—'}</div> },
            { key: 'src', header: 'Source / Device', exportValue: (r) => `${r.source} ${r.device_code ?? ''}`, render: (r) => <div className="text-xs"><Badge tone="sky">{r.source}</Badge> <span className="font-mono text-slate-500">{r.device_code}</span></div> },
            { key: 'status', header: 'Status', exportValue: (r) => r.status, render: (r) => <Badge tone={r.status === 'present' ? 'emerald' : r.status === 'absent' ? 'rose' : 'amber'}>{r.status.toUpperCase()}</Badge> },
          ]}
        />
      ) : (
        <DataTable
          title="ZKTeco ADMS & Biometric Agent Raw Logs"
          rows={logs}
          rowKey={(r) => r.id}
          columns={[
            { key: 'dev', header: 'Terminal', exportValue: (r) => `${r.device_code} (${r.serial_number})`, render: (r) => <div className="flex items-center gap-2"><Fingerprint className="h-4 w-4 text-indigo-600" /><div><div className="font-mono text-xs font-bold">{r.device_code}</div><div className="text-[11px] font-mono text-slate-500">SN: {r.serial_number}</div></div></div> },
            { key: 'uid', header: 'UID / Matched Person', exportValue: (r) => `${r.biometric_uid} ${r.person_name}`, render: (r) => <div><Link to="/app/students" className="font-bold text-slate-900 hover:text-teal-600 hover:underline transition">{r.person_name}</Link><div className="text-xs font-mono text-slate-500">UID #{r.biometric_uid}</div></div> },
            { key: 'mode', header: 'Verify & Sync Mode', exportValue: (r) => `${r.verify_mode} (${r.synced_mode})`, render: (r) => <div className="text-xs"><Badge tone="indigo">{r.verify_mode}</Badge> <Badge tone="emerald">{r.synced_mode}</Badge></div> },
            { key: 'time', header: 'Punch Time', exportValue: (r) => r.punch_time, render: (r) => <span className="font-mono text-xs">{new Date(r.punch_time).toLocaleString()}</span> },
          ]}
        />
      )}

      <DetailDrawer open={drawerOpen} title="Mark Manual Attendance" onClose={() => setDrawerOpen(false)}>
        <form onSubmit={handleMarkAttendance} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <SearchableSelect value={form.personType} onChange={(e) => setForm({ ...form, personType: e.target.value as 'student' | 'staff' })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <option value="student">Student</option>
              <option value="staff">Staff / Faculty</option>
            </SearchableSelect>
            <input type="number" value={form.personId} onChange={(e) => setForm({ ...form, personId: Number(e.target.value) })} placeholder="Person ID" className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>
          <input required value={form.personName} onChange={(e) => setForm({ ...form, personName: e.target.value })} placeholder="Full Name" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <input type="date" value={form.attendanceDate} onChange={(e) => setForm({ ...form, attendanceDate: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <SearchableSelect value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as AttendanceRow['status'] })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <option value="present">Present</option>
              <option value="absent">Absent</option>
              <option value="late">Late</option>
              <option value="half_day">Half Day</option>
              <option value="excused">Excused</option>
            </SearchableSelect>
          </div>
          <button type="submit" className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white">Save Attendance</button>
        </form>
      </DetailDrawer>
    </div>
  );
}

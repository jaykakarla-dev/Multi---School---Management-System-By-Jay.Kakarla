import { useOutletContext } from 'react-router-dom';
import { IconAction } from '../../components/ui/IconAction';
import { RotateCw } from 'lucide-react';
import { WorkspaceLink as Link } from '../../lib/workspaceNavigation';
import { MetricDonut } from '../../components/ui/MetricDonut';
import { chartPoint } from '../../components/ui/ChartTooltip';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useEffect, useState } from 'react';

import { motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Briefcase,
  Bus,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  Database,
  FileBarChart2,
  Fingerprint,
  GraduationCap,
  IndianRupee,
  Lock,
  MessageSquare,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

interface AdvancedDashboardData {
  kpis: {
    schoolsCount: number;
    studentsTotal: number;
    studentsActive: number;
    admissionsTotal: number;
    inquiriesCount: number;
    totalBilled: number;
    totalCollected: number;
    collectionRate: number;
    overdueAmount: number;
    attendanceRate: number | null;
    biometricPunches: number;
    examAveragePct: number;
    activeBuses: number;
  };
  classDistribution: Array<{ class_name: string; count: number; marks: number; presentPct: number | null }>;
  attendanceMix: Array<{ person_type: string; status: string; dayCount: number; weekCount: number }>;
  paymentBreakdown: Array<{ payment_method: string; total: number; tx_count: number }>;
  monthlyTrend: Array<{ month: string; collected: number; attendance: number }>;
  recentBiometric: Array<{ id: number; device_code: string; person_name: string; verify_mode: string; synced_mode: string; punch_time: string }>;
  recentPayments: Array<{ id: number; receipt_no: string; amount: number; payment_method: string; paid_at: string; student_name: string }>;
  liveVehicles: Array<{ device_code: string; vehicle_number: string; driver_name: string; speed_kmh: number; trip_status: string; next_stop: string; eta_minutes: number|null }>;
}

interface OverviewStats {
  schoolsCount: number;
  usersCount: number;
  workspacesCount: number;
  rolesCount: number;
  devicesOnline: number;
  backupsCount: number;
  emailsLogged: number;
}

interface HealthData {
  status: string;
  database: { connected: boolean; engine: string; version: string };
  security: { aes256Gcm: boolean; rbac: boolean; jwt: boolean };
}

export function DashboardOverviewPage() {
  const { user, can } = useAuth();
  const {schoolSite} = useOutletContext<{schoolSite: {path: string; label: string}}>();
  const reduced = useReducedMotion();
  const [adv, setAdv] = useState<AdvancedDashboardData | null>(null);
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [health, setHealth] = useState<HealthData | null>(null);
  const [attendanceTab, setAttendanceTab] = useState<'students' | 'staff'>('students');
  const [periodRange, setPeriodRange] = useState<'Day' | 'Week'>('Day');

  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    setLoadError(false);
    Promise.all([
      apiRequest<AdvancedDashboardData>('/api/v1/dashboard/advanced', options),
      apiRequest<OverviewStats>('/api/v1/admin/overview', options),
      user?.userType === 'super_admin' ? apiRequest<HealthData>('/api/v1/health', options) : Promise.resolve(null),
    ]).then(([dashboard, overview, services]) => {
      if (controller.signal.aborted) return;
      setAdv(dashboard);
      setStats(overview);
      setHealth(services);
    }).catch(() => { if (!controller.signal.aborted) setLoadError(true); });
    return () => controller.abort();
  }, [user?.activeWorkspaceId, user?.userType, attempt]);

  if (loadError) return <div role="alert" className="rounded-xl border bg-white p-5">Unable to load the dashboard. <IconAction icon={RotateCw} label="Retry" onClick={() => setAttempt(n => n + 1)}/></div>;
  if (!adv || !stats) return <p role="status" className="p-5 text-sm text-slate-600">Loading dashboard…</p>;
  const kpis = adv?.kpis;
  const pendingDue = Math.max(0, (kpis?.totalBilled ?? 0) - (kpis?.totalCollected ?? 0));

  const metrics = [
    {
      label: 'Total Students',
      value: (kpis?.studentsTotal ?? 0).toLocaleString(),
      sub: `${kpis?.schoolsCount ?? 1} campus • ${kpis?.admissionsTotal ?? 0} admissions`,
      icon: GraduationCap,
    },
    {
      label: 'Users & Faculty',
      value: (stats?.usersCount ?? 0).toLocaleString(),
      sub: `${stats?.workspacesCount ?? 1} workspaces active`,
      icon: Briefcase,
    },
    {
      label: 'Classes / buses',
      value: `${adv?.classDistribution.length ?? 0} / ${kpis?.activeBuses ?? 0}`,
      sub: `${kpis?.examAveragePct ?? 0}% avg exam score`,
      icon: BookOpen,
    },
    {
      label: 'Attendance',
      value: kpis.attendanceRate == null ? '—' : `${kpis.attendanceRate}%`,
      sub: `${kpis?.biometricPunches ?? 0} biometric gate logs`,
      icon: ClipboardCheck,
    },
    {
      label: 'Fees Collected',
      value: `₹${(kpis?.totalCollected ?? 0).toLocaleString('en-IN')}`,
      sub: `${kpis?.collectionRate ?? 0}% of billed fees collected`,
      icon: IndianRupee,
    },
    {
      label: 'Fees outstanding',
      value: `₹${pendingDue.toLocaleString('en-IN')}`,
      sub: `₹${(kpis?.overdueAmount ?? 0).toLocaleString('en-IN')} overdue`,
      icon: AlertTriangle,
    },
  ];

  const periodCounts = (adv.attendanceMix ?? []).filter(row => row.person_type === (attendanceTab === 'students' ? 'student' : 'staff'));
  const statusCount = (status: string) => periodCounts.reduce((sum, row) =>
    sum + (row.status === status ? Number(periodRange === 'Day' ? row.dayCount : row.weekCount) : 0), 0);
  const presentCount = statusCount('present');
  const lateCount = statusCount('late');
  const absentCount = statusCount('absent');
  const otherCount = statusCount('excused') + statusCount('half_day');
  const total = presentCount + lateCount + absentCount + otherCount;
  const mixPct = total ? Math.round(100 * presentCount / total) : 0;

  const feePct = Math.min(100, Math.max(0, Math.round(kpis?.collectionRate ?? 0)));

  const classBars = adv.classDistribution.map(c => ({
    name: c.class_name, count: c.count, marks:c.marks, pct: c.presentPct == null ? null : Number(c.presentPct),
  }));
  const activePermissions = Object.entries(user?.activeWorkspace?.permissions ?? {}).filter(([, rights]) => rights.view);

  const quickActions = [
    { label: 'Add Student', to: '/app/students', icon: UserPlus, tone: 'bg-teal-50 text-teal-700 hover:bg-teal-100' },
    { label: 'Mark Attendance', to: '/app/attendance', icon: Fingerprint, tone: 'bg-sky-50 text-sky-700 hover:bg-sky-100' },
    { label: 'Collect Fee', to: '/app/fees', icon: CreditCard, tone: 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100' },
    { label: 'Generate Report', to: '/app/reports', icon: FileBarChart2, tone: 'bg-teal-50 text-teal-700 hover:bg-teal-100' },
  ].filter(action => can(action.to.split('/').pop()!, 'view'));

  const todayFormatted = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="overview-layout">
      <div className="atlas-overview-heading flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="overview-title">Overview</h1>
          <p className="mt-0.5 text-xs font-medium text-slate-500">
            {todayFormatted} • {user?.activeWorkspace?.schoolName ?? (user?.userType === 'super_admin' ? 'Multi-Tenant SaaS Platform' : 'School Admin Panel')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user?.userType==='super_admin' && <Link className="app-action" to="/app/saas">SaaS Admin</Link>}
          {can('reports', 'view') && (
            <IconAction icon={FileBarChart2} label="Reports & Print Preview" to="/app/reports"/>
          )}
          <Link
            to={schoolSite.path}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700 transition shadow-xs"
          >
            <span>{schoolSite.label}</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      <section aria-label="Workspace metrics" className="overview-metrics">
        {metrics.map(card => (
          <div className="overview-stat" key={card.label} {...chartPoint(card.label, card.value + ' · ' + card.sub)}>
            <span className="overview-stat-label"><card.icon size={16} aria-hidden="true"/>{card.label}</span>
            <strong>{card.value}</strong><small>{card.sub}</small>
          </div>
        ))}
      </section>

      {/* Middle 3-Column Analytics Row */}
      <div className="overview-charts grid grid-cols-1 gap-3 lg:grid-cols-12">
        {/* Column 1: Attendance by Class Bars */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200/90 bg-white p-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-slate-900">Attendance by Class</h2>
                <p className="text-[11px] text-slate-400">Present marks as a share of recorded attendance</p>
              </div>
              <span className="rounded-full bg-teal-50 px-2.5 py-1 text-[11px] font-extrabold text-teal-600">
                {kpis.attendanceRate == null ? 'No marks' : `Avg ${kpis.attendanceRate}%`}
              </span>
            </div>

            <div className="mt-3 space-y-1">
              {classBars.length === 0 && <p className="text-xs text-slate-500">No classes recorded.</p>}
              {classBars.map((cls) => {
                const barColor =
                  (cls.pct ?? 0) >= 95 ? 'bg-emerald-500' : (cls.pct ?? 0) >= 90 ? 'bg-sky-500' : 'bg-amber-400';
                return (
                  <div className="class-chart-row" key={cls.name} {...chartPoint(cls.name, (cls.pct===null?'No attendance recorded':cls.pct+'% present')+' · '+cls.marks+' attendance marks · '+cls.count+(cls.count === 1 ? ' student' : ' students'))}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold text-slate-700">
                        {cls.name} <span className="text-[10px] text-slate-400">({cls.count})</span>
                      </span>
                      <span className="font-mono font-bold text-slate-800">{cls.pct === null ? 'No marks' : `${cls.pct}%`}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      {cls.pct !== null && cls.pct > 0 && <motion.div
                        initial={reduced ? false : { width: 0 }}
                        animate={{ width: `${cls.pct}%` }}
                        transition={{ duration: reduced ? 0 : 0.6 }}
                        className={`h-full rounded-full ${barColor}`}
                      />}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center gap-4 text-[10px] font-semibold text-slate-500">
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" /> ≥95%</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-sky-500" /> 90–94%</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-400" /> &lt;90%</span>
          </div>
        </div>

        {/* Column 2: Attendance Donut + Students/Staff Switcher */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200/90 bg-white p-4">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-slate-900">Attendance</h2>
                <p className="text-[11px] text-slate-400">Status mix, {attendanceTab}</p>
              </div>
              <SearchableSelect
                aria-label="Attendance Range"
                value={periodRange}
                onChange={(e) => setPeriodRange(e.target.value as 'Day' | 'Week')}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700"
              >
                <option value="Day">Day</option>
                <option value="Week">Last 7 days</option>
              </SearchableSelect>
            </div>

            <div className="mt-4 flex border-b border-slate-100 text-xs font-bold">
              <button
                type="button"
                aria-pressed={attendanceTab === 'students'} onClick={() => setAttendanceTab('students')}
                className={`pb-2 mr-5 border-b-2 transition ${
                  attendanceTab === 'students' ? 'border-teal-600 text-teal-600' : 'border-transparent text-slate-400 hover:text-slate-700'
                }`}
              >
                Students
              </button>
              <button
                type="button"
                aria-pressed={attendanceTab === 'staff'} onClick={() => setAttendanceTab('staff')}
                className={`pb-2 border-b-2 transition ${
                  attendanceTab === 'staff' ? 'border-teal-600 text-teal-600' : 'border-transparent text-slate-400 hover:text-slate-700'
                }`}
              >
                Staff
              </button>
            </div>

            <MetricDonut name="Attendance by status" center={mixPct+'%'} caption="present" context={(attendanceTab==='students'?'Students':'Staff')+' · '+(periodRange==='Day'?'Today':'Last 7 days')} items={[
              {label:'Present',value:presentCount,color:'var(--chart-present,#08785b)'},{label:'Absent',value:absentCount,color:'#e26376'},
              {label:'Late',value:lateCount,color:'#bc8109'},...(otherCount?[{label:'Excused / half day',value:otherCount,color:'#7690a0'}]:[])]}/>
          </div>
        </div>

        {/* Column 3: Quick Actions 2x2 + Fee Collection Card */}
        <div className="lg:col-span-4 space-y-3">
          <div className="rounded-xl border border-slate-200/90 bg-white p-4">
            <h2 className="text-sm font-black text-slate-900 mb-3">Quick Actions</h2>
            <div className="grid grid-cols-2 gap-2">
              {quickActions.map((qa) => {
                const Icon = qa.icon;
                return (
                  <Link
                    key={qa.label}
                    to={qa.to}
                    className={`flex items-center justify-start gap-2 rounded-lg px-3 py-2.5 text-start text-xs font-extrabold transition ${qa.tone}`}
                  >
                    <Icon className="h-5 w-5" />
                    <span>{qa.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/90 bg-white p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-black text-slate-900">Fee Collection Progress</h2>
              <Link to="/app/fees" className="text-[11px] font-bold text-teal-600 hover:underline">Manage →</Link>
            </div>
            <MetricDonut name="Fee collection" small center={feePct+'%'} caption="collected" context="Fee collection" format={n=>'₹'+n.toLocaleString('en-IN')} items={[
              {label:'Collected',value:Number(kpis.totalCollected),color:'var(--erp-accent)'},{label:'Pending',value:pendingDue,color:'#c8993f'}]}/>
            <p className="mt-2 text-xs text-slate-500">Target ₹{Number(kpis.totalBilled).toLocaleString('en-IN')}</p>
          </div>
        </div>
      </div>

      {/* Bottom Row: Recent Live Activity, Live Bus GPS & System / RBAC Matrix */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-xl border border-slate-200/90 bg-white p-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-black text-slate-900">Recent Activity</h2>
            <Link to="/app/attendance" className="text-xs font-bold text-teal-600 hover:underline">View all →</Link>
          </div>
          <div className="space-y-2.5">
            {(adv?.recentBiometric ?? []).slice(0, 3).map((b) => (
              <div key={`b-${b.id}`} className="flex items-center justify-between rounded-xl bg-slate-50 p-3 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="rounded-lg bg-sky-100 p-1.5 text-sky-700"><Fingerprint className="h-3.5 w-3.5" /></div>
                  <div className="truncate">
                    <div className="font-bold text-slate-900 truncate">Biometric punch: {b.person_name}</div>
                    <div className="text-[11px] text-slate-500">{b.device_code} • {b.verify_mode}</div>
                  </div>
                </div>
                <span className="text-[10px] font-mono text-slate-400 shrink-0">{new Date(b.punch_time).toLocaleTimeString()}</span>
              </div>
            ))}
            {(adv?.recentPayments ?? []).slice(0, 2).map((p) => (
              <div key={`p-${p.id}`} className="flex items-center justify-between rounded-xl bg-emerald-50/50 p-3 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="rounded-lg bg-emerald-100 p-1.5 text-emerald-700"><CreditCard className="h-3.5 w-3.5" /></div>
                  <div className="truncate">
                    <div className="font-bold text-slate-900 truncate">Paid ₹{Number(p.amount).toLocaleString()} — {p.student_name}</div>
                    <div className="text-[11px] text-slate-500">{p.receipt_no} • {p.payment_method}</div>
                  </div>
                </div>
                <Badge tone="emerald">SETTLED</Badge>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-3 rounded-xl border border-slate-200/90 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              <Bus className="h-4 w-4 text-amber-500" /> Live Fleet GPS
            </h2>
            <Link to="/app/transport" className="text-xs font-bold text-teal-600 hover:underline">Track →</Link>
          </div>
          {(adv?.liveVehicles ?? []).slice(0, 3).map((v) => (
            <div key={v.device_code} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
              <div className="flex items-center justify-between">
                <strong className="font-mono text-slate-900">{v.vehicle_number}</strong>
                <Badge tone="emerald">{v.speed_kmh} km/h</Badge>
              </div>
              <div className="mt-1 text-slate-600">Driver: {v.driver_name}</div>
              <div className="text-[11px] text-teal-700 font-semibold">Next: {v.next_stop || 'Unavailable'} {v.eta_minutes != null && '(ETA ' + v.eta_minutes + 'm)'}</div>
            </div>
          ))}
        </div>

        <div className="lg:col-span-4 rounded-xl border border-slate-200/90 bg-white p-4 space-y-3">
          <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
            <Activity className="h-4 w-4 text-teal-600" /> {health ? 'Security & Workspace Matrix' : 'School workspace'}
          </h2>
          <div className="space-y-2 text-xs">
            {health && <><div className="flex items-center justify-between rounded-xl bg-slate-50 p-2.5">
              <span className="flex items-center gap-2 font-semibold text-slate-700"><Database className="h-3.5 w-3.5" /> XAMPP MariaDB</span>
              <Badge tone={health?.database.connected ? 'emerald' : 'amber'}>{health?.database.connected ? 'Connected' : 'Checking'}</Badge>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-slate-50 p-2.5">
              <span className="flex items-center gap-2 font-semibold text-slate-700"><Lock className="h-3.5 w-3.5" /> AES-256-GCM Cipher</span>
              <Badge tone={health?.security.aes256Gcm ? 'emerald' : 'amber'}>{health?.security.aes256Gcm ? 'Active' : 'Pending'}</Badge>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-slate-50 p-2.5">
              <span className="flex items-center gap-2 font-semibold text-slate-700"><ShieldCheck className="h-3.5 w-3.5" /> Encrypted Snapshots</span>
              <Badge tone="sky">{stats?.backupsCount ?? 0} Backups</Badge>
            </div></>}
            <div className="flex items-center justify-between rounded-xl bg-slate-50 p-2.5">
              <span className="flex items-center gap-2 font-semibold text-slate-700"><MessageSquare className="h-3.5 w-3.5" /> Campus Inquiries</span>
              <Badge tone="indigo">{kpis?.inquiriesCount ?? 0} Logged</Badge>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <div className="text-[11px] font-bold uppercase text-slate-400 mb-2">
              {user?.userType === 'super_admin' ? 'Platform Super Admin Modules' : `Workspace Modules (${activePermissions.length})`}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {user?.userType === 'super_admin'
                ? ['Schools', 'Workspaces', 'Students', 'Fees', 'Biometric', 'GPS', 'Exams', 'Reports', 'AI'].map((m) => (
                    <span key={m} className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700">
                      <CheckCircle2 className="h-3 w-3" /> {m}
                    </span>
                  ))
                : activePermissions.slice(0, 6).map(([mod]) => (
                    <span key={mod} className="rounded-lg bg-teal-50 px-2 py-1 text-[10px] font-bold uppercase text-teal-600">
                      {mod}
                    </span>
                  ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

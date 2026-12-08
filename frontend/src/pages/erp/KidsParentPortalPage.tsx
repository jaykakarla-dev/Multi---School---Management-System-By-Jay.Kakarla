import { WorkspaceLink as Link } from '../../lib/workspaceNavigation';
import { chartPoint } from '../../components/ui/ChartTooltip';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { localDateInput } from '../../lib/localDateInput';
import React, { useCallback, useEffect, useState } from 'react';

import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Bus,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  GraduationCap,
  MapPin,
  Navigation,
  Phone,
  Send,
  Sparkles,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

interface ChildRow {
  id: number;
  admission_no: string;
  full_name: string;
  class_name: string;
  section: string;
  roll_no: string;
  parent_name: string;
  parent_email: string;
  lifecycle_stage: string;
}

interface LeaveRow {
  id: number;
  student_id: number;
  student_name: string;
  class_name: string;
  section: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  reason: string;
  letter_body: string;
  status: 'pending' | 'approved' | 'rejected';
  school_remarks: string | null;
}

interface LiveVehicle {
  device_code: string;
  vehicle_number: string;
  driver_name: string;
  route_name: string | null;
  latitude: number;
  longitude: number;
  speed_kmh: number;
  trip_status: string;
  next_stop: string | null;
  eta_minutes: number|null;
}

interface RouteRow {
  id: number;
  route_code: string;
  route_name: string;
  stops: string[];
  vehicle_number: string;
  driver_name: string;
  driver_phone: string;
  gps_device_code: string | null;
}

export function KidsParentPortalPage() {
  const { user, can } = useAuth();
  const canViewGps = can('gps', 'view');
  const reduced = useReducedMotion();
  const [children, setChildren] = useState<ChildRow[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [leaves, setLeaves] = useState<LeaveRow[]>([]);
  const [vehicles, setVehicles] = useState<LiveVehicle[]>([]);
  const [routes, setRoutes] = useState<RouteRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [leaveForm, setLeaveForm] = useState({
    leaveType: 'Sick' as 'Sick' | 'Casual' | 'Family Event' | 'Medical' | 'Travel',
    startDate: localDateInput(),
    endDate: localDateInput(),
    reason: '',
    letterBody: '',
  });

  const loadData = useCallback(async () => {
    const [sRes, lRes, gRes, rRes] = await Promise.all([
      apiRequest<{ students: ChildRow[] }>('/api/v1/students').catch(() => ({ students: [] })),
      apiRequest<{ leaves: LeaveRow[] }>('/api/v1/student-leaves').catch(() => ({ leaves: [] })),
      canViewGps ? apiRequest<{ vehicles: LiveVehicle[] }>('/api/v1/gps/live').catch(() => ({ vehicles: [] })) : { vehicles: [] },
      canViewGps ? apiRequest<{ routes: RouteRow[] }>('/api/v1/transport/routes').catch(() => ({ routes: [] })) : { routes: [] },
    ]);
    setChildren(sRes.students);
    setLeaves(lRes.leaves);
    setVehicles(gRes.vehicles);
    setRoutes(rRes.routes);
  }, [canViewGps]);

  useEffect(() => {
    void loadData();
    const timer = setInterval(() => void loadData(), 10000);
    return () => clearInterval(timer);
  }, [loadData]);

  const activeChild = children[selectedIdx] ?? children[0];
  const primaryBus = vehicles[0];
  const primaryRoute = routes[0];

  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChild) return;
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      await apiRequest('/api/v1/student-leaves', {
        method: 'POST',
        body: JSON.stringify({
          studentId: activeChild.id,
          leaveType: leaveForm.leaveType,
          startDate: leaveForm.startDate,
          endDate: leaveForm.endDate,
          reason: leaveForm.reason,
          letterBody: leaveForm.letterBody,
        }),
      });
      setLeaveForm({ ...leaveForm, reason: '', letterBody: '' });
      setMsg(`Leave letter sent to school for ${activeChild.full_name}.`);
      await loadData();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to send leave request');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Edukids. Hero Header matching attached reference image */}
      <motion.section
        initial={reduced ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28 }}
        className="rounded-3xl border border-purple-200/80 bg-slate-50 p-4 md:p-5 shadow-xs"
      >
        <div className="grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full bg-teal-600/15 px-3.5 py-1.5 text-xs font-black text-teal-600">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Edukids. Parent & Student Companion</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
              Better Future For Your Kids
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed max-w-xl">
              Welcome, <strong>{user?.fullName}</strong>. Monitor real-time school bus GPS telemetry, submit digital leave letters straight to teachers, inspect report cards, and settle fees in seconds.
            </p>

            {/* Quick Action Pills */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#leave-letter-box"
                className="inline-flex items-center gap-2 rounded-full bg-teal-600 px-6 py-3 text-xs font-extrabold text-white shadow-md hover:bg-purple-700 transition"
              >
                <span>Write Leave Letter</span>
                <ArrowRight className="h-3.5 w-3.5 rounded-full bg-teal-600 p-0.5 text-white" />
              </a>
              {canViewGps && <Link
                to="/app/transport"
                className="inline-flex items-center gap-2 rounded-full border border-purple-200 bg-white px-5 py-3 text-xs font-extrabold text-slate-900 hover:border-teal-600 transition"
              >
                <Navigation className="h-3.5 w-3.5 text-teal-600" />
                <span>Full Live GPS Radar</span>
              </Link>}
              <Link
                to="/app/fees"
                className="inline-flex items-center gap-2 rounded-full border border-purple-200 bg-white px-5 py-3 text-xs font-extrabold text-slate-900 hover:border-teal-600 transition"
              >
                <CreditCard className="h-3.5 w-3.5 text-teal-600" />
                <span>Fees & UPI</span>
              </Link>
            </div>
          </div>

          {/* Kid Spotlight Card + Deep Plum Bento Stats matching Edukids cards */}
          <div className="lg:col-span-6 grid sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-6 rounded-3xl border border-purple-100 bg-white p-5 text-center shadow-sm">
              <div className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-gradient-to-tr from-teal-600 to-amber-400 p-1 shadow-md">
                <div className="grid h-full w-full place-items-center rounded-full bg-white text-slate-900 font-black text-2xl">
                  {activeChild
                    ? activeChild.full_name
                        .split(' ')
                        .slice(0, 2)
                        .map((p) => p[0])
                        .join('')
                    : 'EK'}
                </div>
              </div>
              {activeChild ? (
                <>
                  <Link
                    to={`/app/students/${activeChild.id}`}
                    className="mt-3 block text-lg font-black text-slate-900 hover:text-teal-600 hover:underline transition"
                  >
                    {activeChild.full_name}
                  </Link>
                  <div className="text-xs font-semibold text-slate-500">
                    {activeChild.class_name} ({activeChild.section}) • Adm {activeChild.admission_no}
                  </div>
                  {children.length > 1 && (
                    <div className="mt-3 flex justify-center gap-1.5">
                      {children.map((c, idx) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setSelectedIdx(idx)}
                          aria-label={`Select child ${c.full_name}`}
                          className={`h-2 rounded-full transition-all ${
                            idx === selectedIdx ? 'w-6 bg-teal-600' : 'w-2 bg-purple-200'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="mt-3 text-xs text-slate-500">No linked student profile yet</div>
              )}
            </div>

            <div className="sm:col-span-6 space-y-3">
              <div {...chartPoint('Linked student profiles', children.length+' linked to this account')} className="rounded-2xl bg-slate-900 p-4 text-white shadow-md flex items-center gap-3.5">
                <div className="grid h-10 w-10 place-items-center rounded-full bg-teal-600 text-white shrink-0">
                  <GraduationCap className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-lg font-black">{children.length} Active</div>
                  <div className="text-[11px] text-purple-200">Linked Kids Profile(s)</div>
                </div>
              </div>
              <div {...chartPoint('School bus arrival',primaryBus ? primaryBus.vehicle_number+' · '+primaryBus.speed_kmh+' km/h · '+(primaryBus.eta_minutes==null?'Arrival time unavailable':primaryBus.eta_minutes+' minutes to next stop') : 'No vehicle reported')} className="rounded-2xl bg-slate-900 p-4 text-white shadow-md flex items-center gap-3.5">
                <div className="grid h-10 w-10 place-items-center rounded-full bg-teal-600 text-white shrink-0">
                  <Bus className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-lg font-black">
                    {primaryBus?.eta_minutes != null ? `${primaryBus.eta_minutes} min ETA` : 'ETA unavailable'}
                  </div>
                  <div className="text-[11px] text-purple-200">
                    {primaryBus ? `${primaryBus.vehicle_number} • ${primaryBus.speed_kmh} km/h` : 'Live GPS Bus Sync'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.section>

      {msg && <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">{msg}</div>}
      {err && <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">{err}</div>}

      {/* Row 2: Live Bus GPS Route Progress + Parent Leave Letter Form */}
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Live Bus GPS Panel */}
        {canViewGps && <div className="lg:col-span-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between space-y-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-slate-900 text-amber-400">
                  <Navigation className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-base font-black text-slate-900">Live School Bus GPS Tracker</h2>
                  <p className="text-xs text-slate-500">Auto-refreshes every 10s from Driver App / GT06 Tracker</p>
                </div>
              </div>
              <Badge tone="emerald">LIVE</Badge>
            </div>

            {primaryBus ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-2xl bg-slate-900 p-4 text-white grid sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="text-purple-300">Vehicle & Route</div>
                    <div className="text-sm font-black mt-0.5">{primaryBus.vehicle_number}</div>
                    <div className="text-purple-200">{primaryBus.route_name ?? primaryRoute?.route_name ?? 'Campus Shuttle'}</div>
                  </div>
                  <div className="sm:text-right">
                    <div className="text-purple-300">Next Stop ETA</div>
                    <div className="text-lg font-black text-amber-400">{primaryBus.eta_minutes == null ? 'Unavailable' : primaryBus.eta_minutes + ' min'}</div>
                    <div className="font-mono text-[11px] text-emerald-300">
                      {Number(primaryBus.latitude).toFixed(4)}, {Number(primaryBus.longitude).toFixed(4)} • {primaryBus.speed_kmh} km/h
                    </div>
                  </div>
                </div>

                {primaryRoute && primaryRoute.stops.length > 0 && (
                  <div>
                    <div className="text-xs font-bold uppercase text-slate-400 mb-2">Live Route Stops Progress</div>
                    <div className="space-y-2">
                      {primaryRoute.stops.map((stop, idx) => {
                        const isNext = primaryBus.next_stop?.toLowerCase() === stop.toLowerCase() || idx === 1;
                        return (
                          <div
                            key={stop}
                            className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                              isNext ? 'border-teal-600 bg-teal-600/10 font-bold' : 'border-slate-200 bg-slate-50'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <MapPin className={`h-3.5 w-3.5 ${isNext ? 'text-teal-600' : 'text-slate-400'}`} />
                              <span className="text-slate-900">{stop}</span>
                            </span>
                            {isNext && <Badge tone="amber">Next Stop</Badge>}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {primaryRoute && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
                    <span className="flex items-center gap-1.5 text-slate-700">
                      <Phone className="h-3.5 w-3.5 text-teal-700" />
                      Driver: <strong>{primaryRoute.driver_name}</strong> ({primaryRoute.driver_phone})
                    </span>
                    <Link
                      to={`/app/transport/${primaryRoute.id}`}
                      className="font-extrabold text-teal-600 hover:underline"
                    >
                      Open Route Map Page →
                    </Link>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-6 rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                No active bus GPS beacons broadcasting right now.
              </div>
            )}
          </div>
        </div>}

        {/* Parent Leave Letter Composer */}
        <div id="leave-letter-box" className="lg:col-span-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-teal-600/15 text-teal-600">
                <FileText className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-base font-black text-slate-900">Send Student Leave Letter to School</h2>
                <p className="text-xs text-slate-500">Saved straight to MariaDB (`student_leaves`) for Teacher & Principal approval</p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmitLeave} className="space-y-3.5">
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Leave Type</label>
                <SearchableSelect
                  value={leaveForm.leaveType}
                  onChange={(e) => setLeaveForm({ ...leaveForm, leaveType: e.target.value as typeof leaveForm.leaveType })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                >
                  <option value="Sick">Sick Leave</option>
                  <option value="Medical">Medical / Doctor Visit</option>
                  <option value="Family Event">Family Event</option>
                  <option value="Travel">Out of Station Travel</option>
                  <option value="Casual">Casual</option>
                </SearchableSelect>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">From Date</label>
                <input
                  type="date"
                  required
                  value={leaveForm.startDate}
                  onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">To Date</label>
                <input
                  type="date"
                  required
                  value={leaveForm.endDate}
                  onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Subject / Short Reason *</label>
              <input
                required
                value={leaveForm.reason}
                onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                placeholder="e.g., Seasonal viral fever — doctor advised 2 days rest"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Formal Leave Letter to Principal / Class Teacher *</label>
              <textarea
                rows={4}
                required
                value={leaveForm.letterBody}
                onChange={(e) => setLeaveForm({ ...leaveForm, letterBody: e.target.value })}
                placeholder="Respected Class Teacher / Principal, Please grant my child leave for the above dates..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={busy || !activeChild}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-teal-600 py-3 text-xs font-extrabold text-white shadow hover:bg-purple-700 disabled:opacity-60 transition"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{busy ? 'Sending to School Office...' : `Send Leave Letter for ${activeChild?.full_name ?? 'Student'}`}</span>
            </button>
          </form>
        </div>
      </div>

      {/* Row 3: Submitted Student Leave Letters History */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
            <CalendarDays className="h-4 w-4 text-teal-600" /> Recent Leave Letters & School Decisions ({leaves.length})
          </h2>
          <Link to="/app/students" className="text-xs font-bold text-teal-600 hover:underline">
            Manage All in Student Workspace →
          </Link>
        </div>
        {leaves.length === 0 ? (
          <div className="text-xs text-slate-500">No leave requests submitted yet.</div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {leaves.map((lv) => (
              <Link
                key={lv.id}
                to={`/app/student-leaves/${lv.id}`}
                className="group rounded-2xl border border-slate-200 bg-slate-50 p-4 hover:border-teal-600 transition flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900 group-hover:text-teal-600">{lv.student_name}</span>
                    <Badge tone={lv.status === 'approved' ? 'emerald' : lv.status === 'rejected' ? 'rose' : 'amber'}>
                      {lv.status.toUpperCase()}
                    </Badge>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-teal-600">
                    {lv.leave_type} • {String(lv.start_date).slice(0, 10)} → {String(lv.end_date).slice(0, 10)}
                  </div>
                  <div className="mt-1 text-xs text-slate-600 line-clamp-2">{lv.reason}</div>
                </div>
                <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    {lv.status === 'approved' ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <Clock className="h-3.5 w-3.5 text-amber-600" />}
                    {lv.school_remarks ?? 'Awaiting office review'}
                  </span>
                  <span className="font-bold text-teal-600">View Letter →</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

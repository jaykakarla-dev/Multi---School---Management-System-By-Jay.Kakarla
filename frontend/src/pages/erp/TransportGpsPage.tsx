import { IconAction } from '../../components/ui/IconAction';
import { WorkspaceLink as Link } from '../../lib/workspaceNavigation';
import { chartPoint } from '../../components/ui/ChartTooltip';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import React, { useCallback, useEffect, useState } from 'react';

import { Bus, X, MapPin, Navigation, Plus, RefreshCw } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { DataTable } from '../../components/ui/DataTable';
import { DetailDrawer } from '../../components/ui/DetailDrawer';
import { RecordActions } from '../../components/ui/RecordActions';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

interface LiveVehicle {
  id: number;
  device_code: string;
  vehicle_number: string;
  driver_name: string;
  route_name: string | null;
  route_code: string | null;
  latitude: number;
  longitude: number;
  speed_kmh: number;
  heading_deg: number;
  trip_status: string;
  next_stop: string | null;
  eta_minutes: number | null;
  recorded_at: string;
}

interface RouteRow {
  school_id:number;
  driver_user_id:number|null;
  id: number;
  route_code: string;
  route_name: string;
  stops: string[];
  vehicle_number: string;
  driver_name: string;
  driver_phone: string;
  gps_device_code: string | null;
  status: string;
}

export function TransportGpsPage() {
  const { can,user } = useAuth();
  const [mapDevice,setMapDevice]=useState<string|null>(null);
  const [vehicles, setVehicles] = useState<LiveVehicle[]>([]);
  const [routes, setRoutes] = useState<RouteRow[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [drivers,setDrivers]=useState<Array<{id:number;school_id:number;full_name:string}>>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RouteRow | null>(null);
  const [form, setForm] = useState({
    routeCode: '',
    routeName: '',
    stopsText: '',
    vehicleNumber: '',
    driverUserId:'', driverName: '',
    driverPhone: '',
    gpsDeviceCode: '',
  });

  useEffect(()=>{
    if (!formOpen) return;
    apiRequest<{drivers:typeof drivers}>('/api/v1/transport/drivers').then(r=>setDrivers(r.drivers)).catch(e=>setMsg(e.message));
  },[formOpen,user?.activeWorkspaceId]);

  const loadData = useCallback(async () => {
    const [vRes, rRes] = await Promise.all([
      apiRequest<{ vehicles: LiveVehicle[] }>('/api/v1/gps/live'),
      apiRequest<{ routes: RouteRow[] }>('/api/v1/transport/routes'),
    ]);
    setVehicles(vRes.vehicles);
    setRoutes(rRes.routes);
  }, []);

  useEffect(() => {
    const update = () => {void loadData().catch(err=>setMsg(err.message));};
    update();
    const timer = setInterval(update, 8000);
    return () => clearInterval(timer);
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      routeCode: `RT-${Date.now().toString().slice(-4)}`,
      routeName: '',
      stopsText: '',
      vehicleNumber: '',
      driverUserId:'', driverName: '',
      driverPhone: '',
      gpsDeviceCode: '',
    });
    setFormOpen(true);
  };

  const openEdit = (r: RouteRow) => {
    setEditing(r);
    setForm({
      routeCode: r.route_code,
      routeName: r.route_name,
      stopsText: r.stops.join(', '),
      vehicleNumber: r.vehicle_number,
      driverUserId: String(r.driver_user_id ?? ''), driverName: r.driver_name,
      driverPhone: r.driver_phone,
      gpsDeviceCode: r.gps_device_code ?? '',
    });
    setFormOpen(true);
  };

  const handleSaveRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    const stops = form.stopsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (editing) {
      await apiRequest(`/api/v1/transport/routes/${editing.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          routeName: form.routeName,
          stops,
          vehicleNumber: form.vehicleNumber,
          driverUserId:Number(form.driverUserId) || null, driverName: form.driverName,
          driverPhone: form.driverPhone,
          gpsDeviceCode: form.gpsDeviceCode || null,
        }),
      });
      setMsg(`Updated transport route ${form.routeName}.`);
    } else {
      await apiRequest('/api/v1/transport/routes', {
        method: 'POST',
        body: JSON.stringify({
          routeCode: form.routeCode,
          routeName: form.routeName,
          stops,
          vehicleNumber: form.vehicleNumber,
          driverUserId:Number(form.driverUserId) || null, driverName: form.driverName,
          driverPhone: form.driverPhone,
          gpsDeviceCode: form.gpsDeviceCode || null,
        }),
      });
      setMsg(`Created transport route ${form.routeName}.`);
    }
    setFormOpen(false);
    await loadData();
  };

  const mapped=vehicles.find(v=>v.device_code===mapDevice);
  const lat=Number(mapped?.latitude),lon=Number(mapped?.longitude);
  const showMap=!!mapped && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat)<=85 && Math.abs(lon)<=180;
  const latitudes=vehicles.map(v=>Number(v.latitude));
  const longitudes=vehicles.map(v=>Number(v.longitude));
  const west=Math.min(...longitudes), east=Math.max(...longitudes);
  const north=Math.max(...latitudes), south=Math.min(...latitudes);
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Transport & Live GPS Tracking</h1>
          <p className="text-sm text-slate-500">Real-time bus locations, driver telemetry, route stops, ETA & hardware tracker integration.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can('gps', 'create') && (
            <IconAction icon={Plus} label="Add Bus Route" tone="primary" onClick={openCreate}/>
          )}
          {can('gps', 'manage') && (
            <IconAction icon={RefreshCw} label="Refresh positions" onClick={() => void loadData().catch(err=>setMsg(err.message))}/>
          )}
        </div>
      </div>

      {msg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{msg}</div>}

      {/* Interactive Live GPS Radar Map */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-slate-950 text-white p-5 relative overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Navigation className="h-4 w-4 text-emerald-400" /> Latest fleet positions
            </div>
            <Badge tone="emerald">Auto-Refresh 8s</Badge>
          </div>
          {showMap && <div className="mb-3"><div className="flex flex-wrap justify-between gap-2 py-2 text-sm"><strong>{mapped?.vehicle_number} · street map</strong><IconAction icon={X} label="Close map" onClick={() => setMapDevice(null)}/></div>
          <iframe title={'Street map for '+mapped?.vehicle_number} referrerPolicy="no-referrer" className="h-72 w-full rounded-xl border" src={'https://www.openstreetmap.org/export/embed.html?bbox='+[Math.max(-180,lon-.018),Math.max(-85,lat-.012),Math.min(180,lon+.018),Math.min(85,lat+.012)].join('%2C')+'&layer=mapnik&marker='+lat+'%2C'+lon}/>
          <a href={'https://www.openstreetmap.org/?mlat='+lat+'&mlon='+lon+'#map=15/'+lat+'/'+lon} target="_blank" rel="noreferrer" className="underline text-xs">Open in OpenStreetMap</a></div>}
          <svg viewBox="0 0 800 320" className="w-full h-64 rounded-xl bg-slate-900 border border-slate-800">
            <defs>
              <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(148,163,184,0.1)" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="800" height="320" fill="url(#grid)" />
            <text x="22" y="28" fill="#cbd5e1" fontSize="12">↑ North</text>
            {vehicles.length === 0 && <text x="400" y="160" textAnchor="middle" fill="white">No vehicle positions reported</text>}
            {vehicles.map(v => {
              const x=east===west ? 340 : 60+550*(Number(v.longitude)-west)/(east-west);
              const y=north===south ? 160 : 55+200*(north-Number(v.latitude))/(north-south);
              return (
                <g key={v.device_code} {...chartPoint(v.vehicle_number, (v.route_name || v.device_code)+' · '+v.speed_kmh+' km/h · '+Number(v.latitude).toFixed(5)+', '+Number(v.longitude).toFixed(5))} transform={`translate(${Math.min(680, Math.max(80, x))}, ${Math.min(260, Math.max(50, y))})`}>
                  <circle r="23" fill="transparent"/><circle r="18" fill="var(--erp-accent)" opacity=".3" />
                  <circle r="8" fill="var(--erp-accent)" stroke="#FFFFFF" strokeWidth="2" />
                  <text x="14" y="-4" fill="#FFFFFF" fontSize="11" fontWeight="700">{v.vehicle_number}</text>
                  <text x="14" y="10" fill="#cbd5e1" fontSize="10">{v.speed_kmh} km/h {v.eta_minutes != null && `· ETA ${v.eta_minutes}m`}</text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="space-y-3">
          {vehicles.map((v) => {
            const matchedRoute = routes.find((rt) => rt.gps_device_code === v.device_code);
            return (
              <div key={v.device_code} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                    <Bus className="h-4 w-4 text-indigo-600" /> {v.vehicle_number}
                  </div>
                  <Badge tone={v.trip_status === 'sos_alert' ? 'rose' : 'emerald'}>{v.trip_status.replace('_', ' ')}</Badge>
                </div>
                <div className="text-xs text-slate-600">
                  <div>Driver: <strong>{v.driver_name}</strong></div>
                  <div>
                    Route:{' '}
                    {matchedRoute ? (
                      <Link to={`/app/transport/${matchedRoute.id}`} className="font-bold text-teal-700 hover:underline">
                        {v.route_name ?? matchedRoute.route_name}
                      </Link>
                    ) : (
                      <span>{v.route_name ?? v.route_code ?? v.device_code}</span>
                    )}
                  </div>
                  <div className="font-mono text-[11px] text-slate-500 mt-1">
                    <MapPin className="inline h-3 w-3 text-orange-500" /> {Number(v.latitude).toFixed(5)}, {Number(v.longitude).toFixed(5)} • {v.speed_kmh} km/h
                  </div>
                </div>
                <IconAction icon={MapPin} label="View street map" onClick={()=>setMapDevice(v.device_code)}/>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                  <span>Next: <strong>{v.next_stop ?? 'Campus'}</strong></span>
                  <Badge tone="indigo">{v.eta_minutes == null ? 'ETA unavailable' : 'ETA ' + v.eta_minutes + ' min'}</Badge>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <DataTable
        title="Transport Routes & Assigned GPS Devices"
        rows={routes}
        rowKey={(r) => r.id}
        columns={[
          {
            key: 'route',
            header: 'Route',
            exportValue: (r) => `${r.route_code} ${r.route_name}`,
            render: (r) => (
              <div>
                <Link to={`/app/transport/${r.id}`} className="font-bold text-slate-900 hover:text-teal-600 hover:underline transition">
                  {r.route_name}
                </Link>
                <div className="text-xs font-mono text-slate-500">{r.route_code} • Tracker: {r.gps_device_code}</div>
              </div>
            ),
          },
          { key: 'veh', header: 'Vehicle & Driver', exportValue: (r) => `${r.vehicle_number} (${r.driver_name})`, render: (r) => <div className="text-xs"><strong>{r.vehicle_number}</strong><div>{r.driver_name} • {r.driver_phone}</div></div> },
          { key: 'stops', header: 'Stops', exportValue: (r) => r.stops.join(' -> '), render: (r) => <span className="text-xs text-slate-600">{r.stops.join(' → ')}</span> },
          { key: 'st', header: 'Status', exportValue: (r) => r.status, render: (r) => <Badge tone="emerald">{r.status}</Badge> },
          {
            key: 'actions',
            header: 'Actions',
            render: (r) => (
              <RecordActions
                onEdit={can('gps', 'edit') ? () => openEdit(r) : undefined}
                canEdit={can('gps', 'edit')}
              />
            ),
          },
        ]}
      />

      <DetailDrawer open={formOpen} title={editing ? `Edit Route: ${editing.route_name}` : 'Create Bus Route & GPS Assignment'} onClose={() => setFormOpen(false)}>
        <form onSubmit={e=>{void handleSaveRoute(e).catch(err=>setMsg(err.message))}} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Route Code</label>
              <input required disabled={Boolean(editing)} value={form.routeCode} onChange={(e) => setForm({ ...form, routeCode: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Route Display Name</label>
              <input required value={form.routeName} onChange={(e) => setForm({ ...form, routeName: e.target.value })} placeholder="West Express (Wakad - Baner)" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Vehicle Number</label>
              <input required value={form.vehicleNumber} onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Driver Name</label>
              <label className="my-2 block text-xs">Driver app account<SearchableSelect value={form.driverUserId} onChange={e=>setForm({...form,driverUserId:e.target.value, driverName:drivers.find(d=>d.id===Number(e.target.value))?.full_name ?? form.driverName})} className="mt-1 block w-full rounded-xl border border-slate-200 p-2"><option value="">Unassigned</option>{drivers.filter(d=>d.school_id === (editing?.school_id ?? user?.schoolId ?? 1)).map(d=><option key={d.id} value={d.id}>{d.full_name}</option>)}</SearchableSelect></label>
              <input required value={form.driverName} onChange={(e) => setForm({ ...form, driverName: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Driver Phone</label>
              <input required value={form.driverPhone} onChange={(e) => setForm({ ...form, driverPhone: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Stops (comma separated)</label>
            <input required value={form.stopsText} onChange={(e) => setForm({ ...form, stopsText: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">GPS Hardware Device Code</label>
            <input value={form.gpsDeviceCode} onChange={(e) => setForm({ ...form, gpsDeviceCode: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono" />
          </div>
          <button type="submit" className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700">
            Save Bus Route & GPS Tracker
          </button>
        </form>
      </DetailDrawer>
    </div>
  );
}

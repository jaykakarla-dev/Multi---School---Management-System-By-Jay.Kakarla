import { IconAction } from '../../components/ui/IconAction';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ArrowLeft, Bus, Download, MapPin, Navigation, Phone, Printer, RefreshCw } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { PrintPreviewModal } from '../../components/ui/PrintPreviewModal';
import { DownloadPreviewModal } from '../../components/ui/DownloadPreviewModal';
import { apiRequest } from '../../lib/api';

interface RouteDetailPayload {
  route: {
    id: number;
    route_code: string;
    route_name: string;
    stops: string[];
    vehicle_number: string;
    driver_name: string;
    driver_phone: string;
    gps_device_code: string | null;
    status: string;
  };
  latestGps: {
    latitude: number;
    longitude: number;
    speed_kmh: number;
    heading_deg: number;
    trip_status: string;
    next_stop: string | null;
    eta_minutes: number|null;
    recorded_at: string;
  } | null;
  telemetryHistory: Array<{
    id: number;
    latitude: number;
    longitude: number;
    speed_kmh: number;
    trip_status: string;
    next_stop: string | null;
    eta_minutes: number|null;
    recorded_at: string;
  }>;
}

export function TransportRouteDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<RouteDetailPayload | null>(null);
  const [error, setError] = useState('');
  const [printOpen, setPrintOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);

  const loadRoute = useCallback(async () => {
    if (!id) return;
    try {
      const res = await apiRequest<RouteDetailPayload>(`/api/v1/transport/routes/${id}`);
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load route detail');
    }
  }, [id]);

  useEffect(() => {
    void loadRoute();
    const timer = setInterval(() => void loadRoute(), 8000);
    return () => clearInterval(timer);
  }, [loadRoute]);

  if (error) {
    return (
      <div className="space-y-4">
        <IconAction icon={ArrowLeft} label="Back to Transport & Live GPS" to="/app/transport"/>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">{error}</div>
      </div>
    );
  }

  if (!data) {
    return <div className="p-8 text-sm text-slate-500">Loading Live Bus Route & Telemetry...</div>;
  }

  const { route, latestGps, telemetryHistory } = data;
  const exportRows = telemetryHistory.map((t) => ({
    RouteCode: route.route_code,
    Vehicle: route.vehicle_number,
    Latitude: t.latitude,
    Longitude: t.longitude,
    SpeedKmh: t.speed_kmh,
    Status: t.trip_status,
    NextStop: t.next_stop ?? 'Unavailable',
    ETA: t.eta_minutes,
    Timestamp: t.recorded_at,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <IconAction icon={ArrowLeft} label="Back to Live Fleet Radar" to="/app/transport"/>
        <div className="flex items-center gap-2">
          <IconAction icon={RefreshCw} label="Refresh GPS" onClick={() => void loadRoute()}/>
          <IconAction icon={Printer} label="Print Preview Route"
            action="print"
            onClick={() => setPrintOpen(true)}/>
          <IconAction icon={Download} label="Download GPS Log"
            action="export"
            onClick={() => setDownloadOpen(true)}/>
        </div>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-4 md:p-5 shadow-xs space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-6">
          <div className="flex items-center gap-4">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-indigo-50 text-indigo-700">
              <Bus className="h-7 w-7" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-teal-700">{route.route_code}</span>
                <Badge tone="emerald">{latestGps?.trip_status ?? route.status}</Badge>
              </div>
              <h1 className="mt-1 text-2xl font-black text-slate-900">{route.route_name}</h1>
              <p className="text-xs text-slate-500">
                Vehicle <strong className="font-mono">{route.vehicle_number}</strong> • Tracker {route.gps_device_code ?? 'Manual'}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-1">
            <div className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 text-teal-700" /> Driver: <strong>{route.driver_name}</strong> ({route.driver_phone})</div>
            {latestGps && (
              <>
                <div className="flex items-center gap-1.5 font-mono"><MapPin className="h-3.5 w-3.5 text-amber-600" /> {Number(latestGps.latitude).toFixed(5)}, {Number(latestGps.longitude).toFixed(5)}</div>
                <div className="flex items-center gap-1.5"><Navigation className="h-3.5 w-3.5 text-emerald-600" /> {latestGps.speed_kmh} km/h • Next: <strong>{latestGps.next_stop ?? 'Unavailable'}</strong> {latestGps.eta_minutes != null && '(ETA ' + latestGps.eta_minutes + 'm)'}</div>
              </>
            )}
          </div>
        </div>

        {/* Route Stops Progression */}
        <div>
          <h2 className="text-sm font-black text-slate-900 mb-3">Route Stops & Active Bus Checkpoint</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {route.stops.map((stop, idx) => {
              const isNext = latestGps?.next_stop?.toLowerCase() === stop.toLowerCase();
              return (
                <div key={stop} className={`rounded-2xl border p-4 text-xs ${isNext ? 'border-amber-400 bg-amber-50' : 'border-slate-200 bg-slate-50'}`}>
                  <div className="font-mono text-[11px] text-slate-500">Stop #{idx + 1}</div>
                  <div className="mt-1 text-sm font-black text-slate-900">{stop}</div>
                  {isNext && <Badge tone="amber">Next arrival {latestGps?.eta_minutes != null && '(' + latestGps.eta_minutes + 'm)'}</Badge>}
                </div>
              );
            })}
          </div>
        </div>

        {/* GPS Ping History Table */}
        <div>
          <h2 className="text-sm font-black text-slate-900 mb-3">Recent GPS Telemetry Pings ({telemetryHistory.length})</h2>
          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 font-bold uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Coordinates</th>
                  <th className="px-4 py-3">Speed</th>
                  <th className="px-4 py-3">Next Stop / ETA</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {telemetryHistory.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono">{new Date(t.recorded_at).toLocaleString()}</td>
                    <td className="px-4 py-2.5 font-mono">{Number(t.latitude).toFixed(5)}, {Number(t.longitude).toFixed(5)}</td>
                    <td className="px-4 py-2.5 font-mono font-bold">{t.speed_kmh} km/h</td>
                    <td className="px-4 py-2.5">{t.next_stop ?? 'Unavailable'} {t.eta_minutes != null && '(' + t.eta_minutes + 'm)'}</td>
                    <td className="px-4 py-2.5"><Badge tone="emerald">{t.trip_status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <PrintPreviewModal
        open={printOpen}
        title={`Transport Route Manifest — ${route.route_name}`}
        subtitle={`Vehicle ${route.vehicle_number} • Driver ${route.driver_name} (${route.driver_phone})`}
        onClose={() => setPrintOpen(false)}
      >
        <div className="space-y-3 text-xs">
          <div><strong>Stops Sequence:</strong> {route.stops.join(' → ')}</div>
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b-2 border-slate-300 text-left">
                <th className="py-1.5">Time</th>
                <th className="py-1.5">Coords</th>
                <th className="py-1.5">Speed</th>
                <th className="py-1.5">Next Stop</th>
              </tr>
            </thead>
            <tbody>
              {telemetryHistory.slice(0, 12).map((t) => (
                <tr key={t.id} className="border-b border-slate-200">
                  <td className="py-1.5 font-mono">{new Date(t.recorded_at).toLocaleTimeString()}</td>
                  <td className="py-1.5 font-mono">{Number(t.latitude).toFixed(4)}, {Number(t.longitude).toFixed(4)}</td>
                  <td className="py-1.5 font-mono">{t.speed_kmh} km/h</td>
                  <td className="py-1.5">{t.next_stop ?? 'Unavailable'} {t.eta_minutes != null && '(' + t.eta_minutes + 'm)'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PrintPreviewModal>

      <DownloadPreviewModal
        open={downloadOpen}
        baseFilename={`gps-${route.route_code.toLowerCase()}`}
        columns={['RouteCode', 'Vehicle', 'Latitude', 'Longitude', 'SpeedKmh', 'Status', 'NextStop', 'ETA', 'Timestamp']}
        rows={exportRows}
        onClose={() => setDownloadOpen(false)}
      />
    </div>
  );
}

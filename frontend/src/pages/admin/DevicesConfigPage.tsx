import { IconAction } from '../../components/ui/IconAction';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import React, { useCallback, useEffect, useState } from 'react';
import { Fingerprint, Navigation, Plus, RefreshCw } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDeleteModal } from '../../components/ui/ConfirmDeleteModal';
import { DataTable } from '../../components/ui/DataTable';
import { DetailDrawer } from '../../components/ui/DetailDrawer';
import { RecordActions } from '../../components/ui/RecordActions';
import { apiRequest } from '../../lib/api';

interface DeviceRow {
  id: number;
  school_id: number;
  school_code?: string;
  device_type: 'biometric' | 'gps';
  device_code: string;
  serial_or_imei: string;
  name: string;
  vendor: string;
  protocol: string;
  ip_or_route: string;
  port: number;
  location_or_vehicle: string;
  sync_interval_sec: number;
  offline_buffer: number;
  enabled: number;
  status: string;
}

export function DevicesConfigPage() {
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<DeviceRow | null>(null);
  const [viewing, setViewing] = useState<DeviceRow | null>(null);
  const [deleting, setDeleting] = useState<DeviceRow | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    deviceType: 'biometric' as 'biometric' | 'gps',
    deviceCode: '',
    serialOrImei: '',
    name: '',
    vendor: 'ZKTeco',
    protocol: 'ADMS',
    ipOrRoute: '192.168.1.210',
    port: 4370,
    locationOrVehicle: 'Library Wing',
    syncIntervalSec: 30,
    offlineBuffer: true,
    enabled: true,
  });

  const loadData = useCallback(async () => {
    const res = await apiRequest<{ devices: DeviceRow[] }>('/api/v1/devices');
    setDevices(res.devices);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSyncFromCodebase = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{ syncedBiometric: number; syncedGps: number }>('/api/v1/devices/sync-from-codebase', { method: 'POST' });
      setMsg(`Synced ${res.syncedBiometric} biometric & ${res.syncedGps} GPS devices from config/devices.json.`);
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const openCreate = () => {
    setEditing(null);
    setForm({
      deviceType: 'biometric',
      deviceCode: '',
      serialOrImei: '',
      name: '',
      vendor: 'ZKTeco',
      protocol: 'ADMS',
      ipOrRoute: '192.168.1.215',
      port: 4370,
      locationOrVehicle: 'New Campus Gate',
      syncIntervalSec: 30,
      offlineBuffer: true,
      enabled: true,
    });
    setFormOpen(true);
  };

  const openEdit = (d: DeviceRow) => {
    setEditing(d);
    setForm({
      deviceType: d.device_type,
      deviceCode: d.device_code,
      serialOrImei: d.serial_or_imei,
      name: d.name,
      vendor: d.vendor,
      protocol: d.protocol,
      ipOrRoute: d.ip_or_route,
      port: d.port,
      locationOrVehicle: d.location_or_vehicle,
      syncIntervalSec: d.sync_interval_sec,
      offlineBuffer: d.offline_buffer === 1,
      enabled: d.enabled === 1,
    });
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (editing) {
        await apiRequest(`/api/v1/devices/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
      } else {
        await apiRequest('/api/v1/devices', {
          method: 'POST',
          body: JSON.stringify(form),
        });
      }
      setFormOpen(false);
      setMsg('Device saved to MySQL & synced with codebase config/devices.json.');
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (d: DeviceRow) => {
    await apiRequest(`/api/v1/devices/${d.id}`, {
      method: 'PUT',
      body: JSON.stringify({ enabled: d.enabled !== 1 }),
    });
    await loadData();
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await apiRequest(`/api/v1/devices/${deleting.id}`, { method: 'DELETE' });
      setDeleting(null);
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Configurable Biometric & Live GPS Devices</h1>
          <p className="text-sm text-slate-500">Enter ZKTeco ADMS biometric terminals or Live GPS trackers in UI or directly in <code className="font-mono text-indigo-700">config/devices.json</code>.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <IconAction icon={RefreshCw} label="Sync from config/devices.json" onClick={() => void handleSyncFromCodebase()}/>
          <IconAction icon={Plus} label="Register Device" tone="primary" onClick={openCreate}/>
        </div>
      </div>

      {msg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{msg}</div>}

      <DataTable
        title="Connected Hardware Registry"
        subtitle="Two-way synced with config/devices.json"
        rows={devices}
        rowKey={(r) => r.id}
        columns={[
          {
            key: 'dev',
            header: 'Device',
            exportValue: (r) => `${r.device_code} (${r.serial_or_imei})`,
            render: (r) => (
              <div className="flex items-center gap-2.5">
                <div className={`rounded-xl p-2 ${r.device_type === 'biometric' ? 'bg-indigo-50 text-indigo-600' : 'bg-orange-50 text-orange-600'}`}>
                  {r.device_type === 'biometric' ? <Fingerprint className="h-4 w-4" /> : <Navigation className="h-4 w-4" />}
                </div>
                <div>
                  <div className="font-bold text-slate-900">{r.name}</div>
                  <div className="text-xs font-mono text-slate-500">{r.device_code} • SN/IMEI: {r.serial_or_imei}</div>
                </div>
              </div>
            ),
          },
          { key: 'proto', header: 'Vendor / Protocol', exportValue: (r) => `${r.vendor} ${r.protocol}`, render: (r) => <span className="text-xs font-semibold">{r.vendor} • {r.protocol}</span> },
          { key: 'endpoint', header: 'IP / Route & Location', exportValue: (r) => `${r.ip_or_route} (${r.location_or_vehicle})`, render: (r) => <div className="text-xs"><div className="font-mono">{r.ip_or_route}{r.port ? `:${r.port}` : ''}</div><div className="text-slate-500">{r.location_or_vehicle}</div></div> },
          { key: 'status', header: 'State', exportValue: (r) => (r.enabled === 1 ? 'Enabled' : 'Disabled'), render: (r) => <Badge tone={r.enabled === 1 ? 'emerald' : 'slate'}>{r.enabled === 1 ? 'Enabled' : 'Disabled'}</Badge> },
          {
            key: 'actions',
            header: 'Actions',
            render: (r) => (
              <RecordActions
                onView={() => setViewing(r)}
                onEdit={() => openEdit(r)}
                onManage={() => void handleToggle(r)}
                onDelete={() => setDeleting(r)}
                manageLabel={r.enabled === 1 ? 'Disable' : 'Enable'}
              />
            ),
          },
        ]}
      />

      <DetailDrawer open={formOpen} title={editing ? `Edit Device: ${editing.device_code}` : 'Register Biometric or GPS Device'} onClose={() => setFormOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Device Type</label>
              <SearchableSelect disabled={Boolean(editing)} value={form.deviceType} onChange={(e) => setForm({ ...form, deviceType: e.target.value as 'biometric' | 'gps', vendor: e.target.value === 'biometric' ? 'ZKTeco' : 'Teltonika', protocol: e.target.value === 'biometric' ? 'ADMS' : 'GT06/HTTP' })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
                <option value="biometric">Biometric (ZKTeco ADMS)</option>
                <option value="gps">Live GPS Tracker</option>
              </SearchableSelect>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Device Code</label>
              <input required disabled={Boolean(editing)} value={form.deviceCode} onChange={(e) => setForm({ ...form, deviceCode: e.target.value.toUpperCase() })} placeholder="ZK-HOSTEL-03" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Serial Number / IMEI</label>
              <input required value={form.serialOrImei} onChange={(e) => setForm({ ...form, serialOrImei: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Device Name</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{form.deviceType === 'biometric' ? 'IP Address' : 'Route Code'}</label>
              <input required value={form.ipOrRoute} onChange={(e) => setForm({ ...form, ipOrRoute: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{form.deviceType === 'biometric' ? 'Location' : 'Vehicle Number'}</label>
              <input required value={form.locationOrVehicle} onChange={(e) => setForm({ ...form, locationOrVehicle: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </div>
          </div>
          <button type="submit" disabled={busy} className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700">
            Save & Sync to config/devices.json
          </button>
        </form>
      </DetailDrawer>

      <DetailDrawer open={Boolean(viewing)} title={viewing?.name ?? 'Device Details'} subtitle={viewing?.device_code ?? ''} onClose={() => setViewing(null)}>
        {viewing && (
          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
            <div><span className="text-xs text-slate-500 block">Type</span><Badge tone="indigo">{viewing.device_type}</Badge></div>
            <div><span className="text-xs text-slate-500 block">Serial / IMEI</span><strong className="font-mono">{viewing.serial_or_imei}</strong></div>
            <div><span className="text-xs text-slate-500 block">Vendor</span><strong>{viewing.vendor}</strong></div>
            <div><span className="text-xs text-slate-500 block">Protocol</span><strong>{viewing.protocol}</strong></div>
            <div><span className="text-xs text-slate-500 block">Endpoint / Route</span><strong className="font-mono">{viewing.ip_or_route}:{viewing.port}</strong></div>
            <div><span className="text-xs text-slate-500 block">Sync Interval</span><strong>{viewing.sync_interval_sec}s</strong></div>
          </div>
        )}
      </DetailDrawer>

      <ConfirmDeleteModal open={Boolean(deleting)} itemLabel={deleting?.name ?? 'Device'} busy={busy} onCancel={() => setDeleting(null)} onConfirm={() => void handleDelete()} />
    </div>
  );
}

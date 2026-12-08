import { IconAction } from '../../components/ui/IconAction';
import { Undo2 } from 'lucide-react';
import { localDateInput } from '../../lib/localDateInput';
import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, Building, Package, Plus } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { DataTable } from '../../components/ui/DataTable';
import { DetailDrawer } from '../../components/ui/DetailDrawer';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

interface InventoryRow {
  id: number;
  item_code: string;
  barcode: string;
  name: string;
  category: string;
  quantity: number;
  unit_cost: number;
  location: string;
  condition_status: string;
}

interface BookRow {
  id: number;
  isbn: string;
  title: string;
  author: string;
  category: string;
  total_copies: number;
  available_copies: number;
  shelf_location: string;
}

interface BookIssueRow {
  id: number;
  book_id: number;
  book_title: string;
  borrower_name: string;
  due_date: string;
  status: string;
}

interface HostelRow {
  id: number;
  building_name: string;
  room_no: string;
  room_type: string;
  capacity: number;
  occupied: number;
  annual_fee: number;
  warden_name: string;
  status: string;
}

function BarcodeSvg({ value }: { value: string }) {
  const bars = value.split('').map((ch, idx) => ((ch.charCodeAt(0) + idx * 7) % 3) + 1);
  let x = 2;
  return (
    <div className="barcode-card inline-flex flex-col items-center rounded-lg border border-slate-200 bg-white px-2 py-1">
      <svg width="96" height="24" viewBox="0 0 96 24">
        {bars.map((w, i) => {
          const rectX = x;
          x += w + 2;
          return <rect key={i} x={rectX} y={2} width={w} height={20} fill="#0F172A" />;
        })}
      </svg>
      <span className="font-mono text-[9px] text-slate-600">{value}</span>
    </div>
  );
}

export function OperationsPage() {
  const { can } = useAuth();
  const [tab, setTab] = useState<'inventory' | 'library' | 'hostel'>('inventory');
  const [items, setItems] = useState<InventoryRow[]>([]);
  const [books, setBooks] = useState<BookRow[]>([]);
  const [issues, setIssues] = useState<BookIssueRow[]>([]);
  const [rooms, setRooms] = useState<HostelRow[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const [invForm, setInvForm] = useState({
    itemCode: '',
    barcode: '',
    name: '',
    category: 'IT & Smartboard',
    quantity: 5,
    unitCost: 12000,
    location: 'Main Campus Store',
  });

  const loadData = useCallback(async () => {
    const [invRes, libRes, hosRes] = await Promise.all([
      apiRequest<{ items: InventoryRow[] }>('/api/v1/inventory').catch(() => ({ items: [] })),
      apiRequest<{ books: BookRow[]; issues: BookIssueRow[] }>('/api/v1/library').catch(() => ({ books: [], issues: [] })),
      apiRequest<{ rooms: HostelRow[] }>('/api/v1/hostel').catch(() => ({ rooms: [] })),
    ]);
    setItems(invRes.items);
    setBooks(libRes.books);
    setIssues(libRes.issues);
    setRooms(hosRes.rooms);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleAddInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/v1/inventory', { method: 'POST', body: JSON.stringify(invForm) });
    setDrawerOpen(false);
    setMsg('Asset added with generated barcode.');
    await loadData();
  };

  const [selectedBook, setSelectedBook] = useState<BookRow | null>(null);
  const [issuing, setIssuing] = useState(false);
  const [issueError, setIssueError] = useState('');
  const handleIssueBook = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedBook || issuing) return;
    const fields = new FormData(event.currentTarget);
    setIssuing(true);
    setIssueError('');
    try {
      await apiRequest('/api/v1/library/issue', { method: 'POST', body: JSON.stringify({
        bookId: selectedBook.id, borrowerName: fields.get('borrowerName'),
        borrowerRef: fields.get('borrowerRef'), dueDate: fields.get('dueDate'),
      }) });
      setMsg(`Issued "${selectedBook.title}" to ${fields.get('borrowerName')}.`);
      setSelectedBook(null);
      await loadData();
    } catch (error) {
      setIssueError(error instanceof Error ? error.message : 'Unable to issue book');
    } finally {
      setIssuing(false);
    }
  };

  const handleReturnBook = async (issueId: number) => {
    await apiRequest(`/api/v1/library/issues/${issueId}/return`, { method: 'PATCH' });
    setMsg('Book returned and stock incremented.');
    await loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Inventory (Barcode), Library & Hostel</h1>
          <p className="text-sm text-slate-500">Asset stock & barcode tracking, library catalog issuing/returns, and hostel room capacity management.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            <button type="button" onClick={() => setTab('inventory')} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${tab === 'inventory' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>Inventory ({items.length})</button>
            <button type="button" onClick={() => setTab('library')} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${tab === 'library' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>Library ({books.length})</button>
            <button type="button" onClick={() => setTab('hostel')} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${tab === 'hostel' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>Hostel ({rooms.length})</button>
          </div>
          {can('inventory', 'create') && tab === 'inventory' && (
            <IconAction icon={Plus} label="Add Asset" tone="primary" onClick={() => { setInvForm({ itemCode: `AST-${Date.now().toString().slice(-4)}`, barcode: `8901001${Math.floor(100000 + Math.random() * 899999)}`, name: '', category: 'IT & Smartboard', quantity: 5, unitCost: 12000, location: 'Main Campus Store' }); setDrawerOpen(true); }}/>
          )}
        </div>
      </div>

      {msg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{msg}</div>}

      {tab === 'inventory' && (
        <DataTable
          title="Campus Assets & Barcode Registry"
          rows={items}
          rowKey={(r) => r.id}
          columns={[
            { key: 'name', header: 'Asset', exportValue: (r) => `${r.item_code} ${r.name}`, render: (r) => <div className="flex items-center gap-2"><Package className="h-4 w-4 text-indigo-600" /><div><div className="font-bold">{r.name}</div><div className="text-xs text-slate-500">{r.category} • {r.location}</div></div></div> },
            { key: 'barcode', header: 'Barcode Label', exportValue: (r) => r.barcode, render: (r) => <BarcodeSvg value={r.barcode} /> },
            { key: 'qty', header: 'Stock & Value', exportValue: (r) => r.quantity, render: (r) => <div className="text-xs font-mono"><strong>{r.quantity} units</strong> @ ₹{Number(r.unit_cost).toLocaleString()}</div> },
            { key: 'cond', header: 'Condition', exportValue: (r) => r.condition_status, render: (r) => <Badge tone={r.condition_status === 'good' ? 'emerald' : 'amber'}>{r.condition_status}</Badge> },
          ]}
        />
      )}

      {tab === 'library' && (
        <div className="space-y-6">
          <DataTable
            title="Library Catalog"
            rows={books}
            rowKey={(r) => r.id}
            columns={[
              { key: 'title', header: 'Book', exportValue: (r) => `${r.title} (${r.isbn})`, render: (r) => <div className="flex items-center gap-2"><BookOpen className="h-4 w-4 text-indigo-600" /><div><div className="font-bold">{r.title}</div><div className="text-xs text-slate-500">{r.author} • ISBN {r.isbn}</div></div></div> },
              { key: 'avail', header: 'Availability', exportValue: (r) => `${r.available_copies}/${r.total_copies}`, render: (r) => <Badge tone={r.available_copies > 0 ? 'emerald' : 'rose'}>{r.available_copies} / {r.total_copies} avail</Badge> },
              { key: 'shelf', header: 'Shelf', exportValue: (r) => r.shelf_location, render: (r) => <span className="font-mono text-xs">{r.shelf_location}</span> },
              { key: 'act', header: 'Issue', render: (r) => r.available_copies > 0 && can('library', 'manage') ? <IconAction icon={BookOpen} label="Issue Copy" onClick={() => { setIssueError(''); setSelectedBook(r); }}/> : null },
            ]}
          />
          {issues.length > 0 && (
            <DataTable
              title="Active & Returned Library Loans"
              rows={issues}
              rowKey={(r) => r.id}
              columns={[
                { key: 'b', header: 'Book', exportValue: (r) => r.book_title, render: (r) => <span className="font-bold">{r.book_title}</span> },
                { key: 'br', header: 'Borrower', exportValue: (r) => r.borrower_name, render: (r) => <span className="text-xs">{r.borrower_name}</span> },
                { key: 'st', header: 'Status', exportValue: (r) => r.status, render: (r) => <Badge tone={r.status === 'returned' ? 'emerald' : 'amber'}>{r.status}</Badge> },
                { key: 'ret', header: 'Action', render: (r) => r.status === 'issued' ? <IconAction icon={Undo2} label="Mark Returned" onClick={() => void handleReturnBook(r.id)}/> : null },
              ]}
            />
          )}
        </div>
      )}

      {tab === 'hostel' && (
        <DataTable
          title="Hostel Residences & Room Capacity"
          rows={rooms}
          rowKey={(r) => r.id}
          columns={[
            { key: 'b', header: 'Building & Room', exportValue: (r) => `${r.building_name} ${r.room_no}`, render: (r) => <div className="flex items-center gap-2"><Building className="h-4 w-4 text-indigo-600" /><div><div className="font-bold">{r.building_name}</div><div className="text-xs font-mono text-slate-500">Room {r.room_no} • {r.room_type}</div></div></div> },
            { key: 'occ', header: 'Occupancy', exportValue: (r) => `${r.occupied}/${r.capacity}`, render: (r) => <Badge tone="sky">{r.occupied} / {r.capacity} beds</Badge> },
            { key: 'fee', header: 'Annual Fee', exportValue: (r) => r.annual_fee, render: (r) => <span className="font-mono text-xs font-bold">₹{Number(r.annual_fee).toLocaleString()}</span> },
            { key: 'w', header: 'Warden', exportValue: (r) => r.warden_name, render: (r) => <span className="text-xs">{r.warden_name}</span> },
          ]}
        />
      )}

      <DetailDrawer open={Boolean(selectedBook)} title="Issue library copy" subtitle={selectedBook?.title} onClose={() => { if (!issuing) setSelectedBook(null); }}>
        <form onSubmit={handleIssueBook} className="grid gap-4">
          <label className="grid gap-1 text-sm font-semibold">Borrower name<input name="borrowerName" required minLength={2} maxLength={160} className="rounded-xl border border-slate-200 p-2.5" /></label>
          <label className="grid gap-1 text-sm font-semibold">Borrower reference<input name="borrowerRef" required minLength={2} maxLength={64} className="rounded-xl border border-slate-200 p-2.5" /></label>
          <label className="grid gap-1 text-sm font-semibold">Return due date<input type="date" name="dueDate" required min={localDateInput()} className="rounded-xl border border-slate-200 p-2.5" /></label>
          {issueError && <p role="alert" className="text-sm text-rose-700">{issueError}</p>}
          <button disabled={issuing} className="min-h-11 rounded-xl bg-teal-600 px-4 text-sm font-bold text-white">{issuing ? 'Issuing…' : 'Issue copy'}</button>
        </form>
      </DetailDrawer>
      <DetailDrawer open={drawerOpen} title="Add Inventory Asset & Barcode" onClose={() => setDrawerOpen(false)}>
        <form onSubmit={handleAddInventory} className="space-y-3">
          <input required value={invForm.itemCode} onChange={(e) => setInvForm({ ...invForm, itemCode: e.target.value })} placeholder="Item Code" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono" />
          <input required value={invForm.barcode} onChange={(e) => setInvForm({ ...invForm, barcode: e.target.value })} placeholder="Barcode Number" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono" />
          <input required value={invForm.name} onChange={(e) => setInvForm({ ...invForm, name: e.target.value })} placeholder="Asset Name" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <input type="number" required value={invForm.quantity} onChange={(e) => setInvForm({ ...invForm, quantity: Number(e.target.value) })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <input type="number" required value={invForm.unitCost} onChange={(e) => setInvForm({ ...invForm, unitCost: Number(e.target.value) })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>
          <input required value={invForm.location} onChange={(e) => setInvForm({ ...invForm, location: e.target.value })} placeholder="Location" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <button type="submit" className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white">Save Asset</button>
        </form>
      </DetailDrawer>
    </div>
  );
}

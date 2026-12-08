import { IconAction } from '../../components/ui/IconAction';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, FileText, Plus, Video } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { DetailDrawer } from '../../components/ui/DetailDrawer';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

interface MaterialRow {
  id: number;
  class_name: string;
  subject_name: string;
  title: string;
  material_type: 'PDF Notes' | 'Video Lecture' | 'Assignment' | 'Live Class';
  resource_url: string;
  due_date: string | null;
  instructor_name: string;
  description: string | null;
}

export function LmsClassesPage() {
  const { can } = useAuth();
  const [materials, setMaterials] = useState<MaterialRow[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [form, setForm] = useState({
    className: 'Grade 8',
    subjectName: 'Computer Science',
    title: '',
    materialType: 'Live Class' as MaterialRow['material_type'],
    resourceUrl: 'https://meet.multischoolerp.local/live-session',
    instructorName: 'Prof. Rohan Verma',
    description: '',
  });

  const loadData = useCallback(async () => {
    const res = await apiRequest<{ materials: MaterialRow[] }>('/api/v1/lms/materials');
    setMaterials(res.materials);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/v1/lms/materials', { method: 'POST', body: JSON.stringify(form) });
    setDrawerOpen(false);
    setForm({ ...form, title: '', description: '' });
    await loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">LMS & Online Classes</h1>
          <p className="text-sm text-slate-500">Digital study material, video lessons, homework assignments & live virtual classrooms.</p>
        </div>
        {can('lms', 'create') && (
          <IconAction icon={Plus} label="Publish Material / Class" tone="primary" onClick={() => setDrawerOpen(true)}/>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {materials.map((m) => (
          <div key={m.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Badge tone={m.material_type === 'Live Class' ? 'rose' : m.material_type === 'Assignment' ? 'amber' : 'indigo'}>
                  {m.material_type === 'Live Class' ? <Video className="h-3 w-3" /> : <FileText className="h-3 w-3" />} {m.material_type}
                </Badge>
                <span className="text-xs font-semibold text-slate-500">{m.class_name}</span>
              </div>
              <h3 className="text-base font-bold text-slate-900">{m.title}</h3>
              <p className="text-xs text-slate-600">{m.description}</p>
            </div>
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600">{m.instructor_name}</span>
              <a href={m.resource_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold text-indigo-600 hover:underline">
                {m.material_type === 'Live Class' ? 'Join Class' : 'Open Material'} <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        ))}
      </div>

      <DetailDrawer open={drawerOpen} title="Publish LMS Material or Online Class" onClose={() => setDrawerOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-3">
          <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Title" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <input required value={form.className} onChange={(e) => setForm({ ...form, className: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <input required value={form.subjectName} onChange={(e) => setForm({ ...form, subjectName: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>
          <SearchableSelect value={form.materialType} onChange={(e) => setForm({ ...form, materialType: e.target.value as MaterialRow['material_type'] })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
            <option value="Live Class">Live Class</option>
            <option value="PDF Notes">PDF Notes</option>
            <option value="Video Lecture">Video Lecture</option>
            <option value="Assignment">Assignment</option>
          </SearchableSelect>
          <input required value={form.resourceUrl} onChange={(e) => setForm({ ...form, resourceUrl: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono" />
          <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Instructions..." className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <button type="submit" className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white">Publish</button>
        </form>
      </DetailDrawer>
    </div>
  );
}

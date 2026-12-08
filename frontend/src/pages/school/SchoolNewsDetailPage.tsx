import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, Printer } from 'lucide-react';
import { PrintPreviewModal } from '../../components/ui/PrintPreviewModal';

interface NewsItem {
  id: number;
  title: string;
  body: string;
  priority: string;
  created_at: string;
}

export function SchoolNewsDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [item, setItem] = useState<NewsItem | null>(null);
  const [printOpen, setPrintOpen] = useState(false);

  useEffect(() => {
    fetch('/api/v1/public/school-showcase')
      .then((r) => (r.ok ? r.json() : { news: [] }))
      .then((d) => {
        const list: NewsItem[] = d.news || [];
        const match = list.find((n) => String(n.id) === id) ?? list[0] ?? {
          id: Number(id) || 1,
          title: 'Fun Learning Activities & Stem Carnival 2026',
          body: 'Our annual Discovery & Play Showcase welcomes parents to explore student art studios, robotics showcases, and safe outdoor turf games.',
          priority: 'NORMAL',
          created_at: new Date().toISOString(),
        };
        setItem(match);
      })
      .catch(() => {});
  }, [id]);

  if (!item) {
    return <div className="p-12 text-center text-sm text-slate-500">Loading circular...</div>;
  }

  return (
    <div className="py-12">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <Link
            to="/demo-school/news"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to News
          </Link>
          <button
            type="button"
            onClick={() => setPrintOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-600"
          >
            <Printer className="h-3.5 w-3.5" /> Print Notice Circular
          </button>
        </div>

        <article className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <img src="/images/teachers-class.jpg" alt={item.title} className="h-72 w-full object-cover" />
          <div className="p-8">
            <div className="flex items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1 font-semibold text-slate-500">
                <Calendar className="h-3.5 w-3.5 text-teal-600" />
                {new Date(item.created_at).toLocaleDateString()}
              </span>
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-extrabold text-amber-800">{item.priority}</span>
            </div>
            <h1 className="mt-3 text-3xl font-black text-slate-900">{item.title}</h1>
            <p className="mt-5 text-base leading-relaxed text-slate-700 whitespace-pre-line">{item.body}</p>
          </div>
        </article>
      </div>

      <PrintPreviewModal
        open={printOpen}
        title={item.title}
        subtitle={`Circular #${item.id} • Published ${new Date(item.created_at).toLocaleDateString()}`}
        onClose={() => setPrintOpen(false)}
      >
        <div className="space-y-4 text-sm leading-relaxed text-slate-800">
          <p>{item.body}</p>
          <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600 border border-slate-200">
            Issued via Horizon International Academy ERP Communication Module.
          </div>
        </div>
      </PrintPreviewModal>
    </div>
  );
}

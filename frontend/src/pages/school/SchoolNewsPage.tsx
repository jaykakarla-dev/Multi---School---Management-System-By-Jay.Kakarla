import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, Newspaper } from 'lucide-react';

interface NewsItem {
  id: number;
  school_id?: number;
  title: string;
  body: string;
  priority: string;
  created_at: string;
}

export function SchoolNewsPage() {
  const [news, setNews] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/v1/public/school-showcase')
      .then((r) => (r.ok ? r.json() : { news: [] }))
      .then((d) => setNews(d.news || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const displayNews: NewsItem[] =
    news.length > 0
      ? news
      : [
          {
            id: 1,
            title: 'Fun Learning Activities & Stem Carnival 2026',
            body: 'Young explorers showcase sensory science kits, playground sports relays, and robotics creations in front of parents.',
            priority: 'NORMAL',
            created_at: new Date().toISOString(),
          },
          {
            id: 2,
            title: 'ZKTeco Smart Gate & Live GPS Bus Alerts Now Live',
            body: 'Real-time check-in notifications and route ETAs arrive instantaneously inside the Multi-School Parent Android App.',
            priority: 'URGENT',
            created_at: new Date().toISOString(),
          },
        ];

  return (
    <div className="py-12">
      <section className="mx-auto school-site-width px-4 sm:px-6 lg:px-8">
        <div className="border-b border-slate-200 pb-8">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-800">
            <Newspaper className="h-3.5 w-3.5" /> Campus Dispatch & Notices
          </span>
          <h1 className="mt-3 text-4xl font-black text-slate-900">Latest Campus News & Announcements</h1>
          <p className="mt-2 max-w-2xl text-slate-600">
            Live public notices synchronized straight from the Horizon International Academy Multi-School ERP database.
          </p>
        </div>

        {loading && <div className="mt-8 text-sm text-slate-500">Loading latest campus notices...</div>}

        <div className="mt-10 grid md:grid-cols-2 gap-6">
          {displayNews.map((item, idx) => (
            <article
              key={item.id}
              className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm hover:shadow-xl transition flex flex-col sm:flex-row"
            >
              <img
                src={idx % 2 === 0 ? '/images/teachers-class.jpg' : '/images/playground-kids.jpg'}
                alt={item.title}
                className="h-52 sm:h-auto sm:w-48 object-cover shrink-0"
              />
              <div className="p-6 flex flex-col justify-between flex-1">
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 text-slate-500 font-semibold">
                      <Calendar className="h-3.5 w-3.5 text-teal-600" />
                      {new Date(item.created_at).toLocaleDateString()}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                        item.priority === 'URGENT' ? 'bg-rose-100 text-rose-700' : 'bg-teal-100 text-teal-800'
                      }`}
                    >
                      {item.priority}
                    </span>
                  </div>
                  <h2 className="mt-2 text-lg font-black text-slate-900">{item.title}</h2>
                  <p className="mt-2 text-sm text-slate-600 line-clamp-3">{item.body}</p>
                </div>
                <Link
                  to={`/demo-school/news/${item.id}`}
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-extrabold text-teal-700 hover:underline"
                >
                  <span>Read Full Circular</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

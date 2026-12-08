import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Building2, CheckCircle2, Globe, LayoutDashboard, Layers, Sparkles } from 'lucide-react';
import { apiRequest } from '../../lib/api';

interface PublicWebsiteSummary {
  id: number;
  school_id: number | null;
  school_name: string | null;
  school_code: string | null;
  school_slug: string | null;
  slug: string;
  name: string;
  template_key: 'edukids' | 'discovery-house' | 'little-minds' | 'kiden';
  tagline: string | null;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  background_color: string;
  isPrimaryForSchool: boolean;
  page_count: number;
  section_count: number;
  card_count: number;
}

interface PublicSchoolSummary {
  id: number;
  code: string;
  name: string;
  slug: string;
  email: string;
  phone: string;
  address: string | null;
  theme_color: string;
  primary_website_slug: string | null;
  primary_website_name: string | null;
}

const PREVIEW_IMAGE: Record<PublicWebsiteSummary['template_key'], string> = {
  edukids: '/images/edukids-students.jpg',
  'discovery-house': '/images/montessori-classroom.jpg',
  'little-minds': '/images/little-minds-kids.jpg',
  kiden: '/images/hero-kids.jpg',
};

export function WebsitesDirectoryPage() {
  const [websites, setWebsites] = useState<PublicWebsiteSummary[]>([]);
  const [schools, setSchools] = useState<PublicSchoolSummary[]>([]);
  const [selectedSchoolSlug, setSelectedSchoolSlug] = useState<string>('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ websites: PublicWebsiteSummary[]; schools: PublicSchoolSummary[] }>('/api/v1/public/websites')
      .then((res) => {
        setWebsites(res.websites);
        setSchools(res.schools);
      })
      .finally(() => setLoading(false));
  }, []);

  const selectedSchool = schools.find((s) => s.slug === selectedSchoolSlug) ?? null;
  const visibleWebsites =
    selectedSchoolSlug === 'all'
      ? websites
      : websites.filter((w) => w.school_slug === selectedSchoolSlug);

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto school-site-width flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-[#142F25] text-white font-black">MS</div>
            <div>
              <div className="text-sm font-black text-[#142F25]">Multi-School Websites Hub</div>
              <div className="text-[11px] font-semibold text-slate-500">Customer-Assigned &amp; CMS-Managed Public Websites</div>
            </div>
          </Link>
          <div className="flex items-center gap-2">
            <Link to="/" className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
              ERP Overview
            </Link>
            <Link to="/login" className="inline-flex items-center gap-1.5 rounded-xl bg-[#116849] px-4 py-2 text-xs font-bold text-white hover:bg-[#196541]">
              <LayoutDashboard className="h-3.5 w-3.5" /> ERP &amp; CMS Login
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto school-site-width space-y-8 px-4 py-10 sm:px-6">
        <div className="rounded-3xl bg-gradient-to-br from-[#142F25] via-[#24523D] to-[#0D5C46] p-8 text-white shadow-xl">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-amber-300">
            <Globe className="h-3.5 w-3.5" /> Select Customer School or Live School Website
          </div>
          <h1 className="mt-3 text-3xl font-black sm:text-4xl">
            Every Customer School Can Select &amp; Run Its Own Live Website
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-white/80">
            Choose a school below to view its assigned live site, or explore Edukids., Discovery House Montessori, Little Minds, and Kiden directly — all headers, menus, pages, sections, cards, and footers are live from MariaDB.
          </p>

          {/* Customer Selector Pills */}
          <div className="mt-6 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedSchoolSlug('all')}
              className={`rounded-full px-4 py-2 text-xs font-bold transition ${
                selectedSchoolSlug === 'all' ? 'bg-[#FF7143] text-white shadow-md' : 'bg-white/15 text-white hover:bg-white/25'
              }`}
            >
              All Customers ({schools.length})
            </button>
            {schools.map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => setSelectedSchoolSlug(sc.slug)}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${
                  selectedSchoolSlug === sc.slug ? 'bg-[#FBBF24] text-[#142F25] shadow-md' : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                <Building2 className="h-3.5 w-3.5" />
                <span>{sc.name}</span>
              </button>
            ))}
          </div>

          {selectedSchool && selectedSchool.primary_website_slug && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/10 p-4 backdrop-blur-sm">
              <div className="text-xs">
                <div className="font-bold text-amber-300">Selected Customer Primary Website</div>
                <div className="text-sm font-black">{selectedSchool.name} → {selectedSchool.primary_website_name}</div>
              </div>
              <Link
                to={`/sites/${selectedSchool.primary_website_slug}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-black text-[#142F25] hover:bg-amber-300"
              >
                Open Customer Website Now <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading published websites from MariaDB...</div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {visibleWebsites.map((w) => (
              <div
                key={w.id}
                className="group overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-xl"
              >
                <div className="relative h-56 overflow-hidden">
                  <img
                    src={PREVIEW_IMAGE[w.template_key]}
                    alt={w.name}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                  <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                    <span
                      className="rounded-full px-3 py-1 text-[11px] font-black text-white shadow"
                      style={{ backgroundColor: w.primary_color }}
                    >
                      {w.template_key}
                    </span>
                    {w.isPrimaryForSchool && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-3 py-1 text-[11px] font-black text-white shadow">
                        <CheckCircle2 className="h-3 w-3" /> Assigned Primary
                      </span>
                    )}
                  </div>
                  <div className="absolute bottom-3 left-4 right-4 text-white">
                    <div className="text-xs font-bold text-white/80">{w.school_name ?? 'Demo Tenant'}</div>
                    <h2 className="text-2xl font-black">{w.name}</h2>
                  </div>
                </div>

                <div className="p-6 space-y-4">
                  <p className="text-sm text-slate-600">{w.tagline}</p>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-50 px-4 py-3 text-xs font-bold text-slate-700">
                    <span>{w.page_count} Editable Pages</span>
                    <span>•</span>
                    <span>{w.section_count} Sections</span>
                    <span>•</span>
                    <span>{w.card_count} Cards</span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5">
                      {[w.primary_color, w.secondary_color, w.accent_color, w.background_color].map((c, idx) => (
                        <span
                          key={idx}
                          className="h-5 w-5 rounded-full border border-slate-300"
                          style={{ backgroundColor: c }}
                          title={c}
                        />
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link
                        to={`/sites/${w.slug}`}
                        className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black text-white transition"
                        style={{ backgroundColor: w.primary_color }}
                      >
                        <Sparkles className="h-3.5 w-3.5" /> Visit Website <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                      <Link
                        to={`/sites/${w.slug}/downloads`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        <Layers className="h-3.5 w-3.5" /> School apps
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

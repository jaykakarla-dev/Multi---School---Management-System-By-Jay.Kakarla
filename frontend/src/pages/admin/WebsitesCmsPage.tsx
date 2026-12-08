import { IconAction } from '../../components/ui/IconAction';
import { X, Pencil, Ban } from 'lucide-react';
import { WorkspaceLink as Link } from '../../lib/workspaceNavigation';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import React, { useCallback, useEffect, useState } from 'react';

import {
  CheckCircle2,
  Download,
  ExternalLink,
  Globe,
  Layers,
  Lock,
  Plus,
  Printer,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDeleteModal } from '../../components/ui/ConfirmDeleteModal';
import { DetailDrawer } from '../../components/ui/DetailDrawer';
import { DownloadPreviewModal } from '../../components/ui/DownloadPreviewModal';
import { PrintPreviewModal } from '../../components/ui/PrintPreviewModal';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

interface WebsitePermissionsFlags {
  canView: boolean;
  canEditHeader: boolean;
  canEditFooter: boolean;
  canEditPages: boolean;
  canEditSections: boolean;
  canEditCards: boolean;
  canManageTheme: boolean;
  canDelete: boolean;
  source: string;
}

interface WebsiteSummary {
  id: number;
  school_id: number | null;
  school_name: string | null;
  school_code: string | null;
  slug: string;
  name: string;
  template_key: 'edukids' | 'discovery-house' | 'little-minds' | 'kiden';
  tagline: string | null;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  background_color: string;
  isPublished: boolean;
  isPrimaryForSchool: boolean;
  custom_domain: string | null;
  seo_title: string | null;
  seo_description: string | null;
  page_count: number;
  section_count: number;
  card_count: number;
  myPermissions: WebsitePermissionsFlags;
}

interface SchoolOpt {
  id: number;
  code: string;
  name: string;
  slug: string;
}

interface UserOpt {
  id: number;
  school_id: number | null;
  full_name: string;
  email: string;
  user_type: string;
}

interface CustomerPermGrant {
  id: number;
  user_id: number;
  user_name: string;
  user_email: string;
  user_type: string;
  school_id: number;
  school_name: string;
  school_code: string;
  website_id: number | null;
  website_name: string | null;
  website_slug: string | null;
  can_view: number;
  can_edit_header: number;
  can_edit_footer: number;
  can_edit_pages: number;
  can_edit_sections: number;
  can_edit_cards: number;
  can_manage_theme: number;
  can_delete: number;
  notes: string | null;
}

const TEMPLATE_META: Record<
  WebsiteSummary['template_key'],
  { label: string; palette: [string, string, string]; desc: string }
> = {
  edukids: {
    label: 'Edukids. Gifted Academy',
    palette: ['#142F25', '#116849', '#FF7143'],
    desc: 'Deep Plum Bento + Coral + Superstar Showcase',
  },
  'discovery-house': {
    label: 'Discovery House Montessori',
    palette: ['#196541', '#FF5A1F', '#16A34A'],
    desc: 'Pill Navbar + Undulating Organic Hero + 4 Pillars',
  },
  'little-minds': {
    label: 'Little Minds Early Learning',
    palette: ['#0D5C46', '#FFF8E6', '#FF5E3A'],
    desc: 'Forest Green Cloud Wave + Milestones + Collage',
  },
  kiden: {
    label: 'Kiden Preschool Classic',
    palette: ['#0D6E7D', '#F59E0B', '#FFFDF7'],
    desc: 'Original Kindergarten Multi-Page (/demo-school)',
  },
};

export function WebsitesCmsPage() {
  const { user, can } = useAuth();
  const [tab, setTab] = useState<'websites' | 'permissions'>('websites');
  const [websites, setWebsites] = useState<WebsiteSummary[]>([]);
  const [schools, setSchools] = useState<SchoolOpt[]>([]);
  const [grants, setGrants] = useState<CustomerPermGrant[]>([]);
  const [users, setUsers] = useState<UserOpt[]>([]);
  const [search, setSearch] = useState('');
  const [schoolFilter, setSchoolFilter] = useState<string>('all');
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const [siteDrawerOpen, setSiteDrawerOpen] = useState(false);
  const [editingSite, setEditingSite] = useState<WebsiteSummary | null>(null);
  const [deletingSite, setDeletingSite] = useState<WebsiteSummary | null>(null);

  const [permDrawerOpen, setPermDrawerOpen] = useState(false);
  const [editingPerm, setEditingPerm] = useState<CustomerPermGrant | null>(null);
  const [deletingPerm, setDeletingPerm] = useState<CustomerPermGrant | null>(null);

  const [printOpen, setPrintOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const [siteForm, setSiteForm] = useState({
    schoolId: 1,
    slug: '',
    name: '',
    templateKey: 'edukids' as WebsiteSummary['template_key'],
    tagline: '',
    primaryColor: '#116849',
    secondaryColor: '#142F25',
    accentColor: '#FF7143',
    backgroundColor: '#FFFFFF',
    isPrimaryForSchool: false,
    isPublished: true,
    customDomain: '',
    seoTitle: '',
    seoDescription: '',
    cloneFromWebsiteId: '',
  });

  const [permForm, setPermForm] = useState({
    userId: 0,
    schoolId: 0,
    websiteId: '' as string,
    canView: true,
    canEditHeader: false,
    canEditFooter: false,
    canEditPages: false,
    canEditSections: false,
    canEditCards: true,
    canManageTheme: false,
    canDelete: false,
    notes: '',
  });

  const canManagePerms = user?.userType === 'super_admin' || can('roles', 'manage');
  const canCreateSite = user?.userType === 'super_admin' || can('websites', 'create');

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const wRes = await apiRequest<{ websites: WebsiteSummary[]; schools: SchoolOpt[] }>('/api/v1/websites');
      setWebsites(wRes.websites);
      setSchools(wRes.schools);

      const pRes = await apiRequest<{
        permissions: CustomerPermGrant[];
        users: UserOpt[];
        schools: SchoolOpt[];
      }>('/api/v1/website-permissions').catch(() => ({ permissions: [], users: [], schools: [] }));
      setGrants(pRes.permissions);
      if (pRes.users.length) setUsers(pRes.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load websites CMS');
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreateSite = () => {
    setEditingSite(null);
    setSiteForm({
      schoolId: schools[0]?.id ?? 1,
      slug: '',
      name: '',
      templateKey: 'edukids',
      tagline: '',
      primaryColor: '#116849',
      secondaryColor: '#142F25',
      accentColor: '#FF7143',
      backgroundColor: '#FFFFFF',
      isPrimaryForSchool: false,
      isPublished: true,
      customDomain: '',
      seoTitle: '',
      seoDescription: '',
      cloneFromWebsiteId: '',
    });
    setSiteDrawerOpen(true);
  };

  const openEditSite = (w: WebsiteSummary) => {
    setEditingSite(w);
    setSiteForm({
      schoolId: w.school_id ?? schools[0]?.id ?? 1,
      slug: w.slug,
      name: w.name,
      templateKey: w.template_key,
      tagline: w.tagline ?? '',
      primaryColor: w.primary_color,
      secondaryColor: w.secondary_color,
      accentColor: w.accent_color,
      backgroundColor: w.background_color,
      isPrimaryForSchool: w.isPrimaryForSchool,
      isPublished: w.isPublished,
      customDomain: w.custom_domain ?? '',
      seoTitle: w.seo_title ?? '',
      seoDescription: w.seo_description ?? '',
      cloneFromWebsiteId: '',
    });
    setSiteDrawerOpen(true);
  };

  const handleSaveSite = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        schoolId: Number(siteForm.schoolId),
        slug: siteForm.slug.trim().toLowerCase(),
        name: siteForm.name.trim(),
        templateKey: siteForm.templateKey,
        tagline: siteForm.tagline,
        primaryColor: siteForm.primaryColor,
        secondaryColor: siteForm.secondaryColor,
        accentColor: siteForm.accentColor,
        backgroundColor: siteForm.backgroundColor,
        isPrimaryForSchool: siteForm.isPrimaryForSchool,
        isPublished: siteForm.isPublished,
        customDomain: siteForm.customDomain || null,
        seoTitle: siteForm.seoTitle || siteForm.name,
        seoDescription: siteForm.seoDescription || siteForm.tagline,
      };
      if (!editingSite && siteForm.cloneFromWebsiteId) {
        payload.cloneFromWebsiteId = Number(siteForm.cloneFromWebsiteId);
      }

      if (editingSite) {
        await apiRequest(`/api/v1/websites/${editingSite.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setMsg(`Updated website "${siteForm.name}".`);
      } else {
        await apiRequest('/api/v1/websites', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setMsg(`Created new customer website "${siteForm.name}" at /sites/${siteForm.slug}.`);
      }
      setSiteDrawerOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save website');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSite = async () => {
    if (!deletingSite) return;
    setBusy(true);
    try {
      await apiRequest(`/api/v1/websites/${deletingSite.id}`, { method: 'DELETE' });
      setDeletingSite(null);
      setMsg(`Deleted website "${deletingSite.name}".`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setBusy(false);
    }
  };

  const openCreatePerm = () => {
    setEditingPerm(null);
    setPermForm({
      userId: users[0]?.id ?? 0,
      schoolId: schools[0]?.id ?? 1,
      websiteId: websites[0] ? String(websites[0].id) : '',
      canView: true,
      canEditHeader: true,
      canEditFooter: true,
      canEditPages: true,
      canEditSections: true,
      canEditCards: true,
      canManageTheme: true,
      canDelete: false,
      notes: '',
    });
    setPermDrawerOpen(true);
  };

  const openEditPerm = (g: CustomerPermGrant) => {
    setEditingPerm(g);
    setPermForm({
      userId: g.user_id,
      schoolId: g.school_id,
      websiteId: g.website_id ? String(g.website_id) : '',
      canView: Boolean(g.can_view),
      canEditHeader: Boolean(g.can_edit_header),
      canEditFooter: Boolean(g.can_edit_footer),
      canEditPages: Boolean(g.can_edit_pages),
      canEditSections: Boolean(g.can_edit_sections),
      canEditCards: Boolean(g.can_edit_cards),
      canManageTheme: Boolean(g.can_manage_theme),
      canDelete: Boolean(g.can_delete),
      notes: g.notes ?? '',
    });
    setPermDrawerOpen(true);
  };

  const handleSavePerm = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const payload = {
        userId: Number(permForm.userId),
        schoolId: Number(permForm.schoolId),
        websiteId: permForm.websiteId ? Number(permForm.websiteId) : null,
        canView: permForm.canView,
        canEditHeader: permForm.canEditHeader,
        canEditFooter: permForm.canEditFooter,
        canEditPages: permForm.canEditPages,
        canEditSections: permForm.canEditSections,
        canEditCards: permForm.canEditCards,
        canManageTheme: permForm.canManageTheme,
        canDelete: permForm.canDelete,
        notes: permForm.notes,
      };
      if (editingPerm) {
        await apiRequest(`/api/v1/website-permissions/${editingPerm.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setMsg('Updated customer website permissions.');
      } else {
        await apiRequest('/api/v1/website-permissions', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setMsg('Saved customer website permissions.');
      }
      setPermDrawerOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save permission');
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePerm = async () => {
    if (!deletingPerm) return;
    setBusy(true);
    try {
      await apiRequest(`/api/v1/website-permissions/${deletingPerm.id}`, { method: 'DELETE' });
      setDeletingPerm(null);
      setMsg('Revoked customer website permission.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke permission');
    } finally {
      setBusy(false);
    }
  };

  const filteredWebsites = websites.filter((w) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      w.name.toLowerCase().includes(q) ||
      w.slug.toLowerCase().includes(q) ||
      (w.school_name ?? '').toLowerCase().includes(q) ||
      w.template_key.toLowerCase().includes(q);
    const matchesSchool = schoolFilter === 'all' || String(w.school_id) === schoolFilter;
    return matchesSearch && matchesSchool;
  });

  const exportRows = filteredWebsites.map((w) => ({
    ID: w.id,
    Website: w.name,
    Slug: `/sites/${w.slug}`,
    Template: w.template_key,
    CustomerSchool: w.school_name ?? 'Unassigned',
    PrimarySite: w.isPrimaryForSchool ? 'Yes' : 'No',
    Published: w.isPublished ? 'Published' : 'Draft',
    Pages: w.page_count,
    Sections: w.section_count,
    Cards: w.card_count,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-violet-100 px-3 py-1 text-[11px] font-bold text-violet-700">
            <Globe className="h-3.5 w-3.5" /> Multi-Website Headless CMS &amp; Customer Access Control
          </div>
          <h1 className="mt-2 text-2xl font-extrabold text-slate-900">School Websites &amp; Customer CMS</h1>
          <p className="text-sm text-slate-500">
            Create, customize, assign and govern live customer websites — edit every Header, Menu, Page, Section, Card and Footer cleanly from MariaDB.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <IconAction icon={ExternalLink} label="Public Showcase Selector" to="/websites"/>
          <IconAction icon={Printer} label="Print Preview"
            action="print"
            onClick={() => setPrintOpen(true)}/>
          <IconAction icon={Download} label="Export"
            action="export"
            onClick={() => setDownloadOpen(true)}/>
          {canCreateSite && tab === 'websites' && (
            <IconAction icon={Plus} label="Create Website" tone="primary" onClick={openCreateSite}/>
          )}
          {canManagePerms && tab === 'permissions' && (
            <IconAction icon={ShieldCheck} label="Grant Customer Website Access" onClick={openCreatePerm}/>
          )}
        </div>
      </div>

      {msg && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          <span>{msg}</span>
          <IconAction icon={X} label="Dismiss" onClick={() => setMsg(null)}/>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      {/* Tabs & Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setTab('websites')}
            className={`rounded-lg px-4 py-2 text-xs font-bold ${
              tab === 'websites' ? 'bg-violet-700 text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            Websites Directory ({websites.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('permissions')}
            className={`rounded-lg px-4 py-2 text-xs font-bold ${
              tab === 'permissions' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            Customer &amp; Website Permissions ({grants.length})
          </button>
        </div>

        {tab === 'websites' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search websites or schools..."
                className="w-56 rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs outline-none focus:border-violet-500"
              />
            </div>
            <SearchableSelect
              value={schoolFilter}
              onChange={(e) => setSchoolFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold outline-none"
            >
              <option value="all">All Customer Schools ({schools.length})</option>
              {schools.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name} ({s.code})
                </option>
              ))}
            </SearchableSelect>
          </div>
        )}
      </div>

      {tab === 'websites' ? (
        <div className="grid gap-5 md:grid-cols-2">
          {filteredWebsites.map((w) => {
            const tpl = TEMPLATE_META[w.template_key];
            return (
              <div
                key={w.id}
                className="group rounded-3xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-violet-300 hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="indigo">{tpl.label}</Badge>
                      {w.isPrimaryForSchool && <Badge tone="emerald">Primary Site</Badge>}
                      {!w.isPublished && <Badge tone="amber">Draft</Badge>}
                    </div>
                    <Link
                      to={`/app/websites/${w.id}`}
                      className="mt-2 block text-lg font-black text-slate-900 underline-offset-4 hover:text-violet-700 hover:underline"
                    >
                      {w.name}
                    </Link>
                    <p className="text-xs font-semibold text-slate-500">
                      Customer: <span className="text-slate-800">{w.school_name ?? 'Global'}</span> • Route:{' '}
                      <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold">/sites/{w.slug}</code>
                    </p>
                  </div>
                  <div className="flex items-center gap-1 rounded-xl border border-slate-200 p-1.5">
                    {[w.primary_color, w.secondary_color, w.accent_color].map((col, idx) => (
                      <span
                        key={idx}
                        className="h-4 w-4 rounded-full border border-black/10"
                        style={{ backgroundColor: col }}
                      />
                    ))}
                  </div>
                </div>

                {w.tagline && <p className="mt-2.5 text-xs text-slate-600 line-clamp-2">{w.tagline}</p>}

                {/* Live Item Counts */}
                <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-slate-100 bg-slate-50 p-3 text-center">
                  <div>
                    <div className="text-base font-black text-slate-900">{w.page_count}</div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Pages</div>
                  </div>
                  <div>
                    <div className="text-base font-black text-slate-900">{w.section_count}</div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Sections</div>
                  </div>
                  <div>
                    <div className="text-base font-black text-slate-900">{w.card_count}</div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Cards</div>
                  </div>
                </div>

                {/* Granular Permission Indicators for Current User */}
                <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                  <span className="text-slate-400">Your Access:</span>
                  {w.myPermissions.canEditHeader && <Badge tone="indigo">Header</Badge>}
                  {w.myPermissions.canEditFooter && <Badge tone="indigo">Footer</Badge>}
                  {w.myPermissions.canEditPages && <Badge tone="sky">Pages</Badge>}
                  {w.myPermissions.canEditSections && <Badge tone="sky">Sections</Badge>}
                  {w.myPermissions.canEditCards && <Badge tone="emerald">Cards</Badge>}
                  {w.myPermissions.canManageTheme && <Badge tone="amber">Theme</Badge>}
                  {!w.myPermissions.canEditHeader && w.myPermissions.canEditCards && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-amber-800">
                      <Lock className="h-2.5 w-2.5" /> Scoped Card Editor
                    </span>
                  )}
                </div>

                {/* Action Bar: View Builder, Live Visit, Edit Theme, Delete */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex items-center gap-2">
                    <IconAction icon={Layers} label="Manage Builder" to={`/app/websites/${w.id}`}/>
                    <IconAction icon={ExternalLink} label="Visit Live" to={`/sites/${w.slug}`}/>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {w.myPermissions.canManageTheme && (
                      <IconAction icon={Settings2} label="Edit" onClick={() => openEditSite(w)}/>
                    )}
                    {w.myPermissions.canDelete && (
                      <IconAction icon={Trash2} label={`Delete ${w.name}`} tone="danger" onClick={() => setDeletingSite(w)}/>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs overflow-x-auto">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-slate-900">Per-Customer &amp; Per-Website Permission Matrix</h2>
              <p className="text-xs text-slate-500">
                Assign exact editing capabilities per User + School Customer + Website (Header, Footer, Pages, Sections, Cards, Theme, Delete).
              </p>
            </div>
          </div>

          <table className="w-full min-w-[820px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 pr-3">Customer User</th>
                <th className="py-2.5 pr-3">School</th>
                <th className="py-2.5 pr-3">Website Scope</th>
                <th className="py-2.5 pr-3">Allowed Edits</th>
                <th className="py-2.5 pr-3">Notes</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {grants.map((g) => (
                <tr key={g.id} className="hover:bg-slate-50">
                  <td className="py-3 pr-3">
                    <Link to={`/app/users/${g.user_id}`} className="font-bold text-slate-900 hover:text-indigo-600 hover:underline">
                      {g.user_name}
                    </Link>
                    <div className="text-[11px] text-slate-500">{g.user_email} • {g.user_type}</div>
                  </td>
                  <td className="py-3 pr-3 font-semibold text-slate-700">
                    {g.school_name} ({g.school_code})
                  </td>
                  <td className="py-3 pr-3">
                    {g.website_name ? (
                      <Link to={`/app/websites/${g.website_id}`} className="font-bold text-violet-700 hover:underline">
                        {g.website_name}
                      </Link>
                    ) : (
                      <Badge tone="indigo">All School Websites</Badge>
                    )}
                  </td>
                  <td className="py-3 pr-3">
                    <div className="flex flex-wrap gap-1">
                      {Boolean(g.can_view) && <Badge tone="emerald">View</Badge>}
                      {Boolean(g.can_edit_header) && <Badge tone="indigo">Header</Badge>}
                      {Boolean(g.can_edit_footer) && <Badge tone="indigo">Footer</Badge>}
                      {Boolean(g.can_edit_pages) && <Badge tone="sky">Pages</Badge>}
                      {Boolean(g.can_edit_sections) && <Badge tone="sky">Sections</Badge>}
                      {Boolean(g.can_edit_cards) && <Badge tone="emerald">Cards</Badge>}
                      {Boolean(g.can_manage_theme) && <Badge tone="amber">Theme</Badge>}
                      {Boolean(g.can_delete) && <Badge tone="rose">Delete</Badge>}
                    </div>
                  </td>
                  <td className="py-3 pr-3 text-slate-600 max-w-xs truncate">{g.notes || '—'}</td>
                  <td className="py-3 text-right">
                    {canManagePerms && (
                      <div className="inline-flex gap-1.5">
                        <IconAction icon={Pencil} label="Edit" onClick={() => openEditPerm(g)}/>
                        <IconAction icon={Ban} label="Revoke" tone="danger" onClick={() => setDeletingPerm(g)}/>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {grants.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No explicit customer-website overrides yet. Workspace Roles control access until specific customer overrides are created.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Left-to-Right Create / Edit Website Drawer */}
      <DetailDrawer
        open={siteDrawerOpen}
        title={editingSite ? `Edit Website — ${editingSite.name}` : 'Create Customer Website'}
        subtitle="Configure assigned customer school, visual theme template, primary site selection & colors"
        onClose={() => setSiteDrawerOpen(false)}
      >
        <form onSubmit={handleSaveSite} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-slate-700">Customer School *</label>
              <SearchableSelect
                value={siteForm.schoolId}
                onChange={(e) => setSiteForm({ ...siteForm, schoolId: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                required
              >
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </SearchableSelect>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Visual Website Template *</label>
              <SearchableSelect
                value={siteForm.templateKey}
                onChange={(e) => {
                  const key = e.target.value as WebsiteSummary['template_key'];
                  const tpl = TEMPLATE_META[key];
                  setSiteForm({
                    ...siteForm,
                    templateKey: key,
                    primaryColor: tpl.palette[0],
                    secondaryColor: tpl.palette[1],
                    accentColor: tpl.palette[2],
                  });
                }}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="edukids">Edukids. Academy (Plum + Coral)</option>
                <option value="discovery-house">Discovery House Montessori (Purple + Green)</option>
                <option value="little-minds">Little Minds (Forest Green + Cream)</option>
                <option value="kiden">Kiden Preschool Classic</option>
              </SearchableSelect>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-slate-700">Website Title *</label>
              <input
                value={siteForm.name}
                onChange={(e) => setSiteForm({ ...siteForm, name: e.target.value })}
                placeholder="Oakridge Edukids Campus"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Public URL Slug * (/sites/:slug)</label>
              <input
                value={siteForm.slug}
                onChange={(e) => setSiteForm({ ...siteForm, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })}
                placeholder="oakridge-edukids"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-mono"
                required
              />
            </div>
          </div>

          {!editingSite && (
            <div>
              <label className="text-xs font-bold text-slate-700">Clone Pages, Sections &amp; Cards From Existing Site (Optional)</label>
              <SearchableSelect
                value={siteForm.cloneFromWebsiteId}
                onChange={(e) => setSiteForm({ ...siteForm, cloneFromWebsiteId: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="">Start with clean 4 starter pages</option>
                {websites.map((w) => (
                  <option key={w.id} value={String(w.id)}>
                    Clone from: {w.name} ({w.page_count} pages, {w.card_count} cards)
                  </option>
                ))}
              </SearchableSelect>
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-slate-700">Tagline</label>
            <input
              value={siteForm.tagline}
              onChange={(e) => setSiteForm({ ...siteForm, tagline: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Primary', key: 'primaryColor' as const },
              { label: 'Secondary', key: 'secondaryColor' as const },
              { label: 'Accent', key: 'accentColor' as const },
              { label: 'Canvas', key: 'backgroundColor' as const },
            ].map((c) => (
              <div key={c.key}>
                <label className="text-[11px] font-bold text-slate-600">{c.label}</label>
                <div className="mt-1 flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-1.5">
                  <input
                    type="color"
                    value={siteForm[c.key]}
                    onChange={(e) => setSiteForm({ ...siteForm, [c.key]: e.target.value })}
                    className="h-6 w-8 cursor-pointer border-0 bg-transparent p-0"
                  />
                  <span className="text-xs font-mono text-slate-700">{siteForm[c.key]}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-6 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={siteForm.isPrimaryForSchool}
                onChange={(e) => setSiteForm({ ...siteForm, isPrimaryForSchool: e.target.checked })}
                className="h-4 w-4 rounded"
              />
              Set as Primary Website for Selected Customer School
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={siteForm.isPublished}
                onChange={(e) => setSiteForm({ ...siteForm, isPublished: e.target.checked })}
                className="h-4 w-4 rounded"
              />
              Published Live
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-slate-700">SEO Title</label>
              <input
                value={siteForm.seoTitle}
                onChange={(e) => setSiteForm({ ...siteForm, seoTitle: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Custom Domain</label>
              <input
                value={siteForm.customDomain}
                onChange={(e) => setSiteForm({ ...siteForm, customDomain: e.target.value })}
                placeholder="campus.school.edu"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <button
              type="button"
              onClick={() => setSiteDrawerOpen(false)}
              className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-bold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-violet-700 px-6 py-2.5 text-xs font-bold text-white hover:bg-violet-600 disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4" /> {busy ? 'Saving...' : editingSite ? 'Update Website' : 'Create Website'}
            </button>
          </div>
        </form>
      </DetailDrawer>

      {/* Customer & Website Permission Drawer */}
      <DetailDrawer
        open={permDrawerOpen}
        title={editingPerm ? 'Edit Customer Website Permission' : 'Grant Customer & Website Permission'}
        subtitle="Select customer user, school tenant, target website, and exact allowed modifications"
        onClose={() => setPermDrawerOpen(false)}
      >
        <form onSubmit={handleSavePerm} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="text-xs font-bold text-slate-700">Customer / User *</label>
              <SearchableSelect
                value={permForm.userId}
                onChange={(e) => setPermForm({ ...permForm, userId: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                required
              >
                <option value={0}>Select user...</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name} ({u.user_type})
                  </option>
                ))}
              </SearchableSelect>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Customer School *</label>
              <SearchableSelect
                value={permForm.schoolId}
                onChange={(e) => setPermForm({ ...permForm, schoolId: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                required
              >
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </SearchableSelect>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Target Website</label>
              <SearchableSelect
                value={permForm.websiteId}
                onChange={(e) => setPermForm({ ...permForm, websiteId: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="">All websites in selected school</option>
                {websites.map((w) => (
                  <option key={w.id} value={String(w.id)}>
                    {w.name} (/sites/{w.slug})
                  </option>
                ))}
              </SearchableSelect>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-600 mb-3">
              Allowed Website Modifications (Enforced by Fastify Backend)
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { key: 'canView' as const, label: 'View Website CMS' },
                { key: 'canEditHeader' as const, label: 'Edit Header & Menus' },
                { key: 'canEditFooter' as const, label: 'Edit Footer & Links' },
                { key: 'canEditPages' as const, label: 'Create/Edit Pages' },
                { key: 'canEditSections' as const, label: 'Create/Edit Sections' },
                { key: 'canEditCards' as const, label: 'Create/Edit Cards' },
                { key: 'canManageTheme' as const, label: 'Manage Theme & Domain' },
                { key: 'canDelete' as const, label: 'Delete Pages / Cards / Site' },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-800 cursor-pointer hover:border-indigo-400"
                >
                  <input
                    type="checkbox"
                    checked={permForm[item.key]}
                    onChange={(e) => setPermForm({ ...permForm, [item.key]: e.target.checked })}
                    className="h-4 w-4 rounded"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700">Audit Notes</label>
            <input
              value={permForm.notes}
              onChange={(e) => setPermForm({ ...permForm, notes: e.target.value })}
              placeholder="e.g. Coordinator allowed to edit cards and blogs only"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <button
              type="button"
              onClick={() => setPermDrawerOpen(false)}
              className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-bold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" /> {busy ? 'Saving...' : 'Save Permission Matrix'}
            </button>
          </div>
        </form>
      </DetailDrawer>

      <ConfirmDeleteModal
        open={Boolean(deletingSite)}
        itemLabel={`website "${deletingSite?.name ?? ''}"`}
        description="This permanently removes all pages, sections, cards, and custom header/footer data for this website."
        onCancel={() => setDeletingSite(null)}
        onConfirm={handleDeleteSite}
        busy={busy}
      />

      <ConfirmDeleteModal
        open={Boolean(deletingPerm)}
        itemLabel={`website access for ${deletingPerm?.user_name ?? ''}`}
        description="They will immediately lose granular editing rights on the assigned customer website."
        onCancel={() => setDeletingPerm(null)}
        onConfirm={handleDeletePerm}
        busy={busy}
      />

      <PrintPreviewModal
        open={printOpen}
        title="Multi-School Customer Websites Inventory"
        subtitle="Assigned customer websites, templates & section counts"
        onClose={() => setPrintOpen(false)}
      >
        <div className="space-y-3 text-xs">
          {exportRows.map((r) => (
            <div key={r.ID} className="flex justify-between border-b border-slate-200 pb-2">
              <div>
                <div className="font-bold text-slate-900">{r.Website} ({r.Slug})</div>
                <div className="text-slate-500">{r.CustomerSchool} • Template: {r.Template}</div>
              </div>
              <div className="text-right font-mono">
                {r.Pages} pages • {r.Sections} sections • {r.Cards} cards
              </div>
            </div>
          ))}
        </div>
      </PrintPreviewModal>

      <DownloadPreviewModal
        open={downloadOpen}
        baseFilename="school-websites-cms-inventory"
        columns={exportRows[0] ? Object.keys(exportRows[0]) : ['ID', 'Website']}
        rows={exportRows}
        onClose={() => setDownloadOpen(false)}
      />
    </div>
  );
}

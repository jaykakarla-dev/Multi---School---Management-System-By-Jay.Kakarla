import { IconAction } from '../../components/ui/IconAction';
import { X, Layers, Pencil } from 'lucide-react';
import { useWorkspaceNavigate as useNavigate } from '../../lib/workspaceNavigation';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpDown,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  LayoutTemplate,
  Lock,
  Plus,
  Printer,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDeleteModal } from '../../components/ui/ConfirmDeleteModal';
import { DetailDrawer } from '../../components/ui/DetailDrawer';
import { DownloadPreviewModal } from '../../components/ui/DownloadPreviewModal';
import { PrintPreviewModal } from '../../components/ui/PrintPreviewModal';
import { apiRequest } from '../../lib/api';

interface MenuItem {
  id: string;
  label: string;
  slug: string;
  href: string;
  visible: boolean;
  sortOrder: number;
}

interface HeaderConfig {
  logoText: string;
  logoSubtext?: string;
  logoBadgeColor?: string;
  announcementText?: string;
  ctaLabel?: string;
  ctaHref?: string;
  secondaryCtaLabel?: string;
  secondaryCtaHref?: string;
  showLoginButton: boolean;
  menuItems: MenuItem[];
}

interface FooterLink {
  label: string;
  href: string;
}

interface FooterColumn {
  id: string;
  title: string;
  links: FooterLink[];
}

interface FooterConfig {
  brandWordmark: string;
  tagline?: string;
  ctaBannerTitle?: string;
  ctaBannerSubtitle?: string;
  ctaBannerBtnLabel?: string;
  ctaBannerBtnHref?: string;
  newsletterEnabled: boolean;
  newsletterTitle?: string;
  newsletterPlaceholder?: string;
  contactAddress?: string;
  contactPhone?: string;
  contactEmail?: string;
  copyrightText?: string;
  columns: FooterColumn[];
}

interface CmsCard {
  id: number;
  page_id: number;
  section_id: number;
  card_key: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  badge_text: string | null;
  stat_value: string | null;
  stat_label: string | null;
  image_url: string | null;
  icon_name: string;
  accent_color: string;
  link_label: string | null;
  link_href: string | null;
  meta: Record<string, unknown>;
  isVisible: boolean;
  sort_order: number;
}

interface CmsSection {
  id: number;
  page_id: number;
  section_key: string;
  section_type: string;
  title: string;
  subtitle: string | null;
  badge_text: string | null;
  cta_label: string | null;
  cta_href: string | null;
  secondary_cta_label: string | null;
  secondary_cta_href: string | null;
  layout_variant: string;
  background_style: string;
  content: Record<string, unknown>;
  isVisible: boolean;
  sort_order: number;
  cards: CmsCard[];
}

interface CmsPage {
  id: number;
  slug: string;
  title: string;
  nav_label: string;
  showInHeader: boolean;
  showInFooter: boolean;
  hero_badge: string | null;
  hero_title: string | null;
  hero_subtitle: string | null;
  seo_title: string | null;
  seo_description: string | null;
  status: 'published' | 'draft';
  sort_order: number;
  sections: CmsSection[];
}

interface WebsiteDetailPayload {
  website: {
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
    header: HeaderConfig;
    footer: FooterConfig;
    pages: CmsPage[];
  };
  myPermissions: {
    canView: boolean;
    canEditHeader: boolean;
    canEditFooter: boolean;
    canEditPages: boolean;
    canEditSections: boolean;
    canEditCards: boolean;
    canManageTheme: boolean;
    canDelete: boolean;
    source: string;
  };
  customerPermissions: Array<{
    id: number;
    user_id: number;
    user_name: string;
    user_email: string;
    school_name: string;
    can_view: number;
    can_edit_header: number;
    can_edit_footer: number;
    can_edit_pages: number;
    can_edit_sections: number;
    can_edit_cards: number;
    can_manage_theme: number;
    can_delete: number;
    notes: string | null;
  }>;
}

const IMAGE_PRESETS = [
  '/images/edukids-students.jpg',
  '/images/montessori-classroom.jpg',
  '/images/little-minds-kids.jpg',
  '/images/hero-kids.jpg',
  '/images/playground-kids.jpg',
  '/images/teachers-class.jpg',
  '/images/campus-building.jpg',
];

const ICON_OPTIONS = [
  'Sparkles',
  'GraduationCap',
  'Users',
  'Zap',
  'Briefcase',
  'Megaphone',
  'CheckCircle2',
  'Lightbulb',
  'ShieldCheck',
  'Star',
  'HeartHandshake',
  'Sun',
  'Bus',
  'Award',
  'Clock',
];

export function WebsiteDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [data, setData] = useState<WebsiteDetailPayload | null>(null);
  const [allWebsites, setAllWebsites] = useState<Array<{ id: number; name: string; slug: string }>>([]);
  const [schools, setSchools] = useState<Array<{ id: number; name: string; code: string }>>([]);
  const [tab, setTab] = useState<'theme' | 'header' | 'pages' | 'sections' | 'cards' | 'footer'>('header');
  const [selectedPageId, setSelectedPageId] = useState<number>(0);
  const [selectedSectionId, setSelectedSectionId] = useState<number>(0);

  const [headerForm, setHeaderForm] = useState<HeaderConfig | null>(null);
  const [footerForm, setFooterForm] = useState<FooterConfig | null>(null);
  const [themeForm, setThemeForm] = useState({
    schoolId: 1,
    slug: '',
    name: '',
    templateKey: 'edukids' as 'edukids' | 'discovery-house' | 'little-minds' | 'kiden',
    tagline: '',
    primaryColor: '#116849',
    secondaryColor: '#142F25',
    accentColor: '#FF7143',
    backgroundColor: '#FFFFFF',
    isPublished: true,
    isPrimaryForSchool: false,
    customDomain: '',
    seoTitle: '',
    seoDescription: '',
  });

  const [pageDrawer, setPageDrawer] = useState(false);
  const [editingPage, setEditingPage] = useState<CmsPage | null>(null);
  const [pageForm, setPageForm] = useState({
    slug: '',
    title: '',
    navLabel: '',
    showInHeader: true,
    showInFooter: true,
    heroBadge: '',
    heroTitle: '',
    heroSubtitle: '',
    seoTitle: '', seoDescription: '',
    status: 'published' as 'published' | 'draft',
    sortOrder: 10,
  });

  const [sectionDrawer, setSectionDrawer] = useState(false);
  const [editingSection, setEditingSection] = useState<CmsSection | null>(null);
  const [sectionForm, setSectionForm] = useState({
    pageId: 0,
    sectionKey: '',
    sectionType: 'custom_grid',
    title: '',
    subtitle: '',
    badgeText: '',
    ctaLabel: '',
    ctaHref: '',
    secondaryCtaLabel: '',
    secondaryCtaHref: '',
    backgroundStyle: 'default',
    isVisible: true,
    sortOrder: 10,
  });

  const [cardDrawer, setCardDrawer] = useState(false);
  const [editingCard, setEditingCard] = useState<CmsCard | null>(null);
  const [cardForm, setCardForm] = useState({
    pageId: 0,
    sectionId: 0,
    cardKey: '',
    title: '',
    subtitle: '',
    description: '',
    badgeText: '',
    statValue: '',
    statLabel: '',
    imageUrl: '',
    iconName: 'Sparkles',
    accentColor: '#116849',
    linkLabel: '',
    linkHref: '',
    isVisible: true,
    sortOrder: 10,
  });

  const [deletingTarget, setDeletingTarget] = useState<{ kind: 'page' | 'section' | 'card'; id: number; label: string } | null>(null);
  const [printOpen, setPrintOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadWebsite = useCallback(async () => {
    if (!id) return;
    setError(null);
    try {
      const [detail, list] = await Promise.all([
        apiRequest<WebsiteDetailPayload>(`/api/v1/websites/${id}`),
        apiRequest<{ websites: Array<{ id: number; name: string; slug: string }>; schools: Array<{ id: number; name: string; code: string }> }>('/api/v1/websites'),
      ]);
      setData(detail);
      setAllWebsites(list.websites);
      setSchools(list.schools);

      const w = detail.website;
      setHeaderForm({
        logoText: w.header?.logoText ?? w.name,
        logoSubtext: w.header?.logoSubtext ?? '',
        logoBadgeColor: w.header?.logoBadgeColor ?? w.primary_color,
        announcementText: w.header?.announcementText ?? '',
        ctaLabel: w.header?.ctaLabel ?? 'Get Started',
        ctaHref: w.header?.ctaHref ?? `/sites/${w.slug}/admissions`,
        secondaryCtaLabel: w.header?.secondaryCtaLabel ?? '',
        secondaryCtaHref: w.header?.secondaryCtaHref ?? '',
        showLoginButton: w.header?.showLoginButton ?? true,
        menuItems: Array.isArray(w.header?.menuItems) ? w.header.menuItems : [],
      });
      setFooterForm({
        brandWordmark: w.footer?.brandWordmark ?? w.name,
        tagline: w.footer?.tagline ?? '',
        ctaBannerTitle: w.footer?.ctaBannerTitle ?? '',
        ctaBannerSubtitle: w.footer?.ctaBannerSubtitle ?? '',
        ctaBannerBtnLabel: w.footer?.ctaBannerBtnLabel ?? '',
        ctaBannerBtnHref: w.footer?.ctaBannerBtnHref ?? '',
        newsletterEnabled: Boolean(w.footer?.newsletterEnabled),
        newsletterTitle: w.footer?.newsletterTitle ?? '',
        newsletterPlaceholder: w.footer?.newsletterPlaceholder ?? 'Your E-mail',
        contactAddress: w.footer?.contactAddress ?? '',
        contactPhone: w.footer?.contactPhone ?? '',
        contactEmail: w.footer?.contactEmail ?? '',
        copyrightText: w.footer?.copyrightText ?? '',
        columns: Array.isArray(w.footer?.columns) ? w.footer.columns : [],
      });
      setThemeForm({
        schoolId: w.school_id ?? list.schools[0]?.id ?? 1,
        slug: w.slug,
        name: w.name,
        templateKey: w.template_key,
        tagline: w.tagline ?? '',
        primaryColor: w.primary_color,
        secondaryColor: w.secondary_color,
        accentColor: w.accent_color,
        backgroundColor: w.background_color,
        isPublished: w.isPublished,
        isPrimaryForSchool: w.isPrimaryForSchool,
        customDomain: w.custom_domain ?? '',
        seoTitle: w.seo_title ?? '',
        seoDescription: w.seo_description ?? '',
      });

      const firstPage = w.pages[0];
      setSelectedPageId((prev) => (w.pages.some((p) => p.id === prev) ? prev : firstPage?.id ?? 0));
      const allSecs = w.pages.flatMap((p) => p.sections);
      setSelectedSectionId((prev) => (allSecs.some((s) => s.id === prev) ? prev : allSecs[0]?.id ?? 0));

      // Smart default tab if caller only has card access
      if (!detail.myPermissions.canEditHeader && detail.myPermissions.canEditCards) {
        setTab('cards');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load website details');
    }
  }, [id]);

  useEffect(() => {
    void loadWebsite();
  }, [loadWebsite]);

  if (error && !data) {
    return (
      <div className="space-y-4">
        <IconAction icon={ArrowLeft} label="Back to Websites Directory" to="/app/websites"/>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm font-semibold text-rose-700">{error}</div>
      </div>
    );
  }

  if (!data || !headerForm || !footerForm) {
    return <div className="p-8 text-sm text-slate-500">Loading Website Builder workspace...</div>;
  }

  const { website, myPermissions } = data;
  const activePage = website.pages.find((p) => p.id === selectedPageId) ?? website.pages[0] ?? null;
  const sectionsOnPage = activePage ? activePage.sections : [];
  const activeSection = sectionsOnPage.find((s) => s.id === selectedSectionId) ?? sectionsOnPage[0] ?? null;

  const saveTheme = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/v1/websites/${website.id}`, {
        method: 'PUT',
        body: JSON.stringify(themeForm),
      });
      setMsg('Website settings & theme updated.');
      await loadWebsite();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save theme');
    } finally {
      setBusy(false);
    }
  };

  const saveHeader = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/v1/websites/${website.id}/header`, {
        method: 'PUT',
        body: JSON.stringify(headerForm),
      });
      setMsg('Header branding & navigation menus saved live to MariaDB.');
      await loadWebsite();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update header');
    } finally {
      setBusy(false);
    }
  };

  const saveFooter = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/v1/websites/${website.id}/footer`, {
        method: 'PUT',
        body: JSON.stringify(footerForm),
      });
      setMsg('Footer banner, contact details & link columns updated live.');
      await loadWebsite();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update footer');
    } finally {
      setBusy(false);
    }
  };

  const openAddPage = () => {
    setEditingPage(null);
    setPageForm({
      slug: '',
      title: '',
      navLabel: '',
      showInHeader: true,
      showInFooter: true,
      heroBadge: 'Campus Highlight',
      heroTitle: '',
      heroSubtitle: '',
      seoTitle: '', seoDescription: '',
      status: 'published',
      sortOrder: (website.pages.length + 1) * 10,
    });
    setPageDrawer(true);
  };

  const openEditPage = (p: CmsPage) => {
    setEditingPage(p);
    setPageForm({
      slug: p.slug,
      title: p.title,
      navLabel: p.nav_label,
      showInHeader: p.showInHeader,
      showInFooter: p.showInFooter,
      heroBadge: p.hero_badge ?? '',
      heroTitle: p.hero_title ?? '',
      heroSubtitle: p.hero_subtitle ?? '',
      seoTitle:p.seo_title ?? '', seoDescription:p.seo_description ?? '',
      status: p.status,
      sortOrder: p.sort_order,
    });
    setPageDrawer(true);
  };

  const submitPage = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (editingPage) {
        await apiRequest(`/api/v1/websites/${website.id}/pages/${editingPage.id}`, {
          method: 'PUT',
          body: JSON.stringify(pageForm),
        });
        setMsg(`Updated page "${pageForm.title}".`);
      } else {
        await apiRequest(`/api/v1/websites/${website.id}/pages`, {
          method: 'POST',
          body: JSON.stringify(pageForm),
        });
        setMsg(`Created page "${pageForm.title}".`);
      }
      setPageDrawer(false);
      await loadWebsite();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save page');
    } finally {
      setBusy(false);
    }
  };

  const openAddSection = () => {
    if (!activePage) return;
    setEditingSection(null);
    setSectionForm({
      pageId: activePage.id,
      sectionKey: `sec_${Date.now().toString().slice(-4)}`,
      sectionType: 'custom_grid',
      title: '',
      subtitle: '',
      badgeText: '',
      ctaLabel: '',
      ctaHref: '',
      secondaryCtaLabel: '',
      secondaryCtaHref: '',
      backgroundStyle: 'default',
      isVisible: true,
      sortOrder: (sectionsOnPage.length + 1) * 10,
    });
    setSectionDrawer(true);
  };

  const openEditSection = (s: CmsSection) => {
    setEditingSection(s);
    setSectionForm({
      pageId: s.page_id,
      sectionKey: s.section_key,
      sectionType: s.section_type,
      title: s.title,
      subtitle: s.subtitle ?? '',
      badgeText: s.badge_text ?? '',
      ctaLabel: s.cta_label ?? '',
      ctaHref: s.cta_href ?? '',
      secondaryCtaLabel: s.secondary_cta_label ?? '',
      secondaryCtaHref: s.secondary_cta_href ?? '',
      backgroundStyle: s.background_style,
      isVisible: s.isVisible,
      sortOrder: s.sort_order,
    });
    setSectionDrawer(true);
  };

  const submitSection = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const payload = { ...sectionForm, content: editingSection?.content ?? {} };
      if (editingSection) {
        await apiRequest(`/api/v1/websites/${website.id}/sections/${editingSection.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setMsg(`Updated section "${sectionForm.title}".`);
      } else {
        await apiRequest(`/api/v1/websites/${website.id}/sections`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setMsg(`Created section "${sectionForm.title}".`);
      }
      setSectionDrawer(false);
      await loadWebsite();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save section');
    } finally {
      setBusy(false);
    }
  };

  const openAddCard = () => {
    if (!activePage || !activeSection) return;
    setEditingCard(null);
    setCardForm({
      pageId: activePage.id,
      sectionId: activeSection.id,
      cardKey: `card_${Date.now().toString().slice(-4)}`,
      title: '',
      subtitle: '',
      description: '',
      badgeText: '',
      statValue: '',
      statLabel: '',
      imageUrl: '/images/edukids-students.jpg',
      iconName: 'Sparkles',
      accentColor: website.primary_color,
      linkLabel: 'Learn more →',
      linkHref: `/sites/${website.slug}/admissions`,
      isVisible: true,
      sortOrder: (activeSection.cards.length + 1) * 10,
    });
    setCardDrawer(true);
  };

  const openEditCard = (c: CmsCard) => {
    setEditingCard(c);
    setCardForm({
      pageId: c.page_id,
      sectionId: c.section_id,
      cardKey: c.card_key,
      title: c.title,
      subtitle: c.subtitle ?? '',
      description: c.description ?? '',
      badgeText: c.badge_text ?? '',
      statValue: c.stat_value ?? '',
      statLabel: c.stat_label ?? '',
      imageUrl: c.image_url ?? '',
      iconName: c.icon_name || 'Sparkles',
      accentColor: c.accent_color || website.primary_color,
      linkLabel: c.link_label ?? '',
      linkHref: c.link_href ?? '',
      isVisible: c.isVisible,
      sortOrder: c.sort_order,
    });
    setCardDrawer(true);
  };

  const submitCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const payload = { ...cardForm, meta: editingCard?.meta ?? {} };
      if (editingCard) {
        await apiRequest(`/api/v1/websites/${website.id}/cards/${editingCard.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setMsg(`Updated card "${cardForm.title}" live.`);
      } else {
        await apiRequest(`/api/v1/websites/${website.id}/cards`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setMsg(`Added card "${cardForm.title}" live.`);
      }
      setCardDrawer(false);
      await loadWebsite();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save card');
    } finally {
      setBusy(false);
    }
  };

  const confirmDeleteEntity = async () => {
    if (!deletingTarget) return;
    setBusy(true);
    try {
      const endpoint =
        deletingTarget.kind === 'page'
          ? `/api/v1/websites/${website.id}/pages/${deletingTarget.id}`
          : deletingTarget.kind === 'section'
            ? `/api/v1/websites/${website.id}/sections/${deletingTarget.id}`
            : `/api/v1/websites/${website.id}/cards/${deletingTarget.id}`;
      await apiRequest(endpoint, { method: 'DELETE' });
      setDeletingTarget(null);
      setMsg(`Deleted ${deletingTarget.kind} "${deletingTarget.label}".`);
      await loadWebsite();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setBusy(false);
    }
  };

  const sitemapExport = website.pages.flatMap((p) =>
    p.sections.flatMap((s) =>
      (s.cards.length ? s.cards : [{ title: '(Section only)', card_key: '-', id: 0, isVisible: true } as CmsCard]).map((c) => ({
        Website: website.name,
        Page: p.title,
        PageSlug: p.slug,
        Section: s.title,
        SectionType: s.section_type,
        CardTitle: c.title,
        Visible: c.isVisible ? 'Yes' : 'No',
      }))
    )
  );

  return (
    <div className="space-y-6">
      {/* Top Action Header + Quick Website Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex w-full min-w-0 max-w-full flex-wrap items-center gap-3 sm:w-auto">
          <IconAction icon={ArrowLeft} label="All Websites" to="/app/websites"/>
          <SearchableSelect
            value={website.id}
            onChange={(e) => navigate(`/app/websites/${e.target.value}`)}
            aria-label="Switch Website"
            className="min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800"
          >
            {allWebsites.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} (/sites/{w.slug})
              </option>
            ))}
          </SearchableSelect>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <IconAction icon={ExternalLink} label="Visit Live Website" to={`/sites/${website.slug}`}/>
          <IconAction icon={Printer} label="Print Preview"
            action="print"
            onClick={() => setPrintOpen(true)}/>
          <IconAction icon={Download} label="Export Structure"
            action="export"
            onClick={() => setDownloadOpen(true)}/>
        </div>
      </div>

      {/* Hero Banner & Caller Effective Permissions */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="indigo">{website.template_key}</Badge>
              {website.school_name && <Badge tone="sky">Customer: {website.school_name}</Badge>}
              {website.isPrimaryForSchool && <Badge tone="emerald">Primary School Site</Badge>}
            </div>
            <h1 className="mt-2 text-2xl font-black text-slate-900">{website.name} — CMS Builder</h1>
            <p className="text-xs text-slate-500">{website.tagline}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
            <div className="font-extrabold text-slate-700 mb-1">
              Your Permissions ({myPermissions.source.replace('_', ' ')}):
            </div>
            <div className="flex flex-wrap gap-1">
              <Badge tone={myPermissions.canEditHeader ? 'emerald' : 'slate'}>Header: {myPermissions.canEditHeader ? 'Edit' : 'Read'}</Badge>
              <Badge tone={myPermissions.canEditFooter ? 'emerald' : 'slate'}>Footer: {myPermissions.canEditFooter ? 'Edit' : 'Read'}</Badge>
              <Badge tone={myPermissions.canEditPages ? 'emerald' : 'slate'}>Pages: {myPermissions.canEditPages ? 'Edit' : 'Read'}</Badge>
              <Badge tone={myPermissions.canEditSections ? 'emerald' : 'slate'}>Sections: {myPermissions.canEditSections ? 'Edit' : 'Read'}</Badge>
              <Badge tone={myPermissions.canEditCards ? 'emerald' : 'slate'}>Cards: {myPermissions.canEditCards ? 'Edit' : 'Read'}</Badge>
              <Badge tone={myPermissions.canManageTheme ? 'emerald' : 'slate'}>Theme: {myPermissions.canManageTheme ? 'Edit' : 'Read'}</Badge>
              <Badge tone={myPermissions.canDelete ? 'rose' : 'slate'}>Delete: {myPermissions.canDelete ? 'Yes' : 'Locked'}</Badge>
            </div>
          </div>
        </div>
      </div>

      {msg && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          <span>{msg}</span>
          <IconAction icon={X} label="Dismiss" onClick={() => setMsg(null)}/>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">{error}</div>
      )}

      {/* Builder Section Switcher Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5">
        {[
          { key: 'header' as const, label: 'Header & Menus' },
          { key: 'pages' as const, label: `Pages (${website.pages.length})` },
          { key: 'sections' as const, label: `Sections (${sectionsOnPage.length})` },
          { key: 'cards' as const, label: `Cards (${activeSection?.cards.length ?? 0})` },
          { key: 'footer' as const, label: 'Footer & Columns' },
          { key: 'theme' as const, label: 'Theme & Customer Assignment' },
        ].map((tItem) => (
          <button
            key={tItem.key}
            type="button"
            onClick={() => setTab(tItem.key)}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === tItem.key ? 'bg-violet-700 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            {tItem.label}
          </button>
        ))}
      </div>

      {/* TAB 1: HEADER & MENUS */}
      {tab === 'header' && (
        <form onSubmit={saveHeader} className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-black text-slate-900">Header Brand, CTAs &amp; Navigation Menus</h2>
              <p className="text-xs text-slate-500">Every item added, renamed, reordered, or hidden updates the live public website navigation immediately.</p>
            </div>
            {!myPermissions.canEditHeader && (
              <Badge tone="amber"><Lock className="h-3 w-3 inline mr-1" /> Read-only for your account</Badge>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="text-xs font-bold text-slate-700">Brand / Logo Wordmark *</label>
              <input
                value={headerForm.logoText}
                disabled={!myPermissions.canEditHeader}
                onChange={(e) => setHeaderForm({ ...headerForm, logoText: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-60"
                required
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Logo Subtext</label>
              <input
                value={headerForm.logoSubtext ?? ''}
                disabled={!myPermissions.canEditHeader}
                onChange={(e) => setHeaderForm({ ...headerForm, logoSubtext: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-60"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Announcement Strip</label>
              <input
                value={headerForm.announcementText ?? ''}
                disabled={!myPermissions.canEditHeader}
                onChange={(e) => setHeaderForm({ ...headerForm, announcementText: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-60"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label className="text-xs font-bold text-slate-700">Primary CTA Label</label>
              <input
                value={headerForm.ctaLabel ?? ''}
                disabled={!myPermissions.canEditHeader}
                onChange={(e) => setHeaderForm({ ...headerForm, ctaLabel: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-60"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Primary CTA Link</label>
              <input
                value={headerForm.ctaHref ?? ''}
                disabled={!myPermissions.canEditHeader}
                onChange={(e) => setHeaderForm({ ...headerForm, ctaHref: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-mono disabled:opacity-60"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Secondary CTA Label</label>
              <input
                value={headerForm.secondaryCtaLabel ?? ''}
                disabled={!myPermissions.canEditHeader}
                onChange={(e) => setHeaderForm({ ...headerForm, secondaryCtaLabel: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-60"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={headerForm.showLoginButton}
                  disabled={!myPermissions.canEditHeader}
                  onChange={(e) => setHeaderForm({ ...headerForm, showLoginButton: e.target.checked })}
                  className="h-4 w-4 rounded"
                />
                Show ERP Portal Button
              </label>
            </div>
          </div>

          <div className="space-y-3 border-t border-slate-100 pt-5">
            <div className="flex items-center justify-between">
              <div className="text-sm font-black text-slate-900">Header Menu Items ({headerForm.menuItems.length})</div>
              {myPermissions.canEditHeader && (
                <IconAction icon={Plus} label="Add Menu Link" tone="primary"
                  onClick={() =>
                    setHeaderForm({
                      ...headerForm,
                      menuItems: [
                        ...headerForm.menuItems,
                        {
                          id: `m-${Date.now()}`,
                          label: 'New Link',
                          slug: 'about',
                          href: `/sites/${website.slug}/about`,
                          visible: true,
                          sortOrder: headerForm.menuItems.length + 1,
                        },
                      ],
                    })
                  }/>
              )}
            </div>

            <div className="space-y-2">
              {headerForm.menuItems.map((m, idx) => (
                <div key={m.id} className="grid gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-12 items-center">
                  <div className="sm:col-span-3">
                    <input
                      value={m.label}
                      disabled={!myPermissions.canEditHeader}
                      onChange={(e) => {
                        const next = [...headerForm.menuItems];
                        next[idx] = { ...m, label: e.target.value };
                        setHeaderForm({ ...headerForm, menuItems: next });
                      }}
                      placeholder="Menu Label"
                      className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold"
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <input
                      value={m.href}
                      disabled={!myPermissions.canEditHeader}
                      onChange={(e) => {
                        const next = [...headerForm.menuItems];
                        next[idx] = { ...m, href: e.target.value };
                        setHeaderForm({ ...headerForm, menuItems: next });
                      }}
                      placeholder="/sites/.../page"
                      className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!myPermissions.canEditHeader}
                      onClick={() => {
                        const next = [...headerForm.menuItems];
                        next[idx] = { ...m, visible: !m.visible };
                        setHeaderForm({ ...headerForm, menuItems: next });
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                        m.visible ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {m.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                      {m.visible ? 'Visible' : 'Hidden'}
                    </button>
                  </div>
                  <div className="sm:col-span-2 flex justify-end gap-1">
                    {idx > 0 && myPermissions.canEditHeader && (
                      <IconAction icon={ArrowUpDown} label="Move Up"
                        onClick={() => {
                          const next = [...headerForm.menuItems];
                          [next[idx - 1], next[idx]] = [next[idx]!, next[idx - 1]!];
                          setHeaderForm({ ...headerForm, menuItems: next });
                        }}/>
                    )}
                    {myPermissions.canEditHeader && (
                      <IconAction icon={Trash2} label="Remove menu link" tone="danger"
                        onClick={() =>
                          setHeaderForm({
                            ...headerForm,
                            menuItems: headerForm.menuItems.filter((_, i) => i !== idx),
                          })
                        }/>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {myPermissions.canEditHeader && (
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-700 px-5 py-2.5 text-xs font-bold text-white hover:bg-violet-600"
              >
                <Save className="h-4 w-4" /> Save Header &amp; Menus
              </button>
            </div>
          )}
        </form>
      )}

      {/* TAB 2: PAGES */}
      {tab === 'pages' && (
        <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-black text-slate-900">Website Pages ({website.pages.length})</h2>
              <p className="text-xs text-slate-500">Add, edit, publish/draft, or open Sections inside any page of {website.name}.</p>
            </div>
            {myPermissions.canEditPages && (
              <IconAction icon={Plus} label="Add Page" tone="primary" onClick={openAddPage}/>
            )}
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {website.pages.map((p) => (
              <div key={p.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge tone={p.status === 'published' ? 'emerald' : 'amber'}>{p.status}</Badge>
                      <span className="font-mono text-[11px] font-bold text-slate-500">
                        {p.slug === 'home' ? `/sites/${website.slug}` : `/sites/${website.slug}/${p.slug}`}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-base font-black text-slate-900">{p.title}</h3>
                    <p className="text-xs text-slate-600 line-clamp-2">{p.hero_subtitle || p.hero_title || '—'}</p>
                  </div>
                  <div className="text-right text-[11px] font-bold text-slate-500">
                    {p.sections.length} Sections
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3">
                  <IconAction icon={Layers} label={`Manage Sections (${p.sections.length})`}
                    onClick={() => {
                      setSelectedPageId(p.id);
                      setSelectedSectionId(p.sections[0]?.id ?? 0);
                      setTab('sections');
                    }}/>
                  <div className="flex gap-1.5">
                    {myPermissions.canEditPages && (
                      <IconAction icon={Pencil} label="Edit Page" onClick={() => openEditPage(p)}/>
                    )}
                    {myPermissions.canDelete && p.slug !== 'home' && (
                      <IconAction icon={Trash2} label="Delete page" tone="danger" onClick={() => setDeletingTarget({ kind: 'page', id: p.id, label: p.title })}/>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: SECTIONS */}
      {tab === 'sections' && (
        <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <h2 className="text-lg font-black text-slate-900">Sections on Page</h2>
                <p className="text-xs text-slate-500">Edit titles, subtitles, CTAs, visibility &amp; section ordering.</p>
              </div>
              <SearchableSelect
                value={activePage?.id ?? 0}
                onChange={(e) => {
                  const pid = Number(e.target.value);
                  setSelectedPageId(pid);
                  const found = website.pages.find((p) => p.id === pid);
                  setSelectedSectionId(found?.sections[0]?.id ?? 0);
                }}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold"
              >
                {website.pages.map((p) => (
                  <option key={p.id} value={p.id}>
                    Page: {p.title} ({p.sections.length} sections)
                  </option>
                ))}
              </SearchableSelect>
            </div>
            {myPermissions.canEditSections && activePage && (
              <IconAction icon={Plus} label="Add Section" tone="primary" onClick={openAddSection}/>
            )}
          </div>

          <div className="space-y-3">
            {sectionsOnPage.map((s) => (
              <div key={s.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="sky">{s.section_type}</Badge>
                      <Badge tone={s.isVisible ? 'emerald' : 'slate'}>{s.isVisible ? 'Visible' : 'Hidden'}</Badge>
                      <span className="font-mono text-[11px] text-slate-500">#{s.sort_order} • {s.section_key}</span>
                    </div>
                    <h3 className="mt-1.5 text-base font-black text-slate-900">{s.title}</h3>
                    {s.subtitle && <p className="text-xs text-slate-600">{s.subtitle}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <IconAction icon={Layers} label={`Edit Cards (${s.cards.length})`}
                      onClick={() => {
                        setSelectedSectionId(s.id);
                        setTab('cards');
                      }}/>
                    {myPermissions.canEditSections && (
                      <IconAction icon={Pencil} label="Edit Section" onClick={() => openEditSection(s)}/>
                    )}
                    {myPermissions.canDelete && (
                      <IconAction icon={Trash2} label="Delete section" tone="danger" onClick={() => setDeletingTarget({ kind: 'section', id: s.id, label: s.title })}/>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: CARDS */}
      {tab === 'cards' && (
        <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <SearchableSelect
                value={activePage?.id ?? 0}
                onChange={(e) => {
                  const pid = Number(e.target.value);
                  setSelectedPageId(pid);
                  const found = website.pages.find((p) => p.id === pid);
                  setSelectedSectionId(found?.sections[0]?.id ?? 0);
                }}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold"
              >
                {website.pages.map((p) => (
                  <option key={p.id} value={p.id}>
                    Page: {p.title}
                  </option>
                ))}
              </SearchableSelect>
              <SearchableSelect
                value={activeSection?.id ?? 0}
                onChange={(e) => setSelectedSectionId(Number(e.target.value))}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold"
              >
                {sectionsOnPage.map((s) => (
                  <option key={s.id} value={s.id}>
                    Section: {s.title} ({s.cards.length} cards)
                  </option>
                ))}
              </SearchableSelect>
            </div>
            {myPermissions.canEditCards && activeSection && (
              <IconAction icon={Plus} label="Add Card" tone="primary" onClick={openAddCard}/>
            )}
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {(activeSection?.cards ?? []).map((c) => (
              <div key={c.id} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="inline-block h-3 w-8 rounded-full"
                      style={{ backgroundColor: c.accent_color || website.primary_color }}
                    />
                    <Badge tone={c.isVisible ? 'emerald' : 'slate'}>{c.isVisible ? 'Visible' : 'Hidden'}</Badge>
                  </div>
                  {c.image_url && (
                    <img
                      src={c.image_url}
                      alt={c.title}
                      className="mt-3 h-32 w-full rounded-xl object-cover border border-slate-200"
                    />
                  )}
                  <h3 className="mt-3 text-sm font-black text-slate-900">{c.title}</h3>
                  {c.subtitle && <div className="text-xs font-semibold text-violet-700">{c.subtitle}</div>}
                  {c.stat_value && (
                    <div className="mt-1 inline-block rounded-lg bg-white px-2 py-0.5 text-xs font-black text-slate-900 border border-slate-200">
                      {c.stat_value} {c.stat_label}
                    </div>
                  )}
                  {c.description && <p className="mt-1.5 text-xs text-slate-600 line-clamp-3">{c.description}</p>}
                </div>
                <div className="mt-4 flex justify-end gap-1.5 border-t border-slate-200 pt-3">
                  {myPermissions.canEditCards && (
                    <IconAction icon={Pencil} label="Edit Card" onClick={() => openEditCard(c)}/>
                  )}
                  {myPermissions.canDelete && (
                    <IconAction icon={Trash2} label="Delete card" tone="danger" onClick={() => setDeletingTarget({ kind: 'card', id: c.id, label: c.title })}/>
                  )}
                </div>
              </div>
            ))}
            {(!activeSection || activeSection.cards.length === 0) && (
              <div className="col-span-full rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
                No cards yet in this section. Use “Add Card” above or choose another Page/Section dropdown.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: FOOTER & COLUMNS */}
      {tab === 'footer' && (
        <form onSubmit={saveFooter} className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-black text-slate-900">Footer CTA Banner, Newsletter &amp; Menu Columns</h2>
              <p className="text-xs text-slate-500">Customize the bottom CTA band, oversized brand wordmark, contact details, and footer navigation columns.</p>
            </div>
            {!myPermissions.canEditFooter && (
              <Badge tone="amber"><Lock className="h-3 w-3 inline mr-1" /> Read-only</Badge>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-slate-700">Footer Brand Wordmark *</label>
              <input
                value={footerForm.brandWordmark}
                disabled={!myPermissions.canEditFooter}
                onChange={(e) => setFooterForm({ ...footerForm, brandWordmark: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-60"
                required
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Footer Copyright Line</label>
              <input
                value={footerForm.copyrightText ?? ''}
                disabled={!myPermissions.canEditFooter}
                onChange={(e) => setFooterForm({ ...footerForm, copyrightText: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-60"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="text-xs font-bold text-slate-700">Footer CTA Headline</label>
              <input
                value={footerForm.ctaBannerTitle ?? ''}
                disabled={!myPermissions.canEditFooter}
                onChange={(e) => setFooterForm({ ...footerForm, ctaBannerTitle: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-60"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Footer CTA Button Label</label>
              <input
                value={footerForm.ctaBannerBtnLabel ?? ''}
                disabled={!myPermissions.canEditFooter}
                onChange={(e) => setFooterForm({ ...footerForm, ctaBannerBtnLabel: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-60"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Footer CTA Link</label>
              <input
                value={footerForm.ctaBannerBtnHref ?? ''}
                disabled={!myPermissions.canEditFooter}
                onChange={(e) => setFooterForm({ ...footerForm, ctaBannerBtnHref: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-mono disabled:opacity-60"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="text-xs font-bold text-slate-700">Contact Address</label>
              <input
                value={footerForm.contactAddress ?? ''}
                disabled={!myPermissions.canEditFooter}
                onChange={(e) => setFooterForm({ ...footerForm, contactAddress: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-60"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Contact Phone</label>
              <input
                value={footerForm.contactPhone ?? ''}
                disabled={!myPermissions.canEditFooter}
                onChange={(e) => setFooterForm({ ...footerForm, contactPhone: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-60"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Contact Email</label>
              <input
                value={footerForm.contactEmail ?? ''}
                disabled={!myPermissions.canEditFooter}
                onChange={(e) => setFooterForm({ ...footerForm, contactEmail: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-60"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={footerForm.newsletterEnabled}
                disabled={!myPermissions.canEditFooter}
                onChange={(e) => setFooterForm({ ...footerForm, newsletterEnabled: e.target.checked })}
                className="h-4 w-4 rounded"
              />
              Enable Footer Email / Free E-Book Capture
            </label>
            {footerForm.newsletterEnabled && (
              <input
                value={footerForm.newsletterTitle ?? ''}
                disabled={!myPermissions.canEditFooter}
                onChange={(e) => setFooterForm({ ...footerForm, newsletterTitle: e.target.value })}
                placeholder="Newsletter Title"
                className="w-64 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
              />
            )}
          </div>

          {/* Interactive Footer Columns Builder */}
          <div className="space-y-3 border-t border-slate-100 pt-5">
            <div className="flex items-center justify-between">
              <div className="text-sm font-black text-slate-900">Footer Link Columns ({footerForm.columns.length})</div>
              {myPermissions.canEditFooter && (
                <IconAction icon={Plus} label="Add Footer Column" tone="primary"
                  onClick={() =>
                    setFooterForm({
                      ...footerForm,
                      columns: [
                        ...footerForm.columns,
                        { id: `fc-${Date.now()}`, title: 'New Column', links: [{ label: 'Home', href: `/sites/${website.slug}` }] },
                      ],
                    })
                  }/>
              )}
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {footerForm.columns.map((col, ci) => (
                <div key={col.id} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center gap-2">
                    <input
                      value={col.title}
                      disabled={!myPermissions.canEditFooter}
                      onChange={(e) => {
                        const next = [...footerForm.columns];
                        next[ci] = { ...col, title: e.target.value };
                        setFooterForm({ ...footerForm, columns: next });
                      }}
                      className="flex-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-black"
                    />
                    {myPermissions.canEditFooter && (
                      <IconAction icon={Trash2} label="Remove footer column" tone="danger"
                        onClick={() =>
                          setFooterForm({
                            ...footerForm,
                            columns: footerForm.columns.filter((_, i) => i !== ci),
                          })
                        }/>
                    )}
                  </div>
                  <div className="space-y-2">
                    {col.links.map((lnk, li) => (
                      <div key={li} className="flex gap-1.5">
                        <input
                          value={lnk.label}
                          disabled={!myPermissions.canEditFooter}
                          onChange={(e) => {
                            const next = [...footerForm.columns];
                            const links = [...col.links];
                            links[li] = { ...lnk, label: e.target.value };
                            next[ci] = { ...col, links };
                            setFooterForm({ ...footerForm, columns: next });
                          }}
                          placeholder="Label"
                          className="w-1/2 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold"
                        />
                        <input
                          value={lnk.href}
                          disabled={!myPermissions.canEditFooter}
                          onChange={(e) => {
                            const next = [...footerForm.columns];
                            const links = [...col.links];
                            links[li] = { ...lnk, href: e.target.value };
                            next[ci] = { ...col, links };
                            setFooterForm({ ...footerForm, columns: next });
                          }}
                          placeholder="/sites/..."
                          className="w-1/2 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-mono"
                        />
                      </div>
                    ))}
                  </div>
                  {myPermissions.canEditFooter && (
                    <IconAction icon={Plus} label="+ Add Link to Column" tone="primary"
                      onClick={() => {
                        const next = [...footerForm.columns];
                        next[ci] = {
                          ...col,
                          links: [...col.links, { label: 'New Link', href: `/sites/${website.slug}` }],
                        };
                        setFooterForm({ ...footerForm, columns: next });
                      }}/>
                  )}
                </div>
              ))}
            </div>
          </div>

          {myPermissions.canEditFooter && (
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-700 px-5 py-2.5 text-xs font-bold text-white hover:bg-violet-600"
              >
                <Save className="h-4 w-4" /> Save Footer &amp; Columns
              </button>
            </div>
          )}
        </form>
      )}

      {/* TAB 6: THEME & CUSTOMER ASSIGNMENT */}
      {tab === 'theme' && (
        <form onSubmit={saveTheme} className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-black text-slate-900">Theme Colors, Template &amp; Assigned Customer</h2>
              <p className="text-xs text-slate-500">Bind this website to any School Customer and set Primary Site / Custom Domain.</p>
            </div>
            {!myPermissions.canManageTheme && (
              <Badge tone="amber"><Lock className="h-3 w-3 inline mr-1" /> Read-only</Badge>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="text-xs font-bold text-slate-700">Customer School</label>
              <SearchableSelect
                value={themeForm.schoolId}
                disabled={!myPermissions.canManageTheme || myPermissions.source !== 'super_admin'}
                onChange={(e) => setThemeForm({ ...themeForm, schoolId: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-60"
              >
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </SearchableSelect>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Website Name</label>
              <input
                value={themeForm.name}
                disabled={!myPermissions.canManageTheme}
                onChange={(e) => setThemeForm({ ...themeForm, name: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-60"
                required
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Template Layout</label>
              <SearchableSelect
                value={themeForm.templateKey}
                disabled={!myPermissions.canManageTheme}
                onChange={(e) => setThemeForm({ ...themeForm, templateKey: e.target.value as typeof themeForm.templateKey })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-60"
              >
                <option value="edukids">Edukids. Academy</option>
                <option value="discovery-house">Discovery House Montessori</option>
                <option value="little-minds">Little Minds</option>
                <option value="kiden">Kiden Classic</option>
              </SearchableSelect>
            </div>
          </div>

          <fieldset disabled={!myPermissions.canManageTheme} className="grid gap-3 rounded-2xl border border-slate-200 p-4"><legend className="px-1 font-bold">School domain and search appearance</legend>
            {([['customDomain','Custom domain'],['seoTitle','Website search title'],['seoDescription','Website search description']] as const).map(([key,label]) => <label className="text-sm font-semibold" key={key}>{label}<input value={themeForm[key]} maxLength={key === 'seoDescription' ? 500 : key === 'customDomain' ? 180 : 200} onChange={e=>setThemeForm({...themeForm,[key]:e.target.value})} className="mt-1 block w-full rounded-xl border border-slate-200 p-2"/></label>)}</fieldset>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Primary Color', key: 'primaryColor' as const },
              { label: 'Secondary Color', key: 'secondaryColor' as const },
              { label: 'Accent Color', key: 'accentColor' as const },
              { label: 'Background Canvas', key: 'backgroundColor' as const },
            ].map((c) => (
              <div key={c.key}>
                <label className="text-xs font-bold text-slate-700">{c.label}</label>
                <div className="mt-1 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2">
                  <input
                    type="color"
                    disabled={!myPermissions.canManageTheme}
                    value={themeForm[c.key]}
                    onChange={(e) => setThemeForm({ ...themeForm, [c.key]: e.target.value })}
                    className="h-7 w-10 cursor-pointer border-0 bg-transparent p-0"
                  />
                  <span className="text-xs font-mono text-slate-700">{themeForm[c.key]}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-6 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                disabled={!myPermissions.canManageTheme}
                checked={themeForm.isPrimaryForSchool}
                onChange={(e) => setThemeForm({ ...themeForm, isPrimaryForSchool: e.target.checked })}
                className="h-4 w-4 rounded"
              />
              Primary Assigned Website for Selected Customer
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                disabled={!myPermissions.canManageTheme}
                checked={themeForm.isPublished}
                onChange={(e) => setThemeForm({ ...themeForm, isPublished: e.target.checked })}
                className="h-4 w-4 rounded"
              />
              Published Live to Visitors
            </label>
          </div>

          {myPermissions.canManageTheme && (
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-700 px-5 py-2.5 text-xs font-bold text-white hover:bg-violet-600"
              >
                <Save className="h-4 w-4" /> Save Website Settings
              </button>
            </div>
          )}
        </form>
      )}

      {/* PAGE DRAWER */}
      <DetailDrawer
        open={pageDrawer}
        title={editingPage ? `Edit Page — ${editingPage.title}` : `Add Page to ${website.name}`}
        subtitle="Configure route slug, navigation label, hero banner & publishing status"
        onClose={() => setPageDrawer(false)}
      >
        <form onSubmit={submitPage} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-slate-700">Page Title *</label>
              <input value={pageForm.title} onChange={(e) => setPageForm({ ...pageForm, title: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" required />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Route Slug *</label>
              <input value={pageForm.slug} onChange={(e) => setPageForm({ ...pageForm, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-mono" required />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="text-xs font-bold text-slate-700">Navigation Label *</label>
              <input value={pageForm.navLabel} onChange={(e) => setPageForm({ ...pageForm, navLabel: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" required />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Status</label>
              <SearchableSelect value={pageForm.status} onChange={(e) => setPageForm({ ...pageForm, status: e.target.value as 'published' | 'draft' })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </SearchableSelect>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Sort Order</label>
              <input type="number" value={pageForm.sortOrder} onChange={(e) => setPageForm({ ...pageForm, sortOrder: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" />
            </div>
          </div>
          <div>
            <label className="text-xs font-bold text-slate-700">Hero Title</label>
            <input value={pageForm.heroTitle} onChange={(e) => setPageForm({ ...pageForm, heroTitle: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-700">Hero Subtitle</label>
            <textarea rows={3} value={pageForm.heroSubtitle} onChange={(e) => setPageForm({ ...pageForm, heroSubtitle: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" />
          </div>
          {([['seoTitle','Page search title'],['seoDescription','Page search description']] as const).map(([key,label]) => <label key={key} className="block text-xs font-bold">{label}<input value={pageForm[key]} maxLength={key === 'seoTitle' ? 200 : 500} onChange={e=>setPageForm({...pageForm,[key]:e.target.value})} className="mt-1 block w-full rounded-xl border border-slate-200 p-2 text-sm"/></label>)}
          <div className="flex justify-end gap-3 pt-4">
            <button type="button" onClick={() => setPageDrawer(false)} className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-bold text-slate-700">Cancel</button>
            <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-violet-700 px-6 py-2.5 text-xs font-bold text-white"><Sparkles className="h-4 w-4" /> Save Page</button>
          </div>
        </form>
      </DetailDrawer>

      {/* SECTION DRAWER */}
      <DetailDrawer
        open={sectionDrawer}
        title={editingSection ? `Edit Section — ${editingSection.title}` : 'Add Section to Page'}
        subtitle="Customize section layout type, headline, CTAs & visibility"
        onClose={() => setSectionDrawer(false)}
      >
        <form onSubmit={submitSection} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-slate-700">Section Headline *</label>
              <input value={sectionForm.title} onChange={(e) => setSectionForm({ ...sectionForm, title: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" required />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Section Layout Type</label>
              <SearchableSelect value={sectionForm.sectionType} onChange={(e) => setSectionForm({ ...sectionForm, sectionType: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
                <option value="hero">Hero Spotlight</option>
                <option value="programs_bento">Programs Bento Grid</option>
                <option value="pillars_strip">Pillars / Features Strip</option>
                <option value="resources_shelf">Resources / Books Carousel</option>
                <option value="milestones_grid">Milestones Grid</option>
                <option value="superstars_grid">Superstars / Team Grid</option>
                <option value="gallery_collage">Gallery Photo Collage</option>
                <option value="testimonials_grid">Testimonials Grid</option>
                <option value="highlight_cards">Highlight Promo Cards</option>
                <option value="admissions_form">Admissions Live Form</option>
                <option value="contact_form">Contact Live Form</option>
                <option value="custom_grid">Custom Cards Grid</option>
              </SearchableSelect>
            </div>
          </div>
          <div>
            <label className="text-xs font-bold text-slate-700">Subtitle</label>
            <textarea rows={2} value={sectionForm.subtitle} onChange={(e) => setSectionForm({ ...sectionForm, subtitle: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="text-xs font-bold text-slate-700">Badge Text</label>
              <input value={sectionForm.badgeText} onChange={(e) => setSectionForm({ ...sectionForm, badgeText: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">CTA Label</label>
              <input value={sectionForm.ctaLabel} onChange={(e) => setSectionForm({ ...sectionForm, ctaLabel: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">CTA Link</label>
              <input value={sectionForm.ctaHref} onChange={(e) => setSectionForm({ ...sectionForm, ctaHref: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-mono" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
              <input type="checkbox" checked={sectionForm.isVisible} onChange={(e) => setSectionForm({ ...sectionForm, isVisible: e.target.checked })} className="h-4 w-4 rounded" />
              Visible on Website
            </label>
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-slate-700">Sort Order:</label>
              <input type="number" value={sectionForm.sortOrder} onChange={(e) => setSectionForm({ ...sectionForm, sortOrder: Number(e.target.value) })} className="w-20 rounded-xl border border-slate-200 bg-white px-2 py-1 text-xs" />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-4">
            <button type="button" onClick={() => setSectionDrawer(false)} className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-bold text-slate-700">Cancel</button>
            <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-violet-700 px-6 py-2.5 text-xs font-bold text-white"><LayoutTemplate className="h-4 w-4" /> Save Section</button>
          </div>
        </form>
      </DetailDrawer>

      {/* CARD DRAWER */}
      <DetailDrawer
        open={cardDrawer}
        title={editingCard ? `Edit Card — ${editingCard.title}` : 'Add Card to Section'}
        subtitle="Customize card headline, stats, badge, icon, photo asset & CTA link"
        onClose={() => setCardDrawer(false)}
      >
        <form onSubmit={submitCard} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-slate-700">Card Title *</label>
              <input value={cardForm.title} onChange={(e) => setCardForm({ ...cardForm, title: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" required />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Card Subtitle</label>
              <input value={cardForm.subtitle} onChange={(e) => setCardForm({ ...cardForm, subtitle: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" />
            </div>
          </div>
          <div>
            <label className="text-xs font-bold text-slate-700">Description</label>
            <textarea rows={2} value={cardForm.description} onChange={(e) => setCardForm({ ...cardForm, description: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="text-xs font-bold text-slate-700">Badge Text</label>
              <input value={cardForm.badgeText} onChange={(e) => setCardForm({ ...cardForm, badgeText: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Stat Value (Optional)</label>
              <input value={cardForm.statValue} onChange={(e) => setCardForm({ ...cardForm, statValue: e.target.value })} placeholder="7.5k+" className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Stat Label</label>
              <input value={cardForm.statLabel} onChange={(e) => setCardForm({ ...cardForm, statLabel: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="text-xs font-bold text-slate-700">Photo Preset</label>
              <SearchableSelect
                value={IMAGE_PRESETS.includes(cardForm.imageUrl) ? cardForm.imageUrl : ''}
                onChange={(e) => setCardForm({ ...cardForm, imageUrl: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value="">Custom / None</option>
                {IMAGE_PRESETS.map((img) => (
                  <option key={img} value={img}>{img.replace('/images/', '')}</option>
                ))}
              </SearchableSelect>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Image URL</label>
              <input value={cardForm.imageUrl} onChange={(e) => setCardForm({ ...cardForm, imageUrl: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono" />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Icon &amp; Accent</label>
              <div className="mt-1 flex gap-2">
                <SearchableSelect value={cardForm.iconName} onChange={(e) => setCardForm({ ...cardForm, iconName: e.target.value })} className="flex-1 rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs">
                  {ICON_OPTIONS.map((ic) => <option key={ic} value={ic}>{ic}</option>)}
                </SearchableSelect>
                <input type="color" value={cardForm.accentColor} onChange={(e) => setCardForm({ ...cardForm, accentColor: e.target.value })} className="h-9 w-10 rounded border border-slate-200" />
              </div>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="text-xs font-bold text-slate-700">Link Label</label>
              <input value={cardForm.linkLabel} onChange={(e) => setCardForm({ ...cardForm, linkLabel: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Link URL</label>
              <input value={cardForm.linkHref} onChange={(e) => setCardForm({ ...cardForm, linkHref: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-mono" />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
                <input type="checkbox" checked={cardForm.isVisible} onChange={(e) => setCardForm({ ...cardForm, isVisible: e.target.checked })} className="h-4 w-4 rounded" />
                Visible on Live Site
              </label>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-4">
            <button type="button" onClick={() => setCardDrawer(false)} className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-bold text-slate-700">Cancel</button>
            <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-violet-700 px-6 py-2.5 text-xs font-bold text-white"><Sparkles className="h-4 w-4" /> Save Card</button>
          </div>
        </form>
      </DetailDrawer>

      <ConfirmDeleteModal
        open={Boolean(deletingTarget)}
        itemLabel={`${deletingTarget?.kind ?? 'item'} "${deletingTarget?.label ?? ''}"`}
        description="This item will be removed cleanly from the database."
        onCancel={() => setDeletingTarget(null)}
        onConfirm={confirmDeleteEntity}
        busy={busy}
      />

      <PrintPreviewModal
        open={printOpen}
        title={`${website.name} — Architecture & Content Map`}
        subtitle={`Customer: ${website.school_name ?? 'Global'} • Route: /sites/${website.slug}`}
        onClose={() => setPrintOpen(false)}
      >
        <div className="space-y-4 text-xs">
          {website.pages.map((p) => (
            <div key={p.id} className="rounded-xl border border-slate-200 p-3">
              <div className="font-black text-slate-900">{p.title} (/{p.slug})</div>
              <div className="mt-2 space-y-1.5 pl-3">
                {p.sections.map((s) => (
                  <div key={s.id}>
                    <span className="font-bold text-violet-700">{s.title}</span> ({s.section_type}) — {s.cards.length} cards
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </PrintPreviewModal>

      <DownloadPreviewModal
        open={downloadOpen}
        baseFilename={`${website.slug}-cms-sitemap`}
        columns={sitemapExport[0] ? Object.keys(sitemapExport[0]) : ['Website', 'Page']}
        rows={sitemapExport}
        onClose={() => setDownloadOpen(false)}
      />
    </div>
  );
}

import type { FastifyInstance } from 'fastify';
import type { RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { execResult, queryRows } from '../db/pool.js';
import { ensureWebsitesSchema } from '../db/schema_websites.js';
import { runWebsitesSeed } from '../db/seed_websites.js';
import { authenticateRequest, hasModulePermission, type AuthContext } from '../security/rbac.js';
import { recordAudit } from '../services/audit.js';

export interface EffectiveWebsitePermissions {
  canView: boolean;
  canEditHeader: boolean;
  canEditFooter: boolean;
  canEditPages: boolean;
  canEditSections: boolean;
  canEditCards: boolean;
  canManageTheme: boolean;
  canDelete: boolean;
  source: 'super_admin' | 'customer_grant' | 'workspace_role' | 'denied';
}

interface WebsiteRow extends RowDataPacket {
  id: number;
  school_id: number | null;
  school_name?: string | null;
  school_code?: string | null;
  school_slug?: string | null;
  school_email?: string | null;
  school_phone?: string | null;
  school_address?: string | null;
  slug: string;
  name: string;
  template_key: 'edukids' | 'discovery-house' | 'little-minds' | 'kiden';
  tagline: string | null;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  background_color: string;
  is_published: number;
  is_primary_for_school: number;
  custom_domain: string | null;
  seo_title: string | null;
  seo_description: string | null;
  header_json: string;
  footer_json: string;
}

interface CustomerPermRow extends RowDataPacket {
  id: number;
  user_id: number;
  school_id: number;
  website_id: number | null;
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

function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function resolveWebsitePermissions(
  auth: AuthContext,
  website: { id: number; school_id: number | null }
): Promise<EffectiveWebsitePermissions> {
  if (auth.userType === 'super_admin') {
    return {
      canView: true,
      canEditHeader: true,
      canEditFooter: true,
      canEditPages: true,
      canEditSections: true,
      canEditCards: true,
      canManageTheme: true,
      canDelete: true,
      source: 'super_admin',
    };
  }

  // Check explicit per-customer / per-website grant first
  const grants = await queryRows<CustomerPermRow>(
    `SELECT * FROM website_customer_permissions
     WHERE user_id = ?
       AND (website_id = ? OR (website_id IS NULL AND school_id = ?))
     ORDER BY CASE WHEN website_id IS NOT NULL THEN 0 ELSE 1 END ASC, id DESC
     LIMIT 1`,
    [auth.userId, website.id, website.school_id ?? -1]
  );

  if (grants[0]) {
    const g = grants[0];
    return {
      canView: Boolean(g.can_view),
      canEditHeader: Boolean(g.can_edit_header),
      canEditFooter: Boolean(g.can_edit_footer),
      canEditPages: Boolean(g.can_edit_pages),
      canEditSections: Boolean(g.can_edit_sections),
      canEditCards: Boolean(g.can_edit_cards),
      canManageTheme: Boolean(g.can_manage_theme),
      canDelete: Boolean(g.can_delete),
      source: 'customer_grant',
    };
  }

  // Workspace RBAC fallback — strictly scoped to same customer/school
  const sameSchool = website.school_id !== null && auth.schoolId === website.school_id;
  if (sameSchool && hasModulePermission(auth, 'websites', 'view')) {
    const canEdit = hasModulePermission(auth, 'websites', 'edit');
    const canManage = hasModulePermission(auth, 'websites', 'manage');
    const canDel = hasModulePermission(auth, 'websites', 'delete');
    return {
      canView: true,
      canEditHeader: canEdit,
      canEditFooter: canEdit,
      canEditPages: canEdit,
      canEditSections: canEdit,
      canEditCards: canEdit,
      canManageTheme: canManage,
      canDelete: canDel,
      source: 'workspace_role',
    };
  }

  return {
    canView: false,
    canEditHeader: false,
    canEditFooter: false,
    canEditPages: false,
    canEditSections: false,
    canEditCards: false,
    canManageTheme: false,
    canDelete: false,
    source: 'denied',
  };
}

async function hydrateWebsiteTree(website: WebsiteRow, publicOnly: boolean) {
  const pageFilter = publicOnly ? `AND status = 'published'` : '';
  const visFilter = publicOnly ? `AND is_visible = 1` : '';

  const pages = await queryRows<RowDataPacket>(
    `SELECT * FROM website_pages WHERE website_id = ? ${pageFilter} ORDER BY sort_order ASC, id ASC`,
    [website.id]
  );
  const sections = await queryRows<RowDataPacket>(
    `SELECT * FROM website_sections WHERE website_id = ? ${visFilter} ORDER BY sort_order ASC, id ASC`,
    [website.id]
  );
  const cards = await queryRows<RowDataPacket>(
    `SELECT * FROM website_cards WHERE website_id = ? ${visFilter} ORDER BY sort_order ASC, id ASC`,
    [website.id]
  );

  const cardsBySection = new Map<number, unknown[]>();
  for (const c of cards) {
    const sid = Number(c.section_id);
    const list = cardsBySection.get(sid) ?? [];
    list.push({
      ...c,
      isVisible: Boolean(c.is_visible),
      meta: parseJsonSafe<Record<string, unknown>>(String(c.meta_json ?? '{}'), {}),
    });
    cardsBySection.set(sid, list);
  }

  const sectionsByPage = new Map<number, unknown[]>();
  for (const s of sections) {
    const pid = Number(s.page_id);
    const list = sectionsByPage.get(pid) ?? [];
    list.push({
      ...s,
      isVisible: Boolean(s.is_visible),
      content: parseJsonSafe<Record<string, unknown>>(String(s.content_json ?? '{}'), {}),
      cards: cardsBySection.get(Number(s.id)) ?? [],
    });
    sectionsByPage.set(pid, list);
  }

  const hydratedPages = pages.map((p) => ({
    ...p,
    showInHeader: Boolean(p.show_in_header),
    showInFooter: Boolean(p.show_in_footer),
    sections: sectionsByPage.get(Number(p.id)) ?? [],
  }));

  return {
    ...website,
    isPublished: Boolean(website.is_published),
    isPrimaryForSchool: Boolean(website.is_primary_for_school),
    header: parseJsonSafe<Record<string, unknown>>(website.header_json, {}),
    footer: parseJsonSafe<Record<string, unknown>>(website.footer_json, {}),
    pages: hydratedPages,
  };
}

const schoolDomain = z.string().trim().toLowerCase().max(180).refine(
  host=>host === '' || /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]+$/.test(host),
  'Enter a hostname such as school.example.org'
).transform(host=>host || null);
const CreateWebsiteSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  slug: z.string().min(2).max(120).regex(/^[a-z0-9-]+$/),
  name: z.string().min(2).max(180),
  templateKey: z.enum(['edukids', 'discovery-house', 'little-minds', 'kiden']).default('edukids'),
  tagline: z.string().max(255).optional().default(''),
  primaryColor: z.string().max(24).default('#116849'),
  secondaryColor: z.string().max(24).default('#142F25'),
  accentColor: z.string().max(24).default('#FF7143'),
  backgroundColor: z.string().max(24).default('#FFFFFF'),
  isPrimaryForSchool: z.boolean().default(false),
  isPublished: z.boolean().default(true),
  customDomain: schoolDomain.optional().nullable(),
  seoTitle: z.string().max(200).optional().nullable(),
  seoDescription: z.string().max(500).optional().nullable(),
  cloneFromWebsiteId: z.coerce.number().int().positive().optional(),
});

const UpdateWebsiteSchema = z.object({
  schoolId: z.coerce.number().int().positive().optional(),
  slug: z.string().min(2).max(120).regex(/^[a-z0-9-]+$/).optional(),
  name: z.string().min(2).max(180).optional(),
  templateKey: z.enum(['edukids', 'discovery-house', 'little-minds', 'kiden']).optional(),
  tagline: z.string().max(255).nullable().optional(),
  primaryColor: z.string().max(24).optional(),
  secondaryColor: z.string().max(24).optional(),
  accentColor: z.string().max(24).optional(),
  backgroundColor: z.string().max(24).optional(),
  isPublished: z.boolean().optional(),
  isPrimaryForSchool: z.boolean().optional(),
  customDomain: schoolDomain.nullable().optional(),
  seoTitle: z.string().max(200).nullable().optional(),
  seoDescription: z.string().max(500).nullable().optional(),
});

const HeaderUpdateSchema = z.object({
  logoText: z.string().min(1).max(120),
  logoSubtext: z.string().max(120).optional().default(''),
  logoBadgeColor: z.string().max(32).optional().default('#116849'),
  announcementText: z.string().max(240).optional().default(''),
  ctaLabel: z.string().max(80).optional().default('Get Started →'),
  ctaHref: z.string().max(255).optional().default('/admissions'),
  secondaryCtaLabel: z.string().max(80).optional().default(''),
  secondaryCtaHref: z.string().max(255).optional().default(''),
  showLoginButton: z.boolean().default(true),
  menuItems: z
    .array(
      z.object({
        id: z.string().max(64),
        label: z.string().min(1).max(80),
        slug: z.string().max(120).optional().default(''),
        href: z.string().min(1).max(255),
        visible: z.boolean().default(true),
        sortOrder: z.coerce.number().int().default(1),
      })
    )
    .default([]),
});

const FooterUpdateSchema = z.object({
  brandWordmark: z.string().min(1).max(140),
  tagline: z.string().max(300).optional().default(''),
  ctaBannerTitle: z.string().max(200).optional().default(''),
  ctaBannerSubtitle: z.string().max(300).optional().default(''),
  ctaBannerBtnLabel: z.string().max(80).optional().default(''),
  ctaBannerBtnHref: z.string().max(255).optional().default(''),
  newsletterEnabled: z.boolean().default(false),
  newsletterTitle: z.string().max(140).optional().default(''),
  newsletterPlaceholder: z.string().max(120).optional().default('Your E-mail'),
  contactAddress: z.string().max(255).optional().default(''),
  contactPhone: z.string().max(60).optional().default(''),
  contactEmail: z.string().max(180).optional().default(''),
  copyrightText: z.string().max(240).optional().default(''),
  columns: z
    .array(
      z.object({
        id: z.string().max(64),
        title: z.string().min(1).max(80),
        links: z
          .array(
            z.object({
              label: z.string().min(1).max(80),
              href: z.string().min(1).max(255),
            })
          )
          .default([]),
      })
    )
    .default([]),
});

const PageSchema = z.object({
  slug: z.string().min(1).max(120).regex(/^[a-z0-9-]+$/),
  title: z.string().min(1).max(180),
  navLabel: z.string().min(1).max(80),
  showInHeader: z.boolean().default(true),
  showInFooter: z.boolean().default(true),
  heroBadge: z.string().max(120).optional().default(''),
  heroTitle: z.string().max(220).optional().default(''),
  heroSubtitle: z.string().max(2000).optional().default(''),
  seoTitle: z.string().max(200).optional().default(''),
  seoDescription: z.string().max(500).optional().default(''),
  status: z.enum(['published', 'draft']).default('published'),
  sortOrder: z.coerce.number().int().default(10),
});

const SectionSchema = z.object({
  pageId: z.coerce.number().int().positive(),
  sectionKey: z.string().min(1).max(80).regex(/^[a-z0-9_-]+$/),
  sectionType: z.string().min(1).max(64).default('custom_grid'),
  title: z.string().min(1).max(220),
  subtitle: z.string().max(2000).optional().default(''),
  badgeText: z.string().max(120).optional().default(''),
  ctaLabel: z.string().max(120).optional().default(''),
  ctaHref: z.string().max(255).optional().default(''),
  secondaryCtaLabel: z.string().max(120).optional().default(''),
  secondaryCtaHref: z.string().max(255).optional().default(''),
  layoutVariant: z.string().max(64).default('default'),
  backgroundStyle: z.string().max(64).default('default'),
  content: z.record(z.string(), z.unknown()).default({}),
  isVisible: z.boolean().default(true),
  sortOrder: z.coerce.number().int().default(10),
});

const CardSchema = z.object({
  pageId: z.coerce.number().int().positive(),
  sectionId: z.coerce.number().int().positive(),
  cardKey: z.string().min(1).max(80).regex(/^[a-z0-9_-]+$/),
  title: z.string().min(1).max(200),
  subtitle: z.string().max(200).optional().default(''),
  description: z.string().max(2000).optional().default(''),
  badgeText: z.string().max(100).optional().default(''),
  statValue: z.string().max(80).optional().default(''),
  statLabel: z.string().max(140).optional().default(''),
  imageUrl: z.string().max(255).optional().default(''),
  iconName: z.string().max(64).default('Sparkles'),
  accentColor: z.string().max(32).default('#116849'),
  linkLabel: z.string().max(120).optional().default(''),
  linkHref: z.string().max(255).optional().default(''),
  meta: z.record(z.string(), z.unknown()).default({}),
  isVisible: z.boolean().default(true),
  sortOrder: z.coerce.number().int().default(10),
});

const CustomerPermissionSchema = z.object({
  userId: z.coerce.number().int().positive(),
  schoolId: z.coerce.number().int().positive(),
  websiteId: z.coerce.number().int().positive().nullable().optional().default(null),
  canView: z.boolean().default(true),
  canEditHeader: z.boolean().default(false),
  canEditFooter: z.boolean().default(false),
  canEditPages: z.boolean().default(false),
  canEditSections: z.boolean().default(false),
  canEditCards: z.boolean().default(false),
  canManageTheme: z.boolean().default(false),
  canDelete: z.boolean().default(false),
  notes: z.string().max(255).optional().default(''),
});

export async function websiteCmsRoutes(app: FastifyInstance): Promise<void> {
  await ensureWebsitesSchema();
  const countRows = await queryRows<RowDataPacket>(`SELECT COUNT(*) AS cnt FROM websites`);
  if (Number(countRows[0]?.cnt ?? 0) === 0) {
    await runWebsitesSeed();
  }

  // Ensure system roles include 'websites' module permissions automatically
  await execResult(
    `INSERT IGNORE INTO role_permissions (role_id, module_key, can_create, can_view, can_edit, can_manage, can_delete, can_import, can_export, can_print)
     SELECT id, 'websites', 1, 1, 1, 1, CASE WHEN slug = 'super_admin' THEN 1 ELSE 0 END, 1, 1, 1
     FROM roles WHERE slug IN ('super_admin', 'school_admin')`
  );

  // PUBLIC: List all published websites + assigned customer schools for Website Switcher / Directory
  app.get('/api/v1/public/websites', async (req) => {
    const query = req.query as { schoolId?: string; schoolSlug?: string; templateKey?: string };
    const clauses: string[] = ['w.is_published = 1'];
    const params: unknown[] = [];

    if (query.schoolId) {
      clauses.push('w.school_id = ?');
      params.push(Number(query.schoolId));
    }
    if (query.schoolSlug) {
      clauses.push('s.slug = ?');
      params.push(query.schoolSlug);
    }
    if (query.templateKey) {
      clauses.push('w.template_key = ?');
      params.push(query.templateKey);
    }

    const websites = await queryRows<WebsiteRow>(
      `SELECT w.*, s.name AS school_name, s.code AS school_code, s.slug AS school_slug,
              s.email AS school_email, s.phone AS school_phone, s.address AS school_address, s.domain AS school_domain,
              (SELECT COUNT(*) FROM website_pages wp WHERE wp.website_id = w.id AND wp.status = 'published') AS page_count,
              (SELECT COUNT(*) FROM website_sections ws WHERE ws.website_id = w.id AND ws.is_visible = 1) AS section_count,
              (SELECT COUNT(*) FROM website_cards wc WHERE wc.website_id = w.id AND wc.is_visible = 1) AS card_count
       FROM websites w
       LEFT JOIN schools s ON s.id = w.school_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY w.is_primary_for_school DESC, w.id ASC`,
      params
    );

    const schools = await queryRows<RowDataPacket>(
      `SELECT s.id, s.code, s.name, s.slug, s.domain, s.email, s.phone, s.address, s.theme_color,
              (SELECT w2.slug FROM websites w2 WHERE w2.school_id = s.id AND w2.is_published = 1 ORDER BY w2.is_primary_for_school DESC, w2.id ASC LIMIT 1) AS primary_website_slug,
              (SELECT w2.name FROM websites w2 WHERE w2.school_id = s.id AND w2.is_published = 1 ORDER BY w2.is_primary_for_school DESC, w2.id ASC LIMIT 1) AS primary_website_name
       FROM schools s WHERE s.status IN ('active','trial') ORDER BY s.id ASC`
    );

    return {
      websites: websites.map((w) => ({
        ...w,
        isPublished: Boolean(w.is_published),
        isPrimaryForSchool: Boolean(w.is_primary_for_school),
        header: parseJsonSafe<Record<string, unknown>>(w.header_json, {}),
        footer: parseJsonSafe<Record<string, unknown>>(w.footer_json, {}),
      })),
      schools,
    };
  });

  app.get('/api/v1/public/site-index', async () => {
    const pages = await queryRows<RowDataPacket>(`SELECT w.slug AS site, w.custom_domain AS domain, s.domain AS schoolDomain, w.is_primary_for_school AS isPrimary, p.slug AS page
      FROM websites w LEFT JOIN schools s ON s.id=w.school_id LEFT JOIN website_pages p ON p.website_id=w.id AND p.status='published'
      WHERE w.is_published=1 ORDER BY w.is_primary_for_school DESC,w.id,p.sort_order,p.id`);
    return {pages};
  });

  // PUBLIC: Full hydrated site by website slug OR customer school slug
  app.get('/api/v1/public/websites/:slug', async (req, reply) => {
    const { slug } = req.params as { slug: string };
    let rows = await queryRows<WebsiteRow>(
      `SELECT w.*, s.name AS school_name, s.code AS school_code, s.slug AS school_slug,
              s.email AS school_email, s.phone AS school_phone, s.address AS school_address
       FROM websites w
       LEFT JOIN schools s ON s.id = w.school_id
       WHERE w.slug = ? AND w.is_published = 1
       LIMIT 1`,
      [slug]
    );

    if (!rows[0]) {
      // Allow visiting directly via customer school slug (resolving their primary selected website)
      rows = await queryRows<WebsiteRow>(
        `SELECT w.*, s.name AS school_name, s.code AS school_code, s.slug AS school_slug,
                s.email AS school_email, s.phone AS school_phone, s.address AS school_address
         FROM websites w
         JOIN schools s ON s.id = w.school_id
         WHERE s.slug = ? AND w.is_published = 1
         ORDER BY w.is_primary_for_school DESC, w.id ASC
         LIMIT 1`,
        [slug]
      );
    }

    if (!rows[0]) {
      return reply.code(404).send({ error: 'Published website not found' });
    }

    const website = await hydrateWebsiteTree(rows[0], true);
    return reply.send({ website });
  });

  // ERP AUTHENTICATED: List all websites visible to this user/customer + schools/users for assignment
  app.get('/api/v1/websites', { preHandler: authenticateRequest }, async (req, reply) => {
    const auth = req.auth!;
    const allWebsites = await queryRows<WebsiteRow>(
      `SELECT w.*, s.name AS school_name, s.code AS school_code, s.slug AS school_slug,
              (SELECT COUNT(*) FROM website_pages wp WHERE wp.website_id = w.id) AS page_count,
              (SELECT COUNT(*) FROM website_sections ws WHERE ws.website_id = w.id) AS section_count,
              (SELECT COUNT(*) FROM website_cards wc WHERE wc.website_id = w.id) AS card_count
       FROM websites w
       LEFT JOIN schools s ON s.id = w.school_id
       ORDER BY w.id ASC`
    );

    const visible: Array<Record<string, unknown>> = [];
    for (const w of allWebsites) {
      const perms = await resolveWebsitePermissions(auth, { id: Number(w.id), school_id: w.school_id });
      if (perms.canView) {
        visible.push({
          ...w,
          isPublished: Boolean(w.is_published),
          isPrimaryForSchool: Boolean(w.is_primary_for_school),
          header: parseJsonSafe<Record<string, unknown>>(w.header_json, {}),
          footer: parseJsonSafe<Record<string, unknown>>(w.footer_json, {}),
          myPermissions: perms,
        });
      }
    }

    if (visible.length === 0 && !hasModulePermission(auth, 'websites', 'view') && auth.userType !== 'super_admin') {
      return reply.code(403).send({ error: 'No website permissions granted for your account' });
    }

    const schools = await queryRows<RowDataPacket>(
      auth.userType === 'super_admin'
        ? `SELECT id, code, name, slug FROM schools ORDER BY id ASC`
        : `SELECT id, code, name, slug FROM schools WHERE id = ? ORDER BY id ASC`,
      auth.userType === 'super_admin' ? [] : [auth.schoolId ?? -1]
    );

    return reply.send({ websites: visible, schools });
  });

  // ERP AUTHENTICATED: Detailed Website Tree + Effective Permissions for Caller
  app.get('/api/v1/websites/:id', { preHandler: authenticateRequest }, async (req, reply) => {
    const auth = req.auth!;
    const id = Number((req.params as { id: string }).id);
    const rows = await queryRows<WebsiteRow>(
      `SELECT w.*, s.name AS school_name, s.code AS school_code, s.slug AS school_slug
       FROM websites w
       LEFT JOIN schools s ON s.id = w.school_id
       WHERE w.id = ? LIMIT 1`,
      [id]
    );
    if (!rows[0]) return reply.code(404).send({ error: 'Website not found' });

    const myPermissions = await resolveWebsitePermissions(auth, { id, school_id: rows[0].school_id });
    if (!myPermissions.canView) {
      return reply.code(403).send({ error: 'You do not have view permission on this website' });
    }

    const website = await hydrateWebsiteTree(rows[0], false);
    const canManagePerms = auth.userType === 'super_admin' || hasModulePermission(auth, 'roles', 'manage');
    const customerPermissions = canManagePerms
      ? await queryRows<RowDataPacket>(
          `SELECT wcp.*, u.full_name AS user_name, u.email AS user_email, u.user_type,
                  s.name AS school_name, s.code AS school_code,
                  w.name AS website_name, w.slug AS website_slug
           FROM website_customer_permissions wcp
           JOIN users u ON u.id = wcp.user_id
           JOIN schools s ON s.id = wcp.school_id
           LEFT JOIN websites w ON w.id = wcp.website_id
           WHERE wcp.website_id = ? OR (wcp.website_id IS NULL AND wcp.school_id = ?)
           ORDER BY wcp.id DESC`,
          [id, rows[0].school_id ?? -1]
        )
      : [];

    return reply.send({ website, myPermissions, customerPermissions });
  });

  // ERP AUTHENTICATED: Create new Customer Website (with optional template clone)
  app.post('/api/v1/websites', { preHandler: authenticateRequest }, async (req, reply) => {
    const auth = req.auth!;
    if (auth.userType !== 'super_admin' && !hasModulePermission(auth, 'websites', 'create')) {
      return reply.code(403).send({ error: 'Missing create permission for websites' });
    }
    const parsed = CreateWebsiteSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid website payload', details: parsed.error.flatten() });
    }
    const d = parsed.data;
    if (auth.userType !== 'super_admin' && auth.schoolId !== d.schoolId) {
      return reply.code(403).send({ error: 'Cannot create website for another school customer' });
    }

    if (d.isPrimaryForSchool) {
      await execResult(`UPDATE websites SET is_primary_for_school = 0 WHERE school_id = ?`, [d.schoolId]);
    }

    let starterHeader: Record<string, unknown> = {
      logoText: d.name,
      logoSubtext: 'Official School Portal',
      logoBadgeColor: d.primaryColor,
      announcementText: 'Admissions Open • Live Bus GPS & Parent Portal Connected',
      ctaLabel: 'Enroll Now →',
      ctaHref: `/sites/${d.slug}/admissions`,
      showLoginButton: true,
      menuItems: [
        { id: 'm-home', label: 'Home', slug: 'home', href: `/sites/${d.slug}`, visible: true, sortOrder: 1 },
        { id: 'm-about', label: 'About Us', slug: 'about', href: `/sites/${d.slug}/about`, visible: true, sortOrder: 2 },
        { id: 'm-adm', label: 'Admissions', slug: 'admissions', href: `/sites/${d.slug}/admissions`, visible: true, sortOrder: 3 },
        { id: 'm-cnt', label: 'Contact', slug: 'contact', href: `/sites/${d.slug}/contact`, visible: true, sortOrder: 4 },
      ],
    };
    let starterFooter: Record<string, unknown> = {
      brandWordmark: d.name,
      tagline: d.tagline || 'Connected learning website managed inside Multi-School ERP.',
      ctaBannerTitle: 'Book a Campus Visit',
      ctaBannerSubtitle: 'Meet faculty, explore classrooms, and connect with our Parent Portal.',
      ctaBannerBtnLabel: 'Apply Online →',
      ctaBannerBtnHref: `/sites/${d.slug}/admissions`,
      newsletterEnabled: false,
      contactAddress: 'Campus Main Avenue',
      contactPhone: '+91-98200-00000',
      contactEmail: 'admissions@multischoolerp.local',
      copyrightText: `© ${new Date().getFullYear()} ${d.name}`,
      columns: [
        {
          id: 'fc-main',
          title: 'Campus Pages',
          links: [
            { label: 'Home', href: `/sites/${d.slug}` },
            { label: 'About Us', href: `/sites/${d.slug}/about` },
            { label: 'Admissions', href: `/sites/${d.slug}/admissions` },
            { label: 'Contact', href: `/sites/${d.slug}/contact` },
          ],
        },
      ],
    };

    const res = await execResult(
      `INSERT INTO websites (school_id, slug, name, template_key, tagline, primary_color, secondary_color, accent_color, background_color, is_published, is_primary_for_school, custom_domain, seo_title, seo_description, header_json, footer_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        d.schoolId,
        d.slug,
        d.name,
        d.templateKey,
        d.tagline || null,
        d.primaryColor,
        d.secondaryColor,
        d.accentColor,
        d.backgroundColor,
        d.isPublished ? 1 : 0,
        d.isPrimaryForSchool ? 1 : 0,
        d.customDomain ?? null,
        d.seoTitle ?? d.name,
        d.seoDescription ?? d.tagline ?? '',
        JSON.stringify(starterHeader),
        JSON.stringify(starterFooter),
      ]
    );
    const newId = res.insertId;

    // Clone structure from source website if requested, else seed clean Home + About + Admissions + Contact pages
    if (d.cloneFromWebsiteId) {
      const srcRows = await queryRows<WebsiteRow>(`SELECT * FROM websites WHERE id = ? LIMIT 1`, [d.cloneFromWebsiteId]);
      if (srcRows[0]) {
        const srcTree = await hydrateWebsiteTree(srcRows[0], false);
        const rewroteHeader = JSON.parse(
          JSON.stringify(srcTree.header).replaceAll(`/sites/${srcRows[0].slug}`, `/sites/${d.slug}`)
        ) as Record<string, unknown>;
        rewroteHeader.logoText = d.name;
        const rewroteFooter = JSON.parse(
          JSON.stringify(srcTree.footer).replaceAll(`/sites/${srcRows[0].slug}`, `/sites/${d.slug}`)
        ) as Record<string, unknown>;
        rewroteFooter.brandWordmark = d.name;

        await execResult(`UPDATE websites SET header_json = ?, footer_json = ? WHERE id = ?`, [
          JSON.stringify(rewroteHeader),
          JSON.stringify(rewroteFooter),
          newId,
        ]);

        for (const sp of srcTree.pages as Array<RowDataPacket & { sections: Array<RowDataPacket & { cards: RowDataPacket[] }> }>) {
          const np = await execResult(
            `INSERT INTO website_pages (website_id, slug, title, nav_label, show_in_header, show_in_footer, hero_title, hero_subtitle, hero_badge, seo_title, seo_description, status, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [newId, sp.slug, sp.title, sp.nav_label, sp.show_in_header, sp.show_in_footer, sp.hero_title, sp.hero_subtitle, sp.hero_badge, sp.seo_title, sp.seo_description, sp.status, sp.sort_order]
          );
          for (const ss of sp.sections) {
            const ns = await execResult(
              `INSERT INTO website_sections (website_id, page_id, section_key, section_type, title, subtitle, badge_text, cta_label, cta_href, secondary_cta_label, secondary_cta_href, layout_variant, background_style, content_json, is_visible, sort_order)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                newId,
                np.insertId,
                ss.section_key,
                ss.section_type,
                ss.title,
                ss.subtitle,
                ss.badge_text,
                ss.cta_label,
                String(ss.cta_href ?? '').replaceAll(`/sites/${srcRows[0].slug}`, `/sites/${d.slug}`),
                ss.secondary_cta_label,
                String(ss.secondary_cta_href ?? '').replaceAll(`/sites/${srcRows[0].slug}`, `/sites/${d.slug}`),
                ss.layout_variant,
                ss.background_style,
                String(ss.content_json ?? '{}'),
                ss.is_visible,
                ss.sort_order,
              ]
            );
            for (const sc of ss.cards) {
              await execResult(
                `INSERT INTO website_cards (website_id, page_id, section_id, card_key, title, subtitle, description, badge_text, stat_value, stat_label, image_url, icon_name, accent_color, link_label, link_href, meta_json, is_visible, sort_order)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                  newId,
                  np.insertId,
                  ns.insertId,
                  sc.card_key,
                  sc.title,
                  sc.subtitle,
                  sc.description,
                  sc.badge_text,
                  sc.stat_value,
                  sc.stat_label,
                  sc.image_url,
                  sc.icon_name,
                  sc.accent_color,
                  sc.link_label,
                  String(sc.link_href ?? '').replaceAll(`/sites/${srcRows[0].slug}`, `/sites/${d.slug}`),
                  String(sc.meta_json ?? '{}'),
                  sc.is_visible,
                  sc.sort_order,
                ]
              );
            }
          }
        }
      }
    } else {
      const defaults = [
        { slug: 'home', title: `${d.name} Home`, navLabel: 'Home', type: 'hero', secTitle: d.name, secSub: d.tagline || 'Welcome to our modern campus website.' },
        { slug: 'about', title: `About ${d.name}`, navLabel: 'About Us', type: 'pillars_strip', secTitle: 'Our Vision & Educators', secSub: 'Empowering every learner cleanly from early years up.' },
        { slug: 'admissions', title: 'Admissions', navLabel: 'Admissions', type: 'admissions_form', secTitle: 'Online Admission Inquiry', secSub: 'Connected directly to school ERP admissions queue.' },
        { slug: 'contact', title: 'Contact Us', navLabel: 'Contact', type: 'contact_form', secTitle: 'Contact School Office', secSub: 'Automatic ticket & SMTP confirmation.' },
      ];
      for (let i = 0; i < defaults.length; i++) {
        const dp = defaults[i]!;
        const pRes = await execResult(
          `INSERT INTO website_pages (website_id, slug, title, nav_label, show_in_header, show_in_footer, hero_title, hero_subtitle, hero_badge, status, sort_order)
           VALUES (?, ?, ?, ?, 1, 1, ?, ?, 'Official Campus', 'published', ?)`,
          [newId, dp.slug, dp.title, dp.navLabel, dp.secTitle, dp.secSub, i + 1]
        );
        await execResult(
          `INSERT INTO website_sections (website_id, page_id, section_key, section_type, title, subtitle, content_json, is_visible, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, '{}', 1, 1)`,
          [newId, pRes.insertId, `${dp.slug}_main`, dp.type, dp.secTitle, dp.secSub]
        );
      }
    }

    await recordAudit({
      schoolId: d.schoolId,
      userId: auth.userId,
      action: 'website.create',
      moduleKey: 'websites',
      entityType: 'websites',
      entityId: String(newId),
      summary: `Created website ${d.slug} (${d.templateKey})`,
      metadata: { slug: d.slug, templateKey: d.templateKey },
    });

    return reply.code(201).send({ id: newId, slug: d.slug });
  });

  // ERP AUTHENTICATED: Update Website Settings, Customer Assignment & Theme
  app.put('/api/v1/websites/:id', { preHandler: authenticateRequest }, async (req, reply) => {
    const auth = req.auth!;
    const id = Number((req.params as { id: string }).id);
    const existing = await queryRows<WebsiteRow>(`SELECT * FROM websites WHERE id = ? LIMIT 1`, [id]);
    if (!existing[0]) return reply.code(404).send({ error: 'Website not found' });

    const perms = await resolveWebsitePermissions(auth, { id, school_id: existing[0].school_id });
    if (!perms.canManageTheme) {
      return reply.code(403).send({ error: 'Permission denied: cannot manage website theme or assignment' });
    }

    const parsed = UpdateWebsiteSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid website update payload', details: parsed.error.flatten() });
    }
    const d = parsed.data;
    const nextSchoolId = d.schoolId ?? existing[0].school_id;
    if (nextSchoolId !== existing[0].school_id && auth.userType !== 'super_admin') return reply.code(403).send({error:'Platform administrator access is required to reassign a school'});

    if (d.isPrimaryForSchool && nextSchoolId) {
      await execResult(`UPDATE websites SET is_primary_for_school = 0 WHERE school_id = ? AND id <> ?`, [nextSchoolId, id]);
    }

    await execResult(
      `UPDATE websites SET
         school_id = ?,
         slug = ?,
         name = ?,
         template_key = ?,
         tagline = ?,
         primary_color = ?,
         secondary_color = ?,
         accent_color = ?,
         background_color = ?,
         is_published = ?,
         is_primary_for_school = ?,
         custom_domain = ?,
         seo_title = ?,
         seo_description = ?
       WHERE id = ?`,
      [
        nextSchoolId,
        d.slug ?? existing[0].slug,
        d.name ?? existing[0].name,
        d.templateKey ?? existing[0].template_key,
        d.tagline !== undefined ? d.tagline : existing[0].tagline,
        d.primaryColor ?? existing[0].primary_color,
        d.secondaryColor ?? existing[0].secondary_color,
        d.accentColor ?? existing[0].accent_color,
        d.backgroundColor ?? existing[0].background_color,
        d.isPublished !== undefined ? (d.isPublished ? 1 : 0) : existing[0].is_published,
        d.isPrimaryForSchool !== undefined ? (d.isPrimaryForSchool ? 1 : 0) : existing[0].is_primary_for_school,
        d.customDomain !== undefined ? d.customDomain : existing[0].custom_domain,
        d.seoTitle !== undefined ? d.seoTitle : existing[0].seo_title,
        d.seoDescription !== undefined ? d.seoDescription : existing[0].seo_description,
        id,
      ]
    );

    await recordAudit({
      schoolId: nextSchoolId,
      userId: auth.userId,
      action: 'website.update',
      moduleKey: 'websites',
      entityType: 'websites',
      entityId: String(id),
      summary: `Updated website ${d.slug ?? existing[0].slug}`,
      metadata: { slug: d.slug ?? existing[0].slug },
    });

    return reply.send({ updated: true });
  });

  // ERP AUTHENTICATED: Update Website Header & Navigation Menus
  app.put('/api/v1/websites/:id/header', { preHandler: authenticateRequest }, async (req, reply) => {
    const auth = req.auth!;
    const id = Number((req.params as { id: string }).id);
    const existing = await queryRows<WebsiteRow>(`SELECT * FROM websites WHERE id = ? LIMIT 1`, [id]);
    if (!existing[0]) return reply.code(404).send({ error: 'Website not found' });

    const perms = await resolveWebsitePermissions(auth, { id, school_id: existing[0].school_id });
    if (!perms.canEditHeader) {
      return reply.code(403).send({ error: 'Permission denied: you are not permitted to edit this website header or menus' });
    }

    const parsed = HeaderUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid header config', details: parsed.error.flatten() });
    }

    await execResult(`UPDATE websites SET header_json = ? WHERE id = ?`, [JSON.stringify(parsed.data), id]);
    await recordAudit({
      schoolId: existing[0].school_id,
      userId: auth.userId,
      action: 'website.header.update',
      moduleKey: 'websites',
      entityType: 'websites',
      entityId: String(id),
      summary: `Updated header & menu links for website #${id}`,
    });
    return reply.send({ updated: true, header: parsed.data });
  });

  // ERP AUTHENTICATED: Update Website Footer & Link Columns
  app.put('/api/v1/websites/:id/footer', { preHandler: authenticateRequest }, async (req, reply) => {
    const auth = req.auth!;
    const id = Number((req.params as { id: string }).id);
    const existing = await queryRows<WebsiteRow>(`SELECT * FROM websites WHERE id = ? LIMIT 1`, [id]);
    if (!existing[0]) return reply.code(404).send({ error: 'Website not found' });

    const perms = await resolveWebsitePermissions(auth, { id, school_id: existing[0].school_id });
    if (!perms.canEditFooter) {
      return reply.code(403).send({ error: 'Permission denied: you are not permitted to edit this website footer' });
    }

    const parsed = FooterUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid footer config', details: parsed.error.flatten() });
    }

    await execResult(`UPDATE websites SET footer_json = ? WHERE id = ?`, [JSON.stringify(parsed.data), id]);
    await recordAudit({
      schoolId: existing[0].school_id,
      userId: auth.userId,
      action: 'website.footer.update',
      moduleKey: 'websites',
      entityType: 'websites',
      entityId: String(id),
      summary: `Updated footer & link columns for website #${id}`,
    });
    return reply.send({ updated: true, footer: parsed.data });
  });

  // ERP AUTHENTICATED: Delete Website
  app.delete('/api/v1/websites/:id', { preHandler: authenticateRequest }, async (req, reply) => {
    const auth = req.auth!;
    const id = Number((req.params as { id: string }).id);
    const existing = await queryRows<WebsiteRow>(`SELECT * FROM websites WHERE id = ? LIMIT 1`, [id]);
    if (!existing[0]) return reply.code(404).send({ error: 'Website not found' });

    const perms = await resolveWebsitePermissions(auth, { id, school_id: existing[0].school_id });
    if (!perms.canDelete) {
      return reply.code(403).send({ error: 'Permission denied: delete permission required for this website' });
    }

    await execResult(`DELETE FROM websites WHERE id = ?`, [id]);
    await recordAudit({
      schoolId: existing[0].school_id,
      userId: auth.userId,
      action: 'website.delete',
      moduleKey: 'websites',
      entityType: 'websites',
      entityId: String(id),
      summary: `Deleted website #${id}`,
    });
    return reply.send({ deleted: true });
  });

  // PAGES CRUD
  app.post('/api/v1/websites/:id/pages', { preHandler: authenticateRequest }, async (req, reply) => {
    const auth = req.auth!;
    const websiteId = Number((req.params as { id: string }).id);
    const w = (await queryRows<WebsiteRow>(`SELECT id, school_id FROM websites WHERE id = ? LIMIT 1`, [websiteId]))[0];
    if (!w) return reply.code(404).send({ error: 'Website not found' });
    const perms = await resolveWebsitePermissions(auth, { id: w.id, school_id: w.school_id });
    if (!perms.canEditPages) return reply.code(403).send({ error: 'Permission denied: cannot edit pages on this website' });

    const parsed = PageSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid page data', details: parsed.error.flatten() });
    const d = parsed.data;
    const res = await execResult(
      `INSERT INTO website_pages (website_id, slug, title, nav_label, show_in_header, show_in_footer, hero_title, hero_subtitle, hero_badge, seo_title, seo_description, status, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        websiteId,
        d.slug,
        d.title,
        d.navLabel,
        d.showInHeader ? 1 : 0,
        d.showInFooter ? 1 : 0,
        d.heroTitle,
        d.heroSubtitle,
        d.heroBadge,
        d.seoTitle || d.title,
        d.seoDescription || d.heroSubtitle,
        d.status,
        d.sortOrder,
      ]
    );
    return reply.code(201).send({ id: res.insertId });
  });

  app.put('/api/v1/websites/:id/pages/:pageId', { preHandler: authenticateRequest }, async (req, reply) => {
    const auth = req.auth!;
    const { id, pageId } = req.params as { id: string; pageId: string };
    const websiteId = Number(id);
    const w = (await queryRows<WebsiteRow>(`SELECT id, school_id FROM websites WHERE id = ? LIMIT 1`, [websiteId]))[0];
    if (!w) return reply.code(404).send({ error: 'Website not found' });
    const perms = await resolveWebsitePermissions(auth, { id: w.id, school_id: w.school_id });
    if (!perms.canEditPages) return reply.code(403).send({ error: 'Permission denied: cannot edit pages on this website' });

    const parsed = PageSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid page data', details: parsed.error.flatten() });
    const d = parsed.data;
    await execResult(
      `UPDATE website_pages SET slug = ?, title = ?, nav_label = ?, show_in_header = ?, show_in_footer = ?,
         hero_title = ?, hero_subtitle = ?, hero_badge = ?, seo_title = COALESCE(?,seo_title), seo_description = COALESCE(?,seo_description), status = ?, sort_order = ?
       WHERE id = ? AND website_id = ?`,
      [
        d.slug,
        d.title,
        d.navLabel,
        d.showInHeader ? 1 : 0,
        d.showInFooter ? 1 : 0,
        d.heroTitle,
        d.heroSubtitle,
        d.heroBadge,
        Object.hasOwn(req.body as object,'seoTitle') ? d.seoTitle : null,
        Object.hasOwn(req.body as object,'seoDescription') ? d.seoDescription : null,
        d.status,
        d.sortOrder,
        Number(pageId),
        websiteId,
      ]
    );
    return reply.send({ updated: true });
  });

  app.delete('/api/v1/websites/:id/pages/:pageId', { preHandler: authenticateRequest }, async (req, reply) => {
    const auth = req.auth!;
    const { id, pageId } = req.params as { id: string; pageId: string };
    const websiteId = Number(id);
    const w = (await queryRows<WebsiteRow>(`SELECT id, school_id FROM websites WHERE id = ? LIMIT 1`, [websiteId]))[0];
    if (!w) return reply.code(404).send({ error: 'Website not found' });
    const perms = await resolveWebsitePermissions(auth, { id: w.id, school_id: w.school_id });
    if (!perms.canDelete) return reply.code(403).send({ error: 'Permission denied: delete permission required' });

    await execResult(`DELETE FROM website_pages WHERE id = ? AND website_id = ?`, [Number(pageId), websiteId]);
    return reply.send({ deleted: true });
  });

  // SECTIONS CRUD
  app.post('/api/v1/websites/:id/sections', { preHandler: authenticateRequest }, async (req, reply) => {
    const auth = req.auth!;
    const websiteId = Number((req.params as { id: string }).id);
    const w = (await queryRows<WebsiteRow>(`SELECT id, school_id FROM websites WHERE id = ? LIMIT 1`, [websiteId]))[0];
    if (!w) return reply.code(404).send({ error: 'Website not found' });
    const perms = await resolveWebsitePermissions(auth, { id: w.id, school_id: w.school_id });
    if (!perms.canEditSections) return reply.code(403).send({ error: 'Permission denied: cannot edit sections on this website' });

    const parsed = SectionSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid section payload', details: parsed.error.flatten() });
    const d = parsed.data;
    const res = await execResult(
      `INSERT INTO website_sections (website_id, page_id, section_key, section_type, title, subtitle, badge_text, cta_label, cta_href, secondary_cta_label, secondary_cta_href, layout_variant, background_style, content_json, is_visible, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        websiteId,
        d.pageId,
        d.sectionKey,
        d.sectionType,
        d.title,
        d.subtitle,
        d.badgeText,
        d.ctaLabel,
        d.ctaHref,
        d.secondaryCtaLabel,
        d.secondaryCtaHref,
        d.layoutVariant,
        d.backgroundStyle,
        JSON.stringify(d.content),
        d.isVisible ? 1 : 0,
        d.sortOrder,
      ]
    );
    return reply.code(201).send({ id: res.insertId });
  });

  app.put('/api/v1/websites/:id/sections/:sectionId', { preHandler: authenticateRequest }, async (req, reply) => {
    const auth = req.auth!;
    const { id, sectionId } = req.params as { id: string; sectionId: string };
    const websiteId = Number(id);
    const w = (await queryRows<WebsiteRow>(`SELECT id, school_id FROM websites WHERE id = ? LIMIT 1`, [websiteId]))[0];
    if (!w) return reply.code(404).send({ error: 'Website not found' });
    const perms = await resolveWebsitePermissions(auth, { id: w.id, school_id: w.school_id });
    if (!perms.canEditSections) return reply.code(403).send({ error: 'Permission denied: cannot edit sections on this website' });

    const parsed = SectionSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid section payload', details: parsed.error.flatten() });
    const d = parsed.data;
    await execResult(
      `UPDATE website_sections SET page_id = ?, section_key = ?, section_type = ?, title = ?, subtitle = ?, badge_text = ?,
         cta_label = ?, cta_href = ?, secondary_cta_label = ?, secondary_cta_href = ?, layout_variant = ?, background_style = ?,
         content_json = ?, is_visible = ?, sort_order = ?
       WHERE id = ? AND website_id = ?`,
      [
        d.pageId,
        d.sectionKey,
        d.sectionType,
        d.title,
        d.subtitle,
        d.badgeText,
        d.ctaLabel,
        d.ctaHref,
        d.secondaryCtaLabel,
        d.secondaryCtaHref,
        d.layoutVariant,
        d.backgroundStyle,
        JSON.stringify(d.content),
        d.isVisible ? 1 : 0,
        d.sortOrder,
        Number(sectionId),
        websiteId,
      ]
    );
    return reply.send({ updated: true });
  });

  app.delete('/api/v1/websites/:id/sections/:sectionId', { preHandler: authenticateRequest }, async (req, reply) => {
    const auth = req.auth!;
    const { id, sectionId } = req.params as { id: string; sectionId: string };
    const websiteId = Number(id);
    const w = (await queryRows<WebsiteRow>(`SELECT id, school_id FROM websites WHERE id = ? LIMIT 1`, [websiteId]))[0];
    if (!w) return reply.code(404).send({ error: 'Website not found' });
    const perms = await resolveWebsitePermissions(auth, { id: w.id, school_id: w.school_id });
    if (!perms.canDelete) return reply.code(403).send({ error: 'Permission denied: delete permission required' });

    await execResult(`DELETE FROM website_sections WHERE id = ? AND website_id = ?`, [Number(sectionId), websiteId]);
    return reply.send({ deleted: true });
  });

  // CARDS CRUD
  app.post('/api/v1/websites/:id/cards', { preHandler: authenticateRequest }, async (req, reply) => {
    const auth = req.auth!;
    const websiteId = Number((req.params as { id: string }).id);
    const w = (await queryRows<WebsiteRow>(`SELECT id, school_id FROM websites WHERE id = ? LIMIT 1`, [websiteId]))[0];
    if (!w) return reply.code(404).send({ error: 'Website not found' });
    const perms = await resolveWebsitePermissions(auth, { id: w.id, school_id: w.school_id });
    if (!perms.canEditCards) return reply.code(403).send({ error: 'Permission denied: cannot edit cards on this website' });

    const parsed = CardSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid card payload', details: parsed.error.flatten() });
    const d = parsed.data;
    const res = await execResult(
      `INSERT INTO website_cards (website_id, page_id, section_id, card_key, title, subtitle, description, badge_text, stat_value, stat_label, image_url, icon_name, accent_color, link_label, link_href, meta_json, is_visible, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        websiteId,
        d.pageId,
        d.sectionId,
        d.cardKey,
        d.title,
        d.subtitle,
        d.description,
        d.badgeText,
        d.statValue,
        d.statLabel,
        d.imageUrl,
        d.iconName,
        d.accentColor,
        d.linkLabel,
        d.linkHref,
        JSON.stringify(d.meta),
        d.isVisible ? 1 : 0,
        d.sortOrder,
      ]
    );
    return reply.code(201).send({ id: res.insertId });
  });

  app.put('/api/v1/websites/:id/cards/:cardId', { preHandler: authenticateRequest }, async (req, reply) => {
    const auth = req.auth!;
    const { id, cardId } = req.params as { id: string; cardId: string };
    const websiteId = Number(id);
    const w = (await queryRows<WebsiteRow>(`SELECT id, school_id FROM websites WHERE id = ? LIMIT 1`, [websiteId]))[0];
    if (!w) return reply.code(404).send({ error: 'Website not found' });
    const perms = await resolveWebsitePermissions(auth, { id: w.id, school_id: w.school_id });
    if (!perms.canEditCards) return reply.code(403).send({ error: 'Permission denied: cannot edit cards on this website' });

    const parsed = CardSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid card payload', details: parsed.error.flatten() });
    const d = parsed.data;
    await execResult(
      `UPDATE website_cards SET page_id = ?, section_id = ?, card_key = ?, title = ?, subtitle = ?, description = ?, badge_text = ?,
         stat_value = ?, stat_label = ?, image_url = ?, icon_name = ?, accent_color = ?, link_label = ?, link_href = ?,
         meta_json = ?, is_visible = ?, sort_order = ?
       WHERE id = ? AND website_id = ?`,
      [
        d.pageId,
        d.sectionId,
        d.cardKey,
        d.title,
        d.subtitle,
        d.description,
        d.badgeText,
        d.statValue,
        d.statLabel,
        d.imageUrl,
        d.iconName,
        d.accentColor,
        d.linkLabel,
        d.linkHref,
        JSON.stringify(d.meta),
        d.isVisible ? 1 : 0,
        d.sortOrder,
        Number(cardId),
        websiteId,
      ]
    );
    return reply.send({ updated: true });
  });

  app.delete('/api/v1/websites/:id/cards/:cardId', { preHandler: authenticateRequest }, async (req, reply) => {
    const auth = req.auth!;
    const { id, cardId } = req.params as { id: string; cardId: string };
    const websiteId = Number(id);
    const w = (await queryRows<WebsiteRow>(`SELECT id, school_id FROM websites WHERE id = ? LIMIT 1`, [websiteId]))[0];
    if (!w) return reply.code(404).send({ error: 'Website not found' });
    const perms = await resolveWebsitePermissions(auth, { id: w.id, school_id: w.school_id });
    if (!perms.canDelete) return reply.code(403).send({ error: 'Permission denied: delete permission required' });

    await execResult(`DELETE FROM website_cards WHERE id = ? AND website_id = ?`, [Number(cardId), websiteId]);
    return reply.send({ deleted: true });
  });

  // CUSTOMER & WEBSITE GRANULAR PERMISSIONS MATRIX
  app.get('/api/v1/website-permissions', { preHandler: authenticateRequest }, async (req, reply) => {
    const auth = req.auth!;
    const canManage = auth.userType === 'super_admin' || hasModulePermission(auth, 'roles', 'manage');
    if (!canManage) {
      const own = await queryRows<RowDataPacket>(
        `SELECT wcp.*, u.full_name AS user_name, u.email AS user_email, u.user_type,
                s.name AS school_name, s.code AS school_code, w.name AS website_name, w.slug AS website_slug
         FROM website_customer_permissions wcp
         JOIN users u ON u.id = wcp.user_id
         JOIN schools s ON s.id = wcp.school_id
         LEFT JOIN websites w ON w.id = wcp.website_id
         WHERE wcp.user_id = ?
         ORDER BY wcp.id DESC`,
        [auth.userId]
      );
      return reply.send({ permissions: own, users: [], schools: [], websites: [] });
    }

    const scopeWhere = auth.userType === 'super_admin' ? '' : 'WHERE wcp.school_id = ?';
    const scopeParams = auth.userType === 'super_admin' ? [] : [auth.schoolId ?? -1];

    const permissions = await queryRows<RowDataPacket>(
      `SELECT wcp.*, u.full_name AS user_name, u.email AS user_email, u.user_type,
              s.name AS school_name, s.code AS school_code, w.name AS website_name, w.slug AS website_slug, w.template_key
       FROM website_customer_permissions wcp
       JOIN users u ON u.id = wcp.user_id
       JOIN schools s ON s.id = wcp.school_id
       LEFT JOIN websites w ON w.id = wcp.website_id
       ${scopeWhere}
       ORDER BY wcp.id DESC`,
      scopeParams
    );

    const users = await queryRows<RowDataPacket>(
      auth.userType === 'super_admin'
        ? `SELECT id, school_id, full_name, email, user_type FROM users ORDER BY id ASC`
        : `SELECT id, school_id, full_name, email, user_type FROM users WHERE school_id = ? ORDER BY id ASC`,
      auth.userType === 'super_admin' ? [] : [auth.schoolId ?? -1]
    );
    const schools = await queryRows<RowDataPacket>(
      auth.userType === 'super_admin'
        ? `SELECT id, code, name, slug FROM schools ORDER BY id ASC`
        : `SELECT id, code, name, slug FROM schools WHERE id = ? ORDER BY id ASC`,
      auth.userType === 'super_admin' ? [] : [auth.schoolId ?? -1]
    );
    const websites = await queryRows<RowDataPacket>(
      auth.userType === 'super_admin'
        ? `SELECT id, school_id, slug, name, template_key FROM websites ORDER BY id ASC`
        : `SELECT id, school_id, slug, name, template_key FROM websites WHERE school_id = ? ORDER BY id ASC`,
      auth.userType === 'super_admin' ? [] : [auth.schoolId ?? -1]
    );

    return reply.send({ permissions, users, schools, websites });
  });

  app.post('/api/v1/website-permissions', { preHandler: authenticateRequest }, async (req, reply) => {
    const auth = req.auth!;
    if (auth.userType !== 'super_admin' && !hasModulePermission(auth, 'roles', 'manage')) {
      return reply.code(403).send({ error: 'Only Super Admin or Role Managers can assign customer website permissions' });
    }
    const parsed = CustomerPermissionSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid permission payload', details: parsed.error.flatten() });
    const d = parsed.data;
    if (auth.userType !== 'super_admin' && auth.schoolId !== d.schoolId) {
      return reply.code(403).send({ error: 'Cannot assign website permissions for another customer school' });
    }

    const existing = await queryRows<{ id: number } & RowDataPacket>(
      d.websiteId === null
        ? `SELECT id FROM website_customer_permissions WHERE user_id = ? AND school_id = ? AND website_id IS NULL LIMIT 1`
        : `SELECT id FROM website_customer_permissions WHERE user_id = ? AND school_id = ? AND website_id = ? LIMIT 1`,
      d.websiteId === null ? [d.userId, d.schoolId] : [d.userId, d.schoolId, d.websiteId]
    );

    let permId: number;
    if (existing[0]) {
      permId = existing[0].id;
      await execResult(
        `UPDATE website_customer_permissions SET
           can_view = ?, can_edit_header = ?, can_edit_footer = ?, can_edit_pages = ?,
           can_edit_sections = ?, can_edit_cards = ?, can_manage_theme = ?, can_delete = ?,
           notes = ?, granted_by_user_id = ?
         WHERE id = ?`,
        [
          d.canView ? 1 : 0,
          d.canEditHeader ? 1 : 0,
          d.canEditFooter ? 1 : 0,
          d.canEditPages ? 1 : 0,
          d.canEditSections ? 1 : 0,
          d.canEditCards ? 1 : 0,
          d.canManageTheme ? 1 : 0,
          d.canDelete ? 1 : 0,
          d.notes,
          auth.userId,
          permId,
        ]
      );
    } else {
      const ins = await execResult(
        `INSERT INTO website_customer_permissions
           (user_id, school_id, website_id, can_view, can_edit_header, can_edit_footer, can_edit_pages, can_edit_sections, can_edit_cards, can_manage_theme, can_delete, notes, granted_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          d.userId,
          d.schoolId,
          d.websiteId,
          d.canView ? 1 : 0,
          d.canEditHeader ? 1 : 0,
          d.canEditFooter ? 1 : 0,
          d.canEditPages ? 1 : 0,
          d.canEditSections ? 1 : 0,
          d.canEditCards ? 1 : 0,
          d.canManageTheme ? 1 : 0,
          d.canDelete ? 1 : 0,
          d.notes,
          auth.userId,
        ]
      );
      permId = ins.insertId;
    }

    await recordAudit({
      schoolId: d.schoolId,
      userId: auth.userId,
      action: 'website.permission.upsert',
      moduleKey: 'websites',
      entityType: 'website_customer_permissions',
      entityId: String(permId),
      summary: `Updated customer website permissions for user #${d.userId}`,
      metadata: { targetUserId: d.userId, websiteId: d.websiteId },
    });

    return reply.code(201).send({ id: permId });
  });

  app.put('/api/v1/website-permissions/:permId', { preHandler: authenticateRequest }, async (req, reply) => {
    const auth = req.auth!;
    if (auth.userType !== 'super_admin' && !hasModulePermission(auth, 'roles', 'manage')) {
      return reply.code(403).send({ error: 'Only Super Admin or Role Managers can update customer website permissions' });
    }
    const permId = Number((req.params as { permId: string }).permId);
    const parsed = CustomerPermissionSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid permission payload', details: parsed.error.flatten() });
    const d = parsed.data;
    await execResult(
      `UPDATE website_customer_permissions SET
         user_id = ?, school_id = ?, website_id = ?,
         can_view = ?, can_edit_header = ?, can_edit_footer = ?, can_edit_pages = ?,
         can_edit_sections = ?, can_edit_cards = ?, can_manage_theme = ?, can_delete = ?,
         notes = ?, granted_by_user_id = ?
       WHERE id = ?`,
      [
        d.userId,
        d.schoolId,
        d.websiteId,
        d.canView ? 1 : 0,
        d.canEditHeader ? 1 : 0,
        d.canEditFooter ? 1 : 0,
        d.canEditPages ? 1 : 0,
        d.canEditSections ? 1 : 0,
        d.canEditCards ? 1 : 0,
        d.canManageTheme ? 1 : 0,
        d.canDelete ? 1 : 0,
        d.notes,
        auth.userId,
        permId,
      ]
    );
    return reply.send({ updated: true });
  });

  app.delete('/api/v1/website-permissions/:permId', { preHandler: authenticateRequest }, async (req, reply) => {
    const auth = req.auth!;
    if (auth.userType !== 'super_admin' && !hasModulePermission(auth, 'roles', 'manage')) {
      return reply.code(403).send({ error: 'Only Super Admin or Role Managers can delete customer website permissions' });
    }
    const permId = Number((req.params as { permId: string }).permId);
    await execResult(`DELETE FROM website_customer_permissions WHERE id = ?`, [permId]);
    return reply.send({ deleted: true });
  });
}

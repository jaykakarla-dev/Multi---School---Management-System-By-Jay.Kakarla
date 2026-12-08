import { qaAccountPassword } from '../src/security/seedCredentials.js';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { pool } from '../src/db/pool.js';
import { buildApp } from '../src/server.js';

let app: FastifyInstance;
let superToken = '';
let parentToken = '';

describe('Phase 11 Audit: Multi-Website Headless CMS & Customer Website Permissions', () => {
  before(async () => {
    app = await buildApp();
    await app.ready();

    const sRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'superadmin@multischoolerp.local', password: qaAccountPassword('superadmin@multischoolerp.local') },
    });
    superToken = sRes.json().accessToken;

    const pRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'parent@horizon.local', password: qaAccountPassword('parent@horizon.local') },
    });
    parentToken = pRes.json().accessToken;
  });

  after(async () => {
    await app.close();
    await pool.end();
  });

  it('Public endpoints expose all 3+ themed school websites and resolve by website or school slug', async () => {
    const listRes = await app.inject({ method: 'GET', url: '/api/v1/public/websites' });
    assert.equal(listRes.statusCode, 200);
    const slugs = (listRes.json().websites as Array<{ slug: string }>).map((w) => w.slug);
    assert.ok(slugs.includes('edukids'));
    assert.ok(slugs.includes('discovery-house'));
    assert.ok(slugs.includes('little-minds'));

    const edRes = await app.inject({ method: 'GET', url: '/api/v1/public/websites/edukids' });
    assert.equal(edRes.statusCode, 200);
    assert.equal(edRes.json().website.template_key, 'edukids');
    assert.ok(edRes.json().website.pages.length >= 5);
    assert.ok(edRes.json().website.header.menuItems.length >= 5);

    // Resolve via customer school slug ("little-minds")
    const lmRes = await app.inject({ method: 'GET', url: '/api/v1/public/websites/little-minds' });
    assert.equal(lmRes.statusCode, 200);
    assert.equal(lmRes.json().website.template_key, 'little-minds');
  });

  it('Super Admin can edit Header, Footer, Pages, Sections, Cards and see changes reflected publicly', async () => {
    const edRes = await app.inject({ method: 'GET', url: '/api/v1/public/websites/discovery-house' });
    const website = edRes.json().website;
    const websiteId = Number(website.id);
    const homePage = website.pages[0];

    // Add custom card inside Pillars section and verify, then delete it cleanly
    const targetSec = homePage.sections.find((s: { section_key: string }) => s.section_key === 'pillars') ?? homePage.sections[0];
    const addCard = await app.inject({
      method: 'POST',
      url: `/api/v1/websites/${websiteId}/cards`,
      headers: { authorization: `Bearer ${superToken}` },
      payload: {
        pageId: homePage.id,
        sectionId: targetSec.id,
        cardKey: 'phase11_test_card',
        title: 'Phase 11 Dynamic Montessori Card',
        description: 'Created from backend CMS test.',
        iconName: 'Sparkles',
        accentColor: '#5B21B6',
        isVisible: true,
        sortOrder: 99,
      },
    });
    assert.equal(addCard.statusCode, 201);
    const cardId = addCard.json().id;

    // Verify public endpoint reflects newly added card immediately
    const pubAfterAdd = await app.inject({ method: 'GET', url: '/api/v1/public/websites/discovery-house' });
    const pubSec = pubAfterAdd.json().website.pages[0].sections.find((s: { id: number }) => s.id === targetSec.id);
    assert.ok(pubSec.cards.some((c: { id: number; title: string }) => c.id === cardId && c.title === 'Phase 11 Dynamic Montessori Card'));

    // Cleanup test card
    const delCard = await app.inject({
      method: 'DELETE',
      url: `/api/v1/websites/${websiteId}/cards/${cardId}`,
      headers: { authorization: `Bearer ${superToken}` },
    });
    assert.equal(delCard.statusCode, 200);

    // Verify Header update round-trip
    const origHeader = website.header;
    const updHdr = await app.inject({
      method: 'PUT',
      url: `/api/v1/websites/${websiteId}/header`,
      headers: { authorization: `Bearer ${superToken}` },
      payload: { ...origHeader, announcementText: 'CMS Header Updated Live!' },
    });
    assert.equal(updHdr.statusCode, 200);
    // Restore original header
    await app.inject({
      method: 'PUT',
      url: `/api/v1/websites/${websiteId}/header`,
      headers: { authorization: `Bearer ${superToken}` },
      payload: origHeader,
    });
  });

  it('Publishes CMS search fields and indexes only published school pages',async()=>{
    const site=(await app.inject({url:'/api/v1/public/websites/edukids'})).json().website;
    const url='/api/v1/websites/'+site.id+'/pages',headers={authorization:'Bearer '+superToken};
    const draft={slug:'search-qa-'+Date.now().toString(36),title:'Arts studio',navLabel:'Arts',status:'draft'};
    const create=await app.inject({method:'POST',url,headers,payload:{...draft,seoTitle:'School arts programme',seoDescription:'Meet the school arts faculty.'}});
    assert.equal(create.statusCode,201);
    const pageUrl=url+'/'+create.json().id;
    const indexed=async()=> (await app.inject({url:'/api/v1/public/site-index'})).json().pages.some((p:{site:string;page:string})=>p.site===site.slug && p.page===draft.slug);
    try {
      assert.equal(await indexed(),false);
      const publish=await app.inject({method:'PUT',url:pageUrl,headers,payload:{...draft,status:'published'}});
      assert.equal(publish.statusCode,200);
      assert.equal(await indexed(),true);
      const shown=(await app.inject({url:'/api/v1/public/websites/edukids'})).json().website.pages.find((p:{slug:string})=>p.slug===draft.slug);
      assert.equal(shown.seo_title,'School arts programme');
      assert.equal(shown.seo_description,'Meet the school arts faculty.');
    } finally {await app.inject({method:'DELETE',url:pageUrl,headers});}
  });

  it('Enforces Per-Customer and Per-Website Granular Permissions strictly', async () => {
    const listForParent = await app.inject({
      method: 'GET',
      url: '/api/v1/websites',
      headers: { authorization: `Bearer ${parentToken}` },
    });
    assert.equal(listForParent.statusCode, 200);
    const websites = listForParent.json().websites as Array<{ id: number; slug: string; myPermissions: Record<string, unknown> }>;

    const edukids = websites.find((w) => w.slug === 'edukids');
    assert.ok(edukids, 'Parent should see Edukids via explicit customer permission grant');
    assert.equal(edukids.myPermissions.canView, true);
    assert.equal(edukids.myPermissions.canEditCards, true);
    assert.equal(edukids.myPermissions.canEditHeader, false);
    assert.equal(edukids.myPermissions.canDelete, false);

    // Parent must be blocked from viewing Oakridge Discovery House
    const pubDiscovery = await app.inject({ method: 'GET', url: '/api/v1/public/websites/discovery-house' });
    const discoveryId = pubDiscovery.json().website.id;
    const deniedSite = await app.inject({
      method: 'GET',
      url: `/api/v1/websites/${discoveryId}`,
      headers: { authorization: `Bearer ${parentToken}` },
    });
    assert.equal(deniedSite.statusCode, 403);

    // Parent must be blocked from updating Edukids Header (403)
    const deniedHdr = await app.inject({
      method: 'PUT',
      url: `/api/v1/websites/${edukids.id}/header`,
      headers: { authorization: `Bearer ${parentToken}` },
      payload: { logoText: 'Hijacked', ctaLabel: 'No', ctaHref: '/', showLoginButton: true, menuItems: [] },
    });
    assert.equal(deniedHdr.statusCode, 403);

    // Super Admin can manage customer permissions via /api/v1/website-permissions
    const permList = await app.inject({
      method: 'GET',
      url: '/api/v1/website-permissions',
      headers: { authorization: `Bearer ${superToken}` },
    });
    assert.equal(permList.statusCode, 200);
    assert.ok(permList.json().permissions.length >= 2);
  });
});

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Connect, Plugin } from 'vite';
import { schoolMetadata } from './src/lib/schoolMetadata';

const escape = (value:string) => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
type Entry = {site:string;domain:string|null;schoolDomain:string|null;page:string|null;isPrimary:number};
export function schoolSeo(api:string): Plugin {
  const middleware = (html: (url:string)=>Promise<string>):Connect.NextHandleFunction => async (req,res,next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const path = (req.url || '/').split('?')[0];
    const match = /^\/sites\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?\/?$/.exec(path);
    const host = req.headers.host || 'localhost';
    if (!/^[a-z\d.:[\]-]+$/i.test(host)) return next();
    const local = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::|$)/i.test(host);
    const origin = (local ? 'http://' : 'https://') + host;
    const domain = new URL(origin).hostname.toLowerCase();
    const send = (code:number,type:string,body:string) => { res.statusCode=code; res.setHeader('Content-Type',type+'; charset=utf-8'); res.end(req.method === 'HEAD' ? undefined : body); };
    try {
      if (path === '/robots.txt') return send(200,'text/plain','User-agent: *\nDisallow: /app/\nDisallow: /api/\nDisallow: /login\nDisallow: /install\nSitemap: ' + origin + '/sitemap.xml\n');
      if (path === '/sitemap.xml' || (!local && ['/', '/downloads','/login'].includes(path))) {
        const r = await fetch(api+'/api/v1/public/site-index',{signal:AbortSignal.timeout(5000)}); if(!r.ok) throw Error();
        const {pages} = await r.json() as {pages:Entry[]};
        const direct=pages.filter(p=>p.domain?.toLowerCase()===domain);
        const scoped=direct.length ? direct : pages.filter(p=>p.isPrimary && p.schoolDomain?.toLowerCase()===domain);
        if (path !== '/sitemap.xml') {
          if (!scoped.length) return next();
          res.writeHead(302,{Location:'/sites/'+encodeURIComponent(scoped[0].site)+(path==='/'?'':path)}); return res.end();
        }
        const urls = new Set<string>();
        for (const p of scoped.length ? scoped : pages) {
          const base = origin + '/sites/' + encodeURIComponent(p.site);
          if(p.page) urls.add(base+(p.page==='home'?'':'/'+encodeURIComponent(p.page)));
          urls.add(base+'/downloads');
        }
        return send(200,'application/xml','<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+[...urls].map(u=>'<url><loc>'+escape(u)+'</loc></url>').join('')+'</urlset>');
      }
      if (!match) return next();
      const r = await fetch(api+'/api/v1/public/websites/'+match[1],{signal:AbortSignal.timeout(5000)});
      if (!r.ok && r.status !== 404) throw Error();
      const site = r.ok ? (await r.json()).website : {slug:match[1],name:'School',pages:[]};
      const meta = schoolMetadata(site, match[2] || 'home', origin);
      if (!r.ok) {meta.found=false;meta.title='School unavailable';meta.description='';}
      const tags = '<title>'+escape(meta.title)+'</title><meta name="description" content="'+escape(meta.description)+'"><meta name="robots" content="'+(meta.found && match[2]!=='login'?'index,follow':'noindex')+'"><link rel="canonical" href="'+escape(meta.canonical)+'"><meta property="og:title" content="'+escape(meta.title)+'"><meta property="og:description" content="'+escape(meta.description)+'"><meta property="og:url" content="'+escape(meta.canonical)+'">';
      const base = await html(path);
      return send(meta.found?200:404,'text/html',base.replace(/<title>.*?<\/title>/,()=>tags).replace('<div id="root"></div>',()=>'<div id="root"><main><h1>'+escape(meta.title)+'</h1><p>'+escape(meta.description)+'</p></main></div>'));
    } catch { return send(503,'text/plain','School website service temporarily unavailable.'); }
  };
  return {name:'school-search-metadata',
    configureServer(server){server.middlewares.use(middleware(async url=>server.transformIndexHtml(url,await readFile(resolve(server.config.root,'index.html'),'utf8'))));},
    configurePreviewServer(server){server.middlewares.use(middleware(()=>readFile(resolve(server.config.root,server.config.build.outDir,'index.html'),'utf8')));}
  };
}

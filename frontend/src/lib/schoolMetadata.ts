interface SearchFields { seo_title?: string | null; seo_description?: string | null }
interface School extends SearchFields { slug:string; name:string; school_name?: string | null; tagline?:string | null; pages:Array<SearchFields & {slug:string; title:string; hero_subtitle?:string | null}> }
export function schoolMetadata(site:School, section:string, origin:string) {
  const page = site.pages.find(p=>p.slug === section);
  const downloads = section === 'downloads', home = section === 'home', login=section === 'login', found = !!page || downloads || login;
  const name = site.school_name || site.name;
  const title = !found ? 'Page unavailable' : login ? 'Sign in · '+name : downloads ? 'App downloads · ' + name : home ? site.seo_title || page?.seo_title || name : page?.seo_title || page?.title + ' · ' + name;
  const description = !found ? '' : login ? 'Sign in to '+name+'.' : downloads ? 'Download the Android apps and Windows attendance agent for ' + name + '.' : (home ? site.seo_description : page?.seo_description) || page?.hero_subtitle || site.seo_description || site.tagline || name;
  const canonical = origin + '/sites/' + encodeURIComponent(site.slug) + (home ? '' : '/' + encodeURIComponent(section));
  return {title,description,canonical,found};
}

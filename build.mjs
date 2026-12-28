// No third-party packages required. Run from the project root with Node.js 20+.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
const env = process.env;
const production = env.VERCEL_ENV === "production";
const domain = env.SITE_URL?.trim() || env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
if (production && !domain) throw Error("Set SITE_URL to the full public HTTPS address in Vercel, then redeploy.");
const target = domain ? new URL(/^https?:\/\//i.test(domain) ? domain : "https://"+domain) : null;
if(target && (target.protocol !== "https:" || target.username || target.password || target.pathname !== "/" || target.hash || target.search)){
  throw Error("SITE_URL must be a single HTTPS origin without a path, credentials, query or fragment.");
}
const home = target?.href;
const html = readFileSync('index.html','utf8');
const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1];
const title = html.match(/<title>([^<]*)<\/title>/)?.[1];
const social = html.match(/class="instagram" href="([^"]+)"/)?.[1];
if (!title || !description || !html.includes('<!-- build:head -->')) throw Error('Check the title, meta description and build:head marker in index.html.');
const tags = [
  '<meta property="og:type" content="profile">',
  '<meta property="og:title" content="'+title.replaceAll('"','&quot;')+'">',
  '<meta property="og:description" content="'+description+'">',
  '<meta name="twitter:card" content="summary_large_image">'
];
if (home) {
  const poster = new URL('share.png',home).href;
  const profile = {
    '@context':'https://schema.org','@type':'ProfilePage',url:home,
    mainEntity:{'@type':'Person',name:'Susmita Saha',url:home,
      description:description.replaceAll('&amp;','&'),
      ...(social?{sameAs:[social]}:{}),
      affiliation:{'@type':'CollegeOrUniversity',name:'Barasat Govt. Medical College'}}
  };
  tags.push('<link rel="canonical" href="'+home+'">',
    '<meta property="og:url" content="'+home+'">',
    '<meta property="og:image" content="'+poster+'">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta property="og:image:alt" content="Susmita Saha, MBBS student and private tutor">',
    '<script type="application/ld+json">'+JSON.stringify(profile).replaceAll('<','\\u003c')+'</script>');
}
const token = env.GOOGLE_SITE_VERIFICATION?.trim();
if (production && token) {
  if (!/^[A-Za-z0-9_-]+$/.test(token)) throw Error('Use just the Google verification token, without the HTML tag.');
  tags.push('<meta name="google-site-verification" content="'+token+'">');
}
const robots = production ? 'index,follow' : 'noindex,nofollow';
const result = html.replace('<!-- build:head -->',()=>tags.join('\n')).replace('content="noindex,nofollow"','content="'+robots+'"');
if(!result.includes('<meta name="robots" content="'+robots+'">')) throw Error('Missing robots meta tag.');
mkdirSync('dist',{recursive:true});
for (const file of ['fonts','favicon.png','style.css','lenis.min.js','portrait-data.js','script.js','share.png']) cpSync(file,'dist/'+file,{recursive:true});
writeFileSync('dist/index.html',result);
writeFileSync('dist/robots.txt','User-agent: *\nAllow: /\n'+(production?'Sitemap: '+home+'sitemap.xml\n':''));
writeFileSync('dist/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+(production?'<url><loc>'+home+'</loc></url>':'')+'</urlset>\n');
console.log('Built dist/ with '+robots+' and '+(home || 'no production URL'));

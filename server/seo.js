import fs from 'node:fs';
import path from 'node:path';

const escape = value => String(value || '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
export function installSeo(app, { root, getContent }) {
  const origin = req => {
    const configured = process.env.SITE_URL || getContent().settings.siteUrl;
    return new URL(configured || `${req.protocol}://${req.get('host')}`).origin;
  };
  const routes = () => {
    const content = getContent();
    return ['/', '/work', '/about', '/services', '/brands', '/contact', ...content.projects.filter(p => !p.isDraft).map(p => `/work/${p.slug}`), ...content.brands.map(b => `/brands/${b.slug}`)];
  };
  app.get('/robots.txt', (req, res) => res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${origin(req)}/sitemap.xml\n`));
  app.get('/sitemap.xml', (req, res) => res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${routes().map(route => `<url><loc>${escape(origin(req) + route)}</loc></url>`).join('')}</urlset>`));
  const dist = path.join(root, 'dist');
  app.use((req, res, next) => {
    if (!req.path.startsWith('/assets/')) return next();
    res.vary('Accept-Encoding');
    res.set('Cache-Control', 'public, max-age=31536000, immutable'); next();
  });
  // Dynamic HTML metadata is visible to search engines and social crawlers without JavaScript.
  app.get(['/', '/work', '/works', '/about', '/services', '/brands', '/brands/:slug', '/shop', '/contact', '/admin', '/work/:slug'], (req, res, next) => {
    const index = path.join(dist, 'index.html');
    if (!fs.existsSync(index)) return next();
    const content = getContent();
    const route = req.path === '/works' ? '/work' : req.path;
    const project = content.projects.find(p => `/work/${p.slug}` === route && !p.isDraft);
    const brand = content.brands.find(b => `/brands/${b.slug}` === route);
    const missing = (route.startsWith('/work/') && !project) || (route.startsWith('/brands/') && !brand);
    const description = project?.projectOverview?.brief || brand?.description || (route === '/services' ? `${content.services.length} apparel design services by Tayyabs.Designs.` : content.settings.metaDescription);
    const canonical = origin(req) + route;
    const image = origin(req) + '/social-preview.png';
    let html = fs.readFileSync(index, 'utf8').replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${escape(description)}" />`);
    const schema = JSON.stringify({ '@context': 'https://schema.org', '@type': 'Person', name: 'Tayyabs.Designs', jobTitle: 'Apparel designer', url: origin(req), image, sameAs: [content.settings.instagramUrl, content.settings.tiktokUrl, content.settings.pinterestUrl].filter(Boolean) }).replace(/</g, '\\u003c');
    html = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, `<script type="application/ld+json">${schema}</script>`);
    html = html.replace('</head>', `<link rel="canonical" href="${escape(canonical)}" /><meta property="og:type" content="website" /><meta property="og:site_name" content="TAYYABS DESIGNS" /><meta property="og:title" content="TAYYABS DESIGNS" /><meta property="og:description" content="${escape(description)}" /><meta property="og:url" content="${escape(canonical)}" /><meta property="og:image" content="${escape(image)}" /><meta property="og:image:alt" content="Tayyab Ali — apparel designer" /><meta name="twitter:card" content="summary_large_image" /><meta name="twitter:image" content="${escape(image)}" /><meta name="twitter:title" content="TAYYABS DESIGNS" /><meta name="twitter:description" content="${escape(description)}" /><meta name="robots" content="${route === '/admin' || missing ? 'noindex,nofollow' : 'index,follow'}" /></head>`);
    res.status(missing ? 404 : 200).type('html').send(html);
  });
  return dist;
}

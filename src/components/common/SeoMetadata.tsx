import { useEffect } from 'react';
import type { SiteSettings } from '../../types';

export function SeoMetadata({ path, description, settings, noIndex }: { path: string; description: string; settings: SiteSettings; noIndex: boolean }) {
  useEffect(() => {
    let origin = location.origin;
    try { if (settings.siteUrl) origin = new URL(settings.siteUrl).origin; } catch { /* Use the current origin during local development. */ }
    const canonical = origin + (path === '/works' ? '/work' : path);
    const meta = (key: string, content: string, property = false) => {
      const attribute = property ? 'property' : 'name';
      let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
      if (!element) { element = document.createElement('meta'); element.setAttribute(attribute, key); document.head.appendChild(element); }
      element.content = content;
    };
    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.appendChild(link); }
    link.href = canonical;
    meta('og:url', canonical, true); meta('og:title', 'TAYYABS DESIGNS', true); meta('og:description', description, true);
    meta('og:image', origin + '/social-preview.png', true); meta('og:image:alt', 'Tayyab Ali — apparel designer', true);
    meta('twitter:title', 'TAYYABS DESIGNS'); meta('twitter:description', description); meta('twitter:image', origin + '/social-preview.png');
    meta('robots', noIndex ? 'noindex,nofollow' : 'index,follow');
    const schema = document.querySelector<HTMLScriptElement>('script[type="application/ld+json"]');
    if (schema) schema.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'Person', name: 'Tayyabs.Designs', jobTitle: 'Apparel designer', url: origin, image: origin + '/social-preview.png', sameAs: [settings.instagramUrl, settings.tiktokUrl, settings.pinterestUrl].filter(Boolean) });
  }, [path, description, settings, noIndex]);
  return null;
}

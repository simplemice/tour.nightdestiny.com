#!/usr/bin/env node
// Static site generator: /content/*.json -> static HTML in the project folder (like estate.nightdestiny.com),
// English at /, Russian at /ru/. One dependency (sharp) for image resizing.
//   node scripts/build.mjs            build the live site into this folder (published content only)
//   node scripts/build.mjs --check    validate content, write nothing
//   node scripts/build.mjs --drafts   preview including drafts and demo entries into dist-preview/ (noindex)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import EN from './strings.en.mjs';
import RU from './strings.ru.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHECK = process.argv.includes('--check');
const DRAFTS = process.argv.includes('--drafts');
// local review: the site in this folder also shows entries awaiting verification (noindex, not in the sitemap). Never deploy this build.
const REVIEW = process.argv.includes('--review');
const OUT = DRAFTS ? path.join(ROOT, 'dist-preview') : ROOT;
// Everything the build creates. Only these are deleted before a build; sources are never touched.
const GENERATED = ['index.html', '404.html', 'sitemap.xml', 'robots.txt', 'llms.txt', 'CNAME', '.nojekyll', '_config.yml', 'yachts', 'tours', 'excursions', 'destinations', 'about', 'contact', 'ru', 'assets/img'];
const CACHE = path.join(ROOT, '.cache/img');

// A third language = one more entry, its strings file and "xx" objects in the content files.
const LANGS = [
  { code: 'en', prefix: '', ogLocale: 'en_US', flag: 'gb', label: 'EN', t: EN },
  { code: 'ru', prefix: '/ru', ogLocale: 'ru_RU', flag: 'ru', label: 'RU', t: RU },
];
let LANG = LANGS[0], t = LANG.t;
const lp = (p) => LANG.prefix + p;

/* ---------- helpers ---------- */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const list = (v) => (Array.isArray(v) ? v.filter(Boolean) : []);
const paras = (s) => String(s ?? '').split(/\n+/).map((p) => p.trim()).filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join('');
const num = (v) => (v === undefined || v === null || v === '' ? null : Number(v));
const clip = (s, n = 158) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); if (s.length <= n) return s; const c = s.slice(0, n - 1); return c.slice(0, c.lastIndexOf(' ')).replace(/[,;:.\s-]+$/, '') + '…'; };
const hash = (rel) => crypto.createHash('md5').update(fs.readFileSync(path.join(ROOT, rel))).digest('hex').slice(0, 8);
const jsonLd = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const thb = (n) => '฿' + Number(n).toLocaleString('en-US');

const ICONS = {
  phone: '<path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.24 11 11 0 0 0 3.5.56 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.2.2 2.4.57 3.5a1 1 0 0 1-.25 1z"/>',
  mail: '<path d="M2 5h20v14H2zm10 8L4 7.5V17h16V7.5z"/>',
  wa: '<path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.200 8.2 0 0 1-4.2-1.15l-.3-.18-3 .78.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.500-6.100c-.25-.12-1.46-.72-1.68-.8s-.39-.12-.56.12-.64.8-.78.97-.29.19-.54.06a6.700 6.700 0 0 1-3.35-2.93c-.25-.43.25-.4.72-1.33a.450.450 0 0 0-.02-.43c-.06-.12-.56-1.34-.76-1.83s-.4-.42-.56-.43h-.48a.920.920 0 0 0-.66.31 2.800 2.800 0 0 0-.87 2.070 4.840 4.840 0 0 0 1.020 2.580 11.100 11.100 0 0 0 4.260 3.760c1.580.68 2.2.74 3 .62.48-.070 1.46-.6 1.67-1.180s.21-1.070.14-1.180-.22-.19-.47-.31z"/>',
  users: '<path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm7.500 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM9 13c-3.300 0-7 1.700-7 4v3h14v-3c0-2.300-3.700-4-7-4zm7.500 0c-.5 0-1 .04-1.500.12 1.800 1.000 3 2.250 3 3.880v3h4v-3c0-2.300-3.200-4-5.500-4z"/>',
  pin: '<path d="M12 2a7 7 0 0 0-7 7c0 5.200 7 13 7 13s7-7.800 7-13a7 7 0 0 0-7-7zm0 9.500a2.500 2.500 0 1 1 0-5 2.500 2.500 0 0 1 0 5z"/>',
  clock: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm4.200 14.200L11 13V7h2v4.900l4.200 2.500z"/>',
  cabin: '<path d="M2 18v-7a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v7h-2v-2H4v2zm3-9V5h14v4h-2V8h-4v1h-2V8H7v1z"/>',
  check: '<path d="M9 16.200 4.800 12l-1.400 1.400L9 19 21 7l-1.400-1.400z"/>',
  instagram: '<path d="M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5zm0 2a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3zm5 3.500a4.500 4.500 0 1 1 0 9 4.500 4.500 0 0 1 0-9zm0 2a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM17.500 5.500a1.200 1.200 0 1 1 0 2.400 1.200 1.200 0 0 1 0-2.400z"/>',
  youtube: '<path d="M23 7.500s-.2-1.600-.9-2.300c-.9-.9-1.900-.9-2.300-1C16.600 4 12 4 12 4s-4.600 0-7.800.2c-.4.100-1.400.100-2.300 1-.7.7-.9 2.300-.9 2.300S.8 9.400.8 11.300v1.800c0 1.800.2 3.700.2 3.700s.2 1.600.9 2.300c.9.900 2 .9 2.600 1 1.900.2 7.500.2 7.500.2s4.600 0 7.800-.2c.4-.1 1.400-.1 2.300-1 .7-.7.9-2.300.9-2.300s.2-1.900.2-3.700v-1.800c0-1.900-.2-3.800-.2-3.800zM9.700 15.200V8.800l6.200 3.200z"/>',
  x: '<path d="M18.244 2.250h3.308l-7.227 8.260 8.502 11.240H16.170l-5.214-6.817L4.990 21.750H1.680l7.730-8.835L1.254 2.250H8.080l4.713 6.231zm-1.161 17.520h1.833L7.084 4.126H5.117z"/>',
};
const icon = (n) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[n]}</svg>`;

/* ---------- load + validate ---------- */
const errors = [], warnings = [];
const err = (f, m) => errors.push(`${f}: ${m}`);
const load = (rel) => { try { return readJson(rel); } catch (e) { err(rel, `cannot read JSON (${e.message})`); return {}; } };

const site = load('content/settings/site.json');
const home = load('content/pages/home.json');
const PAGES = Object.fromEntries(['yachts', 'tours', 'about', 'contact'].map((k) => [k, load(`content/pages/${k}.json`)]));
for (const k of ['siteName', 'siteUrl', 'whatsappNumber', 'email', 'defaultTitle', 'defaultDescription']) if (!site[k]) err('content/settings/site.json', `missing "${k}"`);
if (!/^\d{8,15}$/.test(site.whatsappNumber || '')) err('content/settings/site.json', 'whatsappNumber must be digits only, with country code');
const SITE = String(site.siteUrl || '').replace(/\/$/, '');

const KINDS = {
  yachts: { kind: 'yacht', label: t.nav.yachts },
  tours: { kind: 'tour', label: t.nav.tours },
  destinations: { kind: 'destination', label: t.nav.destinations },
};
const PRICING = ['on-request', ...Object.keys(t.pricing)];
const imgExists = (src) => src.startsWith('/assets/images/') && fs.existsSync(path.join(ROOT, src));
const checkImg = (f, src) => { if (src && !imgExists(src)) err(f, `image not found (must be under /assets/images/): ${src}`); };

const C = {};
const TRIP_TYPES = ['private', 'shared', 'private-or-shared'];
const DURATIONS = ['half-day', 'full-day', 'evening', 'multi-day'];
const uids = new Set(), unverified = [];
for (const [dir, k] of Object.entries(KINDS)) {
  const abs = path.join(ROOT, 'content', dir);
  const seen = new Set();
  C[dir] = (fs.existsSync(abs) ? fs.readdirSync(abs) : []).filter((f) => f.endsWith('.json')).sort().map((file) => {
    const rel = `content/${dir}/${file}`;
    const d = load(rel);
    d.slug = String(d.slug || file.replace(/\.json$/, '')).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    Object.assign(d, { _file: rel, _dir: dir, _kind: k.kind, url: `/${dir}/${d.slug}/`, gallery: list(d.gallery).filter((g) => g.src) });
    if (seen.has(d.slug)) err(rel, `duplicate slug "${d.slug}"`);
    seen.add(d.slug);
    d._live = d.status === 'published' && !d.demo;
    if (!['published', 'pending_verification', 'draft'].includes(d.status)) err(rel, 'status must be "published", "pending_verification" or "draft"');
    for (const [f, allowed] of [['tripType', TRIP_TYPES], ['priceStatus', ['indicative', 'average', 'verified']], ['itineraryType', ['illustrative', 'confirmed']]]) if (d[f] && !allowed.includes(d[f])) err(rel, `${f} must be one of ${allowed.join(', ')}`);
    d.durationTypes = list(d.durationTypes);
    d.durationTypes.forEach((v) => { if (!DURATIONS.includes(v)) err(rel, `durationTypes must be from ${DURATIONS.join(', ')}`); });
    if (d.uid) { if (uids.has(d.uid)) err(rel, `duplicate ID "${d.uid}"`); uids.add(d.uid); }
    if (d._live && dir !== 'destinations' && !d.supplierVerified) unverified.push(d.slug);
    if (d.demo && d.status === 'published') err(rel, 'demonstration entries cannot be published: untick "demo" only after replacing all content with real data');
    checkImg(rel, d.mainImage);
    d.gallery.forEach((g) => checkImg(rel, g.src));
    const price = num(d.price);
    if (price !== null && !(price > 0)) err(rel, 'price must be empty or a number above 0');
    if (d.pricingType && !PRICING.includes(d.pricingType)) err(rel, `pricingType must be one of ${PRICING.join(', ')}`);
    if (price !== null && (!d.pricingType || d.pricingType === 'on-request')) err(rel, 'a price needs a pricing type (per person, per yacht, ...)');
    if (d.currency && d.currency !== 'THB') err(rel, 'currency must be THB (USD is converted automatically)');
    if (d.status !== 'draft') for (const req of dir === 'destinations' ? ['name'] : ['name', 'mainImage', 'shortDescription', 'description']) if (!d[req]) err(rel, `entry is missing "${req}"`);
    if (d._live && d.mainImage && !d.mainImageAlt) warnings.push(`${rel}: no alt text for the main image (the name is used)`);
    return d;
  }).filter((d) => d._live || DRAFTS || (REVIEW && d.status === 'pending_verification' && !d.demo)).sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || String(a.name).localeCompare(String(b.name)));
}
// references between entries (CMS reference fields store slugs)
const allSlugs = Object.fromEntries(Object.keys(KINDS).map((d) => [d, new Set(fs.readdirSync(path.join(ROOT, 'content', d)).filter((f) => f.endsWith('.json')).map((f) => load(`content/${d}/${f}`).slug || f.replace(/\.json$/, '')))]));
const ref = (v) => String(v).replace(/^.*\//, '').replace(/\.json$/, '');
for (const [dir, items] of Object.entries(C)) for (const d of items) {
  for (const [field, target] of [['destinations', 'destinations'], ['relatedYachts', 'yachts'], ['relatedTours', 'tours']]) {
    if (!(field in d)) continue;
    d[field] = list(d[field]).map(ref);
    d[field].forEach((s) => { if (!allSlugs[target].has(s)) err(d._file, `${field}: unknown entry "${s}"`); });
  }
}
if (errors.length) { console.error('CONTENT VALIDATION FAILED:\n  ' + errors.join('\n  ')); process.exit(1); }
if (unverified.length) warnings.push(`published without a verified supplier (enquiry only): ${unverified.join(', ')}`);
warnings.forEach((w) => console.warn('WARNING ' + w));
console.log('Content OK: ' + Object.entries(C).map(([k, v]) => `${v.length} ${k}`).join(', ') + (DRAFTS ? ' (drafts included)' : ' (published)'));
if (CHECK) process.exit(0);

/* ---------- languages ---------- */
const filled = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== '' && v !== null && v !== undefined && !(Array.isArray(v) && !v.length)));
const localize = (d) => (LANG.code === 'en' ? d : { ...d, ...filled(d[LANG.code]) });
const BASE = { site: { ...site }, home: { ...home }, pages: { ...PAGES }, c: { ...C } };
function setLang(l) {
  LANG = l; t = l.t;
  Object.assign(site, BASE.site, localize(BASE.site));
  for (const k of Object.keys(home)) delete home[k];
  Object.assign(home, localize(BASE.home));
  for (const k of Object.keys(PAGES)) PAGES[k] = localize(BASE.pages[k]);
  for (const k of Object.keys(C)) C[k] = BASE.c[k].map((d) => {
    const x = localize(d);
    return l.code === 'en' ? x : { ...x, gallery: d.gallery.map((g) => ({ ...g, alt: x.name })) };
  });
}
for (const d of Object.values(C).flat()) if (d.status !== 'draft' && !d.demo && !d.ru?.name) console.warn(`WARNING ${d._file}: no Russian translation, the Russian page shows English text`);

/* ---------- images ---------- */
const WIDTHS = [480, 800, 1280, 1920];
const IMG = new Map(); // source path -> { base, widths, w, h, og }
async function prepareImages(sources) {
  fs.mkdirSync(CACHE, { recursive: true });
  fs.mkdirSync(path.join(OUT, 'assets/img'), { recursive: true });
  for (const src of [...sources].filter(Boolean).sort()) {
    const file = path.join(ROOT, src);
    const key = `${path.basename(src).replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${hash(src.slice(1))}`;
    const meta = await sharp(file).rotate().toBuffer({ resolveWithObject: true });
    const { width, height } = meta.info;
    const widths = [...new Set(WIDTHS.map((w) => Math.min(w, width)))];
    const make = async (name, pipeline) => {
      const c = path.join(CACHE, name);
      if (!fs.existsSync(c)) await pipeline().toFile(c);
      fs.copyFileSync(c, path.join(OUT, 'assets/img', name));
    };
    for (const w of widths) await make(`${key}-${w}.webp`, () => sharp(file).rotate().resize({ width: w }).webp({ quality: 74 }));
    await make(`${key}-og.jpg`, () => sharp(file).rotate().resize(1200, 630, { fit: 'cover' }).jpeg({ quality: 80 }));
    IMG.set(src, { base: `/assets/img/${key}`, widths, w: width, h: height });
  }
}
function img(src, alt, { sizes = '(min-width: 992px) 33vw, 100vw', priority = false } = {}) {
  const i = IMG.get(src);
  if (!i) return `<span class="ec-ph">${t.photosOnRequest}</span>`;
  const max = i.widths[i.widths.length - 1];
  return `<img src="${i.base}-${i.widths[Math.min(1, i.widths.length - 1)]}.webp" srcset="${i.widths.map((w) => `${i.base}-${w}.webp ${w}w`).join(', ')}" sizes="${sizes}" width="${max}" height="${Math.round((i.h * max) / i.w)}" alt="${esc(alt)}"${priority ? ' fetchpriority="high"' : ' loading="lazy" decoding="async"'}>`;
}
const ogUrl = (src) => { const i = IMG.get(src) || IMG.get(site.shareImage); return i ? `${SITE}${i.base}-og.jpg` : ''; };
/* ---------- contact ---------- */
const WA = site.whatsappNumber;
const waLink = (msg) => `https://wa.me/${WA}?text=${encodeURIComponent(msg)}`;
const waBtn = (msg, label = t.ask.general, cls = 'wa-btn') => `<a class="${cls}" href="${esc(waLink(msg))}" target="_blank" rel="noopener noreferrer">${icon('wa')} ${esc(label)}</a>`;
const tel = () => `<a href="tel:+${WA}">${esc(site.phoneDisplay)}</a>`;
const mail = () => `<a href="mailto:${esc(site.email)}">${esc(site.email)}</a>`;
const socials = () => Object.entries(site.social || {}).filter(([k, u]) => ICONS[k] && /^https:\/\//.test(u)).map(([k, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer" aria-label="${k === 'x' ? 'X' : k[0].toUpperCase() + k.slice(1)}">${icon(k)}</a>`).join('');

/* ---------- layout ---------- */
const NAV = [['/', 'home'], ['/yachts/', 'yachts'], ['/tours/', 'tours'], ['/about/', 'about'], ['/contact/', 'contact']];
const navHtml = (active) => `<ul>${NAV.map(([h, k]) => `<li><a href="${lp(h)}"${k === active ? ' aria-current="page"' : ''}>${esc(t.nav[k])}</a></li>`).join('')}</ul>`;
const LOGO = site.logo || '/assets/icons/logo.png';
// GEO: who, where and what, in machine-readable form
const AREAS = () => ['Phuket', ...C.destinations.filter((d) => d.slug !== 'phuket').map((d) => d.name)].map((name) => ({ '@type': 'Place', name }));
const ORG = () => ({ '@type': 'Organization', '@id': SITE + '/#org', name: site.siteName, alternateName: site.shortName, url: SITE + '/', logo: SITE + LOGO, email: site.email, telephone: '+' + WA, address: { '@type': 'PostalAddress', addressLocality: 'Patong', addressRegion: 'Phuket', addressCountry: 'TH' }, areaServed: AREAS(), description: site.defaultDescription, knowsLanguage: ['en', 'ru'], contactPoint: { '@type': 'ContactPoint', contactType: 'reservations', telephone: '+' + WA, email: site.email, availableLanguage: ['English', 'Russian'], areaServed: 'TH' }, parentOrganization: { '@type': 'Organization', name: 'Nightdestiny', url: 'https://nightdestiny.com/' }, sameAs: Object.values(site.social || {}).filter(Boolean) });

const pages = []; // { pathname, html, index }
function page({ pathname, title, description, active = '', body, image = '', crumbs = [], entities = [], noindex = false, gallery = false }) {
  const isError = pathname === '/404.html';
  const canonical = SITE + lp(pathname);
  const alternates = isError || noindex || DRAFTS ? '' : LANGS.map((l) => `<link rel="alternate" hreflang="${l.code}" href="${esc(SITE + l.prefix + pathname)}">\n`).join('') + `<link rel="alternate" hreflang="x-default" href="${esc(SITE + pathname)}">\n`;
  const langSwitch = (cls) => `<nav class="lang-switch ${cls}" aria-label="${esc(t.langNav)}" translate="no">${LANGS.map((l) => `<a href="${l.prefix}${isError ? '/' : pathname}" hreflang="${l.code}" lang="${l.code}" title="${esc(l.t.langName)}"${l === LANG ? ' class="is-active" aria-current="true"' : ''}><img src="/assets/icons/flags/${l.flag}.svg" width="18" height="12" alt="${l.label}"><span>${l.label}</span></a>`).join('')}</nav>`;
  const ni = noindex || isError || DRAFTS;
  const graph = isError ? [] : [ORG(), { '@type': 'WebSite', '@id': SITE + '/#website', url: SITE + '/', name: site.siteName, inLanguage: LANGS.map((l) => l.code), publisher: { '@id': SITE + '/#org' } }, ...entities];
  if (crumbs.length > 1) graph.push({ '@type': 'BreadcrumbList', '@id': canonical + '#breadcrumb', itemListElement: crumbs.map(([h, l], i) => ({ '@type': 'ListItem', position: i + 1, name: l, item: h ? SITE + lp(h) : canonical })) });
  const og = ogUrl(image || site.shareImage);
  const desc = clip(description || site.defaultDescription);
  const ga = /^G-[A-Z0-9]+$/.test(site.gaMeasurementId || '') ? `\n<script async src="https://www.googletagmanager.com/gtag/js?id=${site.gaMeasurementId}"></script>\n<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());if(location.hostname==='${new URL(SITE).hostname}'){gtag('config','${site.gaMeasurementId}')}</script>` : '';
  // Google Tag Manager, standard container snippet; runs on the real domain only, so local tests are not counted
  const gtmOn = /^GTM-[A-Z0-9]+$/.test(site.gtmId || '');
  const gtm = gtmOn ? `\n<script>if(location.hostname==='${new URL(SITE).hostname}'){(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s);j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i;f.parentNode.insertBefore(j,f)})(window,document,'script','dataLayer','${site.gtmId}')}</script>` : '';
  const html = `<!DOCTYPE html>
<html lang="${LANG.code}">
<head>
<meta charset="UTF-8">${gtm}
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${isError ? '' : `<link rel="canonical" href="${esc(canonical)}">\n`}<meta name="robots" content="${ni ? 'noindex,follow' : 'index,follow,max-image-preview:large,max-snippet:-1'}">
${alternates}
<meta name="geo.region" content="TH-83">
<meta name="geo.placename" content="Phuket">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(site.siteName)}">
<meta property="og:locale" content="${LANG.ogLocale}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(og)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/assets/icons/favicon.ico">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css?family=Lora:400,700%7CCabin:400,500,600,700&amp;display=swap" media="print" onload="this.media='all'">
<link rel="stylesheet" href="/assets/css/site.css?v=${hash('assets/css/site.css')}">${ga}
${graph.length ? jsonLd({ '@context': 'https://schema.org', '@graph': graph }) : ''}
</head>
<body>${gtmOn ? `\n<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=${site.gtmId}" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>` : ''}
<a class="skip" href="#main">${t.skip}</a>
${DRAFTS ? '<p class="demo-bar">PREVIEW with drafts and demonstration content. Not the live site.</p>' : ''}
<header class="header">
<div class="top-nav"><div class="container">
<ul class="tn-left"><li>${icon('phone')}${tel()}</li><li>${icon('mail')}${mail()}</li></ul>
<div class="tn-right"><span class="top-social">${socials()}</span>${langSwitch('ls-top')}<a class="bk-btn" href="${esc(waLink(t.wa.general))}" target="_blank" rel="noopener noreferrer">${esc(t.whatsappUs)}</a></div>
</div></div>
<div class="menu-item"><div class="container">
<a class="site-wordmark" href="${lp('/')}">${esc(site.shortName)}<small>${esc(site.tagline)}</small></a>
${langSwitch('ls-mobile')}<button type="button" class="nav-toggle" aria-expanded="false" aria-controls="site-nav" aria-label="${t.menu}"><span></span><span></span><span></span></button>
<nav id="site-nav" class="mainmenu" aria-label="${t.mainNav}">${navHtml(active)}<div class="nav-contact"><p>${icon('phone')}${tel()}</p><p>${icon('mail')}${mail()}</p></div></nav>
</div></div>
</header>
<main id="main">${body}</main>
<footer class="footer"><div class="container">
<div class="footer-grid">
<div><a class="site-wordmark" href="${lp('/')}">${esc(site.shortName)}<small>${esc(site.tagline)}</small></a><p>${esc(site.footerText)}</p><div class="fa-social">${socials()}</div></div>
<div><p class="ft-title">${t.contactUs}</p><ul><li>${tel()}</li><li>${mail()}</li><li>${site.mapUrl ? `<a href="${esc(site.mapUrl)}" target="_blank" rel="noopener">${esc(site.address)}</a>` : esc(site.address)}</li><li>${esc(site.openingHours)}</li></ul></div>
<div><p class="ft-title">${t.exploreTitle}</p><ul>${NAV.slice(1).map(([h, k]) => `<li><a href="${lp(h)}">${esc(t.nav[k])}</a></li>`).join('')}<li><a href="https://estate.nightdestiny.com/" target="_blank" rel="noopener">${t.property}</a></li></ul></div>
</div>
<div class="copyright"><p>Copyright © ${new Date().getFullYear()} ${t.rights} · <a href="https://nightdestiny.com/" target="_blank" rel="noopener">Nightdestiny</a></p></div>
</div></footer>
<a class="wa-float" href="${esc(waLink(t.wa.general))}" target="_blank" rel="noopener noreferrer" aria-label="${t.chat}">${icon('wa')}</a>
<script type="application/json" id="i18n">${JSON.stringify(t.js).replace(/</g, '\\u003c')}</script>
<script src="/assets/js/main.js?v=${hash('assets/js/main.js')}" defer></script>
</body>
</html>
`;
  pages.push({ pathname: isError ? pathname : lp(pathname), base: pathname, image: og, html, index: !ni });
}

const pageHead = (h1, sub, crumbs) => `<div class="breadcrumb-section"><div class="container"><h1>${esc(h1)}</h1>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}<nav class="crumbs" aria-label="${t.breadcrumb}">${crumbs.map(([h, l]) => (h ? `<a href="${lp(h)}">${esc(l)}</a>` : `<span aria-current="page">${esc(l)}</span>`)).join('<i>›</i>')}</nav></div></div>`;
const sectionTitle = (kicker, h2) => `<div class="section-title"><span>${esc(kicker)}</span><h2>${esc(h2)}</h2></div>`;

/* ---------- pricing ---------- */
// THB is the price; js adds the indicative USD line (assets/js/main.js).
function priceHtml(d) {
  const p = num(d.price);
  if (p === null) return `<p class="ec-price"><small>${t.priceOnRequest}</small></p>`;
  const [unit, explain] = t.pricing[d.pricingType];
  const indicative = d.priceStatus !== 'verified';
  const average = d.priceStatus === 'average';
  return `<p class="ec-price"><small class="from">${average ? t.average : indicative ? t.indicativeFrom : t.from}</small> ${thb(p)} <small>${esc(unit)}</small><small class="usd" data-thb="${p}" data-suffix=" ${esc(unit)}"></small><small class="price-kind">${esc(d.priceNote || explain)}${indicative ? ` ${esc(average ? t.averageNote : t.subjectTo)}` : ''}</small></p>`;
}

/* ---------- cards ---------- */
const chip = (ic, text) => (text ? `<li>${icon(ic)} ${esc(text)}</li>` : '');
const destName = (s) => C.destinations.find((d) => d.slug === s)?.name;
const places = (slugs) => list(slugs).map((s) => C.destinations.find((d) => d.slug === s)).filter(Boolean).map((p) => ({ '@type': 'Place', name: p.name, ...(p.latitude ? { geo: { '@type': 'GeoCoordinates', latitude: p.latitude, longitude: p.longitude } } : {}) }));
function specs(d) {
  if (d._kind === 'destination') return '';
  const li = d._kind === 'yacht'
    ? [chip('users', d.guests ? t.guests(d.guests) : ''), chip('cabin', d.cabins ? t.cabins(d.cabins) : ''), chip('clock', durationText(d)), chip('pin', list(d.destinations).map(destName).filter(Boolean).join(', '))]
    : [chip('clock', durationText(d)), chip('users', d.guests ? t.guests(d.guests) : d.groupSize), chip('pin', list(d.destinations).map(destName).filter(Boolean).join(', '))];
  const h = li.join('');
  return h ? `<ul class="ec-specs">${h}</ul>` : '';
}
const cat = (c) => t.categories[c] || c;
const durationText = (d) => d.duration || d.durationTypes.map((v) => t.durationNames[v]).join(' / ');
const badge = (d) => (d.demo ? t.demo : t.byRequest); // verification status stays internal (CMS only)
const tripLabel = (d) => (d.tripType ? `<span class="trip-type">${t.tripTypes[d.tripType]}</span>` : '');
// data used by the listing filters (assets/js/main.js)
const priceBand = (d) => { const p = num(d.price); if (p === null) return ''; return d.pricingType === 'per-person' ? (p <= 3000 ? 'pp-low' : 'pp-high') : (p <= 40000 ? 'boat-low' : 'boat-high'); };
const filterData = (d) => ({ category: d.category || '', destination: list(d.destinations).join(' '), type: d.tripType === 'private-or-shared' ? 'private shared' : d.tripType || '', duration: d.durationTypes.join(' '), guests: d.guests || '', price: priceBand(d) });
const requestBtn = (name, href, cls = 'hero-cta sm') => `<a class="${cls}" href="${esc(href)}" data-request="${esc(name)}" rel="nofollow">${t.request}</a>`;
function card(d, level = 'h2', dialog = false) {
  const k = d._kind;
  const type = k === 'destination' ? d.location : cat(d.category);
  return `<article class="estate-card"${Object.entries(filterData(d)).map(([a, v]) => ` data-${a}="${esc(v)}"`).join('')}>
<a class="ec-img" href="${lp(d.url)}" tabindex="-1" aria-hidden="true">${img(d.mainImage, d.mainImageAlt || d.name)}${k === 'destination' ? '' : `<span class="status">${badge(d)}</span>`}</a>
<div class="ec-body">${type ? `<p class="ec-type">${esc(type)}${tripLabel(d)}</p>` : ''}<${level}><a href="${lp(d.url)}">${esc(d.name)}</a></${level}>
${k === 'destination' ? '' : priceHtml(d)}${specs(d)}<p class="ec-desc">${esc(d.shortDescription)}</p>
<div class="ec-actions"><a class="primary-btn" href="${lp(d.url)}">${t.viewDetails}<span class="sr"> ${t.of} ${esc(d.name)}</span></a>${k === 'destination' ? waBtn(t.wa[k](d.name), 'WhatsApp', 'wa-btn wa-sm') : dialog ? requestBtn(d.name, waLink(t.wa[k](d.name))) : `<a class="hero-cta sm" href="${lp(d.url)}?request=1#request" rel="nofollow">${t.request}</a>`}</div></div>
</article>`;
}
const grid = (items, level, dialog) => `<div class="grid">${items.map((d) => card(d, level, dialog)).join('')}</div>`;

/* ---------- enquiry form ---------- */
function enquiryForm(selected = '', heading = t.request) {
  const f = t.form;
  const opt = (v) => `<option${v === selected ? ' selected' : ''}>${esc(v)}</option>`;
  const groups = ['yachts', 'tours'].filter((k) => C[k].length).map((k) => `<optgroup label="${esc(t.nav[k])}">${C[k].map((d) => opt(d.name)).join('')}</optgroup>`).join('');
  const field = (name, label, attrs, cls = '') => `<div class="f ${cls}"><label for="e-${name}">${label}${attrs.includes('required') ? ' *' : ''}</label><input id="e-${name}" name="${name}" ${attrs}></div>`;
  return `<section class="enquiry" id="request"><h2>${esc(heading)}</h2>
<p class="muted">${f.note}</p>
<form class="enquiry-form" data-wa="${WA}">
<div class="f wide"><label for="e-experience">${f.experience}</label><select id="e-experience" name="experience">${opt(f.charter)}${groups}${opt(f.notSure)}</select></div>
${field('date', f.date, 'type="date" required')}${field('altdate', f.altdate, 'type="date"')}
${field('adults', f.adults, 'type="number" min="1" max="100" value="2" inputmode="numeric" required')}${field('children', f.children, 'type="number" min="0" max="100" value="0" inputmode="numeric"')}
${field('guests', f.guests, 'type="number" value="2" readonly')}
${field('departure', f.departure, 'type="text" maxlength="120"')}
${field('name', f.name, 'type="text" maxlength="100" autocomplete="name" required')}
${field('phone', f.phone, 'type="tel" maxlength="40" autocomplete="tel" required')}
${field('email', f.email, 'type="email" maxlength="120" autocomplete="email"', 'wide')}
<div class="f wide"><label for="e-notes">${f.notes}</label><textarea id="e-notes" name="notes" rows="4" maxlength="1200"></textarea></div>
<div class="f wide form-actions"><button type="submit" class="wa-btn" value="wa">${icon('wa')} ${f.sendWa}</button></div>
<p class="f wide muted small">${f.hint}</p>
<div class="f wide enquiry-done" hidden role="status"><p><strong>${f.ready}</strong> ${f.fallback} <span>${esc(site.phoneDisplay)}</span> (WhatsApp).</p><textarea rows="10" readonly aria-label="${f.textLabel}"></textarea><button type="button" class="btn-line" data-copy>${f.copy}</button></div>
</form>
<noscript><p>${f.noscript} ${waBtn(t.wa.general)}</p></noscript>
</section>`;
}
// the same form in a pop-up, as on estate.nightdestiny.com/rent/
const requestDialog = (selected, heading) => `<dialog class="request-dialog" id="request"><button type="button" class="rd-x" data-close aria-label="${esc(t.close)}">&times;</button>${enquiryForm(selected, heading).replace(' id="request"', '')}</dialog>`;
const faqHtml = (faq) => `<div class="faq-list">${faq.map((f) => `<details><summary>${esc(f.question)}</summary><p>${esc(f.answer)}</p></details>`).join('')}</div>`;

/* ---------- pages ---------- */
function buildHome() {
  // every entry is in the page, three visible; assets/js/main.js picks a new three on each visit
  const featured = (k) => { const f = C[k].filter((d) => d.featured); return [...f, ...C[k].filter((d) => !d.featured)]; };
  const randomGrid = (key, items) => `<div class="grid" data-random="${key}">${items.map((d, i) => (i < 3 ? card(d, 'h3') : card(d, 'h3').replace('<article ', '<article hidden '))).join('')}</div>`;
  const trips = featured('tours');
  const yachts = featured('yachts');
  const charter = yachts.length ? randomGrid('yachts', yachts) + `<p class="more"><a class="primary-btn" href="${lp('/yachts/')}">${t.home.allYachts}</a></p>` : `<div class="charter-panel"><div class="charter-img">${img(PAGES.yachts.image, t.home.panelAlt, { sizes: '(min-width: 992px) 50vw, 100vw' })}</div><div><h3>${t.home.panelTitle}</h3><p>${t.home.panelText}</p><ul class="check-list one">${t.home.panelList.map((x) => `<li>${icon('check')} ${x}</li>`).join('')}</ul><div class="hero-ctas"><a class="hero-cta" href="${lp('/yachts/')}?request=1#request">${t.home.panelBtn}</a>${waBtn(t.wa.charter, 'WhatsApp', 'wa-btn wa-lg')}</div></div></div>`;
  const body = `<section class="hero">${img(home.heroImage, home.heroImageAlt, { sizes: '100vw', priority: true })}<div class="container"><div class="hero-text"><h1>${esc(home.heroTitle)}</h1><p>${esc(home.heroText)}</p><div class="hero-ctas"><a class="hero-cta" href="#experiences">${t.explore}</a><a class="hero-cta ghost" href="${lp('/tours/')}">${t.request}</a></div></div></div></section>
<section class="section" id="experiences"><div class="container">${sectionTitle(t.home.yachtKicker, t.home.yachtTitle)}${charter}</div></section>
<section class="section"><div class="container">${sectionTitle(t.home.tripsKicker, t.home.tripsTitle)}${randomGrid('tours', trips)}<p class="more"><a class="primary-btn" href="${lp('/tours/')}">${t.home.allTours}</a></p></div></section>
<section class="section"><div class="container">${sectionTitle(t.home.whyKicker, t.home.whyTitle)}<div class="grid four">${list(home.why).map((w) => `<div class="box"><h3>${esc(w.title)}</h3><p>${esc(w.text)}</p></div>`).join('')}</div></div></section>
<section class="section alt"><div class="container">${sectionTitle(t.home.howKicker, t.home.howTitle)}<ol class="grid four steps">${list(home.steps).map((s) => `<li class="box"><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></li>`).join('')}</ol></div></section>
<section class="section"><div class="container narrow">${sectionTitle(t.home.faqKicker, t.home.faqTitle)}${faqHtml(list(home.faq))}</div></section>
`;
  page({ pathname: '/', active: 'home', title: home.seoTitle || site.defaultTitle, description: home.metaDescription, body, image: home.heroImage,
    entities: list(home.faq).length ? [{ '@type': 'FAQPage', '@id': SITE + lp('/') + '#faq', mainEntity: list(home.faq).map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.answer } })) }] : [] });
}

function filtersHtml(items) {
  const f = t.filters;
  const values = (key) => [...new Set(items.flatMap((d) => (key === 'category' ? [filterData(d)[key]] : String(filterData(d)[key]).split(' '))).filter(Boolean))];
  const select = (key, options) => (options.length > 1 ? `<div class="f"><label for="flt-${key}">${f[key]}</label><select id="flt-${key}" data-filter="${key}"><option value="">${f.any}</option>${options.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select></div>` : '');
  const sizes = items.some((d) => d.guests) ? [2, 6, 10, 20, 30].filter((n) => items.some((d) => d.guests >= n)).map((n) => [n, f.atLeast(n)]) : [];
  const h = [
    select('category', values('category').map((v) => [v, cat(v)])),
    select('destination', values('destination').map((v) => [v, destName(v) || v])),
    select('type', values('type').map((v) => [v, t.tripTypes[v]])),
    select('duration', values('duration').map((v) => [v, t.durationNames[v]])),
    select('guests', sizes),
    select('price', values('price').map((v) => [v, f.bands[v]])),
  ].join('');
  return h ? `<form class="filters" data-filters hidden>${h}<p class="f-result" role="status"><span data-count></span> <button type="reset" class="btn-line">${f.reset}</button></p></form><p class="muted center" data-none hidden>${f.none}</p>` : '';
}

const PER_PAGE = 6;
function buildListing(dir) {
  const meta = PAGES[dir], items = C[dir];
  const empty = dir === 'yachts' ? `<div class="box center"><h2>${t.listing.emptyYachtsTitle}</h2><p>${t.listing.emptyYachts}</p></div>` : `<div class="box center"><h2>${t.listing.emptyTitle}</h2><p>${t.listing.empty}</p></div>`;
  const form = requestDialog(dir === 'yachts' ? t.form.charter : t.form.notSure, dir === 'yachts' ? t.listing.yachtRequest : t.listing.request);
  const total = Math.max(1, Math.ceil(items.length / PER_PAGE));
  const url = (n) => (n === 1 ? `/${dir}/` : `/${dir}/page/${n}/`);
  for (let n = 1; n <= total; n++) {
    const shown = items.slice((n - 1) * PER_PAGE, n * PER_PAGE);
    const suffix = n > 1 ? ` (${t.listing.page(n)})` : '';
    const crumbs = [['/', t.nav.home], ...(n > 1 ? [[url(1), t.nav[dir]], [null, t.listing.page(n)]] : [[null, t.nav[dir]]])];
    const link = (p, label, extra = '') => `<a href="${lp(url(p))}"${extra}>${label}</a>`;
    // data-pages lets the filters search every page (assets/js/main.js)
    const pager = total > 1 ? `<nav class="pager" aria-label="${esc(t.listing.pages)}" data-total="${items.length}" data-pages="${esc(Array.from({ length: total }, (_, i) => lp(url(i + 1))).join(' '))}">${n > 1 ? link(n - 1, `‹ ${t.listing.prev}`, ' rel="prev"') : ''}${Array.from({ length: total }, (_, i) => link(i + 1, i + 1, i + 1 === n ? ' aria-current="page"' : '')).join('')}${n < total ? link(n + 1, `${t.listing.next} ›`, ' rel="next"') : ''}</nav>` : '';
    const body = `${pageHead(meta.title, meta.subtitle, crumbs)}<section class="section tight"><div class="container">${n === 1 ? `<p class="lead">${esc(meta.intro)}</p>` : ''}${items.length ? filtersHtml(items) + grid(shown, 'h2', !!form) + pager : empty}</div></section>
${form}`;
    page({ pathname: url(n), active: dir, title: (meta.seoTitle || `${meta.title} | ${site.shortName}`) + suffix, description: n > 1 ? `${t.listing.page(n)}: ${meta.metaDescription}` : meta.metaDescription, body, image: meta.image, crumbs,
      noindex: n > 1 && !shown.some((d) => d._live),
      entities: shown.some((d) => d._live) ? [{ '@type': 'ItemList', '@id': `${SITE}${lp(url(n))}#list`, itemListElement: shown.filter((d) => d._live).map((d, i) => ({ '@type': 'ListItem', position: (n - 1) * PER_PAGE + i + 1, url: SITE + lp(d.url), name: d.name })) }] : [] });
  }
}

const galleryHtml = (d) => {
  const all = [{ src: d.mainImage, alt: d.mainImageAlt || d.name }, ...d.gallery.filter((g) => g.src !== d.mainImage)].filter((g) => g.src);
  if (!all.length) return `<div class="gallery"><div class="g-main"><span class="ec-ph">${t.photosOnRequest}</span></div></div>`;
  const main = img(all[0].src, all[0].alt || d.name, { sizes: '(min-width: 992px) 750px, 100vw', priority: true });
  const thumbs = all.length > 1 ? `<div class="g-thumbs">${all.map((g, i) => { const m = IMG.get(g.src); return `<a class="g-thumb${i ? '' : ' active'}" href="${m.base}-${m.widths.at(-1)}.webp" data-srcset="${m.widths.map((w) => `${m.base}-${w}.webp ${w}w`).join(', ')}" data-alt="${esc(g.alt || d.name)}">${img(g.src, g.alt || d.name, { sizes: '110px' })}</a>`; }).join('')}</div>` : '';
  return `<div class="gallery"><div class="g-main">${main}</div>${thumbs}</div>`;
};
const bullet = (title, items) => (list(items).length ? `<h2 class="sec-h">${title}</h2><ul class="check-list">${list(items).map((x) => `<li>${icon('check')} ${esc(x)}</li>`).join('')}</ul>` : '');
const rows = (pairs) => `<table class="spec-table"><tbody>${pairs.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => `<tr><th scope="row">${k}</th><td>${v}</td></tr>`).join('')}</tbody></table>`;
// content/destinations are place names used as labels on trips; they have no pages of their own
const destLinks = (slugs) => list(slugs).map(destName).filter(Boolean).map(esc).join(', ');
const related = (title, items, dialog) => (items.length ? `<section class="section alt"><div class="container"><h2 class="sec-h center">${title}</h2>${grid(items.slice(0, 3), 'h3', dialog)}</div></section>` : '');

function buildItem(d) {
  const k = d._kind, dir = d._dir;
  const crumbs = [['/', t.nav.home], [`/${dir}/`, t.nav[dir]], [null, d.name]];
  const isYacht = k === 'yacht';
  const i = t.item;
  const facts = isYacht
    ? [[i.tripType, d.tripType ? t.tripTypes[d.tripType] : ''], [i.yachtType, esc(cat(d.category))], [i.guests, d.guests ? t.guests(d.guests) : i.ask], [i.cabins, esc(d.cabins)], [i.bathrooms, esc(d.bathrooms)], [i.crew, esc(d.crew)], [i.length, d.lengthM ? `${esc(d.lengthM)} ${i.m}` : ''], [i.builder, esc(d.builder)], [i.model, esc(d.model)], [i.year, esc(d.yearBuilt)], [i.durations, esc(durationText(d)) || i.agreed], [i.meeting, esc(d.meetingPoint) || i.confirmed], [i.return, esc(d.returnInfo) || i.confirmed], [i.pickup, esc(d.pickup) || i.confirmed], [i.destinations, destLinks(d.destinations)]]
    : [[i.tripType, d.tripType ? t.tripTypes[d.tripType] : ''], [i.type, esc(cat(d.category))], [i.duration, esc(durationText(d)) || i.confirmed], [i.guests, d.guests ? t.guests(d.guests) : ''], [i.group, esc(d.groupSize)], [i.destinations, destLinks(d.destinations)], [i.meeting, esc(d.meetingPoint) || i.confirmed], [i.return, esc(d.returnInfo) || i.confirmed], [i.pickup, esc(d.pickup) || i.confirmed]];
  const incl = list(d.included).length || list(d.excluded).length ? bullet(i.included, d.included) + bullet(i.excluded, d.excluded)
    : `<h2 class="sec-h">${i.included}</h2><p class="muted">${i.inQuote}</p>`;
  const ld = isYacht
    ? { '@type': 'Service', '@id': SITE + lp(d.url) + '#service', serviceType: 'Yacht charter', name: d.name, areaServed: [{ '@type': 'Place', name: 'Phuket' }, ...places(d.destinations)] }
    : { '@type': 'TouristTrip', '@id': SITE + lp(d.url) + '#trip', name: d.name, ...(list(d.destinations).length ? { itinerary: places(d.destinations) } : {}) };
  Object.assign(ld, { description: d.shortDescription, url: SITE + lp(d.url), image: ogUrl(d.mainImage), provider: { '@id': SITE + '/#org' } });
  if (num(d.price) !== null) ld.offers = { '@type': 'Offer', priceCurrency: 'THB', price: num(d.price), url: SITE + lp(d.url), description: d.priceNote || t.pricing[d.pricingType][1] };
  const overlap = (x) => list(x.destinations).filter((s) => list(d.destinations).includes(s)).length;
  const score = (x) => 2 * overlap(x) + (x.category === d.category ? 2 : 0) + (x.tripType === d.tripType ? 1 : 0);
  const others = [...C.yachts, ...C.tours].filter((x) => x.url !== d.url).sort((a, b) => score(b) - score(a));
  const plan = list(d.itinerary).length ? `<h2 class="sec-h">${d.itineraryType === 'confirmed' ? i.itinerary : i.itineraryExample}</h2>${d.itineraryType === 'confirmed' ? '' : `<p class="muted">${i.itineraryNote}</p>`}<ol class="itinerary">${list(d.itinerary).map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : '';
  const body = `${pageHead(d.name, d.shortDescription, crumbs)}
<section class="section tight"><div class="container detail">
<div class="detail-main">${galleryHtml(d)}${d.illustrativePhotos ? `<p class="muted small photo-note">${isYacht ? i.photoNoteBoat : i.photoNote}</p>` : ''}<h2 class="sec-h">${isYacht ? i.aboutYacht : i.aboutTrip}</h2><div class="desc">${paras(d.description)}</div>${plan}${incl}${bullet(i.important, d.important)}</div>
<aside class="detail-side">${priceHtml(d)}<p class="status static">${d.demo ? t.demoOnly : badge(d)}</p>${rows(facts)}${requestBtn(d.name, waLink(t.wa[k](d.name)), 'hero-cta block')}${waBtn(t.wa[k](d.name), t.ask[k], 'wa-btn wa-block')}</aside>
</div></section>
${related(i.related, others, true)}${requestDialog(d.name, i.request[k])}`;
  page({ pathname: d.url, active: dir, title: d.seoTitle || `${d.name} | ${site.shortName}`, description: d.metaDescription || d.shortDescription, body, image: d.mainImage, crumbs, entities: [ld], noindex: d.status !== 'published' });
}

function buildStatic() {
  const about = PAGES.about, contact = PAGES.contact;
  const c1 = [['/', t.nav.home], [null, t.nav.about]];
  page({ pathname: '/about/', active: 'about', title: about.seoTitle, description: about.metaDescription, image: about.image, crumbs: c1,
    body: `${pageHead(about.title, about.subtitle, c1)}<section class="section tight"><div class="container two"><div class="desc">${paras(about.body)}<p><a href="https://estate.nightdestiny.com/" target="_blank" rel="noopener">${t.about.property}</a></p></div><div class="rounded">${img(about.image, t.about.alt, { sizes: '(min-width: 992px) 50vw, 100vw' })}</div></div></section>` });
  const c2 = [['/', t.nav.home], [null, t.nav.contact]];
  page({ pathname: '/contact/', active: 'contact', title: contact.seoTitle, description: contact.metaDescription, image: contact.image, crumbs: c2,
    body: `${pageHead(contact.title, contact.subtitle, c2)}<section class="section tight"><div class="container detail"><div class="detail-main">${enquiryForm(t.form.charter)}</div><aside class="detail-side"><h2 class="side-h">${t.contact.details}</h2><ul class="contact-list"><li>${icon('wa')} <a href="${esc(waLink(t.wa.general))}" target="_blank" rel="noopener noreferrer">WhatsApp</a></li><li>${icon('phone')} ${tel()}</li><li>${icon('mail')} ${mail()}</li><li>${icon('pin')} ${site.mapUrl ? `<a href="${esc(site.mapUrl)}" target="_blank" rel="noopener">${esc(site.address)}</a>` : esc(site.address)}</li><li>${icon('clock')} ${esc(site.openingHours)}</li></ul><p class="muted">${t.contact.languages}: ${esc(site.languages)}</p><p class="muted">${esc(contact.body)}</p>${waBtn(t.wa.general, t.ask.general, 'wa-btn wa-block')}</aside></div></section>` });
  if (LANG.code === 'en') page({ pathname: '/404.html', title: `Page not found | ${site.shortName}`, description: 'This page does not exist.',
    body: `<div class="breadcrumb-section"><div class="container"><h1>Page not found</h1><p class="sub">The page you were looking for has moved or does not exist.</p><div class="hero-ctas center"><a class="hero-cta" href="/">Go to the home page</a><a class="hero-cta ghost" href="/contact/">Contact us</a></div></div></div>` });
}

/* ---------- run ---------- */
if (DRAFTS) fs.rmSync(OUT, { recursive: true, force: true });
else for (const g of GENERATED) fs.rmSync(path.join(OUT, g), { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const sources = new Set([home.heroImage, site.shareImage, ...Object.values(PAGES).map((p) => p.image)]);
[...C.yachts, ...C.tours].forEach((d) => [d.mainImage, ...d.gallery.map((g) => g.src)].forEach((s) => sources.add(s)));
for (const s of sources) if (s && !imgExists(s)) { console.error(`CONTENT VALIDATION FAILED:\n  image not found: ${s}`); process.exit(1); }
await prepareImages(sources);
for (const l of LANGS) {
  setLang(l);
  buildHome();
  ['yachts', 'tours'].forEach(buildListing);
  ['yachts', 'tours'].forEach((k) => C[k].forEach(buildItem));
  buildStatic();
}
setLang(LANGS[0]);

const write = (rel, s) => { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
for (const p of pages) write(p.pathname.endsWith('/') ? p.pathname + 'index.html' : p.pathname, p.html);
// the preview folder needs its own copy of the static assets; the live build already has them in place
if (DRAFTS) for (const a of ['assets/css', 'assets/js', 'assets/icons']) fs.cpSync(path.join(ROOT, a), path.join(OUT, a), { recursive: true });
const alt = (p) => [...LANGS.map((l) => [l.code, l.prefix]), ['x-default', '']].map(([code, prefix]) => `    <xhtml:link rel="alternate" hreflang="${code}" href="${esc(SITE + prefix + p.base)}"/>`).join('\n');
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${pages.filter((p) => p.index).map((p) => `  <url>\n    <loc>${esc(SITE + p.pathname)}</loc>\n${alt(p)}\n    <image:image><image:loc>${esc(p.image)}</image:loc></image:image>\n  </url>`).join('\n')}\n</urlset>\n`);
// llms.txt: plain-text summary for AI search and assistants, same convention as nightdestiny.com
const line = (d) => `- [${d.name}](${SITE}${d.url}): ${d.shortDescription}`;
const section = (title, all, items = all.filter((d) => d._live)) => (items.length ? `\n## ${title}\n${items.map(line).join('\n')}\n` : '');
write('llms.txt', `# ${site.siteName}\n\n> ${site.defaultDescription}\n\n- Business: Nightdestiny, ${site.address}. Service area: Phuket and the Andaman Sea, Thailand.\n- Contact: WhatsApp and phone ${site.phoneDisplay}, ${site.email}. ${site.openingHours}. Languages: ${site.languages}.\n- Booking is by request: availability and price are confirmed before anything is booked. No online payment.\n- Prices are in Thai baht. They are indicative or average market rates until confirmed for your date.\n- Russian version: ${SITE}/ru/\n${section('Tours and excursions', C.tours)}${section('Yacht charters', C.yachts)}${C.yachts.some((d) => d._live) ? '' : `\n## Yacht charters\n- [Private yacht and boat charter](${SITE}/yachts/): boats are offered on request for your dates and group size.\n`}\n## Places visited\n${C.destinations.map((d) => `- ${d.name}: ${d.location}${d.latitude ? ` (${d.latitude}, ${d.longitude})` : ''}`).join('\n')}\n\n## Common questions\n${list(home.faq).map((f) => `- ${f.question} ${f.answer}`).join('\n')}\n`);
write('robots.txt', DRAFTS ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
write('CNAME', new URL(SITE).hostname + '\n');
// GitHub Pages serves the repository root: keep sources and internal research notes out of the published site
write('_config.yml', 'exclude: [content, research, scripts, docs, package.json, package-lock.json, node_modules, README.md]\n');
console.log(`Built ${pages.length} pages into ${path.relative(ROOT, OUT) || 'the project folder'}`);

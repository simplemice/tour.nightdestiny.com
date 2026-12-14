#!/usr/bin/env node
// Checks the built site: internal links and anchors, image files, titles, descriptions, canonicals, JSON-LD, sitemap.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, process.argv[2] || '.');
const SITE = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/settings/site.json'), 'utf8')).siteUrl.replace(/\/$/, '');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const fail = [];
// only what the build generates (the live build writes into the project folder next to the sources)
const roots = ['index.html', '404.html', 'yachts', 'tours', 'destinations', 'about', 'contact', 'ru'].map((r) => path.join(OUT, r)).filter((r) => fs.existsSync(r));
const built = roots.flatMap((r) => (fs.statSync(r).isDirectory() ? walk(r) : [r]));
const pages = built.filter((f) => f.endsWith('.html'));
const titles = new Map(), descs = new Map(), canon = new Set();
const fileFor = (u) => path.join(OUT, u.endsWith('/') ? u + 'index.html' : u);
let links = 0;
for (const f of pages) {
  const rel = '/' + path.relative(OUT, f).replace(/index\.html$/, '');
  const h = fs.readFileSync(f, 'utf8');
  const bad = (m) => fail.push(`${rel}: ${m}`);
  const title = h.match(/<title>(.*?)<\/title>/)?.[1], desc = h.match(/<meta name="description" content="(.*?)">/)?.[1];
  if (!title) bad('no title'); else if (titles.has(title)) bad(`duplicate title with ${titles.get(title)}`); else titles.set(title, rel);
  if (!desc) bad('no description'); else if (descs.has(desc)) bad(`duplicate description with ${descs.get(desc)}`); else descs.set(desc, rel);
  if ((h.match(/<h1[ >]/g) || []).length !== 1) bad('must have exactly one h1');
  if (rel !== '/404.html') {
    const c = h.match(/<link rel="canonical" href="(.*?)">/)?.[1];
    if (c !== SITE + rel) bad(`canonical is ${c}`); else if (!h.includes('content="noindex')) canon.add(c);
  }
  for (const m of h.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)) { try { JSON.parse(m[1]); } catch { bad('invalid JSON-LD'); } }
  const ids = [...h.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  if (new Set(ids).size !== ids.length) bad('duplicate id');
  for (const m of h.matchAll(/<img [^>]*>/g)) if (!/ alt="[^"]+"/.test(m[0])) bad('image without alt text');
  const refs = [...h.matchAll(/(?:href|src)="([^"]*)"/g)].map((m) => m[1]);
  for (const m of h.matchAll(/(?:srcset|data-srcset)="([^"]*)"/g)) refs.push(...m[1].split(', ').map((s) => s.split(' ')[0]));
  for (const m of h.matchAll(/property="og:image" content="([^"]*)"/g)) refs.push(m[1].replace(SITE, ''));
  for (const u of refs) {
    if (/^(https?:|mailto:|tel:)/.test(u)) { if (u.startsWith('https://wa.me/') && !/^https:\/\/wa\.me\/\d+\?text=.+/.test(u)) bad(`bad WhatsApp link ${u}`); continue; }
    links++;
    const [p, anchor] = u.split('#');
    const target = p ? p.split('?')[0] : rel;
    if (p && !p.startsWith('/')) { bad(`relative link ${u}`); continue; }
    if (!fs.existsSync(fileFor(target))) bad(`broken link ${u}`);
    else if (anchor && !fs.readFileSync(fileFor(target), 'utf8').includes(`id="${anchor}"`)) bad(`missing anchor ${u}`);
  }
}
const sm = [...fs.readFileSync(path.join(OUT, 'sitemap.xml'), 'utf8').matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
if (sm.length !== canon.size || sm.some((u) => !canon.has(u))) fail.push(`sitemap (${sm.length}) does not match indexable pages (${canon.size})`);
if (built.some((f) => f.endsWith('.php'))) fail.push('PHP file in output');
if (fail.length) { console.error('SITE CHECK FAILED:\n  ' + fail.join('\n  ')); process.exit(1); }
console.log(`Site check OK: ${pages.length} pages, ${links} internal references, ${sm.length} sitemap URLs`);

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import express from 'express';
import { installPlatform } from './platform.js';
import { installSeo } from './seo.js';
import { compressResponses } from './compression.js';

const password = 'Integration-test-password-2026';
const defaults = { projects: [{ id: 'p1', slug: 'published', title: 'Published', isDraft: false }, { id: 'p2', slug: 'private-draft', title: 'Draft', isDraft: true }], brands: [], categories: [], services: [], testimonials: [], settings: { emailAddress: 'studio@example.com', metaDescription: 'Apparel portfolio.' } };
const fixtureDb = { all(query, _params, cb) { cb(null, query.includes('collections') ? [{ id: 'c1', is_active: 1 }] : [{ id: 'a1', collection_id: 'c1', is_published: 1, images: ['/test.png'] }]); } };
async function fixture(run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tayyabs-test-'));
  const app = express(); app.use(express.json({ limit: '10mb' }));
  app.use(compressResponses);
  const platform = installPlatform(app, { root: dir, privateDir: path.join(dir, '.local'), defaults, db: fixtureDb, adminPassword: password });
  app.post('/api/products', (_req, res) => res.json({ saved: true }));
  app.get('/large-response', (_req, res) => res.json({ text: 'a'.repeat(3000) }));
  fs.mkdirSync(path.join(dir, 'dist'));
  fs.writeFileSync(path.join(dir, 'dist/index.html'), '<html><head><meta name="description" content="default"></head><body>Portfolio</body></html>');
  installSeo(app, { root: dir, getContent: platform.getContent });
  app.use((err, _req, res, _next) => res.status(500).json({ error: err.message }));
  const server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = (url, options) => fetch(base + url, options);
  const login = async () => {
    const response = await request('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
    assert.equal(response.status, 200);
    return response.headers.get('set-cookie').split(';')[0];
  };
  try { await run({ request, login, dir, platform }); }
  finally {
    platform.close(); await new Promise(resolve => server.close(resolve));
    const absolute = path.resolve(dir);
    assert.ok(absolute.startsWith(path.resolve(os.tmpdir()) + path.sep) && path.basename(absolute).startsWith('tayyabs-test-'));
    fs.rmSync(absolute, { recursive: true, force: true });
  }
}
const brief = () => ({ fullName: 'QA Tester', brandName: 'Test Brand', email: 'qa@example.com', projectDescription: 'A test clothing collection brief.', privacyConsent: true, requiredServices: ['Graphic design'], garmentTypes: ['T-shirts'] });
function multipart(value = brief(), file) {
  const body = new FormData(); body.append('brief', JSON.stringify(value));
  if (file) body.append('files', new Blob([file.bytes], { type: file.type }), file.name);
  return { method: 'POST', body };
}

test('public content excludes drafts and management routes reject anonymous writes', () => fixture(async ({ request }) => {
  const publicContent = await (await request('/api/content')).json();
  assert.equal(publicContent.projects.length, 1);
  for (const url of ['/api/admin/content', '/api/admin/inquiries', '/api/collections']) assert.equal((await request(url)).status, 401);
  assert.equal((await request('/api/products', { method: 'POST' })).status, 401);
  assert.equal((await request('/api/upload', { method: 'POST' })).status, 401);
  assert.equal((await request('/api/auth/session')).status, 200);
}));
test('server login uses HttpOnly SameSite sessions; logout revokes the session', () => fixture(async ({ request, login }) => {
  const bad = await request('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'wrong' }) });
  assert.equal(bad.status, 401);
  const response = await request('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
  assert.match(response.headers.get('set-cookie'), /HttpOnly/); assert.match(response.headers.get('set-cookie'), /SameSite=Strict/);
  const cookie = await login();
  assert.equal((await request('/api/admin/content', { headers: { Cookie: cookie } })).status, 200);
  await request('/api/auth/logout', { method: 'POST', headers: { Cookie: cookie } });
  assert.equal((await request('/api/admin/content', { headers: { Cookie: cookie } })).status, 401);
}));
test('cross-site authenticated writes are rejected', () => fixture(async ({ request, login }) => {
  const cookie = await login();
  assert.equal((await request('/api/products', { method: 'POST', headers: { Cookie: cookie, Origin: 'https://untrusted.example' } })).status, 403);
}));
test('CMS saves are durable, visible publicly and protected from stale edits', () => fixture(async ({ request, login, dir }) => {
  const cookie = await login();
  const current = await (await request('/api/admin/content', { headers: { Cookie: cookie } })).json();
  const next = { ...current, settings: { ...current.settings, metaDescription: 'Saved on server' } };
  const options = { method: 'PUT', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(next) };
  assert.equal((await request('/api/admin/content', options)).status, 200);
  assert.equal((await request('/api/admin/content', options)).status, 409);
  assert.equal((await (await request('/api/content')).json()).settings.metaDescription, 'Saved on server');
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, '.local/portfolio.json'))).settings.metaDescription, 'Saved on server');
}));
test('invalid settings URLs cannot become clickable script URLs', () => fixture(async ({ request, login }) => {
  const cookie = await login();
  const current = await (await request('/api/admin/content', { headers: { Cookie: cookie } })).json();
  current.settings.instagramUrl = 'javascript:alert(1)';
  assert.equal((await request('/api/admin/content', { method: 'PUT', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(current) })).status, 400);
}));
test('briefs and actual PDF bytes are saved; downloads are private', () => fixture(async ({ request, login, dir }) => {
  const bytes = Buffer.from('%PDF-1.4\nQA attachment\n%%EOF');
  const response = await request('/api/inquiries', multipart(brief(), { bytes, type: 'application/pdf', name: 'moodboard.pdf' }));
  assert.equal(response.status, 201);
  const result = await response.json(); assert.equal(result.saved, true);
  const record = JSON.parse(fs.readFileSync(path.join(dir, '.local/inquiries', result.id, 'brief.json')));
  assert.equal(record.email, 'qa@example.com'); assert.equal(record.attachments.length, 1);
  const url = `/api/admin/inquiries/${result.id}/files/${record.attachments[0].filename}`;
  assert.equal((await request(url)).status, 401);
  const cookie = await login(); const download = await request(url, { headers: { Cookie: cookie } });
  assert.equal(download.status, 200); assert.match(download.headers.get('content-disposition'), /attachment/);
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), bytes);
  assert.equal((await (await request('/api/admin/inquiries', { headers: { Cookie: cookie } })).json()).length, 1);
}));
test('invalid brief consent and forged file contents are rejected without saving', () => fixture(async ({ request, dir }) => {
  assert.equal((await request('/api/inquiries', multipart({ ...brief(), privacyConsent: false }))).status, 400);
  assert.equal((await request('/api/inquiries', multipart(brief(), { bytes: '<script>bad</script>', type: 'image/png', name: 'bad.png' }))).status, 400);
  assert.equal((await request('/api/inquiries', multipart(brief(), { bytes: '<svg/>', type: 'image/svg+xml', name: 'bad.svg' }))).status, 400);
  assert.equal(fs.readdirSync(path.join(dir, '.local/inquiries')).length, 0);
}));
test('retrying the same brief request does not create duplicate records', () => fixture(async ({ request, dir }) => {
  const value = { ...brief(), requestId: 'dbd60c03-82e0-461f-986f-42153d251144' };
  const first = await (await request('/api/inquiries', multipart(value))).json();
  const second = await (await request('/api/inquiries', multipart(value))).json();
  assert.equal(first.id, second.id); assert.equal(fs.readdirSync(path.join(dir, '.local/inquiries')).length, 1);
}));
test('login attempts are rate limited', () => fixture(async ({ request }) => {
  let response;
  for (let index = 0; index < 9; index++) response = await request('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'invalid' }) });
  assert.equal(response.status, 429); assert.ok(response.headers.get('retry-after'));
}));
test('SEO is rendered without JavaScript; sitemap excludes private routes and drafts', () => fixture(async ({ request }) => {
  const html = await (await request('/')).text(); assert.match(html, /property="og:image"/); assert.match(html, /rel="canonical"/);
  const sitemap = await (await request('/sitemap.xml')).text(); assert.match(sitemap, /work\/published/); assert.doesNotMatch(sitemap, /private-draft|\/admin/);
  assert.match(await (await request('/robots.txt')).text(), /Disallow: \/admin/);
  assert.match(await (await request('/admin')).text(), /noindex,nofollow/);
  assert.equal((await request('/work/private-draft')).status, 404);
}));
test('saved CMS content survives a new platform instance', () => fixture(async ({ request, login, dir }) => {
  const cookie = await login();
  const current = await (await request('/api/admin/content', { headers: { Cookie: cookie } })).json();
  current.settings.metaDescription = 'Still here after restart';
  assert.equal((await request('/api/admin/content', { method: 'PUT', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(current) })).status, 200);
  const secondApp = express();
  const second = installPlatform(secondApp, { root: dir, privateDir: path.join(dir, '.local'), defaults, db: fixtureDb, adminPassword: password });
  try { assert.equal(second.getContent().settings.metaDescription, 'Still here after restart'); }
  finally { second.close(); }
}));
test('too many attachments are rejected without saving a partial brief', () => fixture(async ({ request, dir }) => {
  const body = new FormData(); body.append('brief', JSON.stringify(brief()));
  for (let index = 0; index < 7; index++) body.append('files', new Blob(['%PDF-1.4'], { type: 'application/pdf' }), `${index}.pdf`);
  assert.equal((await request('/api/inquiries', { method: 'POST', body })).status, 400);
  assert.equal(fs.readdirSync(path.join(dir, '.local/inquiries')).length, 0);
}));
test('large responses use gzip only when the client accepts it', () => fixture(async ({ request }) => {
  const compressed = await request('/large-response', { headers: { 'Accept-Encoding': 'gzip' } });
  assert.equal(compressed.headers.get('content-encoding'), 'gzip');
  assert.equal((await compressed.json()).text.length, 3000);
  const identity = await request('/large-response', { headers: { 'Accept-Encoding': 'gzip;q=0, identity' } });
  assert.equal(identity.headers.get('content-encoding'), null);
}));

import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

// Local smoke checks never print the password, cookie, inquiry details or attachment data.
const base = 'http://127.0.0.1:5000';
for (const target of [base + '/api/content', 'http://127.0.0.1:5173/api/content']) {
  const response = await fetch(target); assert.equal(response.status, 200);
  assert.ok(Array.isArray((await response.json()).projects));
}
const privateFile = path.resolve('.local/admin-password.txt');
const password = fs.readFileSync(privateFile, 'utf8').trim();
for (const url of ['http://127.0.0.1:5173/.local/admin-password.txt', 'http://127.0.0.1:5173/db/database.json', base + '/.local/admin-password.txt']) {
  const response = await fetch(url);
  assert.ok([403, 404].includes(response.status));
  assert.ok(!(await response.text()).includes(password));
}
const login = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
assert.equal(login.status, 200);
const cookie = login.headers.get('set-cookie').split(';')[0];
try {
  const id = process.argv[2];
  if (id) {
  const response = await fetch(base + '/api/admin/inquiries', { headers: { Cookie: cookie } });
  assert.equal(response.status, 200);
  const record = (await response.json()).find(item => item.id === id);
  assert.ok(record && record.fullName === 'Portfolio QA Test' && record.brandName === 'Automated Verification' && record.email === 'qa@example.com');
  assert.equal(record.attachments.length, 1);
  const attachment = record.attachments[0];
  const download = await fetch(`${base}/api/admin/inquiries/${id}/files/${attachment.filename}`, { headers: { Cookie: cookie } });
  assert.equal(download.status, 200);
  assert.ok(Buffer.from(await download.arrayBuffer()).equals(fs.readFileSync('public/tayyabs-favicon.png')));
  const directory = path.resolve('.local/inquiries', id);
  assert.equal(path.dirname(directory), path.resolve('.local/inquiries'));
  assert.ok(/^[a-f0-9-]{36}\.png$/i.test(attachment.filename));
  fs.unlinkSync(path.join(directory, attachment.filename));
  fs.unlinkSync(path.join(directory, 'brief.json'));
  fs.rmdirSync(directory);
  console.log('Browser submission, saved attachment and authenticated inbox verified; only the QA fixture was removed.');
  }
} finally { await fetch(base + '/api/auth/logout', { method: 'POST', headers: { Cookie: cookie } }); }
for (const route of ['/robots.txt', '/sitemap.xml']) assert.equal((await fetch(base + route)).status, 200);
const html = await (await fetch(base + '/services')).text();
assert.match(html, /rel="canonical"/); assert.match(html, /property="og:image"/);
const asset = html.match(/src="(\/assets\/[^\"]+\.js)"/)[1];
const compressed = await fetch(base + asset, { headers: { 'Accept-Encoding': 'br' } });
assert.equal(compressed.status, 200); assert.equal(compressed.headers.get('content-encoding'), 'br');
assert.match(compressed.headers.get('content-type'), /javascript/);
assert.match(compressed.headers.get('cache-control'), /immutable/);
console.log('Development private-file blocking, production metadata, compression and caching verified.');

import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import multer from 'multer';

export function atomicJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${randomUUID()}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(value, null, 2), { mode: 0o600 });
  fs.renameSync(temporary, file);
}

const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const sessionAge = 8 * 60 * 60 * 1000;
const safeText = (value, max = 2000) => typeof value === 'string' ? value.trim().slice(0, max) : '';
export function fileKind(buffer) {
  if (buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return ['png', 'image/png'];
  if (buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255) return ['jpg', 'image/jpeg'];
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return ['webp', 'image/webp'];
  if (buffer.toString('ascii', 0, 5) === '%PDF-') return ['pdf', 'application/pdf'];
  return null;
}

export function installPlatform(app, { root, privateDir = path.join(root, '.local'), defaults, db, adminPassword = process.env.ADMIN_PASSWORD } = {}) {
  fs.mkdirSync(privateDir, { recursive: true });
  const authFile = path.join(privateDir, 'admin.json');
  let auth;
  if (adminPassword) {
    if (adminPassword.length < 14) throw new Error('ADMIN_PASSWORD must contain at least 14 characters.');
    const salt = randomBytes(24).toString('hex');
    auth = { salt, hash: scryptSync(adminPassword, salt, 64).toString('hex') };
  } else if (fs.existsSync(authFile)) auth = readJson(authFile);
  else {
    const password = randomBytes(24).toString('base64url');
    const salt = randomBytes(24).toString('hex');
    auth = { salt, hash: scryptSync(password, salt, 64).toString('hex') };
    atomicJson(authFile, auth);
    fs.writeFileSync(path.join(privateDir, 'admin-password.txt'), password + '\n', { mode: 0o600 });
    console.log('Local admin credentials created in .local/admin-password.txt (not included in source control).');
  }
  const contentFile = path.join(privateDir, 'portfolio.json');
  if (!fs.existsSync(contentFile)) atomicJson(contentFile, { ...defaults, revision: 1 });
  let content = readJson(contentFile);
  const inquiriesDir = path.join(privateDir, 'inquiries');
  fs.mkdirSync(inquiriesDir, { recursive: true });
  const sessions = new Map();
  const limits = new Map();
  const limiter = (key, max, milliseconds) => (req, res, next) => {
    const now = Date.now();
    const id = `${key}:${req.ip}`;
    let record = limits.get(id);
    if (!record || record.until <= now) { record = { count: 0, until: now + milliseconds }; limits.set(id, record); }
    if (++record.count > max) { res.set('Retry-After', String(Math.ceil((record.until - now) / 1000))); return res.status(429).json({ error: 'Too many attempts. Please try again later.' }); }
    next();
  };
  const maintenance = setInterval(() => {
    const now = Date.now();
    for (const [id, value] of limits) if (value.until < now) limits.delete(id);
    for (const [id, value] of sessions) if (value < now) sessions.delete(id);
  }, 60_000);
  maintenance.unref();
  const cookieToken = req => req.headers.cookie?.split(';').map(s => s.trim()).find(s => s.startsWith('td_session='))?.slice(11);
  const cookieOptions = req => ({ httpOnly: true, sameSite: 'strict', secure: req.secure || process.env.COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production', path: '/api', maxAge: sessionAge });
  const requireAdmin = (req, res, next) => req.admin ? next() : res.status(401).json({ error: 'Please sign in to the admin dashboard.' });
  app.disable('x-powered-by');
  if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
  app.use('/api', (req, res, next) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Robots-Tag': 'noindex' });
    req.admin = (sessions.get(cookieToken(req)) || 0) > Date.now();
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const origin = req.headers.origin;
      const expected = `${req.protocol}://${req.get('host')}`;
      const allowed = new Set([expected, process.env.SITE_URL, ...(process.env.NODE_ENV !== 'production' ? ['http://localhost:5173', 'http://127.0.0.1:5173'] : [])]);
      if (origin && !allowed.has(origin)) return res.status(403).json({ error: 'This request origin is not allowed.' });
      if (req.get('Sec-Fetch-Site') === 'cross-site') return res.status(403).json({ error: 'Cross-site requests are not allowed.' });
    }
    next();
  });
  app.get('/api/auth/session', (req, res) => res.json({ authenticated: req.admin }));
  app.post('/api/auth/login', limiter('login', 8, 15 * 60_000), (req, res) => {
    const password = typeof req.body.password === 'string' ? req.body.password.slice(0, 256) : '';
    const hash = scryptSync(password, auth.salt, 64);
    if (!timingSafeEqual(hash, Buffer.from(auth.hash, 'hex'))) return res.status(401).json({ error: 'Invalid password.' });
    const old = cookieToken(req);
    if (old) sessions.delete(old);
    const token = randomBytes(32).toString('hex');
    sessions.set(token, Date.now() + sessionAge);
    res.cookie('td_session', token, cookieOptions(req)).json({ authenticated: true });
  });
  app.post('/api/auth/logout', (req, res) => {
    sessions.delete(cookieToken(req));
    res.clearCookie('td_session', { ...cookieOptions(req), maxAge: undefined }).json({ authenticated: false });
  });
  app.get('/api/content', (_req, res) => res.json({ ...content, projects: content.projects.filter(p => !p.isDraft) }));
  app.get('/api/admin/content', requireAdmin, (_req, res) => res.json(content));
  app.put('/api/admin/content', requireAdmin, (req, res) => {
    const incoming = req.body;
    if (incoming.revision !== content.revision) return res.status(409).json({ error: 'Content changed in another session. Refresh before saving again.' });
    const arrays = ['projects', 'brands', 'categories', 'testimonials', 'services'];
    if (arrays.some(key => !Array.isArray(incoming[key]) || incoming[key].length > 1000) || !incoming.settings || typeof incoming.settings !== 'object') return res.status(400).json({ error: 'Invalid portfolio content.' });
    for (const key of arrays) {
      if (incoming[key].some(item => !item || typeof item.id !== 'string')) return res.status(400).json({ error: `Invalid ${key} record.` });
    }
    const settings = { ...incoming.settings };
    for (const key of ['instagramUrl', 'tiktokUrl', 'pinterestUrl', 'consultationLink', 'siteUrl']) {
      if (settings[key]) {
        try { const url = new URL(settings[key]); if (url.protocol !== 'https:' || url.username || url.password) throw new Error(); }
        catch { return res.status(400).json({ error: `${key} must be a valid HTTPS URL.` }); }
      }
    }
    const updated = { revision: content.revision + 1, settings, ...Object.fromEntries(arrays.map(key => [key, incoming[key]])) };
    atomicJson(contentFile, updated);
    content = updated;
    res.json({ revision: content.revision });
  });
  app.get('/api/public/catalog', (_req, res) => {
    db.all('SELECT * FROM collections WHERE is_active = 1', [], (err, collections) => {
      if (err) return res.status(500).json({ error: 'Could not load collections.' });
      db.all('SELECT * FROM products WHERE is_published = 1', [], (error, products) => {
        if (error) return res.status(500).json({ error: 'Could not load products.' });
        res.json(collections.map(collection => ({ ...collection, products: products.filter(p => p.collection_id === collection.id).map(p => ({ ...p, images: Array.isArray(p.images) ? p.images : p.image_url ? [p.image_url] : [] })) })));
      });
    });
  });

  const incomingFiles = multer({ storage: multer.memoryStorage(), limits: { files: 6, fileSize: 10 * 1024 * 1024, fields: 2, fieldSize: 64 * 1024 }, fileFilter: (_req, file, cb) => ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'].includes(file.mimetype) ? cb(null, true) : cb(new Error('Unsupported attachment.')) }).array('files', 6);
  app.post('/api/inquiries', limiter('inquiry', 5, 10 * 60_000), (req, res, next) => incomingFiles(req, res, error => error ? res.status(400).json({ error: 'Use up to 6 PNG, JPG, WebP or PDF files, no larger than 10 MB each.' }) : next()), (req, res) => {
    let brief;
    try { brief = JSON.parse(req.body.brief); } catch { return res.status(400).json({ error: 'Invalid project brief.' }); }
    if (brief.website_url_hp) return res.status(400).json({ error: 'Unable to submit this brief.' });
    const email = safeText(brief.email, 254);
    if (!safeText(brief.fullName, 120) || !safeText(brief.brandName, 160) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !safeText(brief.projectDescription, 8000) || brief.privacyConsent !== true) return res.status(400).json({ error: 'Add your name, brand, valid email, project description and consent.' });
    if (Object.values(brief).some(value => typeof value === 'string' && value.length > 10_000)) return res.status(400).json({ error: 'One of the brief fields is too long.' });
    const files = req.files || [];
    if (files.some(file => !fileKind(file.buffer) || fileKind(file.buffer)[1] !== file.mimetype)) return res.status(400).json({ error: 'An attachment has an unsupported or invalid file format.' });
    const id = /^[a-f0-9-]{36}$/i.test(brief.requestId || '') ? brief.requestId : randomUUID();
    const dir = path.join(inquiriesDir, id);
    if (fs.existsSync(path.join(dir, 'brief.json'))) return res.json({ id, saved: true });
    fs.mkdirSync(dir, { recursive: true });
    try {
      const attachments = files.map(file => {
        const kind = fileKind(file.buffer);
        const filename = `${randomUUID()}.${kind[0]}`;
        fs.writeFileSync(path.join(dir, filename), file.buffer, { mode: 0o600 });
        return { filename, name: path.basename(file.originalname).slice(0, 150), mime: kind[1], size: file.size };
      });
      const fields = ['fullName', 'brandName', 'email', 'whatsappNumber', 'country', 'timezone', 'projectType', 'clothingCategory', 'numberOfDesigns', 'budgetRange', 'deliveryTimeline', 'projectDescription', 'referenceLinks', 'preferredContact'];
      const record = { id, createdAt: new Date().toISOString(), ...Object.fromEntries(fields.map(field => [field, safeText(brief[field], field === 'projectDescription' ? 8000 : 2000)])), requiredServices: Array.isArray(brief.requiredServices) ? brief.requiredServices.slice(0, 30).map(v => safeText(v, 120)) : [], garmentTypes: Array.isArray(brief.garmentTypes) ? brief.garmentTypes.slice(0, 30).map(v => safeText(v, 120)) : [], privacyConsent: true, attachments };
      atomicJson(path.join(dir, 'brief.json'), record);
      res.status(201).json({ id, saved: true });
    } catch (error) { if (path.resolve(dir).startsWith(path.resolve(inquiriesDir) + path.sep)) fs.rmSync(dir, { recursive: true, force: true }); throw error; }
  });
  app.get('/api/admin/inquiries', requireAdmin, (_req, res) => {
    const records = fs.readdirSync(inquiriesDir).filter(id => /^[a-f0-9-]{36}$/i.test(id)).flatMap(id => {
      const file = path.join(inquiriesDir, id, 'brief.json');
      return fs.existsSync(file) ? [readJson(file)] : [];
    });
    res.json(records.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  });
  app.get('/api/admin/inquiries/:id/files/:file', requireAdmin, (req, res) => {
    if (!/^[a-f0-9-]{36}$/i.test(req.params.id) || !/^[a-f0-9-]{36}\.(png|jpg|webp|pdf)$/i.test(req.params.file)) return res.sendStatus(404);
    const dir = path.join(inquiriesDir, req.params.id);
    const recordFile = path.join(dir, 'brief.json');
    if (!fs.existsSync(recordFile)) return res.sendStatus(404);
    const attachment = readJson(recordFile).attachments.find(file => file.filename === req.params.file);
    if (!attachment) return res.sendStatus(404);
    res.set('Content-Security-Policy', "default-src 'none'; sandbox");
    res.download(path.join(dir, attachment.filename), attachment.name, { dotfiles: 'allow' });
  });

  // All inventory mutations and non-public management reads require a server session.
  app.use('/api', (req, res, next) => {
    if (['GET', 'HEAD'].includes(req.method) && (req.path.startsWith('/public/') || req.path === '/categories')) return next();
    return requireAdmin(req, res, next);
  });
  return { getContent: () => content, close: () => clearInterval(maintenance) };
}

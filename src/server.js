'use strict';

const path = require('path');
const crypto = require('crypto');
const express = require('express');
const QRCode = require('qrcode');

const storeModule = require('./store');
const { validateCheckin } = require('./validate');
const views = require('./views');

const PORT = process.env.PORT || 3000;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || crypto.randomBytes(16).toString('hex');
const MAX_PER_IP = Number(process.env.RATE_LIMIT || 25);

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));
app.use(express.urlencoded({ extended: false, limit: '32kb' }));
app.use('/style.css', express.static(path.join(__dirname, '..', 'public', 'style.css')));
app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: '1h', index: false }));

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'self'"
  );
  next();
});

/* ---------- helpers ---------- */

function baseUrl(req) {
  const proto = req.protocol || 'https';
  return process.env.PUBLIC_BASE_URL || `${proto}://${req.get('host')}`;
}

function todayIST() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(now);
  return parts; // en-CA gives YYYY-MM-DD
}

const rateBuckets = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const win = 10 * 60 * 1000;
  const bucket = rateBuckets.get(ip) || { count: 0, reset: now + win };
  if (now > bucket.reset) {
    bucket.count = 0;
    bucket.reset = now + win;
  }
  bucket.count += 1;
  rateBuckets.set(ip, bucket);
  if (rateBuckets.size > 5000) {
    for (const [k, v] of rateBuckets) if (v.reset < now) rateBuckets.delete(k);
  }
  return bucket.count > MAX_PER_IP;
}

function csvCell(v) {
  const s = String(v == null ? '' : v);
  return '"' + s.replace(/"/g, '""') + '"';
}

function buildCsv(rows) {
  const header = [
    'S.No', 'Name', 'College ID', 'Year', 'Roll Number', 'Branch',
    'Mobile Number', 'Email ID', 'Session', 'Session Date', 'Marked At (IST)'
  ];
  const lines = [header.map(csvCell).join(',')];
  rows.forEach((r, i) => {
    lines.push([
      i + 1, r.name, r.collegeId, r.year, r.rollNumber, r.branch,
      r.mobile, r.email, r.sessionTitle, r.sessionDate, views.fmtDateTime(r.createdAt)
    ].map(csvCell).join(','));
  });
  return '\ufeff' + lines.join('\r\n') + '\r\n';
}

function adminOnly(req, res, next) {
  if (!req.params.token || req.params.token !== ADMIN_TOKEN) {
    return res.status(404).type('text/plain').send('Not found');
  }
  next();
}

/* ---------- public ---------- */

app.get('/', (req, res) => {
  res.type('html').send(views.landingPage());
});

app.get('/healthz', (req, res) => {
  res.type('text/plain').send('ok');
});

app.get('/s/:code', async (req, res, next) => {
  try {
    const session = await storeModule.store.getSessionByCode(req.params.code);
    if (!session) return res.status(404).type('html').send(views.notFoundPage());
    const count = await storeModule.store.countAttendance(session.id);
    res.type('html').send(views.studentPage(session, { count }));
  } catch (e) {
    next(e);
  }
});

app.get('/api/session/:code', async (req, res, next) => {
  try {
    const session = await storeModule.store.getSessionByCode(req.params.code);
    if (!session) return res.status(404).json({ error: 'not_found' });
    const count = await storeModule.store.countAttendance(session.id);
    res.json({ code: session.code, title: session.title, date: session.date, open: session.open !== false, count });
  } catch (e) {
    next(e);
  }
});

app.post('/api/checkin', async (req, res, next) => {
  try {
    const ip = req.ip || 'unknown';
    if (rateLimited(ip)) {
      return res.status(429).json({ error: 'Too many submissions from this connection. Wait a few minutes and try again.' });
    }
    const code = String(req.body.code || '').toUpperCase().trim();
    const session = await storeModule.store.getSessionByCode(code);
    if (!session) return res.status(404).json({ error: 'Session not found. Scan the QR again.' });
    if (session.open === false) {
      return res.status(403).json({ error: 'This session is closed. Attendance is not being accepted any more.' });
    }
    const { ok, errors, data } = validateCheckin(req.body);
    if (!ok) return res.status(400).json({ error: 'Please fix the highlighted fields.', fields: errors });

    const doc = {
      id: crypto.randomBytes(9).toString('hex'),
      sessionId: session.id,
      sessionTitle: session.title,
      sessionDate: session.date,
      name: data.name,
      collegeId: data.collegeId,
      year: data.year,
      rollNumber: data.rollNumber,
      branch: data.branch,
      mobile: data.mobile,
      email: data.email,
      createdAt: new Date().toISOString(),
      ip
    };
    const result = await storeModule.store.addAttendance(doc);
    if (!result.ok) {
      const field = result.duplicate === 'email' ? 'email' : 'collegeId';
      return res.status(409).json({
        error:
          result.duplicate === 'email'
            ? 'Attendance is already recorded for this email in this session. Each student can submit once per session.'
            : 'Attendance is already recorded for this College ID in this session. Each student can submit once per session.',
        fields: { [field]: 'Attendance has already been recorded.' }
      });
    }
    const count = await storeModule.store.countAttendance(session.id);
    res.json({ ok: true, name: doc.name, at: doc.createdAt, count, sessionTitle: session.title });
  } catch (e) {
    next(e);
  }
});

/* ---------- admin ---------- */

app.get('/admin/:token', adminOnly, (req, res) => {
  res.type('html').send(views.adminPage(ADMIN_TOKEN));
});

app.get('/api/admin/:token/sessions', adminOnly, async (req, res, next) => {
  try {
    res.json({ sessions: await storeModule.store.listSessions() });
  } catch (e) {
    next(e);
  }
});

app.post('/api/admin/:token/sessions', adminOnly, async (req, res, next) => {
  try {
    const title = String(req.body.title || '').trim().slice(0, 80);
    const date = String(req.body.date || '').trim() || todayIST();
    const branch = String(req.body.branch || 'All').trim() || 'All';
    if (!title) return res.status(400).json({ error: 'Session title is required.' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: 'Date must be YYYY-MM-DD.' });
    const session = await storeModule.store.createSession({ title, date, branch });
    res.json({ session });
  } catch (e) {
    next(e);
  }
});

app.patch('/api/admin/:token/sessions/:id', adminOnly, async (req, res, next) => {
  try {
    const patch = {};
    if (typeof req.body.open === 'boolean') patch.open = req.body.open;
    if (typeof req.body.title === 'string' && req.body.title.trim()) patch.title = req.body.title.trim().slice(0, 80);
    const session = await storeModule.store.updateSession(req.params.id, patch);
    if (!session) return res.status(404).json({ error: 'Session not found.' });
    res.json({ session });
  } catch (e) {
    next(e);
  }
});

app.delete('/api/admin/:token/sessions/:id', adminOnly, async (req, res, next) => {
  try {
    await storeModule.store.deleteSession(req.params.id);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

app.get('/api/admin/:token/sessions/:id/attendance', adminOnly, async (req, res, next) => {
  try {
    const session = await storeModule.store.getSessionById(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found.' });
    const rows = await storeModule.store.listAttendance(session.id);
    res.json({ session, rows });
  } catch (e) {
    next(e);
  }
});

app.get('/api/admin/:token/qr/:code', adminOnly, async (req, res, next) => {
  try {
    const session = await storeModule.store.getSessionByCode(req.params.code);
    if (!session) return res.status(404).json({ error: 'Session not found.' });
    const url = `${baseUrl(req)}/s/${session.code}`;
    const dataUrl = await QRCode.toDataURL(url, {
      margin: 1,
      width: 720,
      errorCorrectionLevel: 'M',
      color: { dark: '#0b1220', light: '#ffffff' }
    });
    res.json({ url, dataUrl, session });
  } catch (e) {
    next(e);
  }
});

app.get('/admin/:token/qr/:code', adminOnly, async (req, res, next) => {
  try {
    const session = await storeModule.store.getSessionByCode(req.params.code);
    if (!session) return res.status(404).type('html').send(views.notFoundPage());
    const url = `${baseUrl(req)}/s/${session.code}`;
    const dataUrl = await QRCode.toDataURL(url, { margin: 1, width: 720, errorCorrectionLevel: 'M' });
    res.type('html').send(views.qrPage(session, dataUrl, url));
  } catch (e) {
    next(e);
  }
});

app.get('/admin/:token/export.csv', adminOnly, async (req, res, next) => {
  try {
    const sessionId = String(req.query.session || 'all');
    let rows;
    let name = 'skit-attendance-all';
    if (sessionId === 'all') {
      const sessions = await storeModule.store.listSessions();
      rows = await storeModule.store.listAttendance(null);
      rows.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
      void sessions;
    } else {
      const session = await storeModule.store.getSessionById(sessionId);
      if (!session) return res.status(404).type('text/plain').send('Session not found');
      rows = await storeModule.store.listAttendance(session.id);
      name = `skit-attendance-${session.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${session.date}`;
    }
    const csv = buildCsv(rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${name}.csv"`);
    res.send(csv);
  } catch (e) {
    next(e);
  }
});

/* ---------- errors ---------- */

app.use((req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Not found' });
  res.status(404).type('html').send(views.notFoundPage());
});

app.use((err, req, res, next) => {
  console.error('Unhandled error:', err && err.message);
  if (res.headersSent) return next(err);
  if (req.path.startsWith('/api/')) return res.status(500).json({ error: 'Something went wrong. Try again.' });
  res.status(500).type('text/plain').send('Something went wrong.');
});

/* ---------- boot ---------- */

(async () => {
  try {
    const impl = await storeModule.init();
    console.log(`Store ready (${impl.kind}).`);
    if (!process.env.ADMIN_TOKEN) {
      console.log(`ADMIN_TOKEN not set. Dev admin token: ${ADMIN_TOKEN}`);
      console.log(`Dev admin link: http://localhost:${PORT}/admin/${ADMIN_TOKEN}`);
    }
    app.listen(PORT, () => {
      console.log(`SKIT attendance listening on ${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start:', err && err.message);
    process.exit(1);
  }
})();

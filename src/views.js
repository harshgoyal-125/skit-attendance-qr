'use strict';

const { BRANCHES } = require('./validate');

const IST = 'Asia/Kolkata';

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST,
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(d);
}

function fmtDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(d);
}

function layout({ title, body, bodyClass = '' }) {
  return `<!doctype html>
<html lang="en" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#eef4ff">
<title>${esc(title)}</title>
<link rel="stylesheet" href="/style.css?v=3">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%232f6bff'/%3E%3Cpath d='M9 9h5v5H9zm9 0h5v5h-5zM9 18h5v5H9zm9 0h5v5h-5z' fill='white'/%3E%3C/svg%3E">
<script src="/theme.js?v=3"></script>
</head>
<body class="${esc(bodyClass)}">
${body}
</body>
</html>`;
}

function themeToggle() {
  return `<button class="theme-toggle" type="button" id="themeToggle" aria-label="Toggle theme">
    <span class="tt-icon">◐</span><span class="tt-label">Theme</span>
  </button>`;
}

function landingPage() {
  return layout({
    title: 'SKIT Attendance',
    body: `
    <div class="bg-blobs" aria-hidden="true"><span></span><span></span><span></span></div>
    <main class="wrap narrow">
      ${themeToggle()}
      <section class="card hero">
        <div class="brand"><span class="brand-mark">QR</span><span>SKIT Attendance</span></div>
        <h1>Scan. Fill. Done.</h1>
        <p class="lede">Student attendance is marked by scanning the QR code your teacher shows in class. Each session has its own QR and its own link.</p>
        <ul class="ticks">
          <li>Name, College ID, Year, Roll Number, Branch, Mobile and college email</li>
          <li>One entry per student per session</li>
          <li>Admin report downloads as CSV</li>
        </ul>
        <p class="muted small">If you are a student, ask for the QR or the link for today's session. If you are the admin, use your private admin link.</p>
      </section>
      <p class="footnote">Swami Keshvanand Institute of Technology, Jaipur</p>
    </main>`
  });
}

function studentPage(session, opts = {}) {
  const closed = session && session.open === false;
  const body = `
    <div class="bg-blobs" aria-hidden="true"><span></span><span></span><span></span></div>
    <main class="wrap narrow">
      ${themeToggle()}
      <header class="card session-head">
        <div class="brand"><span class="brand-mark">QR</span><span>SKIT Attendance</span></div>
        <h1>${esc(session.title)}</h1>
        <p class="session-meta">
          <span class="pill">${esc(fmtDate(session.date))}</span>
          <span class="pill ghost">${esc(session.branch === 'All' ? 'All branches' : session.branch)}</span>
          <span class="pill ghost" id="countPill">${opts.count || 0} marked</span>
        </p>
      </header>

      ${closed ? `
      <section class="card notice">
        <h2>This session is closed</h2>
        <p>Attendance for this session is no longer being accepted. Ask your teacher if you still need to be marked.</p>
      </section>` : `
      <form id="checkinForm" class="card form" novalidate>
        <h2>Mark your attendance</h2>
        <p class="muted small">All fields are required. Use your own details only.</p>

        <div class="field">
          <label for="name">Full name</label>
          <input id="name" name="name" type="text" autocomplete="name" placeholder="e.g. Student Name" required>
          <p class="err" data-for="name"></p>
        </div>

        <div class="row">
          <div class="field">
            <label for="collegeId">College ID</label>
            <input id="collegeId" name="collegeId" type="text" inputmode="text" autocomplete="off" placeholder="e.g. B2412XX" required>
            <p class="err" data-for="collegeId"></p>
          </div>
          <div class="field">
            <label for="rollNumber">Roll number</label>
            <input id="rollNumber" name="rollNumber" type="text" autocomplete="off" placeholder="e.g. 24CS012" required>
            <p class="err" data-for="rollNumber"></p>
          </div>
        </div>

        <div class="row">
          <div class="field">
            <label for="year">Year</label>
            <select id="year" name="year" required>
              <option value="">Select year</option>
              <option value="1">1st year</option>
              <option value="2">2nd year</option>
              <option value="3">3rd year</option>
              <option value="4">4th year</option>
            </select>
            <p class="err" data-for="year"></p>
          </div>
          <div class="field">
            <label for="branch">Branch</label>
            <select id="branch" name="branch" required>
              <option value="">Select branch</option>
              ${BRANCHES.map((b) => `<option value="${esc(b)}">${esc(b)}</option>`).join('')}
            </select>
            <p class="err" data-for="branch"></p>
          </div>
        </div>

        <div class="field">
          <label for="mobile">Mobile number</label>
          <input id="mobile" name="mobile" type="tel" inputmode="numeric" autocomplete="tel" maxlength="10" placeholder="10-digit mobile number" required>
          <p class="err" data-for="mobile"></p>
        </div>

        <div class="field">
          <label for="email">College email</label>
          <input id="email" name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" placeholder="e.g. B2412XX@skit.ac.in" required>
          <p class="hint">Must start with <b>b</b> and end with <b>@skit.ac.in</b></p>
          <p class="err" data-for="email"></p>
        </div>

        <button class="btn primary" type="submit" id="submitBtn">Submit attendance</button>
        <p class="form-note muted small" id="formNote"></p>
      </form>

      <section class="card success hidden" id="successCard">
        <div class="check">✓</div>
        <h2>Attendance marked</h2>
        <p class="muted" id="successWho"></p>
        <p class="muted small" id="successWhen"></p>
        <button class="btn ghost" type="button" id="againBtn">Mark another student</button>
      </section>
      `}

      <p class="footnote">Swami Keshvanand Institute of Technology, Jaipur</p>
    </main>
    <script>window.SESSION = ${JSON.stringify({ code: session.code, title: session.title, open: session.open !== false })};</script>
    <script src="/checkin.js?v=3"></script>`;
  return layout({ title: `${session.title} · SKIT Attendance`, body, bodyClass: 'student' });
}

function notFoundPage() {
  return layout({
    title: 'Session not found · SKIT Attendance',
    body: `
    <div class="bg-blobs" aria-hidden="true"><span></span><span></span><span></span></div>
    <main class="wrap narrow">
      ${themeToggle()}
      <section class="card notice">
        <h2>Session not found</h2>
        <p>This attendance link is not valid. Check the link or scan the QR again, or ask your teacher for a fresh one.</p>
      </section>
    </main>`
  });
}

function adminPage(token) {
  return layout({
    title: 'Admin · SKIT Attendance',
    body: `
    <div class="bg-blobs" aria-hidden="true"><span></span><span></span><span></span></div>
    <main class="wrap">
      ${themeToggle()}
      <header class="admin-head">
        <div class="brand"><span class="brand-mark">QR</span><span>SKIT Attendance · Admin</span></div>
        <div class="head-actions">
          <button class="btn ghost" type="button" id="refreshBtn">Refresh</button>
          <a class="btn ghost" id="exportAll" href="#">Download all (CSV)</a>
        </div>
      </header>

      <section class="card">
        <h2>New session</h2>
        <p class="muted small">Every session gets its own QR and link. Students can mark once per session.</p>
        <form id="sessionForm" class="inline-form">
          <div class="field grow">
            <label for="sTitle">Session title</label>
            <input id="sTitle" name="title" type="text" placeholder="e.g. DS Lab, Period 3" required>
          </div>
          <div class="field">
            <label for="sDate">Date</label>
            <input id="sDate" name="date" type="date" required>
          </div>
          <div class="field">
            <label for="sBranch">Branch</label>
            <select id="sBranch" name="branch">
              <option value="All">All</option>
              <option>CSE</option><option>IT</option><option>DS</option><option>AI</option>
              <option>ECE</option><option>EEE</option><option>ME</option><option>CE</option>
            </select>
          </div>
          <button class="btn primary" type="submit">Create session</button>
        </form>
      </section>

      <section id="sessionsWrap">
        <div class="sessions-grid" id="sessions"></div>
        <p class="empty hidden" id="emptyState">No sessions yet. Create one above to get a QR.</p>
      </section>

      <section class="card hidden" id="detailCard">
        <div class="detail-head">
          <div>
            <h2 id="detailTitle"></h2>
            <p class="muted small" id="detailMeta"></p>
          </div>
          <div class="head-actions">
            <a class="btn ghost" id="detailCsv" href="#">Download CSV</a>
            <button class="btn ghost" type="button" id="detailClose"></button>
          </div>
        </div>
        <div class="table-tools">
          <input id="searchBox" type="search" placeholder="Search name, roll number, branch…">
          <span class="muted small" id="detailCount"></span>
        </div>
        <div class="table-scroll">
          <table id="attTable">
            <thead>
              <tr>
                <th>#</th><th>Name</th><th>College ID</th><th>Year</th><th>Roll no</th>
                <th>Branch</th><th>Mobile</th><th>Email</th><th>Marked at (IST)</th>
              </tr>
            </thead>
            <tbody></tbody>
          </table>
        </div>
        <p class="empty hidden" id="detailEmpty">No attendance yet for this session.</p>
      </section>

      <p class="footnote">Keep this admin link private. Anyone with it can see and download attendance.</p>
    </main>
    <script>window.ADMIN_TOKEN = ${JSON.stringify(token)};</script>
    <script src="/admin.js?v=3"></script>`
  });
}

function qrPage(session, dataUrl, url) {
  return layout({
    title: `QR · ${session.title}`,
    body: `
    <main class="wrap narrow qr-page">
      <section class="card qr-card">
        <div class="brand"><span class="brand-mark">QR</span><span>SKIT Attendance</span></div>
        <h1>${esc(session.title)}</h1>
        <p class="session-meta"><span class="pill">${esc(fmtDate(session.date))}</span></p>
        <img class="qr-img" src="${dataUrl}" alt="Attendance QR code" width="360" height="360">
        <p class="muted small">Scan with any phone camera to open the attendance form.</p>
        <p class="url-box">${esc(url)}</p>
        <button class="btn ghost" type="button" onclick="window.print()">Print this page</button>
      </section>
    </main>`
  });
}

module.exports = {
  esc,
  fmtDate,
  fmtDateTime,
  landingPage,
  studentPage,
  notFoundPage,
  adminPage,
  qrPage
};

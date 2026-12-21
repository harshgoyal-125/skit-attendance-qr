(function () {
  var TOKEN = window.ADMIN_TOKEN;
  var API = '/api/admin/' + TOKEN;
  var sessions = [];
  var current = null;

  var els = {
    form: document.getElementById('sessionForm'),
    title: document.getElementById('sTitle'),
    date: document.getElementById('sDate'),
    branch: document.getElementById('sBranch'),
    grid: document.getElementById('sessions'),
    empty: document.getElementById('emptyState'),
    detail: document.getElementById('detailCard'),
    detailTitle: document.getElementById('detailTitle'),
    detailMeta: document.getElementById('detailMeta'),
    detailCsv: document.getElementById('detailCsv'),
    detailClose: document.getElementById('detailClose'),
    detailCount: document.getElementById('detailCount'),
    detailEmpty: document.getElementById('detailEmpty'),
    tbody: document.querySelector('#attTable tbody'),
    search: document.getElementById('searchBox'),
    exportAll: document.getElementById('exportAll'),
    refresh: document.getElementById('refreshBtn')
  };

  els.exportAll.href = '/admin/' + TOKEN + '/export.csv?session=all';

  function todayIST() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  }
  els.date.value = todayIST();

  function fmtDate(d) {
    if (!d) return '';
    var parts = String(d).split('-');
    if (parts.length !== 3) return d;
    var dt = new Date(Date.UTC(+parts[0], +parts[1] - 1, +parts[2]));
    return dt.toLocaleDateString('en-IN', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' });
  }

  function fmtTime(iso) {
    if (!iso) return '';
    return new Date(iso).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true
    });
  }

  function api(path, opts) {
    return fetch(API + path, opts).then(function (r) {
      return r.json().then(function (b) {
        if (!r.ok) throw new Error(b.error || 'Request failed');
        return b;
      });
    });
  }

  function render() {
    els.grid.innerHTML = '';
    els.empty.classList.toggle('hidden', sessions.length > 0);
    sessions.forEach(function (s) {
      var card = document.createElement('div');
      card.className = 'card session-card';
      var badge = s.open === false ? '<span class="badge closed">Closed</span>' : '<span class="badge">Open</span>';
      card.innerHTML =
        '<h3>' + esc(s.title) + '</h3>' +
        '<div class="meta">' + fmtDate(s.date) + ' · ' + esc(s.branch || 'All') + ' · ' + s.count + ' marked ' + badge + '</div>' +
        '<div class="actions">' +
        '<button class="btn ghost small" data-act="view">View</button>' +
        '<a class="btn ghost small" target="_blank" rel="noopener" href="/admin/' + TOKEN + '/qr/' + encodeURIComponent(s.code) + '">QR</a>' +
        '<button class="btn ghost small" data-act="copy">Copy link</button>' +
        '<a class="btn ghost small" href="/admin/' + TOKEN + '/export.csv?session=' + encodeURIComponent(s.id) + '">CSV</a>' +
        '<button class="btn ghost small" data-act="toggle">' + (s.open === false ? 'Reopen' : 'Close') + '</button>' +
        '<button class="btn danger small" data-act="delete">Delete</button>' +
        '</div>';
      card.querySelector('[data-act="view"]').addEventListener('click', function () { openDetail(s.id); });
      card.querySelector('[data-act="copy"]').addEventListener('click', function () {
        var url = location.origin + '/s/' + s.code;
        copy(url).then(function () { flash(card, 'Link copied'); });
      });
      card.querySelector('[data-act="toggle"]').addEventListener('click', function () {
        api('/sessions/' + s.id, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ open: s.open === false })
        }).then(load).catch(function (e) { alert(e.message); });
      });
      card.querySelector('[data-act="delete"]').addEventListener('click', function () {
        if (!confirm('Delete "' + s.title + '" and its ' + s.count + ' attendance records? This cannot be undone.')) return;
        api('/sessions/' + s.id, { method: 'DELETE' }).then(function () {
          if (current === s.id) { current = null; els.detail.classList.add('hidden'); }
          load();
        }).catch(function (e) { alert(e.message); });
      });
      els.grid.appendChild(card);
    });
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    var ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    document.execCommand('copy'); document.body.removeChild(ta);
    return Promise.resolve();
  }

  function flash(node, msg) {
    var t = document.createElement('div');
    t.className = 'muted small';
    t.textContent = msg;
    node.appendChild(t);
    setTimeout(function () { t.remove(); }, 1500);
  }

  function load() {
    return api('/sessions').then(function (b) {
      sessions = b.sessions || [];
      render();
      if (current) openDetail(current, true);
    }).catch(function (e) { alert(e.message); });
  }

  function openDetail(id, silent) {
    current = id;
    api('/sessions/' + id + '/attendance').then(function (b) {
      var s = b.session;
      els.detail.classList.remove('hidden');
      els.detailTitle.textContent = s.title;
      els.detailMeta.textContent = fmtDate(s.date) + ' · ' + (s.branch || 'All') + ' · session code ' + s.code;
      els.detailCsv.href = '/admin/' + TOKEN + '/export.csv?session=' + encodeURIComponent(s.id);
      els.detailClose.textContent = s.open === false ? 'Reopen session' : 'Close session';
      els.detailClose.onclick = function () {
        api('/sessions/' + s.id, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ open: s.open === false })
        }).then(load).catch(function (e) { alert(e.message); });
      };
      els.search.value = '';
      drawRows(b.rows);
      if (!silent) els.detail.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }).catch(function (e) { alert(e.message); });
  }

  var rowsCache = [];
  function drawRows(rows) {
    rowsCache = rows;
    els.detailCount.textContent = rows.length + ' student' + (rows.length === 1 ? '' : 's');
    els.detailEmpty.classList.toggle('hidden', rows.length > 0);
    els.tbody.innerHTML = '';
    rows.forEach(function (r, i) {
      var tr = document.createElement('tr');
      tr.innerHTML =
        '<td>' + (i + 1) + '</td>' +
        '<td>' + esc(r.name) + '</td>' +
        '<td>' + esc(r.collegeId) + '</td>' +
        '<td>' + esc(r.year) + '</td>' +
        '<td>' + esc(r.rollNumber) + '</td>' +
        '<td>' + esc(r.branch) + '</td>' +
        '<td>' + esc(r.mobile) + '</td>' +
        '<td>' + esc(r.email) + '</td>' +
        '<td>' + fmtTime(r.createdAt) + '</td>';
      els.tbody.appendChild(tr);
    });
  }

  els.search.addEventListener('input', function () {
    var q = els.search.value.trim().toLowerCase();
    if (!q) return drawRows(rowsCache);
    drawRows(rowsCache.filter(function (r) {
      return [r.name, r.collegeId, r.rollNumber, r.branch, r.email, r.mobile].join(' ').toLowerCase().indexOf(q) !== -1;
    }));
  });

  els.form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var payload = { title: els.title.value.trim(), date: els.date.value, branch: els.branch.value };
    if (!payload.title) { els.title.focus(); return; }
    api('/sessions', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    }).then(function (b) {
      els.title.value = '';
      return load().then(function () { openDetail(b.session.id); });
    }).catch(function (e) { alert(e.message); });
  });

  els.refresh.addEventListener('click', function () { load(); });

  load();
})();

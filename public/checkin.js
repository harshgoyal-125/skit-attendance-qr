(function () {
  var SESSION = window.SESSION || {};
  var form = document.getElementById('checkinForm');
  if (!form) return;

  var FIELDS = ['name', 'collegeId', 'year', 'rollNumber', 'branch', 'mobile', 'email'];
  var KEY = 'skit_marked_' + SESSION.code;

  var submitBtn = document.getElementById('submitBtn');
  var note = document.getElementById('formNote');
  var successCard = document.getElementById('successCard');

  function clearErrors() {
    FIELDS.forEach(function (f) {
      var el = form.querySelector('[data-for="' + f + '"]');
      if (el) el.textContent = '';
      var input = form.querySelector('[name="' + f + '"]');
      if (input) input.classList.remove('invalid');
    });
  }

  function showErrors(fields) {
    Object.keys(fields || {}).forEach(function (f) {
      var el = form.querySelector('[data-for="' + f + '"]');
      if (el) el.textContent = fields[f];
      var input = form.querySelector('[name="' + f + '"]');
      if (input) input.classList.add('invalid');
    });
    var first = Object.keys(fields || {})[0];
    var input = first && form.querySelector('[name="' + first + '"]');
    if (input) input.focus();
  }

  function setNote(msg) { if (note) note.textContent = msg || ''; }

  function alreadyMarked(name, at) {
    form.classList.add('hidden');
    successCard.classList.remove('hidden');
    document.getElementById('successWho').textContent = name ? name + ', your attendance is recorded.' : 'Your attendance is recorded.';
    document.getElementById('successWhen').textContent = at ? 'Marked at ' + at : '';
    var again = document.getElementById('againBtn');
    if (again) again.classList.add('hidden');
  }

  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && saved.name) alreadyMarked(saved.name, saved.at);
  } catch (e) {}

  var againBtn = document.getElementById('againBtn');
  if (againBtn) {
    againBtn.addEventListener('click', function () {
      successCard.classList.add('hidden');
      form.classList.remove('hidden');
      form.reset();
      clearErrors();
      setNote('');
      try { localStorage.removeItem(KEY); } catch (e) {}
      var first = form.querySelector('[name="name"]');
      if (first) first.focus();
    });
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    clearErrors();
    setNote('');

    var payload = { code: SESSION.code };
    FIELDS.forEach(function (f) {
      var input = form.querySelector('[name="' + f + '"]');
      payload[f] = input ? input.value : '';
    });

    var email = String(payload.email || '').trim().toLowerCase();
    if (email && !/^b[a-z0-9._%+-]*@skit\.ac\.in$/.test(email)) {
      showErrors({ email: 'Email must start with "b" and end with @skit.ac.in.' });
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting…';

    fetch('/api/checkin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(function (res) {
        return res.json().then(function (body) { return { status: res.status, body: body }; });
      })
      .then(function (out) {
        if (out.status === 200 && out.body.ok) {
          var at = new Date(out.body.at).toLocaleString('en-IN', {
            timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true
          });
          try { localStorage.setItem(KEY, JSON.stringify({ name: out.body.name, at: at })); } catch (e) {}
          form.classList.add('hidden');
          successCard.classList.remove('hidden');
          document.getElementById('successWho').textContent = out.body.name + ', your attendance is recorded.';
          document.getElementById('successWhen').textContent = 'Marked at ' + at + ' IST · ' + (out.body.count || 0) + ' students marked so far';
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else if (out.status === 409) {
          showErrors(out.body.fields || {});
          setNote(out.body.error || '');
          try { localStorage.setItem(KEY, JSON.stringify({ name: payload.name, at: '' })); } catch (e) {}
        } else if (out.body && out.body.fields) {
          showErrors(out.body.fields);
          setNote(out.body.error || '');
        } else {
          setNote((out.body && out.body.error) || 'Could not submit. Check your connection and try again.');
        }
      })
      .catch(function () {
        setNote('Could not reach the server. Check your connection and try again.');
      })
      .then(function () {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit attendance';
      });
  });

  var mobile = form.querySelector('[name="mobile"]');
  if (mobile) {
    mobile.addEventListener('input', function () {
      mobile.value = mobile.value.replace(/[^0-9]/g, '').slice(0, 10);
    });
  }
  var emailInput = form.querySelector('[name="email"]');
  if (emailInput) {
    emailInput.addEventListener('blur', function () {
      emailInput.value = emailInput.value.trim().toLowerCase();
    });
  }
  var cid = form.querySelector('[name="collegeId"]');
  if (cid) {
    cid.addEventListener('blur', function () { cid.value = cid.value.trim().toUpperCase(); });
  }
  var roll = form.querySelector('[name="rollNumber"]');
  if (roll) {
    roll.addEventListener('blur', function () { roll.value = roll.value.trim().toUpperCase(); });
  }
})();

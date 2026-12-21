'use strict';

const EMAIL_RE = /^b[a-z0-9._%+-]*@skit\.ac\.in$/i;
const BRANCHES = ['CE', 'CSE', 'CSE (AI)', 'CSE (DS)', 'CSE (IoT)', 'EE', 'ECE', 'IT', 'ME'];

function clean(s) {
  return typeof s === 'string' ? s.trim().replace(/\s+/g, ' ') : '';
}

function validateCheckin(body) {
  const errors = {};
  const name = clean(body.name);
  if (!/^[A-Za-z][A-Za-z .'-]{2,59}$/.test(name)) {
    errors.name = 'Enter your full name using letters only (3-60 characters).';
  }

  const collegeId = clean(body.collegeId).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[A-Z0-9]{4,20}$/.test(collegeId)) {
    errors.collegeId = 'College ID should be 4-20 letters or digits (e.g. B2412XX).';
  }

  const year = String(body.year || '').trim();
  if (!['1', '2', '3', '4'].includes(year)) {
    errors.year = 'Select your year.';
  }

  const rollNumber = clean(body.rollNumber).toUpperCase().replace(/\s+/g, '');
  if (!/^[A-Z0-9/-]{1,20}$/.test(rollNumber)) {
    errors.rollNumber = 'Enter your roll number (letters, digits, / or -).';
  }

  const branchInput = clean(body.branch);
  const branch = BRANCHES.find((b) => b.toLowerCase() === branchInput.toLowerCase()) || '';
  if (!branch) {
    errors.branch = 'Select your branch.';
  }

  let mobile = clean(body.mobile).replace(/[^0-9]/g, '');
  if (mobile.length === 12 && mobile.startsWith('91')) mobile = mobile.slice(2);
  if (!/^[6-9][0-9]{9}$/.test(mobile)) {
    errors.mobile = 'Enter a valid 10-digit mobile number.';
  }

  const email = clean(body.email).toLowerCase();
  if (!EMAIL_RE.test(email)) {
    errors.email = 'Email must start with "b" and end with @skit.ac.in (e.g. b2412XX@skit.ac.in).';
  }

  return {
    ok: Object.keys(errors).length === 0,
    errors,
    data: {
      name,
      collegeId,
      year: Number(year),
      rollNumber,
      branch,
      mobile,
      email
    }
  };
}

module.exports = { validateCheckin, BRANCHES, EMAIL_RE };

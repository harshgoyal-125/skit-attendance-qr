'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function newId() {
  return crypto.randomBytes(9).toString('hex');
}

function newCode() {
  const bytes = crypto.randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i += 1) out += ID_ALPHABET[bytes[i] % ID_ALPHABET.length];
  return out;
}

let impl = null;

async function init() {
  const uri = process.env.MONGODB_URI;
  if (uri) {
    const { MongoClient } = require('mongodb');
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
    await client.connect();
    const db = client.db(process.env.MONGODB_DB || 'skit_attendance');
    const sessions = db.collection('sessions');
    const attendance = db.collection('attendance');
    await sessions.createIndex({ id: 1 }, { unique: true });
    await sessions.createIndex({ code: 1 }, { unique: true });
    // One submission per student per session. Drop the old single-field unique
    // indexes if they are still there, then make sure the composite ones exist.
    // Idempotent, and it never touches the attendance rows themselves.
    for (const name of ['collegeId_1', 'email_1']) {
      try {
        await attendance.dropIndex(name);
        console.log(`Dropped old unique index ${name}`);
      } catch (err) {
        if (!err || (err.codeName !== 'IndexNotFound' && err.code !== 27)) throw err;
      }
    }
    await attendance.createIndex({ sessionId: 1, collegeId: 1 }, { unique: true });
    await attendance.createIndex({ sessionId: 1, email: 1 }, { unique: true });
    impl = mongoImpl(sessions, attendance);
    impl.kind = 'mongo';
  } else {
    impl = fileImpl(process.env.DATA_FILE || path.join(__dirname, '..', 'data', 'db.json'));
    impl.kind = 'file';
  }
  return impl;
}

/* ---------------- MongoDB backend ---------------- */

function mongoImpl(sessions, attendance) {
  return {
    async listSessions() {
      const list = await sessions.find({}).sort({ createdAt: -1 }).toArray();
      const counts = await attendance
        .aggregate([{ $group: { _id: '$sessionId', n: { $sum: 1 } } }])
        .toArray();
      const map = new Map(counts.map((c) => [c._id, c.n]));
      return list.map((s) => ({ ...strip(s), count: map.get(s.id) || 0 }));
    },
    async getSessionByCode(code) {
      const s = await sessions.findOne({ code: String(code || '').toUpperCase() });
      return s ? strip(s) : null;
    },
    async getSessionById(id) {
      const s = await sessions.findOne({ id });
      return s ? strip(s) : null;
    },
    async createSession(doc) {
      const session = {
        id: newId(),
        code: newCode(),
        title: doc.title,
        date: doc.date,
        branch: doc.branch || 'All',
        open: true,
        createdAt: new Date().toISOString()
      };
      await sessions.insertOne({ ...session });
      return session;
    },
    async updateSession(id, patch) {
      const clean = {};
      if (typeof patch.open === 'boolean') clean.open = patch.open;
      if (typeof patch.title === 'string') clean.title = patch.title;
      if (Object.keys(clean).length) await sessions.updateOne({ id }, { $set: clean });
      return this.getSessionById(id);
    },
    async deleteSession(id) {
      await sessions.deleteOne({ id });
      await attendance.deleteMany({ sessionId: id });
      return true;
    },
    async addAttendance(doc) {
      try {
        await attendance.insertOne({ ...doc });
        return { ok: true };
      } catch (err) {
        if (err && err.code === 11000) {
          const key = err.keyPattern || {};
          return { ok: false, duplicate: key.email ? 'email' : 'collegeId' };
        }
        throw err;
      }
    },
    async listAttendance(sessionId) {
      const q = sessionId ? { sessionId } : {};
      return attendance.find(q).sort({ createdAt: 1 }).toArray();
    },
    async countAttendance(sessionId) {
      return attendance.countDocuments({ sessionId });
    }
  };
}

function strip(doc) {
  if (!doc) return doc;
  const { _id, ...rest } = doc;
  return rest;
}

/* ---------------- File backend (local dev only) ---------------- */

function fileImpl(file) {
  let state = { sessions: [], attendance: [] };
  if (fs.existsSync(file)) {
    try {
      state = JSON.parse(fs.readFileSync(file, 'utf8'));
      state.sessions = state.sessions || [];
      state.attendance = state.attendance || [];
    } catch (e) {
      state = { sessions: [], attendance: [] };
    }
  }
  function persist() {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
    fs.renameSync(tmp, file);
  }
  return {
    async listSessions() {
      return state.sessions
        .slice()
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .map((s) => ({ ...s, count: state.attendance.filter((a) => a.sessionId === s.id).length }));
    },
    async getSessionByCode(code) {
      const c = String(code || '').toUpperCase();
      const s = state.sessions.find((x) => x.code === c);
      return s ? { ...s } : null;
    },
    async getSessionById(id) {
      const s = state.sessions.find((x) => x.id === id);
      return s ? { ...s } : null;
    },
    async createSession(doc) {
      const session = {
        id: newId(),
        code: newCode(),
        title: doc.title,
        date: doc.date,
        branch: doc.branch || 'All',
        open: true,
        createdAt: new Date().toISOString()
      };
      state.sessions.push(session);
      persist();
      return { ...session };
    },
    async updateSession(id, patch) {
      const s = state.sessions.find((x) => x.id === id);
      if (!s) return null;
      if (typeof patch.open === 'boolean') s.open = patch.open;
      if (typeof patch.title === 'string') s.title = patch.title;
      persist();
      return { ...s };
    },
    async deleteSession(id) {
      state.sessions = state.sessions.filter((x) => x.id !== id);
      state.attendance = state.attendance.filter((a) => a.sessionId !== id);
      persist();
      return true;
    },
    async addAttendance(doc) {
      const sameSession = state.attendance.filter((a) => a.sessionId === doc.sessionId);
      if (sameSession.some((a) => a.collegeId === doc.collegeId)) {
        return { ok: false, duplicate: 'collegeId' };
      }
      if (sameSession.some((a) => a.email === doc.email)) {
        return { ok: false, duplicate: 'email' };
      }
      state.attendance.push({ ...doc });
      persist();
      return { ok: true };
    },
    async listAttendance(sessionId) {
      const rows = sessionId ? state.attendance.filter((a) => a.sessionId === sessionId) : state.attendance.slice();
      return rows.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    },
    async countAttendance(sessionId) {
      return state.attendance.filter((a) => a.sessionId === sessionId).length;
    }
  };
}

module.exports = {
  init,
  get store() {
    return impl;
  }
};

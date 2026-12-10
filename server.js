'use strict';
/* Kinship - a blood donation network.
   Zero dependencies: Node built-in http module + a small JSON store. */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PORT = Number(process.env.PORT) || 3000;
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_FILE = path.join(ROOT, 'data', 'db.json');

const GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
// A recipient group can accept red cells from these donor groups.
const ACCEPTS = {
  'A+': ['A+', 'A-', 'O+', 'O-'],
  'A-': ['A-', 'O-'],
  'B+': ['B+', 'B-', 'O+', 'O-'],
  'B-': ['B-', 'O-'],
  'AB+': ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
  'AB-': ['A-', 'B-', 'AB-', 'O-'],
  'O+': ['O+', 'O-'],
  'O-': ['O-']
};
const URGENCIES = ['routine', 'urgent', 'critical'];
const STAFF_INVITE = process.env.STAFF_INVITE || 'KINSHIP-2026';
const DONATION_GAP_DAYS = 56;

/* ---------- store ---------- */

const uid = () => crypto.randomUUID();
const isoDaysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString();

function makeHash(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const key = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return { salt, key };
}

function checkHash(password, rec) {
  if (!rec || !rec.salt || !rec.key) return false;
  const key = crypto.scryptSync(String(password), rec.salt, 64).toString('hex');
  const a = Buffer.from(key, 'hex');
  const b = Buffer.from(rec.key, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function seed() {
  const staffId = uid();
  const marcus = uid();
  const priya = uid();
  const tomas = uid();
  const alina = uid();
  const sam = uid();

  const users = [
    {
      id: staffId, name: 'Nadia Rahman', email: 'staff@kinship.test', role: 'staff',
      password: makeHash('staff1234'), bloodGroup: 'O+', city: 'Riverside',
      phone: '+1 555 0100', donorOptIn: false, createdAt: isoDaysAgo(120)
    },
    {
      id: marcus, name: 'Marcus Lee', email: 'marcus@kinship.test', role: 'member',
      password: makeHash('member1234'), bloodGroup: 'A+', city: 'Riverside',
      phone: '+1 555 0142', donorOptIn: true, lastPledgeAt: isoDaysAgo(74), createdAt: isoDaysAgo(90)
    },
    {
      id: priya, name: 'Priya Nair', email: 'priya@kinship.test', role: 'member',
      password: makeHash('member1234'), bloodGroup: 'O-', city: 'Hilltown',
      phone: '+1 555 0188', donorOptIn: true, lastPledgeAt: isoDaysAgo(12), createdAt: isoDaysAgo(70)
    },
    {
      id: tomas, name: 'Tomas Ortega', email: 'tomas@kinship.test', role: 'member',
      password: makeHash('member1234'), bloodGroup: 'B+', city: 'Riverside',
      phone: '+1 555 0173', donorOptIn: true, lastPledgeAt: null, createdAt: isoDaysAgo(45)
    },
    {
      id: alina, name: 'Alina Weber', email: 'alina@kinship.test', role: 'member',
      password: makeHash('member1234'), bloodGroup: 'AB-', city: 'Northgate',
      phone: '+1 555 0199', donorOptIn: true, lastPledgeAt: isoDaysAgo(95), createdAt: isoDaysAgo(60)
    },
    {
      id: sam, name: 'Sam Okafor', email: 'sam@kinship.test', role: 'member',
      password: makeHash('member1234'), bloodGroup: 'O+', city: 'Hilltown',
      phone: '+1 555 0121', donorOptIn: false, lastPledgeAt: null, createdAt: isoDaysAgo(20)
    }
  ];

  const inventory = [
    { group: 'A+', units: 6 }, { group: 'A-', units: 2 },
    { group: 'B+', units: 4 }, { group: 'B-', units: 1 },
    { group: 'AB+', units: 3 }, { group: 'AB-', units: 1 },
    { group: 'O+', units: 7 }, { group: 'O-', units: 2 }
  ];

  const requests = [
    {
      id: uid(), requesterId: tomas, patient: 'Lucia Ortega', age: 34, bloodGroup: 'O-',
      units: 2, hospital: 'St. Mary General', city: 'Riverside', urgency: 'critical',
      note: 'Surgery scheduled within 24 hours.', contact: '+1 555 0173',
      status: 'pending', createdAt: isoDaysAgo(0)
    },
    {
      id: uid(), requesterId: alina, patient: 'Elias Weber', age: 61, bloodGroup: 'A+',
      units: 1, hospital: 'Northgate Clinic', city: 'Northgate', urgency: 'urgent',
      note: 'Ongoing treatment, one unit needed this week.', contact: '+1 555 0199',
      status: 'pending', createdAt: isoDaysAgo(1)
    },
    {
      id: uid(), requesterId: priya, patient: 'Ravi Nair', age: 45, bloodGroup: 'B-',
      units: 2, hospital: 'Hilltown Medical', city: 'Hilltown', urgency: 'urgent',
      note: '', contact: '+1 555 0188', status: 'approved',
      createdAt: isoDaysAgo(9), decidedAt: isoDaysAgo(8)
    }
  ];

  const pledges = [
    {
      id: uid(), donorId: marcus, bloodGroup: 'A+', units: 1, healthy: true,
      note: 'Free on Saturday morning.', status: 'pending', createdAt: isoDaysAgo(1)
    },
    {
      id: uid(), donorId: alina, bloodGroup: 'AB-', units: 1, healthy: true,
      note: '', status: 'approved', createdAt: isoDaysAgo(30), decidedAt: isoDaysAgo(28)
    }
  ];

  return {
    users, inventory, requests, pledges,
    activity: [
      { id: uid(), userId: null, at: isoDaysAgo(0), text: 'Urgent O- request opened at St. Mary General.' },
      { id: uid(), userId: marcus, at: isoDaysAgo(1), text: 'Marcus Lee logged a pledge for 1 unit of A+.' },
      { id: uid(), userId: null, at: isoDaysAgo(8), text: 'Request for Ravi Nair was approved and 2 units left the shelf.' }
    ]
  };
}

function load() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch {
    const fresh = seed();
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(fresh, null, 2));
    return fresh;
  }
}

let db = load();
let sessions = new Map();

function save() {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
}

function log(text, userId = null) {
  db.activity.unshift({ id: uid(), userId, at: new Date().toISOString(), text });
  db.activity = db.activity.slice(0, 100);
  save();
}

/* ---------- helpers ---------- */

function json(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 200000) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); }
      catch { reject(new Error('Invalid JSON')); }
    });
    req.on('error', reject);
  });
}

function tokenFrom(req) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const [key, value] = part.trim().split('=');
    if (key === 'session' && value) return value;
  }
  return null;
}

function currentUser(req) {
  const token = tokenFrom(req);
  if (!token) return null;
  const userId = sessions.get(token);
  if (!userId) return null;
  return db.users.find((u) => u.id === userId) || null;
}

function startSession(res, userId) {
  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, userId);
  res.setHeader('Set-Cookie', `session=${token}; HttpOnly; Path=/; SameSite=Lax`);
}

function publicUser(user) {
  return {
    id: user.id, name: user.name, email: user.email, role: user.role,
    bloodGroup: user.bloodGroup, city: user.city, phone: user.phone,
    donorOptIn: !!user.donorOptIn, lastPledgeAt: user.lastPledgeAt || null,
    createdAt: user.createdAt
  };
}

function stockOf(group) {
  return db.inventory.find((row) => row.group === group);
}

function isEligible(user) {
  if (!user.lastPledgeAt) return true;
  return Date.now() - new Date(user.lastPledgeAt).getTime() > DONATION_GAP_DAYS * 86400000;
}

function compatibleDonors(request) {
  const accepted = ACCEPTS[request.bloodGroup] || [];
  return db.users
    .filter((u) => u.role === 'member' && u.donorOptIn && accepted.includes(u.bloodGroup))
    .map((u) => ({
      id: u.id, name: u.name, bloodGroup: u.bloodGroup, city: u.city,
      phone: u.phone, eligible: isEligible(u), lastPledgeAt: u.lastPledgeAt || null,
      sameCity: u.city === request.city
    }))
    .sort((a, b) => Number(b.sameCity) - Number(a.sameCity) || Number(b.eligible) - Number(a.eligible));
}

function visiblePhone(phone, viewer, ownerId) {
  if (!phone) return null;
  if (viewer && (viewer.role === 'staff' || viewer.id === ownerId)) return phone;
  return phone.replace(/\d(?=\d{2})/g, '•');
}

function requestView(row, viewer) {
  const owner = db.users.find((u) => u.id === row.requesterId);
  return {
    id: row.id, patient: row.patient, age: row.age, bloodGroup: row.bloodGroup,
    units: row.units, hospital: row.hospital, city: row.city, urgency: row.urgency,
    note: row.note, status: row.status, createdAt: row.createdAt,
    decidedAt: row.decidedAt || null,
    owner: owner ? owner.name : 'Unknown',
    contact: row.status === 'pending' || row.status === 'approved'
      ? visiblePhone(row.contact, viewer, row.requesterId) : null,
    matches: row.status === 'pending' ? compatibleDonors(row).length : 0,
    isMine: !!(viewer && viewer.id === row.requesterId)
  };
}

function pledgeView(row) {
  const donor = db.users.find((u) => u.id === row.donorId);
  return {
    id: row.id, donor: donor ? donor.name : 'Unknown',
    bloodGroup: row.bloodGroup, units: row.units, healthy: !!row.healthy,
    note: row.note, status: row.status, createdAt: row.createdAt,
    decidedAt: row.decidedAt || null
  };
}

function openBoard() {
  return db.requests
    .filter((r) => r.status === 'pending' && (r.urgency === 'urgent' || r.urgency === 'critical'))
    .sort((a, b) => (a.urgency === b.urgency ? new Date(b.createdAt) - new Date(a.createdAt) : a.urgency === 'critical' ? -1 : 1))
    .slice(0, 8)
    .map((r) => ({
      id: r.id, patient: r.patient, age: r.age, bloodGroup: r.bloodGroup,
      units: r.units, hospital: r.hospital, city: r.city, urgency: r.urgency,
      note: r.note, createdAt: r.createdAt, matches: compatibleDonors(r).length
    }));
}

/* ---------- API ---------- */

async function handleApi(req, res, url) {
  const pathname = url.pathname;
  const viewer = currentUser(req);
  const method = req.method;

  if (pathname === '/api/me' && method === 'GET') {
    return json(res, 200, { user: viewer ? publicUser(viewer) : null });
  }

  if (pathname === '/api/summary' && method === 'GET') {
    return json(res, 200, {
      inventory: db.inventory.map((row) => ({ ...row, low: row.units <= 3 })),
      totalUnits: db.inventory.reduce((sum, row) => sum + row.units, 0),
      donorsReady: db.users.filter((u) => u.role === 'member' && u.donorOptIn && isEligible(u)).length,
      members: db.users.filter((u) => u.role === 'member').length,
      open: openBoard()
    });
  }

  if (pathname === '/api/compatibility' && method === 'GET') {
    const recipient = url.searchParams.get('recipient') || '';
    if (!GROUPS.includes(recipient)) return json(res, 400, { error: 'Pick a valid blood group.' });
    return json(res, 200, {
      recipient,
      accepts: ACCEPTS[recipient],
      givesTo: GROUPS.filter((g) => ACCEPTS[g].includes(recipient))
    });
  }

  if (pathname === '/api/auth/signup' && method === 'POST') {
    const body = await readBody(req);
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const bloodGroup = String(body.bloodGroup || '');
    const city = String(body.city || '').trim();
    const phone = String(body.phone || '').trim();
    const invite = String(body.inviteCode || '').trim();

    if (name.length < 2) return json(res, 400, { error: 'Please enter your full name.' });
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json(res, 400, { error: 'Please enter a valid email.' });
    if (password.length < 6) return json(res, 400, { error: 'Use a password of at least 6 characters.' });
    if (!GROUPS.includes(bloodGroup)) return json(res, 400, { error: 'Please pick your blood group.' });
    if (city.length < 2) return json(res, 400, { error: 'Please enter your city.' });
    if (db.users.some((u) => u.email === email)) return json(res, 409, { error: 'An account with this email already exists.' });

    const role = invite && invite === STAFF_INVITE ? 'staff' : 'member';
    const user = {
      id: uid(), name, email, role, password: makeHash(password), bloodGroup, city, phone,
      donorOptIn: body.donorOptIn !== false && role === 'member',
      lastPledgeAt: null, createdAt: new Date().toISOString()
    };
    db.users.push(user);
    save();
    startSession(res, user.id);
    log(`${name} joined the network as a ${role === 'staff' ? 'desk volunteer' : 'member'}.`, user.id);
    return json(res, 201, { user: publicUser(user) });
  }

  if (pathname === '/api/auth/login' && method === 'POST') {
    const body = await readBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const user = db.users.find((u) => u.email === email);
    if (!user || !checkHash(password, user.password)) {
      return json(res, 401, { error: 'Email and password do not match.' });
    }
    startSession(res, user.id);
    return json(res, 200, { user: publicUser(user) });
  }

  if (pathname === '/api/auth/logout' && method === 'POST') {
    const token = tokenFrom(req);
    if (token) sessions.delete(token);
    res.setHeader('Set-Cookie', 'session=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax');
    return json(res, 200, { ok: true });
  }

  if (!viewer) return json(res, 401, { error: 'Please sign in first.' });

  if (pathname === '/api/me' && method === 'PATCH') {
    const body = await readBody(req);
    if ('donorOptIn' in body) {
      if (viewer.role !== 'member') return json(res, 400, { error: 'Only members can give blood.' });
      viewer.donorOptIn = !!body.donorOptIn;
    }
    if ('city' in body) {
      const city = String(body.city || '').trim();
      if (city.length < 2) return json(res, 400, { error: 'Please enter a valid city.' });
      viewer.city = city;
    }
    if ('phone' in body) viewer.phone = String(body.phone || '').trim();
    save();
    return json(res, 200, { user: publicUser(viewer) });
  }

  if (pathname === '/api/dashboard' && method === 'GET') {
    const inventory = db.inventory.map((row) => ({ ...row, low: row.units <= 3 }));
    if (viewer.role === 'staff') {
      const pendingRequests = db.requests
        .filter((r) => r.status === 'pending')
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .map((r) => requestView(r, viewer));
      const pendingPledges = db.pledges
        .filter((p) => p.status === 'pending')
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .map(pledgeView);
      const matches = {};
      for (const row of db.requests.filter((r) => r.status === 'pending')) {
        matches[row.id] = compatibleDonors(row);
      }
      return json(res, 200, {
        role: 'staff',
        user: publicUser(viewer),
        inventory,
        totals: {
          units: db.inventory.reduce((sum, row) => sum + row.units, 0),
          members: db.users.filter((u) => u.role === 'member').length,
          readyDonors: db.users.filter((u) => u.role === 'member' && u.donorOptIn && isEligible(u)).length,
          pendingRequests: pendingRequests.length,
          pendingPledges: pendingPledges.length,
          approvedRequests: db.requests.filter((r) => r.status === 'approved').length
        },
        low: inventory.filter((row) => row.low).map((row) => row.group),
        pendingRequests, pendingPledges, matches,
        activity: db.activity.slice(0, 12)
      });
    }

    const mine = db.requests.filter((r) => r.requesterId === viewer.id);
    const myPledges = db.pledges.filter((p) => p.donorId === viewer.id);
    return json(res, 200, {
      role: 'member',
      user: publicUser(viewer),
      inventory,
      stats: {
        open: mine.filter((r) => r.status === 'pending').length,
        approved: mine.filter((r) => r.status === 'approved').length,
        pledged: myPledges.filter((p) => p.status !== 'rejected').reduce((sum, p) => sum + p.units, 0) + 0,
        matches: mine.filter((r) => r.status === 'pending').reduce((sum, r) => sum + compatibleDonors(r).length, 0)
      },
      eligible: isEligible(viewer),
      requests: mine
        .slice()
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .map((r) => requestView(r, viewer)),
      pledges: myPledges
        .slice()
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .map(pledgeView),
      board: openBoard()
    });
  }

  if (pathname === '/api/requests' && method === 'POST') {
    const body = await readBody(req);
    const patient = String(body.patient || '').trim();
    const age = Number(body.age);
    const bloodGroup = String(body.bloodGroup || '');
    const units = Number(body.units);
    const hospital = String(body.hospital || '').trim();
    const city = String(body.city || '').trim();
    const urgency = String(body.urgency || 'routine');
    const note = String(body.note || '').trim().slice(0, 300);
    const contact = String(body.contact || viewer.phone || '').trim();

    if (patient.length < 2) return json(res, 400, { error: 'Enter the patient name.' });
    if (!Number.isInteger(age) || age < 1 || age > 120) return json(res, 400, { error: 'Enter an age between 1 and 120.' });
    if (!GROUPS.includes(bloodGroup)) return json(res, 400, { error: 'Pick a valid blood group.' });
    if (!Number.isInteger(units) || units < 1 || units > 6) return json(res, 400, { error: 'Choose 1 to 6 units.' });
    if (hospital.length < 2) return json(res, 400, { error: 'Enter the hospital name.' });
    if (city.length < 2) return json(res, 400, { error: 'Enter the city.' });
    if (!URGENCIES.includes(urgency)) return json(res, 400, { error: 'Pick a valid urgency level.' });

    const row = {
      id: uid(), requesterId: viewer.id, patient, age, bloodGroup, units, hospital, city,
      urgency, note, contact, status: 'pending', createdAt: new Date().toISOString()
    };
    db.requests.push(row);
    save();
    log(`${viewer.name} opened a ${urgency} request for ${units} unit(s) of ${bloodGroup}.`, viewer.id);
    return json(res, 201, { request: requestView(row, viewer) });
  }

  const match = pathname.match(/^\/api\/requests\/([^/]+)(?:\/(approve|reject|matches))?$/);
  if (match) {
    const row = db.requests.find((r) => r.id === match[1]);
    if (!row) return json(res, 404, { error: 'That request does not exist.' });
    const action = match[2];

    if (!action && method === 'DELETE') {
      if (row.requesterId !== viewer.id && viewer.role !== 'staff') return json(res, 403, { error: 'You can only cancel your own request.' });
      if (row.status !== 'pending') return json(res, 409, { error: 'Only a pending request can be cancelled.' });
      row.status = 'cancelled';
      row.decidedAt = new Date().toISOString();
      save();
      log(`Request for ${row.patient} was cancelled.`, viewer.id);
      return json(res, 200, { ok: true });
    }

    if (action === 'matches' && method === 'GET') {
      if (viewer.role !== 'staff' && viewer.id !== row.requesterId) return json(res, 403, { error: 'You cannot view these matches.' });
      return json(res, 200, {
        request: requestView(row, viewer),
        donors: row.bloodGroup && GROUPS.includes(row.bloodGroup) ? compatibleDonors(row) : []
      });
    }

    if ((action === 'approve' || action === 'reject') && method === 'POST') {
      if (viewer.role !== 'staff') return json(res, 403, { error: 'Only the desk can decide a request.' });
      if (row.status !== 'pending') return json(res, 409, { error: 'This request is already closed.' });

      if (action === 'reject') {
        row.status = 'rejected';
        row.decidedAt = new Date().toISOString();
        save();
        log(`Request for ${row.patient} was declined by the desk.`, viewer.id);
        return json(res, 200, { ok: true });
      }

      const stock = stockOf(row.bloodGroup);
      if (!stock || stock.units < row.units) {
        return json(res, 409, {
          error: `Not enough ${row.bloodGroup} on the shelf. Available: ${stock ? stock.units : 0} unit(s).`
        });
      }
      stock.units -= row.units;
      row.status = 'approved';
      row.decidedAt = new Date().toISOString();
      save();
      log(`${row.units} unit(s) of ${row.bloodGroup} released for ${row.patient}.`, viewer.id);
      return json(res, 200, { ok: true });
    }

    return json(res, 405, { error: 'Method not allowed.' });
  }

  if (pathname === '/api/pledges' && method === 'POST') {
    if (viewer.role !== 'member') return json(res, 403, { error: 'Only members can log a donation.' });
    const body = await readBody(req);
    const units = Number(body.units);
    const healthy = body.healthy === true;
    const note = String(body.note || '').trim().slice(0, 300);
    if (!viewer.bloodGroup) return json(res, 400, { error: 'Add your blood group before you pledge.' });
    if (!Number.isInteger(units) || units < 1 || units > 3) return json(res, 400, { error: 'Choose 1 to 3 units.' });
    if (!healthy) return json(res, 400, { error: 'Please confirm you feel well today.' });
    if (!isEligible(viewer)) {
      const next = new Date(new Date(viewer.lastPledgeAt).getTime() + DONATION_GAP_DAYS * 86400000);
      return json(res, 409, { error: `You gave blood recently. You can give again after ${next.toISOString().slice(0, 10)}.` });
    }
    const row = {
      id: uid(), donorId: viewer.id, bloodGroup: viewer.bloodGroup, units, healthy,
      note, status: 'pending', createdAt: new Date().toISOString()
    };
    db.pledges.push(row);
    save();
    log(`${viewer.name} offered ${units} unit(s) of ${viewer.bloodGroup}.`, viewer.id);
    return json(res, 201, { pledge: pledgeView(row) });
  }

  const pledgeMatch = pathname.match(/^\/api\/pledges\/([^/]+)\/(approve|reject)$/);
  if (pledgeMatch && method === 'POST') {
    if (viewer.role !== 'staff') return json(res, 403, { error: 'Only the desk can decide a donation.' });
    const row = db.pledges.find((p) => p.id === pledgeMatch[1]);
    if (!row) return json(res, 404, { error: 'That donation does not exist.' });
    if (row.status !== 'pending') return json(res, 409, { error: 'This donation is already closed.' });
    const donor = db.users.find((u) => u.id === row.donorId);
    if (pledgeMatch[2] === 'approve') {
      const stock = stockOf(row.bloodGroup);
      if (stock) stock.units += row.units;
      row.status = 'approved';
      row.decidedAt = new Date().toISOString();
      if (donor) donor.lastPledgeAt = new Date().toISOString();
      save();
      log(`${row.units} unit(s) of ${row.bloodGroup} added to the shelf.`, viewer.id);
    } else {
      row.status = 'rejected';
      row.decidedAt = new Date().toISOString();
      save();
      log(`A ${row.bloodGroup} donation offer was declined.`, viewer.id);
    }
    return json(res, 200, { ok: true });
  }

  if (pathname === '/api/inventory/adjust' && method === 'POST') {
    if (viewer.role !== 'staff') return json(res, 403, { error: 'Only the desk can change the stock.' });
    const body = await readBody(req);
    const group = String(body.group || '');
    const delta = Number(body.delta);
    if (!GROUPS.includes(group)) return json(res, 400, { error: 'Pick a valid blood group.' });
    if (!Number.isInteger(delta) || Math.abs(delta) > 10) return json(res, 400, { error: 'Invalid change.' });
    const stock = stockOf(group);
    const next = stock.units + delta;
    if (next < 0) return json(res, 409, { error: `Only ${stock.units} unit(s) of ${group} on the shelf.` });
    stock.units = next;
    save();
    log(`Desk adjusted ${group} stock by ${delta > 0 ? '+' : ''}${delta} unit(s).`, viewer.id);
    return json(res, 200, { group, units: stock.units });
  }

  return json(res, 404, { error: 'Unknown endpoint.' });
}

/* ---------- static files ---------- */

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

function serveStatic(req, res, pathname) {
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.join(PUBLIC_DIR, relative);
  if (!file.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname.startsWith('/api/')) {
    try {
      await handleApi(req, res, url);
    } catch (err) {
      if (!res.headersSent) json(res, 400, { error: err.message || 'Bad request.' });
    }
    return;
  }
  serveStatic(req, res, url.pathname);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Kinship is listening on http://localhost:${PORT}`);
});

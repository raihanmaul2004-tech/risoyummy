'use strict';

// API Risol Yummy (Node).
// Menggunakan MySQL jika DB_HOST dikonfigurasi dan dapat diakses,
// serta fallback ke penyimpanan in-memory agar aplikasi tetap berjalan di preview.
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const FB_CERTS_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let fbProjectId = null;
let fbCertsCache = { certs: null, expiresAt: 0 };

function getFirebaseProjectId() {
  if (fbProjectId) return fbProjectId;
  const cfgPath = path.join(__dirname, '..', 'firebase-applet-config.json');
  fbProjectId = JSON.parse(fs.readFileSync(cfgPath, 'utf8')).projectId;
  return fbProjectId;
}

async function getFirebaseCerts() {
  if (fbCertsCache.certs && Date.now() < fbCertsCache.expiresAt) return fbCertsCache.certs;
  const res = await fetch(FB_CERTS_URL);
  if (!res.ok) throw new Error('Gagal mengambil sertifikat publik Google.');
  const cc = String(res.headers.get('cache-control') || '');
  const m = /max-age=(\d+)/i.exec(cc);
  const ttlMs = (m ? Number(m[1]) : 3600) * 1000;
  const certs = await res.json();
  fbCertsCache = { certs, expiresAt: Date.now() + ttlMs };
  return certs;
}

async function verifyFirebaseIdToken(idToken) {
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) throw new Error('Format token tidak valid.');
  const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  if (header.alg !== 'RS256' || !header.kid) throw new Error('Header token tidak valid.');
  const certs = await getFirebaseCerts();
  const pem = certs[header.kid];
  if (!pem) throw new Error('Kunci verifikasi token tidak ditemukan.');
  const ok = crypto.verify(
    'RSA-SHA256',
    Buffer.from(`${parts[0]}.${parts[1]}`),
    pem,
    Buffer.from(parts[2], 'base64url'),
  );
  if (!ok) throw new Error('Tanda tangan token tidak valid.');
  const projectId = getFirebaseProjectId();
  const now = Math.floor(Date.now() / 1000);
  if (payload.aud !== projectId) throw new Error('Audience token tidak cocok.');
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) throw new Error('Issuer token tidak cocok.');
  if (!payload.sub || typeof payload.sub !== 'string') throw new Error('Subject token kosong.');
  if (!Number.isFinite(payload.exp) || payload.exp <= now) throw new Error('Token sudah kedaluwarsa.');
  if (!Number.isFinite(payload.iat) || payload.iat > now + 300) throw new Error('Waktu terbit token tidak valid.');
  return { uid: payload.sub, email: payload.email || '', name: payload.name || '' };
}

const COOKIE = 'ry_session';
const MAX_AGE = 60 * 60 * 24 * 14; // 14 hari
const SECRET = process.env.AUTH_SECRET || 'dev-secret-ganti-di-vercel';

// Waktu WIB, bukan UTC serverless.
const today = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);

// --- In-memory fallback store (dipakai saat MySQL tidak tersedia) ---
const mem = (() => {
  const d = today();
  return {
    nextUserId: 2,
    nextProductId: 4,
    nextOrderId: 3,
    nextTxId: 2,
    wa: '6285882077754',
    users: [
      {
        id: 1,
        username: 'admin',
        password_hash: bcrypt.hashSync('admin123', 10),
        name: 'Admin Risol Yummy',
        wa: '6285882077754',
        role: 'admin',
      },
    ],
    products: [
      {
        id: 1,
        name: 'Risol Mayo',
        price: 2000,
        cat: 'Favorit',
        desc: 'Risol crispy isi smoked beef, telur rebus, dan saus mayones creamy.',
        is_active: 1,
      },
      {
        id: 2,
        name: 'Dadar Gulung',
        price: 2500,
        cat: 'Tradisional',
        desc: 'Kulit dadar pandan lembut berpori dengan isian unti kelapa gula merah manis legit.',
        is_active: 1,
      },
      {
        id: 3,
        name: 'Onde-Onde',
        price: 2500,
        cat: 'Tradisional',
        desc: 'Onde-onde ketan renyah berbalut wijen sangrai dengan isian pasta kacang hijau lembut.',
        is_active: 1,
      },
    ],
    orders: [
      {
        id: 1,
        userId: null,
        user: null,
        name: 'Siti Aminah',
        wa: '081234567890',
        productId: 1,
        product: 'Risol Mayo',
        qty: 20,
        date: d,
        total: 40000,
        dp: 8000,
        dpPaid: true,
        prod: 'Diproses',
      },
      {
        id: 2,
        userId: null,
        user: null,
        name: 'Budi Santoso',
        wa: '085678901234',
        productId: 2,
        product: 'Dadar Gulung',
        qty: 15,
        date: d,
        total: 37500,
        dp: 7500,
        dpPaid: false,
        prod: 'Menunggu',
      },
    ],
    tx: [
      {
        id: 1,
        orderId: 1,
        type: 'Pemasukan',
        amount: 8000,
        desc: 'DP pesanan #1 Siti Aminah',
        date: d,
      },
    ],
  };
})();

let pool = null;
let useMemory = !process.env.DB_HOST || process.env.DB_USER === 'nama-prefix.root';
if (useMemory) {
  console.warn('[AI Studio] MySQL not configured — using in-memory store');
}

async function getPool() {
  if (useMemory) return null;
  if (pool) return pool;
  try {
    pool = mysql.createPool({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASS || '',
      database: process.env.DB_NAME || 'risol_yummy_web',
      charset: 'utf8mb4',
      dateStrings: true,
      waitForConnections: true,
      connectionLimit: 2,
      maxIdle: 2,
      idleTimeout: 60000,
      connectTimeout: 8000,
      enableKeepAlive: true,
      ssl: process.env.DB_SSL === 'true'
        ? { minVersion: 'TLSv1.2', rejectUnauthorized: true }
        : undefined,
    });
    await pool.query('SELECT 1');
    return pool;
  } catch (err) {
    console.warn('[AI Studio] MySQL unavailable — using in-memory store:', (err && (err.code || err.message)) || err);
    if (pool) {
      pool.end().catch(() => {});
      pool = null;
    }
    useMemory = true;
    return null;
  }
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const fail = (status, message) => { throw new HttpError(status, message); };

function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

// --- sesi: cookie bertanda tangan (serverless tidak simpan file sesi) ---
function parseCookies(header) {
  const out = {};
  String(header || '').split(';').forEach((part) => {
    const i = part.indexOf('=');
    if (i < 0) return;
    const key = part.slice(0, i).trim();
    if (!key) return;
    try {
      out[key] = decodeURIComponent(part.slice(i + 1).trim());
    } catch {
      out[key] = part.slice(i + 1).trim();
    }
  });
  return out;
}

const sign = (payload) => crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');

function makeSession(userId) {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  const payload = `${userId}.${exp}.${crypto.randomBytes(6).toString('hex')}`;
  return `${payload}.${sign(payload)}`;
}

function readSession(req) {
  const raw = parseCookies(req.headers.cookie)[COOKIE];
  if (!raw) return null;
  const parts = raw.split('.');
  if (parts.length !== 4) return null;
  const payload = `${parts[0]}.${parts[1]}.${parts[2]}`;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(parts[3]);
  if (expected.length !== given.length) return null;
  if (!crypto.timingSafeEqual(expected, given)) return null;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return null;
  const id = Number(parts[0]);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function isHttpsReq(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return proto === 'https' || Boolean(req.socket && req.socket.encrypted);
}

function cookieHeader(req, value, maxAge) {
  const attrs = [`${COOKIE}=${value}`, 'Path=/', 'HttpOnly', `Max-Age=${maxAge}`];
  if (isHttpsReq(req)) {
    attrs.push('SameSite=None', 'Secure');
  } else {
    attrs.push('SameSite=Lax');
  }
  return attrs.join('; ');
}
const setSession = (req, res, id) => res.setHeader('Set-Cookie', cookieHeader(req, makeSession(id), MAX_AGE));
const clearSession = (req, res) => res.setHeader('Set-Cookie', cookieHeader(req, '', 0));

// --- util ---
async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return {};
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function toInt(value) {
  if (typeof value === 'number') return Number.isInteger(value) ? value : null;
  if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) return Number(value.trim());
  return null;
}

function requireString(data, key, maxLength) {
  const value = String(data[key] ?? '').trim();
  if (value === '' || [...value].length > maxLength) fail(422, `Data ${key} tidak valid.`);
  return value;
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// Hash PHP ($2y$) dan Node ($2b$) kompatibel; samakan prefix dulu.
function verifyPassword(plain, hash) {
  if (!hash) return false;
  const normalized = hash.startsWith('$2y$') ? `$2b$${hash.slice(4)}` : hash;
  try {
    return bcrypt.compareSync(plain, normalized);
  } catch {
    return false;
  }
}

function isDbConnError(err) {
  return err && ['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'EHOSTUNREACH', 'PROTOCOL_CONNECTION_LOST'].includes(err.code);
}

function validateProof(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw !== 'string') fail(422, 'Format bukti pembayaran tidak valid.');
  const trimmed = raw.trim();
  if (!/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    fail(422, 'Bukti pembayaran harus berupa gambar PNG, JPG, WEBP, atau GIF.');
  }
  if (trimmed.length > 2 * 1024 * 1024) {
    fail(422, 'Ukuran bukti pembayaran terlalu besar (maksimal 2 MB).');
  }
  return trimmed;
}

let proofColReady = null;
async function hasProofColumn(p) {
  if (proofColReady !== null) return proofColReady;
  try {
    const [cols] = await p.query("SHOW COLUMNS FROM orders LIKE 'payment_proof'");
    if (cols.length > 0) {
      proofColReady = true;
      return true;
    }
    await p.query('ALTER TABLE orders ADD COLUMN payment_proof MEDIUMTEXT NULL');
    proofColReady = true;
    return true;
  } catch {
    proofColReady = false;
    return false;
  }
}

let productImgColReady = null;
async function hasProductImageColumn(p) {
  if (productImgColReady !== null) return productImgColReady;
  try {
    const [cols] = await p.query("SHOW COLUMNS FROM products LIKE 'image_url'");
    if (cols.length > 0) {
      productImgColReady = true;
      return true;
    }
    await p.query('ALTER TABLE products ADD COLUMN image_url MEDIUMTEXT NULL');
    productImgColReady = true;
    return true;
  } catch {
    productImgColReady = false;
    return false;
  }
}

// --- data ---
async function currentUser(id) {
  if (!id) return null;
  const p = await getPool();
  if (!p) {
    const u = mem.users.find((x) => x.id === id);
    return u ? { id: u.id, username: u.username, name: u.name, wa: u.wa, role: u.role } : null;
  }
  try {
    const [rows] = await p.execute('SELECT id, username, name, wa, role FROM users WHERE id = ?', [id]);
    return rows[0] || null;
  } catch (err) {
    if (isDbConnError(err)) {
      console.warn('[AI Studio] MySQL unreachable — switching to in-memory store');
      useMemory = true;
      return currentUser(id);
    }
    throw err;
  }
}

async function state(user) {
  const p = await getPool();
  if (!p) {
    const products = mem.products
      .filter((x) => x.is_active === 1)
      .map(({ id, name, price, cat, desc }) => ({ id, name, price, cat, desc }));
    const orders = user.role === 'admin'
      ? mem.orders.map((o) => ({
          id: o.id,
          user: o.user,
          name: o.name,
          wa: o.wa,
          product: o.product,
          qty: o.qty,
          date: o.date,
          total: o.total,
          dp: o.dp,
          dpPaid: o.dpPaid,
          prod: o.prod,
          proof: o.proof || null,
          payType: o.payType || (o.dp >= o.total ? 'full' : 'dp'),
          items: o.items || null,
        }))
      : mem.orders
          .filter((o) => o.userId === user.id)
          .map((o) => ({
            id: o.id,
            user: user.username,
            name: o.name,
            wa: o.wa,
            product: o.product,
            qty: o.qty,
            date: o.date,
            total: o.total,
            dp: o.dp,
            dpPaid: o.dpPaid,
            prod: o.prod,
            proof: o.proof || null,
            payType: o.payType || (o.dp >= o.total ? 'full' : 'dp'),
            items: o.items || null,
          }));
    const transactions = user.role === 'admin'
      ? mem.tx
          .slice()
          .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
          .map(({ id, type, amount, desc, date }) => ({ id, type, amount, desc, date }))
      : [];
    const userData = { u: user.username, name: user.name, wa: user.wa, role: user.role };
    return {
      user: userData,
      db: {
        wa: mem.wa,
        users: [userData],
        products,
        orders,
        tx: transactions,
      },
    };
  }

  const [settingRows] = await p.query(
    "SELECT setting_value FROM settings WHERE setting_key = 'whatsapp_toko'",
  );
  const withProductImg = await hasProductImageColumn(p);
  const imgExpr = withProductImg ? ', image_url AS img' : '';
  const [products] = await p.query(
    `SELECT id, name, price, category AS cat, description AS \`desc\`${imgExpr} FROM products WHERE is_active = 1 ORDER BY id`,
  );
  const withProof = await hasProofColumn(p);
  const proofExpr = withProof ? ', o.payment_proof AS proof' : '';
  const proofExprSingle = withProof ? ', payment_proof AS proof' : '';

  let orders;
  let transactions;
  if (user.role === 'admin') {
    [orders] = await p.query(
      `SELECT o.id, u.username AS user, o.customer_name AS name, o.customer_phone AS wa,
              o.product_name AS product, o.quantity AS qty, o.pickup_date AS \`date\`,
              o.total_amount AS total, o.dp_amount AS dp, o.dp_paid AS dpPaid,
              o.production_status AS prod${proofExpr}
       FROM orders o LEFT JOIN users u ON u.id = o.user_id ORDER BY o.id`,
    );
    [transactions] = await p.query(
      'SELECT id, type, amount, description AS `desc`, transaction_date AS `date` FROM transactions ORDER BY transaction_date, id',
    );
  } else {
    [orders] = await p.query(
      `SELECT id, ? AS user, customer_name AS name, customer_phone AS wa, product_name AS product,
              quantity AS qty, pickup_date AS \`date\`, total_amount AS total, dp_amount AS dp,
              dp_paid AS dpPaid, production_status AS prod${proofExprSingle}
       FROM orders WHERE user_id = ? ORDER BY id`,
      [user.username, user.id],
    );
    transactions = [];
  }

  const userData = { u: user.username, name: user.name, wa: user.wa, role: user.role };

  return {
    user: userData,
    db: {
      wa: (settingRows[0] && settingRows[0].setting_value) || '6285882077754',
      users: [userData],
      products: products.map((row) => ({ ...row, id: Number(row.id), price: Number(row.price) })),
      orders: orders.map((row) => ({
        ...row,
        id: Number(row.id),
        qty: Number(row.qty),
        total: Number(row.total),
        dp: Number(row.dp),
        dpPaid: Boolean(row.dpPaid),
        proof: row.proof || null,
        payType: Number(row.dp) >= Number(row.total) ? 'full' : 'dp',
      })),
      tx: transactions.map((row) => ({ ...row, id: Number(row.id), amount: Number(row.amount) })),
    },
  };
}

// --- handler ---
module.exports = async function handler(req, res) {
  try {
    const action = new URL(req.url, 'http://localhost').searchParams.get('action') || '';
    const method = req.method || 'GET';

    if (method === 'GET' && action === 'bootstrap') {
      const user = await currentUser(readSession(req));
      if (!user) {
        return send(res, 200, {
          user: null,
          db: { wa: mem.wa, users: [], products: [], orders: [], tx: [] },
        });
      }
      return send(res, 200, await state(user));
    }

    if (method !== 'POST') fail(405, 'Metode tidak diizinkan.');

    const data = await readBody(req);

    if (action === 'login') {
      const username = String(data.username ?? '').trim().toLowerCase();
      const password = String(data.password ?? '');
      const p = await getPool();
      let account;
      if (!p) {
        account = mem.users.find((x) => x.username === username);
      } else {
        try {
          const [rows] = await p.execute('SELECT id, password_hash FROM users WHERE username = ?', [username]);
          account = rows[0];
        } catch (err) {
          if (isDbConnError(err)) {
            useMemory = true;
            account = mem.users.find((x) => x.username === username);
          } else {
            throw err;
          }
        }
      }
      if (!account || !verifyPassword(password, account.password_hash)) {
        fail(401, 'Username atau password salah.');
      }
      setSession(req, res, Number(account.id));
      return send(res, 200, { ok: true });
    }

    if (action === 'register') {
      const username = requireString(data, 'username', 50).toLowerCase();
      const name = requireString(data, 'name', 100);
      const phone = requireString(data, 'wa', 30);
      const password = String(data.password ?? '');

      if (!/^[a-z0-9._-]{3,50}$/.test(username)) {
        fail(422, 'Username harus 3-50 karakter: huruf, angka, titik, _ atau -.');
      }
      if (Buffer.byteLength(password) < 8) fail(422, 'Password minimal 8 karakter.');

      const p = await getPool();
      if (!p) {
        if (mem.users.some((x) => x.username === username)) {
          fail(409, 'Username sudah dipakai. Coba yang lain.');
        }
        const id = mem.nextUserId++;
        mem.users.push({
          id,
          username,
          password_hash: bcrypt.hashSync(password, 10),
          name,
          wa: phone,
          role: 'user',
        });
        setSession(req, res, id);
        return send(res, 201, { ok: true });
      }

      const [existing] = await p.execute('SELECT id FROM users WHERE username = ?', [username]);
      if (existing.length) fail(409, 'Username sudah dipakai. Coba yang lain.');

      const [result] = await p.execute(
        "INSERT INTO users (username, password_hash, name, wa, role) VALUES (?, ?, ?, ?, 'user')",
        [username, bcrypt.hashSync(password, 10), name, phone],
      );
      setSession(req, res, Number(result.insertId));
      return send(res, 201, { ok: true });
    }

    if (action === 'google-login') {
      const idToken = String(data.id_token ?? '').trim();
      if (!idToken) fail(422, 'Token Google tidak valid.');

      let decoded;
      try {
        decoded = await verifyFirebaseIdToken(idToken);
      } catch (err) {
        console.warn('[Auth] verifyIdToken failed:', err && err.message);
        fail(401, 'Sesi Google tidak valid atau kedaluwarsa.');
      }

      const email = String(decoded.email || '').trim().toLowerCase();
      if (!email) fail(422, 'Akun Google tidak memiliki email.');

      const rawPrefix = email.split('@')[0].replace(/[^a-z0-9._-]/g, '') || 'user';
      const baseUsername = rawPrefix.length >= 3 ? rawPrefix.slice(0, 40) : `u_${rawPrefix}`;
      const displayName = String(decoded.name || rawPrefix).trim().slice(0, 100) || 'Pelanggan';

      const p = await getPool();
      if (!p) {
        let account = mem.users.find(
          (x) => x.googleUid === decoded.uid || (x.email && x.email === email),
        );
        if (!account) {
          let username = baseUsername;
          let idx = 1;
          while (mem.users.some((x) => x.username === username)) {
            username = `${baseUsername.slice(0, 35)}_${idx++}`;
          }
          account = {
            id: mem.nextUserId++,
            username,
            email,
            googleUid: decoded.uid,
            password_hash: bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 10),
            name: displayName,
            wa: '',
            role: 'user',
          };
          mem.users.push(account);
        } else {
          account.googleUid = decoded.uid;
          if (!account.name) account.name = displayName;
        }
        setSession(req, res, Number(account.id));
        return send(res, 200, { ok: true });
      }

      const [rows] = await p.execute('SELECT id, name FROM users WHERE username = ?', [baseUsername]);
      let account = rows[0];
      if (!account) {
        const [result] = await p.execute(
          "INSERT INTO users (username, password_hash, name, wa, role) VALUES (?, ?, ?, '', 'user')",
          [baseUsername, bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 10), displayName],
        );
        account = { id: Number(result.insertId) };
      }
      setSession(req, res, Number(account.id));
      return send(res, 200, { ok: true });
    }

    if (action === 'logout') {
      clearSession(req, res);
      return send(res, 200, { ok: true });
    }

    const user = await currentUser(readSession(req));
    if (!user) fail(401, 'Silakan masuk terlebih dahulu.');
    const isAdmin = user.role === 'admin';
    const needAdmin = () => { if (!isAdmin) fail(403, 'Akses hanya untuk admin.'); };

    if (action === 'password-change') {
      const p = await getPool();
      if (!p) {
        const account = mem.users.find((x) => x.id === user.id);
        if (!account || !verifyPassword(String(data.current_password ?? ''), account.password_hash)) {
          fail(422, 'Password saat ini tidak sesuai.');
        }
        const newPassword = String(data.new_password ?? '');
        if (Buffer.byteLength(newPassword) < 8) fail(422, 'Password baru minimal 8 karakter.');
        account.password_hash = bcrypt.hashSync(newPassword, 10);
        return send(res, 200, { ok: true });
      }
      const [rows] = await p.execute('SELECT password_hash FROM users WHERE id = ?', [user.id]);
      const hash = rows[0] && rows[0].password_hash;
      if (!verifyPassword(String(data.current_password ?? ''), hash)) {
        fail(422, 'Password saat ini tidak sesuai.');
      }
      const newPassword = String(data.new_password ?? '');
      if (Buffer.byteLength(newPassword) < 8) fail(422, 'Password baru minimal 8 karakter.');
      await p.execute('UPDATE users SET password_hash = ? WHERE id = ?', [
        bcrypt.hashSync(newPassword, 10),
        user.id,
      ]);
      return send(res, 200, { ok: true });
    }

    if (action === 'order-create') {
      const pickupDate = String(data.pickup_date ?? '');
      if (!validDate(pickupDate) || pickupDate < today()) {
        fail(422, 'Tanggal ambil tidak valid.');
      }
      const payType = data.payment_type === 'full' ? 'full' : 'dp';
      const paymentProof = validateProof(data.payment_proof);
      if (!isAdmin && !paymentProof) {
        fail(422, 'Bukti pembayaran wajib diunggah.');
      }

      const rawItems = Array.isArray(data.items) && data.items.length
        ? data.items
        : [{ product_id: data.product_id, quantity: data.quantity }];
      if (rawItems.length > 50) fail(422, 'Terlalu banyak item dalam satu pesanan.');

      const merged = new Map();
      for (const item of rawItems) {
        const pid = toInt(item && item.product_id);
        const qty = toInt(item && item.quantity);
        if (!pid || pid < 1 || !qty || qty < 1 || qty > 10000) {
          fail(422, 'Data pesanan tidak valid.');
        }
        merged.set(pid, (merged.get(pid) || 0) + qty);
      }

      const p = await getPool();
      if (!p) {
        const resolvedItems = [];
        for (const [pid, qty] of merged.entries()) {
          const product = mem.products.find((x) => x.id === pid && x.is_active === 1);
          if (!product) fail(404, 'Menu tidak tersedia.');
          resolvedItems.push({ id: pid, name: product.name, qty, price: Number(product.price) });
        }

        let customerName;
        let phone;
        let userId;
        let username;
        if (isAdmin) {
          customerName = requireString(data, 'name', 100);
          phone = requireString(data, 'wa', 30);
          userId = null;
          username = null;
        } else {
          customerName = user.name;
          phone = user.wa || requireString(data, 'wa', 30);
          if (!user.wa) {
            const memUser = mem.users.find((x) => x.id === user.id);
            if (memUser) memUser.wa = phone;
          }
          userId = user.id;
          username = user.username;
        }

        const total = resolvedItems.reduce((sum, it) => sum + it.price * it.qty, 0);
        const totalQty = resolvedItems.reduce((sum, it) => sum + it.qty, 0);
        if (total > 4294967295 || totalQty > 100000) fail(422, 'Jumlah pesanan terlalu besar.');
        const dp = payType === 'full' ? total : Math.ceil((total * 0.2) / 100) * 100;
        const productSummary = resolvedItems.length === 1
          ? resolvedItems[0].name
          : resolvedItems.map((it) => `${it.name} × ${it.qty}`).join(', ');

        mem.orders.push({
          id: mem.nextOrderId++,
          userId,
          user: username,
          name: customerName,
          wa: phone,
          productId: resolvedItems[0].id,
          product: productSummary,
          qty: totalQty,
          date: pickupDate,
          total,
          dp,
          dpPaid: false,
          prod: 'Menunggu',
          proof: paymentProof,
          payType,
          items: resolvedItems,
        });
        return send(res, 201, { ok: true });
      }

      const ids = [...merged.keys()];
      const placeholders = ids.map(() => '?').join(', ');
      const [rows] = await p.execute(
        `SELECT id, name, price FROM products WHERE id IN (${placeholders}) AND is_active = 1`,
        ids,
      );
      const productMap = new Map(rows.map((r) => [Number(r.id), r]));
      const resolvedItems = [];
      for (const [pid, qty] of merged.entries()) {
        const product = productMap.get(pid);
        if (!product) fail(404, 'Menu tidak tersedia.');
        resolvedItems.push({ id: pid, name: product.name, qty, price: Number(product.price) });
      }

      let customerName;
      let phone;
      let userId;
      if (isAdmin) {
        customerName = requireString(data, 'name', 100);
        phone = requireString(data, 'wa', 30);
        userId = null;
      } else {
        customerName = user.name;
        phone = user.wa || requireString(data, 'wa', 30);
        if (!user.wa) {
          await p.execute('UPDATE users SET wa = ? WHERE id = ?', [phone, user.id]);
        }
        userId = user.id;
      }

      const total = resolvedItems.reduce((sum, it) => sum + it.price * it.qty, 0);
      const totalQty = resolvedItems.reduce((sum, it) => sum + it.qty, 0);
      if (total > 4294967295 || totalQty > 100000) fail(422, 'Jumlah pesanan terlalu besar.');
      const dp = payType === 'full' ? total : Math.ceil((total * 0.2) / 100) * 100;
      const productSummary = (resolvedItems.length === 1
        ? resolvedItems[0].name
        : resolvedItems.map((it) => `${it.name} (${it.qty})`).join(', ')).slice(0, 250);

      const withProof = await hasProofColumn(p);
      if (withProof) {
        await p.execute(
          `INSERT INTO orders
             (user_id, product_id, customer_name, customer_phone, product_name,
              quantity, pickup_date, total_amount, dp_amount, payment_proof)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [userId, resolvedItems[0].id, customerName, phone, productSummary, totalQty, pickupDate, total, dp, paymentProof],
        );
      } else {
        await p.execute(
          `INSERT INTO orders
             (user_id, product_id, customer_name, customer_phone, product_name,
              quantity, pickup_date, total_amount, dp_amount)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [userId, resolvedItems[0].id, customerName, phone, productSummary, totalQty, pickupDate, total, dp],
        );
      }
      return send(res, 201, { ok: true });
    }

    if (action === 'order-dp') {
      needAdmin();
      const orderId = toInt(data.id);
      if (!orderId) fail(422, 'ID pesanan tidak valid.');

      const p = await getPool();
      if (!p) {
        const order = mem.orders.find((o) => o.id === orderId && !o.dpPaid);
        if (!order) fail(409, 'Pesanan tidak ditemukan atau pembayaran sudah lunas.');
        order.dpPaid = true;
        const isFull = order.payType === 'full' || Number(order.dp) >= Number(order.total);
        mem.tx.push({
          id: mem.nextTxId++,
          orderId,
          type: 'Pemasukan',
          amount: Number(order.dp),
          desc: `${isFull ? 'Pelunasan' : 'DP'} pesanan #${orderId} ${order.name}`,
          date: today(),
        });
        return send(res, 200, { ok: true });
      }

      const conn = await p.getConnection();
      try {
        await conn.beginTransaction();
        const [rows] = await conn.execute(
          'SELECT id, customer_name, total_amount, dp_amount FROM orders WHERE id = ? AND dp_paid = 0 FOR UPDATE',
          [orderId],
        );
        const order = rows[0];
        if (!order) fail(409, 'Pesanan tidak ditemukan atau pembayaran sudah lunas.');
        await conn.execute('UPDATE orders SET dp_paid = 1 WHERE id = ?', [orderId]);
        const isFull = Number(order.dp_amount) >= Number(order.total_amount);
        await conn.execute(
          "INSERT INTO transactions (order_id, type, amount, description, transaction_date) VALUES (?, 'Pemasukan', ?, ?, CURDATE())",
          [orderId, Number(order.dp_amount), `${isFull ? 'Pelunasan' : 'DP'} pesanan #${orderId} ${order.customer_name}`],
        );
        await conn.commit();
      } catch (error) {
        await conn.rollback().catch(() => {});
        throw error;
      } finally {
        conn.release();
      }
      return send(res, 200, { ok: true });
    }

    if (action === 'order-status') {
      needAdmin();
      const orderId = toInt(data.id);
      const status = String(data.status ?? '');
      if (!orderId || !['Menunggu', 'Diproses', 'Siap'].includes(status)) {
        fail(422, 'Status pesanan tidak valid.');
      }

      const p = await getPool();
      if (!p) {
        const order = mem.orders.find((o) => o.id === orderId && o.dpPaid);
        if (!order) fail(409, 'Pesanan tidak ditemukan atau DP belum dibayar.');
        order.prod = status;
        return send(res, 200, { ok: true });
      }

      const [result] = await p.execute(
        'UPDATE orders SET production_status = ? WHERE id = ? AND dp_paid = 1',
        [status, orderId],
      );
      if (result.affectedRows === 0) {
        fail(409, 'Pesanan tidak ditemukan atau DP belum dibayar.');
      }
      return send(res, 200, { ok: true });
    }

    if (action === 'product-create') {
      needAdmin();
      const name = requireString(data, 'name', 100);
      const category = requireString(data, 'cat', 50);
      const price = toInt(data.price);
      if (!price || price < 1) fail(422, 'Harga menu tidak valid.');
      const desc = String(data.desc ?? '').trim();
      const image = validateProof(data.image);

      const p = await getPool();
      if (!p) {
        mem.products.push({
          id: mem.nextProductId++,
          name,
          price,
          cat: category,
          desc,
          img: image,
          is_active: 1,
        });
        return send(res, 201, { ok: true });
      }

      const withProductImg = await hasProductImageColumn(p);
      if (withProductImg) {
        await p.execute(
          'INSERT INTO products (name, price, category, description, image_url) VALUES (?, ?, ?, ?, ?)',
          [name, price, category, desc, image],
        );
      } else {
        await p.execute(
          'INSERT INTO products (name, price, category, description) VALUES (?, ?, ?, ?)',
          [name, price, category, desc],
        );
      }
      return send(res, 201, { ok: true });
    }

    if (action === 'product-delete') {
      needAdmin();
      const productId = toInt(data.id);
      if (!productId) fail(422, 'ID menu tidak valid.');

      const p = await getPool();
      if (!p) {
        const idx = mem.products.findIndex((x) => x.id === productId);
        if (idx === -1) fail(404, 'Menu tidak ditemukan.');
        mem.products.splice(idx, 1);
        return send(res, 200, { ok: true });
      }

      const [result] = await p.execute('DELETE FROM products WHERE id = ?', [productId]);
      if (result.affectedRows === 0) fail(404, 'Menu tidak ditemukan.');
      return send(res, 200, { ok: true });
    }

    if (action === 'settings-wa') {
      needAdmin();
      let phone = requireString(data, 'wa', 30).replace(/\D/g, '');
      if (phone.startsWith('0')) phone = `62${phone.slice(1)}`;
      else if (phone.startsWith('8')) phone = `62${phone}`;
      if (phone.length < 8 || phone.length > 20) fail(422, 'Nomor WhatsApp tidak valid.');

      const p = await getPool();
      if (!p) {
        mem.wa = phone;
        return send(res, 200, { ok: true });
      }

      await p.execute(
        "INSERT INTO settings (setting_key, setting_value) VALUES ('whatsapp_toko', ?) ON DUPLICATE KEY UPDATE setting_value = ?",
        [phone, phone],
      );
      return send(res, 200, { ok: true });
    }

    if (action === 'transaction-create') {
      needAdmin();
      const type = String(data.type ?? '');
      const amount = toInt(data.amount);
      const description = requireString(data, 'desc', 255);
      const transactionDate = String(data.date ?? '');
      if (!['Pemasukan', 'Pengeluaran'].includes(type) || !amount || amount < 1
        || !validDate(transactionDate)) {
        fail(422, 'Data transaksi tidak valid.');
      }

      const p = await getPool();
      if (!p) {
        mem.tx.push({
          id: mem.nextTxId++,
          orderId: null,
          type,
          amount,
          desc: description,
          date: transactionDate,
        });
        return send(res, 201, { ok: true });
      }

      await p.execute(
        'INSERT INTO transactions (type, amount, description, transaction_date) VALUES (?, ?, ?, ?)',
        [type, amount, description, transactionDate],
      );
      return send(res, 201, { ok: true });
    }

    fail(404, 'Aksi tidak ditemukan.');
  } catch (error) {
    if (error instanceof HttpError) return send(res, error.status, { error: error.message });
    console.error(error);
    return send(res, 500, { error: 'Terjadi kesalahan server.' });
  }
};

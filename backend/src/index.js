import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { query } from './db.js';
import authRoutes from './routes/auth.js';
import friendsRoutes from './routes/friends.js';
import listsRoutes from './routes/lists.js';
import itemsRoutes from './routes/items.js';
import notificationsRoutes from './routes/notifications.js';
import { ensureNotificationsTable } from './services/notificationService.js';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);

const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean)
  : null;

app.use(
  cors(
    allowedOrigins
      ? { origin: allowedOrigins, credentials: true }
      : undefined
  )
);
app.use(express.json({ limit: '1mb' }));

// Rate limiter ligero en memoria para endpoints sensibles de autenticación
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_MAX_REQUESTS = 25;
const authAttempts = new Map();

function authRateLimiter(req, res, next) {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const now = Date.now();
  const entry = authAttempts.get(ip);
  if (!entry || now - entry.windowStart > AUTH_WINDOW_MS) {
    authAttempts.set(ip, { count: 1, windowStart: now });
    return next();
  }
  entry.count += 1;
  if (entry.count > AUTH_MAX_REQUESTS) {
    return res.status(429).json({
      error: 'Demasiados intentos. Espera unos minutos e intenta de nuevo.',
    });
  }
  return next();
}

app.get('/api/health', async (_req, res) => {
  try {
    const result = await query('SELECT NOW() AS now');
    res.json({ ok: true, db_time: result.rows[0].now });
  } catch (err) {
    console.error('[Health Error]', err.message);
    res.status(500).json({ ok: false, error: 'Database unavailable' });
  }
});

let initPromise = null;
function ensureInit() {
  if (!initPromise) {
    initPromise = ensureNotificationsTable().catch((err) => {
      console.error('[Notifications] No se pudo verificar la tabla:', err.message);
      initPromise = null;
    });
  }
  return initPromise;
}

// En Vercel serverless, inicializar tablas una vez antes del primer request
app.use(async (_req, _res, next) => {
  await ensureInit();
  return next();
});

app.use('/api/auth/login', authRateLimiter);
app.use('/api/auth/register', authRateLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/friends', friendsRoutes);
app.use('/api/lists', listsRoutes);
app.use('/api/items', itemsRoutes);
app.use('/api/notifications', notificationsRoutes);

app.use((err, _req, res, _next) => {
  if (err?.code === '22P02') {
    return res.status(400).json({ error: 'ID o parámetro inválido.' });
  }
  console.error('[API Error]', err);
  return res.status(500).json({ error: 'Error interno del servidor.' });
});

if (!process.env.VERCEL) {
  ensureInit().finally(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`MiraEsto API escuchando en http://0.0.0.0:${PORT}`);
    });
  });
}

export default app;

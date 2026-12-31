import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { pool, query } from '../db.js';
import { requireAuth, signToken } from '../middleware/auth.js';

const router = Router();

function toSafeUser(row) {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    birthdate:
      row.birthdate instanceof Date
        ? row.birthdate.toISOString().slice(0, 10)
        : String(row.birthdate || '').slice(0, 10),
    theme_id: row.theme_id || 'emerald',
    theme_mode: row.theme_mode || 'light',
    created_at: row.created_at,
  };
}

router.post('/register', async (req, res, next) => {
  const client = await pool.connect();
  try {
    const username = String(req.body?.username || '').trim().replace(/^@/, '');
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const birthdate = String(req.body?.birthdate || '').trim();

    if (!username || username.length < 3) {
      return res
        .status(400)
        .json({ error: 'El username debe tener al menos 3 caracteres.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res
        .status(400)
        .json({ error: 'Ingresa un correo electrónico válido.' });
    }
    if (
      password.length !== 8 ||
      !/[A-Z]/.test(password) ||
      !/[0-9]/.test(password) ||
      !/[^A-Za-z0-9]/.test(password)
    ) {
      return res.status(400).json({
        error:
          'La contraseña debe tener exactamente 8 caracteres, al menos 1 mayúscula, 1 número y 1 carácter especial.',
      });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthdate)) {
      return res.status(400).json({
        error: 'Selecciona una fecha de nacimiento válida (AAAA-MM-DD).',
      });
    }
    const parsedBirth = new Date(`${birthdate}T00:00:00.000Z`);
    if (
      Number.isNaN(parsedBirth.getTime()) ||
      parsedBirth.toISOString().slice(0, 10) !== birthdate ||
      parsedBirth > new Date()
    ) {
      return res.status(400).json({
        error: 'La fecha de nacimiento no es válida.',
      });
    }

    const dup = await client.query(
      'SELECT id, username, email FROM users WHERE LOWER(username) = LOWER($1) OR LOWER(email) = LOWER($2) LIMIT 1',
      [username, email]
    );
    if (dup.rows.length > 0) {
      const existing = dup.rows[0];
      if (existing.username.toLowerCase() === username.toLowerCase()) {
        return res
          .status(409)
          .json({ error: 'Ese username ya está registrado.' });
      }
      return res
        .status(409)
        .json({ error: 'Ese correo electrónico ya tiene una cuenta.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    await client.query('BEGIN');
    const userRes = await client.query(
      `INSERT INTO users (username, email, password_hash, birthdate)
       VALUES ($1, $2, $3, $4)
       RETURNING id, username, email, birthdate, theme_id, theme_mode, created_at`,
      [username, email, passwordHash, birthdate]
    );
    const user = toSafeUser(userRes.rows[0]);

    // Crear lista por defecto "Mi lista"
    await client.query(
      `INSERT INTO lists (owner_id, title, is_default, is_shared)
       VALUES ($1, 'Mi lista', TRUE, FALSE)`,
      [user.id]
    );
    await client.query('COMMIT');

    const token = signToken(user);
    return res.status(201).json({ user, token });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    return next(err);
  } finally {
    client.release();
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const identifier = String(req.body?.identifier || '')
      .trim()
      .replace(/^@/, '')
      .toLowerCase();
    const password = String(req.body?.password || '');

    if (!identifier || !password) {
      return res
        .status(400)
        .json({ error: 'Ingresa tu username o correo y tu contraseña.' });
    }
    if (
      password.length !== 8 ||
      !/[A-Z]/.test(password) ||
      !/[0-9]/.test(password) ||
      !/[^A-Za-z0-9]/.test(password)
    ) {
      return res.status(400).json({
        error:
          'La contraseña debe tener exactamente 8 caracteres, al menos 1 mayúscula, 1 número y 1 carácter especial.',
      });
    }

    const result = await query(
      `SELECT id, username, email, password_hash, birthdate, theme_id, theme_mode, created_at
       FROM users
       WHERE LOWER(username) = $1 OR LOWER(email) = $1
       LIMIT 1`,
      [identifier]
    );

    if (result.rows.length === 0) {
      return res
        .status(401)
        .json({ error: 'Credenciales incorrectas. Verifica tus datos.' });
    }

    const row = result.rows[0];
    const valid = await bcrypt.compare(password, row.password_hash);
    if (!valid) {
      return res
        .status(401)
        .json({ error: 'Credenciales incorrectas. Verifica tus datos.' });
    }

    const user = toSafeUser(row);
    const token = signToken(user);
    return res.json({ user, token });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const result = await query(
      'SELECT id, username, email, birthdate, theme_id, theme_mode, created_at FROM users WHERE id = $1',
      [req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }
    return res.json({ user: toSafeUser(result.rows[0]) });
  } catch (err) {
    return next(err);
  }
});

const VALID_THEME_IDS = new Set(['emerald', 'ruby', 'cobalt']);
const VALID_THEME_MODES = new Set(['light', 'dark']);

router.patch('/preferences', requireAuth, async (req, res, next) => {
  try {
    const rawThemeId = req.body?.theme_id;
    const rawThemeMode = req.body?.theme_mode;

    if (rawThemeId !== undefined && !VALID_THEME_IDS.has(rawThemeId)) {
      return res.status(400).json({ error: 'Tema inválido.' });
    }
    if (rawThemeMode !== undefined && !VALID_THEME_MODES.has(rawThemeMode)) {
      return res.status(400).json({ error: 'Modo inválido.' });
    }

    const result = await query(
      `UPDATE users
       SET theme_id = COALESCE($1, theme_id),
           theme_mode = COALESCE($2, theme_mode),
           updated_at = NOW()
       WHERE id = $3
       RETURNING id, username, email, birthdate, theme_id, theme_mode, created_at`,
      [rawThemeId ?? null, rawThemeMode ?? null, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }
    return res.json({ user: toSafeUser(result.rows[0]) });
  } catch (err) {
    return next(err);
  }
});

export default router;

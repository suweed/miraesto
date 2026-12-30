import { Router } from 'express';
import { pool, query } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { createNotification } from '../services/notificationService.js';

const router = Router();
router.use(requireAuth);

// Listar amigos del usuario actual
router.get('/', async (req, res, next) => {
  try {
    const result = await query(
      `SELECT u.id, u.username, u.email, f.created_at
       FROM friendships f
       JOIN users u ON u.id = f.friend_id
       WHERE f.user_id = $1
       ORDER BY f.created_at DESC`,
      [req.user.id]
    );
    return res.json({ friends: result.rows });
  } catch (err) {
    return next(err);
  }
});

// Buscar usuarios registrados (excluye al usuario actual, amigos y pendientes)
router.get('/search', async (req, res, next) => {
  try {
    const q = String(req.query.q || '')
      .trim()
      .replace(/^@/, '')
      .toLowerCase();
    if (q.length < 2) return res.json({ users: [] });

    const escaped = q.replace(/[\\%_]/g, '\\$&');
    const pattern = `%${escaped}%`;
    const result = await query(
      `SELECT u.id, u.username
       FROM users u
       WHERE u.id <> $1
         AND LOWER(u.username) LIKE $2 ESCAPE '\\'
         AND NOT EXISTS (
           SELECT 1 FROM friendships f
           WHERE f.user_id = $1 AND f.friend_id = u.id
         )
         AND NOT EXISTS (
           SELECT 1 FROM friend_invitations fi
           WHERE fi.status = 'pending'
             AND (
               (fi.from_user_id = $1 AND fi.to_user_id = u.id)
               OR (fi.from_user_id = u.id AND fi.to_user_id = $1)
             )
         )
       ORDER BY u.username ASC
       LIMIT 20`,
      [req.user.id, pattern]
    );
    return res.json({ users: result.rows });
  } catch (err) {
    return next(err);
  }
});

// Invitaciones recibidas pendientes
router.get('/invitations/received', async (req, res, next) => {
  try {
    const result = await query(
      `SELECT fi.id, fi.from_user_id, u.username AS from_username, u.email AS from_email,
              fi.status, fi.created_at
       FROM friend_invitations fi
       JOIN users u ON u.id = fi.from_user_id
       WHERE fi.to_user_id = $1 AND fi.status = 'pending'
       ORDER BY fi.created_at DESC`,
      [req.user.id]
    );
    return res.json({ invitations: result.rows });
  } catch (err) {
    return next(err);
  }
});

// Invitaciones enviadas pendientes
router.get('/invitations/sent', async (req, res, next) => {
  try {
    const result = await query(
      `SELECT fi.id, fi.to_user_id, u.username AS to_username, u.email AS to_email,
              fi.status, fi.created_at, fi.responded_at
       FROM friend_invitations fi
       JOIN users u ON u.id = fi.to_user_id
       WHERE fi.from_user_id = $1 AND fi.status = 'pending'
       ORDER BY fi.created_at DESC`,
      [req.user.id]
    );
    return res.json({ invitations: result.rows });
  } catch (err) {
    return next(err);
  }
});

// Enviar invitación de amistad
router.post('/invitations', async (req, res, next) => {
  try {
    const raw = String(req.body?.usernameOrEmail || '')
      .trim()
      .replace(/^@/, '')
      .toLowerCase();
    if (!raw) {
      return res
        .status(400)
        .json({ error: 'Ingresa el @username del usuario.' });
    }

    const targetRes = await query(
      `SELECT id, username FROM users
       WHERE LOWER(username) = $1
       LIMIT 1`,
      [raw]
    );
    if (targetRes.rows.length === 0) {
      return res.status(404).json({
        error: 'No existe un usuario registrado con ese @username.',
      });
    }
    const target = targetRes.rows[0];
    if (target.id === req.user.id) {
      return res
        .status(400)
        .json({ error: 'No puedes enviarte una invitación a ti mismo.' });
    }

    const alreadyFriend = await query(
      'SELECT 1 FROM friendships WHERE user_id = $1 AND friend_id = $2',
      [req.user.id, target.id]
    );
    if (alreadyFriend.rows.length > 0) {
      return res
        .status(409)
        .json({ error: `Ya eres amigo de @${target.username}.` });
    }

    const existingPending = await query(
      `SELECT id, from_user_id FROM friend_invitations
       WHERE status = 'pending'
         AND (
           (from_user_id = $1 AND to_user_id = $2)
           OR (from_user_id = $2 AND to_user_id = $1)
         )
       LIMIT 1`,
      [req.user.id, target.id]
    );
    if (existingPending.rows.length > 0) {
      const inv = existingPending.rows[0];
      if (inv.from_user_id === req.user.id) {
        return res.status(409).json({
          error: `Ya tienes una invitación pendiente con @${target.username}.`,
        });
      }
      return res.status(409).json({
        error: `@${target.username} ya te envió una invitación. Acéptala en tus invitaciones pendientes.`,
      });
    }

    const insertRes = await query(
      `INSERT INTO friend_invitations (from_user_id, to_user_id, status)
       VALUES ($1, $2, 'pending')
       RETURNING id, from_user_id, to_user_id, status, created_at, responded_at`,
      [req.user.id, target.id]
    );

    await createNotification({
      userId: target.id,
      type: 'friend_invite',
      payload: {
        invitation_id: insertRes.rows[0].id,
        actor_user_id: req.user.id,
        actor_username: req.user.username,
      },
    });

    return res.status(201).json({
      invitation: insertRes.rows[0],
      invitedUser: target,
    });
  } catch (err) {
    return next(err);
  }
});

// Responder invitación de amistad
router.post('/invitations/:id/respond', async (req, res, next) => {
  const client = await pool.connect();
  try {
    const invitationId = req.params.id;
    const accept = Boolean(req.body?.accept);

    const invRes = await client.query(
      `SELECT id, from_user_id, to_user_id, status
       FROM friend_invitations
       WHERE id = $1 AND to_user_id = $2`,
      [invitationId, req.user.id]
    );
    if (invRes.rows.length === 0) {
      return res.status(404).json({ error: 'No se encontró la invitación.' });
    }
    const inv = invRes.rows[0];
    if (inv.status !== 'pending') {
      return res
        .status(409)
        .json({ error: 'Esta invitación ya fue respondida.' });
    }

    const nextStatus = accept ? 'accepted' : 'declined';
    await client.query('BEGIN');
    await client.query(
      `UPDATE friend_invitations
       SET status = $1, responded_at = NOW()
       WHERE id = $2`,
      [nextStatus, invitationId]
    );

    if (accept) {
      await client.query(
        `INSERT INTO friendships (user_id, friend_id)
         VALUES ($1, $2), ($2, $1)
         ON CONFLICT (user_id, friend_id) DO NOTHING`,
        [req.user.id, inv.from_user_id]
      );
    }
    await client.query('COMMIT');

    return res.json({ invitationId, status: nextStatus });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    return next(err);
  } finally {
    client.release();
  }
});

// Eliminar amistad
router.delete('/:friendId', async (req, res, next) => {
  try {
    const { friendId } = req.params;
    const del = await query(
      `DELETE FROM friendships
       WHERE (user_id = $1 AND friend_id = $2)
          OR (user_id = $2 AND friend_id = $1)`,
      [req.user.id, friendId]
    );
    if (del.rowCount === 0) {
      return res.status(404).json({ error: 'Ese usuario no es tu amigo.' });
    }
    return res.json({ removedUserId: friendId });
  } catch (err) {
    return next(err);
  }
});

export default router;

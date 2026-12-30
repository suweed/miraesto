import { Router } from 'express';
import { query } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { cleanupOldNotifications } from '../services/notificationService.js';

const router = Router();
router.use(requireAuth);

// Obtener historial reciente de notificaciones (leídas y no leídas)
router.get('/', async (req, res, next) => {
  try {
    cleanupOldNotifications().catch(() => {});
    const result = await query(
      `SELECT id, user_id, type, payload, is_read, created_at, read_at
       FROM notifications
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 80`,
      [req.user.id]
    );
    return res.json({ notifications: result.rows });
  } catch (err) {
    return next(err);
  }
});

// Obtener notificaciones no leídas del usuario actual
router.get('/unread', async (req, res, next) => {
  try {
    const result = await query(
      `SELECT id, user_id, type, payload, is_read, created_at
       FROM notifications
       WHERE user_id = $1 AND is_read = FALSE
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.user.id]
    );
    return res.json({ notifications: result.rows });
  } catch (err) {
    return next(err);
  }
});

// Marcar una notificación como leída
router.patch('/:id/read', async (req, res, next) => {
  try {
    const notifId = req.params.id;
    const upd = await query(
      `UPDATE notifications
       SET is_read = TRUE, read_at = NOW()
       WHERE id = $1 AND user_id = $2
       RETURNING id, is_read, read_at`,
      [notifId, req.user.id]
    );
    if (upd.rows.length === 0) {
      return res.status(404).json({ error: 'Notificación no encontrada.' });
    }
    return res.json({ notification: upd.rows[0] });
  } catch (err) {
    return next(err);
  }
});

// Marcar todas (o por tipo) como leídas
router.post('/read-all', async (req, res, next) => {
  try {
    const typeFilter = req.body?.type ? String(req.body.type) : null;
    if (typeFilter) {
      await query(
        `UPDATE notifications
         SET is_read = TRUE, read_at = NOW()
         WHERE user_id = $1 AND is_read = FALSE AND type = $2`,
        [req.user.id, typeFilter]
      );
    } else {
      await query(
        `UPDATE notifications
         SET is_read = TRUE, read_at = NOW()
         WHERE user_id = $1 AND is_read = FALSE`,
        [req.user.id]
      );
    }
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// Registrar o actualizar el push token del dispositivo
router.post('/push-token', async (req, res, next) => {
  try {
    const token = String(req.body?.token || '').trim();
    const platform = String(req.body?.platform || 'android').trim();
    if (!token) {
      return res.status(400).json({ error: 'Push token requerido.' });
    }

    await query(
      `INSERT INTO user_devices (user_id, push_token, platform, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (push_token)
       DO UPDATE SET user_id = $1, platform = $3, updated_at = NOW()`,
      [req.user.id, token, platform]
    );
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// Eliminar el push token al cerrar sesión
router.delete('/push-token', async (req, res, next) => {
  try {
    const token = String(req.body?.token || '').trim();
    if (token) {
      await query(
        'DELETE FROM user_devices WHERE push_token = $1 AND user_id = $2',
        [token, req.user.id]
      );
    }
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

export default router;

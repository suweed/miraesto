import { Router } from 'express';
import crypto from 'crypto';
import { pool, query } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { createNotification } from '../services/notificationService.js';

const router = Router();
router.use(requireAuth);

function makeShareToken() {
  return `shr_${crypto.randomBytes(6).toString('hex')}`;
}

// Listar listas accesibles (propias + compartidas aceptadas) con conteos
router.get('/', async (req, res, next) => {
  try {
    const result = await query(
      `SELECT l.*,
              u.username AS owner_username,
              (l.owner_id = $1) AS is_owner,
              (SELECT COUNT(*)::int FROM list_items li WHERE li.list_id = l.id) AS item_count,
              (SELECT COUNT(*)::int FROM list_members lm WHERE lm.list_id = l.id AND lm.status = 'accepted') + 1 AS members_count,
              (SELECT COUNT(*)::int FROM list_members lm WHERE lm.list_id = l.id AND lm.status = 'pending') AS pending_invites_count
       FROM lists l
       JOIN users u ON u.id = l.owner_id
       WHERE l.owner_id = $1
          OR (
            l.is_shared = TRUE
            AND EXISTS (
              SELECT 1 FROM list_members lm
              WHERE lm.list_id = l.id AND lm.user_id = $1 AND lm.status = 'accepted'
            )
          )
       ORDER BY l.is_default DESC, l.created_at ASC`,
      [req.user.id]
    );
    return res.json({ lists: result.rows });
  } catch (err) {
    return next(err);
  }
});

// Invitaciones pendientes a listas compartidas para el usuario actual
router.get('/invitations/pending', async (req, res, next) => {
  try {
    const result = await query(
      `SELECT lm.id, lm.list_id, lm.user_id, lm.invited_by_user_id, lm.role, lm.status, lm.invited_at,
              l.title AS list_title,
              inviter.username AS inviter_username,
              (SELECT COUNT(*)::int FROM list_items li WHERE li.list_id = l.id) AS item_count
       FROM list_members lm
       JOIN lists l ON l.id = lm.list_id
       JOIN users inviter ON inviter.id = lm.invited_by_user_id
       WHERE lm.user_id = $1 AND lm.status = 'pending'
       ORDER BY lm.invited_at DESC`,
      [req.user.id]
    );
    return res.json({ invitations: result.rows });
  } catch (err) {
    return next(err);
  }
});

// Responder invitación a lista compartida
router.post('/invitations/:memberId/respond', async (req, res, next) => {
  try {
    const { memberId } = req.params;
    const accept = Boolean(req.body?.accept);
    const nextStatus = accept ? 'accepted' : 'declined';

    const upd = await query(
      `UPDATE list_members
       SET status = $1, responded_at = NOW()
       WHERE id = $2 AND user_id = $3
       RETURNING id, status`,
      [nextStatus, memberId, req.user.id]
    );
    if (upd.rows.length === 0) {
      return res.status(404).json({ error: 'No se encontró la invitación.' });
    }
    return res.json({ memberId, status: nextStatus });
  } catch (err) {
    return next(err);
  }
});

// Crear lista (opcionalmente compartida con amigos)
router.post('/', async (req, res, next) => {
  const client = await pool.connect();
  try {
    const title = String(req.body?.title || '').trim();
    const invitedUserIds = Array.isArray(req.body?.invitedUserIds)
      ? req.body.invitedUserIds
      : [];
    const isShared = Boolean(req.body?.isShared || invitedUserIds.length > 0);

    if (!title) {
      return res
        .status(400)
        .json({ error: 'El nombre de la lista es obligatorio.' });
    }

    await client.query('BEGIN');
    const listRes = await client.query(
      `INSERT INTO lists (owner_id, title, is_default, is_shared, share_token)
       VALUES ($1, $2, FALSE, $3, $4)
       RETURNING *`,
      [req.user.id, title, isShared, isShared ? makeShareToken() : null]
    );
    const newList = listRes.rows[0];

    const notifiedFriendIds = [];
    if (invitedUserIds.length > 0) {
      const validFriends = await client.query(
        `SELECT friend_id FROM friendships
         WHERE user_id = $1 AND friend_id = ANY($2::uuid[])`,
        [req.user.id, invitedUserIds]
      );
      for (const row of validFriends.rows) {
        await client.query(
          `INSERT INTO list_members (list_id, user_id, invited_by_user_id, role, status)
           VALUES ($1, $2, $3, 'editor', 'pending')
           ON CONFLICT (list_id, user_id) DO NOTHING`,
          [newList.id, row.friend_id, req.user.id]
        );
        notifiedFriendIds.push(row.friend_id);
      }
    }

    await client.query('COMMIT');

    if (notifiedFriendIds.length > 0) {
      await Promise.all(
        notifiedFriendIds.map((friendId) =>
          createNotification({
            userId: friendId,
            type: 'list_invite',
            payload: {
              list_id: newList.id,
              list_title: newList.title,
              actor_user_id: req.user.id,
              actor_username: req.user.username,
            },
          })
        )
      );
    }

    return res.status(201).json({ list: newList });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    return next(err);
  } finally {
    client.release();
  }
});

// Editar lista (solo dueño y no default)
router.patch('/:id', async (req, res, next) => {
  try {
    const listId = req.params.id;
    const found = await query('SELECT * FROM lists WHERE id = $1', [listId]);
    if (found.rows.length === 0) {
      return res.status(404).json({ error: 'No se encontró la lista.' });
    }
    const list = found.rows[0];
    if (list.is_default) {
      return res.status(400).json({
        error: '"Mi lista" es la lista por defecto y no se puede renombrar.',
      });
    }
    if (list.owner_id !== req.user.id) {
      return res
        .status(403)
        .json({ error: 'Solo el creador de la lista puede editarla.' });
    }

    const title =
      typeof req.body?.title === 'string'
        ? req.body.title.trim()
        : list.title;
    if (!title) {
      return res
        .status(400)
        .json({ error: 'El nombre de la lista no puede quedar vacío.' });
    }
    const isShared =
      typeof req.body?.isShared === 'boolean'
        ? req.body.isShared
        : list.is_shared;
    const shareToken =
      isShared && !list.share_token ? makeShareToken() : list.share_token;

    const upd = await query(
      `UPDATE lists
       SET title = $1, is_shared = $2, share_token = $3, updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [title, isShared, shareToken, listId]
    );
    return res.json({ list: upd.rows[0] });
  } catch (err) {
    return next(err);
  }
});

// Eliminar lista (solo dueño y no default)
router.delete('/:id', async (req, res, next) => {
  try {
    const listId = req.params.id;
    const found = await query('SELECT * FROM lists WHERE id = $1', [listId]);
    if (found.rows.length === 0) {
      return res.status(404).json({ error: 'No se encontró la lista.' });
    }
    const list = found.rows[0];
    if (list.is_default) {
      return res.status(400).json({
        error: '"Mi lista" es la lista principal y no se puede eliminar.',
      });
    }
    if (list.owner_id !== req.user.id) {
      return res
        .status(403)
        .json({ error: 'Solo el creador de la lista puede eliminarla.' });
    }

    await query('DELETE FROM lists WHERE id = $1', [listId]);
    return res.json({ deleted_list_id: listId });
  } catch (err) {
    return next(err);
  }
});

// Ver miembros de una lista (solo dueño o miembro aceptado)
router.get('/:id/members', async (req, res, next) => {
  try {
    const listId = req.params.id;
    const listRes = await query(
      `SELECT l.id, l.owner_id, u.username
       FROM lists l
       JOIN users u ON u.id = l.owner_id
       WHERE l.id = $1`,
      [listId]
    );
    if (listRes.rows.length === 0) {
      return res.status(404).json({ error: 'No se encontró la lista.' });
    }
    const owner = listRes.rows[0];
    const isOwner = owner.owner_id === req.user.id;
    if (!isOwner) {
      const memberCheck = await query(
        `SELECT 1 FROM list_members
         WHERE list_id = $1 AND user_id = $2 AND status = 'accepted'
         LIMIT 1`,
        [listId, req.user.id]
      );
      if (memberCheck.rows.length === 0) {
        return res
          .status(403)
          .json({ error: 'No tienes permiso para ver los miembros de esta lista.' });
      }
    }

    const ownerEntry = {
      id: `owner-${owner.id}`,
      list_id: listId,
      user_id: owner.owner_id,
      username: owner.username,
      role: 'owner',
      status: 'accepted',
    };

    const membersRes = await query(
      `SELECT lm.id, lm.list_id, lm.user_id, lm.role, lm.status, lm.invited_at,
              u.username
       FROM list_members lm
       JOIN users u ON u.id = lm.user_id
       WHERE lm.list_id = $1 AND lm.status <> 'declined'
       ORDER BY lm.invited_at ASC`,
      [listId]
    );

    return res.json({ members: [ownerEntry, ...membersRes.rows] });
  } catch (err) {
    return next(err);
  }
});

// Invitar a un amigo a una lista propia
router.post('/:id/invitations', async (req, res, next) => {
  try {
    const listId = req.params.id;
    const raw = String(req.body?.usernameOrEmailOrId || '')
      .trim()
      .replace(/^@/, '');
    if (!raw) {
      return res
        .status(400)
        .json({ error: 'Ingresa el username o correo de tu amigo.' });
    }

    const listRes = await query('SELECT * FROM lists WHERE id = $1', [listId]);
    if (listRes.rows.length === 0) {
      return res.status(404).json({ error: 'No se encontró la lista.' });
    }
    const list = listRes.rows[0];
    if (list.owner_id !== req.user.id) {
      return res
        .status(403)
        .json({ error: 'Solo el creador de la lista puede invitar amigos.' });
    }
    if (list.is_default) {
      return res
        .status(400)
        .json({ error: '"Mi lista" es personal y no se puede compartir.' });
    }

    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        raw
      );
    const friendRes = isUuid
      ? await query(
          'SELECT id, username, email FROM users WHERE id = $1 LIMIT 1',
          [raw]
        )
      : await query(
          `SELECT id, username, email FROM users
           WHERE LOWER(username) = LOWER($1) OR LOWER(email) = LOWER($1)
           LIMIT 1`,
          [raw]
        );
    if (friendRes.rows.length === 0) {
      return res.status(404).json({
        error: 'No existe un usuario registrado con ese username o correo.',
      });
    }
    const friend = friendRes.rows[0];
    if (friend.id === req.user.id) {
      return res
        .status(400)
        .json({ error: 'Ya eres el dueño de esta lista.' });
    }

    const isFriendRes = await query(
      'SELECT 1 FROM friendships WHERE user_id = $1 AND friend_id = $2',
      [req.user.id, friend.id]
    );
    if (isFriendRes.rows.length === 0) {
      return res.status(403).json({
        error: `Solo puedes compartir listas con tus amigos. Envía primero una solicitud de amistad a @${friend.username}.`,
      });
    }

    if (!list.is_shared) {
      await query(
        `UPDATE lists SET is_shared = TRUE, share_token = COALESCE(share_token, $1), updated_at = NOW()
         WHERE id = $2`,
        [makeShareToken(), listId]
      );
    }

    const upsert = await query(
      `INSERT INTO list_members (list_id, user_id, invited_by_user_id, role, status)
       VALUES ($1, $2, $3, 'editor', 'pending')
       ON CONFLICT (list_id, user_id)
       DO UPDATE SET status = 'pending', invited_by_user_id = $3, invited_at = NOW(), responded_at = NULL
       RETURNING *`,
      [listId, friend.id, req.user.id]
    );

    await createNotification({
      userId: friend.id,
      type: 'list_invite',
      payload: {
        list_id: listId,
        list_title: list.title,
        actor_user_id: req.user.id,
        actor_username: req.user.username,
      },
    });

    return res.status(201).json({
      invitation: upsert.rows[0],
      invitedUser: friend,
    });
  } catch (err) {
    return next(err);
  }
});

// Eliminar miembro de una lista (solo administrador)
router.delete('/:id/members/:userId', async (req, res, next) => {
  try {
    const { id: listId, userId } = req.params;
    const listRes = await query('SELECT owner_id FROM lists WHERE id = $1', [
      listId,
    ]);
    if (listRes.rows.length === 0) {
      return res.status(404).json({ error: 'No se encontró la lista.' });
    }
    if (listRes.rows[0].owner_id !== req.user.id) {
      return res.status(403).json({
        error: 'Solo el administrador de la lista puede eliminar miembros.',
      });
    }
    if (userId === req.user.id) {
      return res.status(400).json({
        error: 'No puedes eliminarte a ti mismo como administrador.',
      });
    }

    const del = await query(
      'DELETE FROM list_members WHERE list_id = $1 AND user_id = $2',
      [listId, userId]
    );
    if (del.rowCount === 0) {
      return res
        .status(404)
        .json({ error: 'Ese usuario no forma parte de esta lista.' });
    }
    return res.json({ listId, removedUserId: userId });
  } catch (err) {
    return next(err);
  }
});

export default router;

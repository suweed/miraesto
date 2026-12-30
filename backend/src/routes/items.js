import { Router } from 'express';
import { query } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import {
  createNotification,
  notifySharedListMembers,
} from '../services/notificationService.js';

const VALID_REACTIONS = new Set(['sparkle_eye', 'star', 'heart', 'fire']);

function isSafeHttpUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const router = Router();
router.use(requireAuth);

// Obtener feed paginado (general o de una lista específica) con filtros
router.get('/', async (req, res, next) => {
  try {
    const pageSize = Math.min(Math.max(Number(req.query.pageSize || 10), 1), 50);
    const listId =
      req.query.listId && req.query.listId !== 'all'
        ? String(req.query.listId)
        : null;
    const sortOrder = req.query.sortOrder === 'asc' ? 'ASC' : 'DESC';
    const dateFrom = req.query.dateFrom ? String(req.query.dateFrom) : null;
    const dateTo = req.query.dateTo ? String(req.query.dateTo) : null;
    const offset = Math.max(Number(req.query.offset || 0), 0);

    const params = [req.user.id];
    const conditions = [
      `(l.owner_id = $1 OR (l.is_shared = TRUE AND EXISTS (
          SELECT 1 FROM list_members lm
          WHERE lm.list_id = l.id AND lm.user_id = $1 AND lm.status = 'accepted'
        )))`,
    ];

    if (listId) {
      params.push(listId);
      conditions.push(`li.list_id = $${params.length}`);
    }
    if (dateFrom) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
        return res
          .status(400)
          .json({ error: 'Formato de dateFrom inválido (AAAA-MM-DD).' });
      }
      params.push(`${dateFrom}T00:00:00.000Z`);
      conditions.push(`li.created_at >= $${params.length}`);
    }
    if (dateTo) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
        return res
          .status(400)
          .json({ error: 'Formato de dateTo inválido (AAAA-MM-DD).' });
      }
      params.push(`${dateTo}T23:59:59.999Z`);
      conditions.push(`li.created_at <= $${params.length}`);
    }

    const whereSql = conditions.join(' AND ');

    params.push(pageSize + 1, offset);
    const limitIdx = params.length - 1;
    const offsetIdx = params.length;

    const result = await query(
      `SELECT li.*,
              l.title AS list_title,
              l.is_shared AS list_is_shared,
              u.username AS added_by_username,
              (li.added_by_user_id = $1) AS can_edit,
              (li.added_by_user_id = $1) AS can_delete,
              (SELECT COUNT(*)::int FROM item_reactions ir WHERE ir.item_id = li.id) AS reactions_count,
              (SELECT ir2.reaction_type FROM item_reactions ir2 WHERE ir2.item_id = li.id AND ir2.user_id = $1 LIMIT 1) AS my_reaction,
              COALESCE(
                (SELECT json_object_agg(t.reaction_type, t.cnt)
                 FROM (
                   SELECT ir3.reaction_type, COUNT(*)::int AS cnt
                   FROM item_reactions ir3
                   WHERE ir3.item_id = li.id
                   GROUP BY ir3.reaction_type
                 ) t),
                '{}'::json
              ) AS reactions_summary
       FROM list_items li
       JOIN lists l ON l.id = li.list_id
       JOIN users u ON u.id = li.added_by_user_id
       WHERE ${whereSql}
       ORDER BY li.created_at ${sortOrder}
       LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
      params
    );

    const hasMore = result.rows.length > pageSize;
    const items = hasMore ? result.rows.slice(0, pageSize) : result.rows;

    return res.json({ items, hasMore });
  } catch (err) {
    return next(err);
  }
});

// Agregar un link a una lista accesible
router.post('/', async (req, res, next) => {
  try {
    const url = String(req.body?.url || '').trim();
    const originalUrl = String(req.body?.original_url || url).trim();
    const platform = String(req.body?.platform || 'other').trim();
    const title = req.body?.title ? String(req.body.title).trim() : null;
    const description = req.body?.description
      ? String(req.body.description).trim()
      : null;
    const thumbnailUrl = req.body?.thumbnail_url
      ? String(req.body.thumbnail_url).trim()
      : null;
    const canEmbed =
      typeof req.body?.can_embed === 'boolean' ? req.body.can_embed : true;

    if (!isSafeHttpUrl(url) || !isSafeHttpUrl(originalUrl)) {
      return res
        .status(400)
        .json({ error: 'Ingresa un enlace válido (http:// o https://).' });
    }
    if (thumbnailUrl && !isSafeHttpUrl(thumbnailUrl)) {
      return res
        .status(400)
        .json({ error: 'La URL de miniatura no es válida.' });
    }

    let targetListId = req.body?.list_id ? String(req.body.list_id) : null;

    if (targetListId) {
      const access = await query(
        `SELECT l.id FROM lists l
         WHERE l.id = $1
           AND (
             l.owner_id = $2
             OR (l.is_shared = TRUE AND EXISTS (
               SELECT 1 FROM list_members lm
               WHERE lm.list_id = l.id AND lm.user_id = $2 AND lm.status = 'accepted'
             ))
           )`,
        [targetListId, req.user.id]
      );
      if (access.rows.length === 0) {
        return res
          .status(403)
          .json({ error: 'No tienes permiso para agregar links a esta lista.' });
      }
    } else {
      const def = await query(
        'SELECT id FROM lists WHERE owner_id = $1 AND is_default = TRUE LIMIT 1',
        [req.user.id]
      );
      if (def.rows.length === 0) {
        return res
          .status(404)
          .json({ error: 'No se encontró tu lista por defecto.' });
      }
      targetListId = def.rows[0].id;
    }

    const insert = await query(
      `INSERT INTO list_items
         (list_id, added_by_user_id, url, original_url, platform, title, description, thumbnail_url, can_embed)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        targetListId,
        req.user.id,
        url,
        originalUrl,
        platform,
        title,
        description,
        thumbnailUrl,
        canEmbed,
      ]
    );

    const insertedItem = insert.rows[0];
    const listInfo = await query(
      'SELECT title, is_shared FROM lists WHERE id = $1 LIMIT 1',
      [targetListId]
    );
    if (listInfo.rows[0]?.is_shared) {
      await notifySharedListMembers({
        listId: targetListId,
        listTitle: listInfo.rows[0].title,
        actorUserId: req.user.id,
        actorUsername: req.user.username,
        item: insertedItem,
      });
    }

    return res.status(201).json({ item: insertedItem });
  } catch (err) {
    return next(err);
  }
});

// Editar link (solo quien lo agregó)
router.patch('/:id', async (req, res, next) => {
  try {
    const itemId = req.params.id;
    const found = await query('SELECT * FROM list_items WHERE id = $1', [
      itemId,
    ]);
    if (found.rows.length === 0) {
      return res.status(404).json({ error: 'No se encontró el enlace.' });
    }
    const existing = found.rows[0];
    if (existing.added_by_user_id !== req.user.id) {
      return res
        .status(403)
        .json({ error: 'Solo puedes editar los links que tú agregaste.' });
    }

    const url =
      typeof req.body?.url === 'string' && req.body.url.trim()
        ? req.body.url.trim()
        : existing.url;
    if (!isSafeHttpUrl(url)) {
      return res
        .status(400)
        .json({ error: 'Ingresa un enlace válido (http:// o https://).' });
    }
    const platform =
      typeof req.body?.platform === 'string' && req.body.platform.trim()
        ? req.body.platform.trim()
        : existing.platform;
    const listId =
      typeof req.body?.list_id === 'string' && req.body.list_id
        ? req.body.list_id
        : existing.list_id;

    if (listId !== existing.list_id) {
      const targetAccess = await query(
        `SELECT l.id FROM lists l
         WHERE l.id = $1
           AND (
             l.owner_id = $2
             OR (l.is_shared = TRUE AND EXISTS (
               SELECT 1 FROM list_members lm
               WHERE lm.list_id = l.id AND lm.user_id = $2 AND lm.status = 'accepted'
             ))
           )`,
        [listId, req.user.id]
      );
      if (targetAccess.rows.length === 0) {
        return res
          .status(403)
          .json({ error: 'No tienes permiso para mover el enlace a esa lista.' });
      }
    }
    const title =
      req.body?.title !== undefined
        ? req.body.title && String(req.body.title).trim()
          ? String(req.body.title).trim()
          : null
        : existing.title;
    const description =
      req.body?.description !== undefined
        ? req.body.description && String(req.body.description).trim()
          ? String(req.body.description).trim()
          : null
        : existing.description;

    const upd = await query(
      `UPDATE list_items
       SET url = $1, platform = $2, list_id = $3, title = $4, description = $5, updated_at = NOW()
       WHERE id = $6
       RETURNING *`,
      [url, platform, listId, title, description, itemId]
    );

    return res.json({ item: upd.rows[0] });
  } catch (err) {
    return next(err);
  }
});

// Eliminar link (solo quien lo agregó)
router.delete('/:id', async (req, res, next) => {
  try {
    const itemId = req.params.id;
    const found = await query(
      'SELECT added_by_user_id FROM list_items WHERE id = $1',
      [itemId]
    );
    if (found.rows.length === 0) {
      return res.status(404).json({ error: 'No se encontró el enlace.' });
    }
    if (found.rows[0].added_by_user_id !== req.user.id) {
      return res
        .status(403)
        .json({ error: 'Solo puedes eliminar los links que tú agregaste.' });
    }

    await query('DELETE FROM list_items WHERE id = $1', [itemId]);
    return res.json({ deleted: true, id: itemId });
  } catch (err) {
    return next(err);
  }
});

// Toggle / cambiar reacción a un video o enlace
router.post('/:id/reaction', async (req, res, next) => {
  try {
    const itemId = req.params.id;
    const rawType = String(req.body?.type || 'sparkle_eye').trim();
    if (!VALID_REACTIONS.has(rawType)) {
      return res.status(400).json({ error: 'Tipo de reacción inválido.' });
    }

    const accessRes = await query(
      `SELECT li.id, li.list_id, li.title, li.added_by_user_id, l.title AS list_title, l.owner_id AS list_owner_id
       FROM list_items li
       JOIN lists l ON l.id = li.list_id
       WHERE li.id = $1
         AND (
           l.owner_id = $2
           OR (l.is_shared = TRUE AND EXISTS (
             SELECT 1 FROM list_members lm
             WHERE lm.list_id = l.id AND lm.user_id = $2 AND lm.status = 'accepted'
           ))
         )`,
      [itemId, req.user.id]
    );
    if (accessRes.rows.length === 0) {
      return res
        .status(404)
        .json({ error: 'No se encontró el enlace o no tienes acceso.' });
    }
    const item = accessRes.rows[0];

    const existingRes = await query(
      `SELECT reaction_type FROM item_reactions
       WHERE item_id = $1 AND user_id = $2 LIMIT 1`,
      [itemId, req.user.id]
    );

    let myReaction = null;
    if (existingRes.rows[0]?.reaction_type === rawType) {
      await query(
        'DELETE FROM item_reactions WHERE item_id = $1 AND user_id = $2',
        [itemId, req.user.id]
      );
      myReaction = null;
    } else {
      await query(
        `INSERT INTO item_reactions (item_id, user_id, reaction_type, updated_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (item_id, user_id)
         DO UPDATE SET reaction_type = $3, updated_at = NOW()`,
        [itemId, req.user.id, rawType]
      );
      myReaction = rawType;

      // Notificar al autor del video y al dueño de la lista (sin duplicados y excluyendo a quien reaccionó)
      const recipients = new Set();
      if (item.added_by_user_id && item.added_by_user_id !== req.user.id) {
        recipients.add(item.added_by_user_id);
      }
      if (item.list_owner_id && item.list_owner_id !== req.user.id) {
        recipients.add(item.list_owner_id);
      }

      if (recipients.size > 0) {
        const notifPayload = {
          item_id: item.id,
          list_id: item.list_id,
          list_title: item.list_title,
          title: item.title || null,
          reaction_type: rawType,
          actor_user_id: req.user.id,
          actor_username: req.user.username,
        };
        await Promise.all(
          Array.from(recipients).map((recipientId) =>
            createNotification({
              userId: recipientId,
              type: 'item_reaction',
              payload: notifPayload,
            })
          )
        );
      }
    }

    const countsRes = await query(
      `SELECT reaction_type, COUNT(*)::int AS count
       FROM item_reactions
       WHERE item_id = $1
       GROUP BY reaction_type`,
      [itemId]
    );

    const summary = {};
    let total = 0;
    countsRes.rows.forEach((r) => {
      summary[r.reaction_type] = r.count;
      total += r.count;
    });

    return res.json({
      item_id: itemId,
      reactions_count: total,
      reactions_summary: summary,
      my_reaction: myReaction,
    });
  } catch (err) {
    return next(err);
  }
});

// Ver quién reaccionó a un video y con qué icono (solo con acceso a la lista)
router.get('/:id/reactions', async (req, res, next) => {
  try {
    const itemId = req.params.id;
    const accessRes = await query(
      `SELECT li.id
       FROM list_items li
       JOIN lists l ON l.id = li.list_id
       WHERE li.id = $1
         AND (
           l.owner_id = $2
           OR (l.is_shared = TRUE AND EXISTS (
             SELECT 1 FROM list_members lm
             WHERE lm.list_id = l.id AND lm.user_id = $2 AND lm.status = 'accepted'
           ))
         )`,
      [itemId, req.user.id]
    );
    if (accessRes.rows.length === 0) {
      return res
        .status(404)
        .json({ error: 'No se encontró el enlace o no tienes acceso.' });
    }

    const result = await query(
      `SELECT ir.user_id, ir.reaction_type, ir.updated_at, u.username
       FROM item_reactions ir
       JOIN users u ON u.id = ir.user_id
       WHERE ir.item_id = $1
       ORDER BY ir.updated_at DESC`,
      [itemId]
    );

    const summary = {};
    result.rows.forEach((r) => {
      summary[r.reaction_type] = (summary[r.reaction_type] || 0) + 1;
    });

    return res.json({
      item_id: itemId,
      reactions_count: result.rows.length,
      reactions_summary: summary,
      reactions: result.rows,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;

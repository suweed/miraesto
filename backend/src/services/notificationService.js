import { query } from '../db.js';

export async function ensureNotificationsTable() {
  await query(`
    CREATE TABLE IF NOT EXISTS notifications (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type VARCHAR(32) NOT NULL
        CHECK (type IN ('friend_invite', 'list_invite', 'new_shared_item')),
      payload JSONB NOT NULL DEFAULT '{}'::jsonb,
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      read_at TIMESTAMPTZ
    );
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
      ON notifications (user_id, is_read, created_at DESC);
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS user_devices (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      push_token TEXT NOT NULL UNIQUE,
      platform VARCHAR(16) NOT NULL DEFAULT 'android',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_user_devices_user
      ON user_devices (user_id);
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS item_reactions (
      item_id UUID NOT NULL REFERENCES list_items(id) ON DELETE CASCADE,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reaction_type VARCHAR(20) NOT NULL
        CHECK (reaction_type IN ('sparkle_eye', 'star', 'heart', 'fire')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (item_id, user_id)
    );
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_item_reactions_item
      ON item_reactions (item_id);
  `);
  await query(`
    ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
  `);
  await query(`
    ALTER TABLE notifications
      ADD CONSTRAINT notifications_type_check
      CHECK (type IN ('friend_invite', 'list_invite', 'new_shared_item', 'item_reaction'));
  `);
  await cleanupOldNotifications().catch(() => {});
}

let lastCleanupAt = 0;

export async function cleanupOldNotifications({ force = false } = {}) {
  const now = Date.now();
  // Como máximo cada 30 minutos para no sobrecargar en cada lectura
  if (!force && now - lastCleanupAt < 30 * 60 * 1000) return;
  lastCleanupAt = now;
  await query(`
    DELETE FROM notifications
    WHERE (is_read = TRUE AND COALESCE(read_at, created_at) < NOW() - INTERVAL '1 day')
       OR (is_read = FALSE AND created_at < NOW() - INTERVAL '7 days')
  `);
}

const REACTION_EMOJI_MAP = {
  sparkle_eye: '✨',
  star: '⭐',
  heart: '❤️',
  fire: '🔥',
};

function buildPushMessage(type, payload = {}) {
  const actor = payload.actor_username ? `@${payload.actor_username}` : 'Alguien';
  if (type === 'friend_invite') {
    return {
      title: 'Nueva solicitud de amistad',
      body: `${actor} quiere agregarte como amigo`,
    };
  }
  if (type === 'list_invite') {
    return {
      title: 'Invitación a lista compartida',
      body: `${actor} te invitó a "${payload.list_title || 'una lista'}"`,
    };
  }
  if (type === 'item_reaction') {
    const emoji = REACTION_EMOJI_MAP[payload.reaction_type] || '✨';
    return {
      title: `Nueva reacción en ${payload.list_title || 'tu video'}`,
      body: `${actor} reaccionó con ${emoji} a ${payload.title ? `"${payload.title}"` : 'tu video'}`,
    };
  }
  return {
    title: `Nuevo video en ${payload.list_title || 'lista compartida'}`,
    body: `${actor} compartió ${payload.title ? `"${payload.title}"` : 'un nuevo enlace'}`,
  };
}

async function sendExpoPushToUser(userId, type, payload = {}, notifId = null) {
  try {
    const tokensRes = await query(
      'SELECT push_token FROM user_devices WHERE user_id = $1',
      [userId]
    );
    if (tokensRes.rows.length === 0) {
      console.log(`[Push] Sin tokens registrados en user_devices para userId=${userId}`);
      return;
    }

    const { title, body } = buildPushMessage(type, payload);
    const messages = tokensRes.rows
      .map((r) => r.push_token)
      .filter((t) => typeof t === 'string' && t.length > 0)
      .map((to) => ({
        to,
        sound: 'default',
        title,
        body,
        priority: 'high',
        channelId: 'miraesto_alerts',
        data: {
          notification_id: notifId,
          type,
          ...payload,
        },
      }));

    if (messages.length === 0) return;

    const pushRes = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(messages),
    });
    const pushData = await pushRes.text();
    console.log(`[Push] Enviado a ${messages.length} dispositivo(s) (${pushRes.status}): ${pushData}`);
  } catch (err) {
    console.error('[Push] Error enviando notificación push:', err.message);
  }
}

export async function createNotification({ userId, type, payload = {} }) {
  if (!userId || !type) return null;
  try {
    const res = await query(
      `INSERT INTO notifications (user_id, type, payload)
       VALUES ($1, $2, $3::jsonb)
       RETURNING id, user_id, type, payload, is_read, created_at`,
      [userId, type, JSON.stringify(payload)]
    );
    const created = res.rows[0] || null;
    if (created) {
      // Envío asíncrono de push notification real (FCM vía Expo Push API)
      sendExpoPushToUser(userId, type, payload, created.id);
    }
    return created;
  } catch (err) {
    console.error('[Notifications] Error creando notificación:', err.message);
    return null;
  }
}

export async function notifySharedListMembers({
  listId,
  actorUserId,
  actorUsername,
  item,
  listTitle,
}) {
  try {
    const recipientsRes = await query(
      `SELECT DISTINCT recipient_id FROM (
         SELECT l.owner_id AS recipient_id
         FROM lists l
         WHERE l.id = $1 AND l.is_shared = TRUE
         UNION
         SELECT lm.user_id AS recipient_id
         FROM list_members lm
         WHERE lm.list_id = $1 AND lm.status = 'accepted'
       ) r
       WHERE recipient_id <> $2`,
      [listId, actorUserId]
    );

    if (recipientsRes.rows.length === 0) return;

    const payload = {
      list_id: listId,
      list_title: listTitle || 'Lista compartida',
      item_id: item.id,
      url: item.original_url || item.url,
      title: item.title || null,
      description: item.description || null,
      thumbnail_url: item.thumbnail_url || null,
      platform: item.platform || 'other',
      actor_user_id: actorUserId,
      actor_username: actorUsername || 'alguien',
    };

    await Promise.all(
      recipientsRes.rows.map((row) =>
        createNotification({
          userId: row.recipient_id,
          type: 'new_shared_item',
          payload,
        })
      )
    );
  } catch (err) {
    console.error('[Notifications] Error notificando lista compartida:', err.message);
  }
}

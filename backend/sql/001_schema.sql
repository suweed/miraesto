-- ============================================================================
-- MiraEsto - Esquema completo de PostgreSQL (001_schema.sql)
-- Tablas:
--   1. users
--   2. friend_invitations
--   3. friendships
--   4. lists
--   5. list_members
--   6. list_items
--   7. notifications
--   8. user_devices
--   9. item_reactions
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Usuarios registrados
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username VARCHAR(40) NOT NULL UNIQUE,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  birthdate DATE NOT NULL,
  theme_id VARCHAR(20) NOT NULL DEFAULT 'emerald'
    CHECK (theme_id IN ('emerald', 'ruby', 'cobalt')),
  theme_mode VARCHAR(10) NOT NULL DEFAULT 'light'
    CHECK (theme_mode IN ('light', 'dark')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_username_lower ON users (LOWER(username));
CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users (LOWER(email));

-- 2. Invitaciones de amistad
CREATE TABLE IF NOT EXISTS friend_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(16) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  responded_at TIMESTAMPTZ,
  CHECK (from_user_id <> to_user_id)
);

CREATE INDEX IF NOT EXISTS idx_friend_invitations_to_status
  ON friend_invitations (to_user_id, status);
CREATE INDEX IF NOT EXISTS idx_friend_invitations_from
  ON friend_invitations (from_user_id);

-- 3. Amistades activas (bidireccionales: A->B y B->A)
CREATE TABLE IF NOT EXISTS friendships (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  friend_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, friend_id),
  CHECK (user_id <> friend_id)
);

CREATE INDEX IF NOT EXISTS idx_friendships_user ON friendships (user_id);

-- 4. Listas (personales y compartidas)
CREATE TABLE IF NOT EXISTS lists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(120) NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  is_shared BOOLEAN NOT NULL DEFAULT FALSE,
  share_token VARCHAR(64) UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lists_owner ON lists (owner_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_lists_one_default_per_user
  ON lists (owner_id)
  WHERE is_default = TRUE;

-- 5. Miembros e invitaciones de listas compartidas
CREATE TABLE IF NOT EXISTS list_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  list_id UUID NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invited_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL DEFAULT 'editor'
    CHECK (role IN ('editor')),
  status VARCHAR(16) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'declined')),
  invited_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  responded_at TIMESTAMPTZ,
  UNIQUE (list_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_list_members_user_status
  ON list_members (user_id, status);
CREATE INDEX IF NOT EXISTS idx_list_members_list
  ON list_members (list_id);

-- 6. Enlaces guardados dentro de las listas
CREATE TABLE IF NOT EXISTS list_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  list_id UUID NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
  added_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  original_url TEXT NOT NULL,
  platform VARCHAR(32) NOT NULL DEFAULT 'other',
  title VARCHAR(240),
  description TEXT,
  thumbnail_url TEXT,
  can_embed BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_list_items_list_created
  ON list_items (list_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_list_items_added_by
  ON list_items (added_by_user_id);

-- 7. Notificaciones
-- Tipos:
--   - friend_invite   : Alguien te envió solicitud de amistad
--   - list_invite     : Alguien te invitó a una lista compartida
--   - new_shared_item : Un amigo agregó un nuevo video/link a una lista compartida
--   - item_reaction   : Alguien reaccionó a un video/link
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(32) NOT NULL
    CHECK (type IN ('friend_invite', 'list_invite', 'new_shared_item', 'item_reaction')),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON notifications (user_id, is_read, created_at DESC);

-- 8. Dispositivos / Push Tokens (Expo Push / FCM)
CREATE TABLE IF NOT EXISTS user_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  push_token TEXT NOT NULL UNIQUE,
  platform VARCHAR(16) NOT NULL DEFAULT 'android',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_devices_user ON user_devices (user_id);

-- 9. Reacciones a videos/enlaces
-- Tipos:
--   - sparkle_eye : Ojo con brillo (default de MiraEsto)
--   - star        : Estrella
--   - heart       : Corazón
--   - fire        : Fueguito
CREATE TABLE IF NOT EXISTS item_reactions (
  item_id UUID NOT NULL REFERENCES list_items(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reaction_type VARCHAR(20) NOT NULL
    CHECK (reaction_type IN ('sparkle_eye', 'star', 'heart', 'fire')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (item_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_item_reactions_item ON item_reactions (item_id);

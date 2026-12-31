import { parseSharedInput } from '../utils/linkParser.js';
import {
  consumeNativeSharedInbox,
  hasNativeShareStorage,
  readPersistedAppState,
  setNativeApiAuthConfig,
  syncNativeListsCatalog,
  writePersistedAppState,
} from '../../modules/miraesto-share/index.js';
import {
  apiRequest,
  getApiBaseUrl,
  getAuthToken,
  setAuthToken,
  setUnauthorizedHandler,
} from './apiClient.js';
import {
  deleteSecureAuthToken,
  getSecureAuthToken,
  saveSecureAuthToken,
} from './secureTokenService.js';

export const DEFAULT_LIST_ID = 'list-default';
export const GUEST_USER_ID = 'guest-local';
export const DEMO_USER_ID = GUEST_USER_ID;
export const FEED_PAGE_SIZE = 10;

const INITIAL_GUEST_LISTS = [
  {
    id: DEFAULT_LIST_ID,
    owner_id: GUEST_USER_ID,
    title: 'Mi lista',
    is_default: true,
    is_shared: false,
    share_token: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

let usersStore = [];
let listMembersStore = [];
let friendsStore = [];
let friendInvitationsStore = [];
let currentUserId = null; // null = modo libre local sin sesión
let themeId = 'emerald'; // 'emerald' | 'ruby' | 'cobalt'
let themeMode = 'light'; // 'light' | 'dark'
let themeByUserId = {}; // { [userId]: { themeId, themeMode } }

const VALID_THEME_IDS = ['emerald', 'ruby', 'cobalt'];

function normalizeThemeId(value) {
  return VALID_THEME_IDS.includes(value) ? value : 'emerald';
}

function normalizeThemeMode(value) {
  return value === 'dark' ? 'dark' : 'light';
}

function applyThemeForUser(userId, remoteUser = null) {
  const saved = userId && themeByUserId[userId] ? themeByUserId[userId] : null;
  themeId = normalizeThemeId(remoteUser?.theme_id || saved?.themeId);
  themeMode = normalizeThemeMode(remoteUser?.theme_mode || saved?.themeMode);
  if (userId) {
    themeByUserId = {
      ...themeByUserId,
      [userId]: { themeId, themeMode },
    };
  }
}
let listsStore = [...INITIAL_GUEST_LISTS];
let feedStore = [];
let storeVersion = 1;
let hasHydratedFromDisk = false;
const listeners = new Set();

// Caché en memoria sincronizada con la API PostgreSQL cuando hay sesión JWT
let remoteCache = {
  user: null,
  lists: [],
  friends: [],
  receivedFriendInvitations: [],
  sentFriendInvitations: [],
  pendingListInvitations: [],
  notifications: [],
  membersByListId: {},
};

function isRemoteAuthenticated() {
  return Boolean(getAuthToken() && remoteCache.user);
}

export async function syncRemoteState() {
  if (!getAuthToken()) return;
  const [listsRes, friendsRes, recInvRes, sentInvRes, listInvRes, notifRes] =
    await Promise.all([
      apiRequest('/lists'),
      apiRequest('/friends'),
      apiRequest('/friends/invitations/received'),
      apiRequest('/friends/invitations/sent'),
      apiRequest('/lists/invitations/pending'),
      apiRequest('/notifications/unread').catch(() => ({ notifications: [] })),
    ]);

  remoteCache = {
    ...remoteCache,
    lists: listsRes.lists || [],
    friends: friendsRes.friends || [],
    receivedFriendInvitations: recInvRes.invitations || [],
    sentFriendInvitations: sentInvRes.invitations || [],
    pendingListInvitations: listInvRes.invitations || [],
    notifications: notifRes.notifications || [],
  };
  emitChange('remote_sync');
}

export function getUnreadNotifications() {
  if (!isRemoteAuthenticated()) return [];
  return remoteCache.notifications || [];
}

export async function fetchAllNotifications() {
  if (!getAuthToken() || !remoteCache.user) return [];
  const res = await apiRequest('/notifications');
  const all = res.notifications || [];
  const unread = all.filter((n) => !n.is_read);
  const prevIds = (remoteCache.notifications || []).map((n) => n.id).join(',');
  const nextIds = unread.map((n) => n.id).join(',');
  remoteCache = { ...remoteCache, notifications: unread };
  if (prevIds !== nextIds) {
    emitChange('notifications');
  }
  return all;
}

export async function markAllNotificationsRead() {
  return markNotificationsReadByType(null);
}

export async function fetchUnreadNotifications() {
  if (!getAuthToken() || !remoteCache.user) return [];
  const res = await apiRequest('/notifications/unread');
  const next = res.notifications || [];
  const prevIds = (remoteCache.notifications || []).map((n) => n.id).join(',');
  const nextIds = next.map((n) => n.id).join(',');
  remoteCache = { ...remoteCache, notifications: next };
  if (prevIds !== nextIds) {
    emitChange('notifications');
  }
  return next;
}

export async function markNotificationRead(notificationId) {
  if (!notificationId || !isRemoteAuthenticated()) return;
  remoteCache = {
    ...remoteCache,
    notifications: (remoteCache.notifications || []).filter(
      (n) => n.id !== notificationId
    ),
  };
  emitChange('notifications');
  await apiRequest(`/notifications/${notificationId}/read`, {
    method: 'PATCH',
  }).catch(() => {});
}

export async function markNotificationsReadByType(type) {
  if (!isRemoteAuthenticated()) return;
  remoteCache = {
    ...remoteCache,
    notifications: (remoteCache.notifications || []).filter(
      (n) => n.type !== type
    ),
  };
  emitChange('notifications');
  await apiRequest('/notifications/read-all', {
    method: 'POST',
    body: type ? { type } : {},
  }).catch(() => {});
}

export function getPreferredThemeId() {
  return themeId;
}

export function setPreferredThemeId(nextId) {
  themeId = normalizeThemeId(nextId);
  const uid = remoteCache.user?.id || currentUserId;
  if (uid) {
    themeByUserId = {
      ...themeByUserId,
      [uid]: { themeId, themeMode },
    };
  }
  if (isRemoteAuthenticated()) {
    remoteCache.user = { ...remoteCache.user, theme_id: themeId };
    apiRequest('/auth/preferences', {
      method: 'PATCH',
      body: { theme_id: themeId },
    }).catch(() => {});
  }
  emitChange('theme');
}

export function getPreferredTheme() {
  return themeMode;
}

export function setPreferredTheme(mode) {
  themeMode = normalizeThemeMode(mode);
  const uid = remoteCache.user?.id || currentUserId;
  if (uid) {
    themeByUserId = {
      ...themeByUserId,
      [uid]: { themeId, themeMode },
    };
  }
  if (isRemoteAuthenticated()) {
    remoteCache.user = { ...remoteCache.user, theme_mode: themeMode };
    apiRequest('/auth/preferences', {
      method: 'PATCH',
      body: { theme_mode: themeMode },
    }).catch(() => {});
  }
  emitChange('theme');
}

export function getActiveUserId() {
  return currentUserId || GUEST_USER_ID;
}

export function getCurrentUser() {
  if (isRemoteAuthenticated()) return remoteCache.user;
  if (!currentUserId) return null;
  const user = usersStore.find((u) => u.id === currentUserId);
  if (!user) return null;
  const { password: _pwd, ...safeUser } = user;
  return safeUser;
}

export function isAuthenticated() {
  return Boolean(getCurrentUser());
}

export function getDefaultListIdForActiveUser() {
  if (isRemoteAuthenticated()) {
    const def = remoteCache.lists.find((l) => l.is_default);
    return def ? def.id : remoteCache.lists[0]?.id || DEFAULT_LIST_ID;
  }
  const activeId = getActiveUserId();
  const def = listsStore.find((l) => l.owner_id === activeId && l.is_default);
  return def ? def.id : DEFAULT_LIST_ID;
}

function getAcceptedSharedListIds(userId) {
  return new Set(
    listMembersStore
      .filter((m) => m.user_id === userId && m.status === 'accepted')
      .map((m) => m.list_id)
  );
}

function getAccessibleListsForUser(userId) {
  const acceptedIds = getAcceptedSharedListIds(userId);
  return listsStore.filter(
    (l) => l.owner_id === userId || (l.is_shared && acceptedIds.has(l.id))
  );
}

function persistStoreSnapshot() {
  if (!hasNativeShareStorage()) return;
  writePersistedAppState({
    lists: listsStore,
    items: feedStore,
    users: usersStore,
    listMembers: listMembersStore,
    friends: friendsStore,
    friendInvitations: friendInvitationsStore,
    currentUserId,
    themeId,
    themeMode,
    themeByUserId,
  });
  syncNativeListsCatalog(getListsWithCounts());
}

function emitChange(reason = 'crud') {
  storeVersion += 1;
  persistStoreSnapshot();
  listeners.forEach((fn) => {
    try {
      fn(storeVersion, reason);
    } catch {}
  });
}

/**
 * Hidrata el estado guardado en el APK y drena cualquier enlace que el usuario haya guardado
 * desde el popup transparente "Compartir con -> MiraEsto" mientras navegaba en otras apps.
 */
export async function syncWithNativeShareStorage() {
  if (!hasNativeShareStorage()) return { importedCount: 0 };

  let stateChanged = false;

  if (!hasHydratedFromDisk) {
    hasHydratedFromDisk = true;
    const savedState = await readPersistedAppState();
    if (savedState) {
      if (Array.isArray(savedState.users) && savedState.users.length > 0) {
        usersStore = savedState.users;
        stateChanged = true;
      }
      if (Array.isArray(savedState.listMembers)) {
        listMembersStore = savedState.listMembers;
        stateChanged = true;
      }
      if (Array.isArray(savedState.friends)) {
        friendsStore = savedState.friends;
        stateChanged = true;
      }
      if (Array.isArray(savedState.friendInvitations)) {
        friendInvitationsStore = savedState.friendInvitations;
        stateChanged = true;
      }
      if (savedState.currentUserId !== undefined) {
        currentUserId = savedState.currentUserId || null;
        stateChanged = true;
      }
      if (
        savedState.themeByUserId &&
        typeof savedState.themeByUserId === 'object'
      ) {
        themeByUserId = savedState.themeByUserId;
        stateChanged = true;
      }
      if (savedState.currentUserId && themeByUserId[savedState.currentUserId]) {
        applyThemeForUser(savedState.currentUserId);
        stateChanged = true;
      } else {
        themeId = 'emerald';
        themeMode = 'light';
      }
      if (Array.isArray(savedState.lists) && savedState.lists.length > 0) {
        const hasDefault = savedState.lists.some(
          (l) => l.id === DEFAULT_LIST_ID || l.is_default
        );
        listsStore = hasDefault
          ? savedState.lists
          : [INITIAL_GUEST_LISTS[0], ...savedState.lists];
        stateChanged = true;
      }
      if (Array.isArray(savedState.items) && savedState.items.length > 0) {
        feedStore = savedState.items;
        stateChanged = true;
      }

      // Restaurar sesión JWT desde almacenamiento seguro (con migración única desde el JSON legado)
      let restoredToken = await getSecureAuthToken();
      if (!restoredToken && savedState.authToken) {
        restoredToken = savedState.authToken;
        await saveSecureAuthToken(restoredToken);
        // Reescribir snapshot sin authToken para eliminar el token en texto plano
        stateChanged = true;
      }

      if (restoredToken && !getAuthToken()) {
        setAuthToken(restoredToken);
        try {
          const meRes = await apiRequest('/auth/me');
          if (meRes?.user) {
            remoteCache.user = meRes.user;
            currentUserId = meRes.user.id;
            applyThemeForUser(meRes.user.id, meRes.user);
            setNativeApiAuthConfig(getApiBaseUrl(), restoredToken);
            await syncRemoteState();
            stateChanged = true;
          }
        } catch (err) {
          if (err?.status === 401) {
            setAuthToken(null);
            deleteSecureAuthToken().catch(() => {});
            currentUserId = null;
            setNativeApiAuthConfig('', '');
          }
        }
      }
    }
  }

  const inboxItems = await consumeNativeSharedInbox();
  let importedCount = 0;

  if (inboxItems.length > 0) {
    if (isRemoteAuthenticated()) {
      const accessibleRemote = remoteCache.lists || [];
      const defaultRemoteList =
        accessibleRemote.find((l) => l.is_default) || accessibleRemote[0];

      for (const entry of inboxItems) {
        const rawCandidate = entry.raw_text || entry.url || '';
        const parsed = parseSharedInput(rawCandidate);
        if (!parsed.isValid) continue;

        const matchedRemote =
          accessibleRemote.find((l) => l.id === entry.list_id) ||
          defaultRemoteList;
        if (!matchedRemote) continue;

        try {
          const payload = buildCreateListItemPayload({
            rawUrl: rawCandidate,
            listId: matchedRemote.id,
            title: entry.title_hint || null,
          });
          await apiRequest('/items', {
            method: 'POST',
            body: {
              ...payload,
              url: parsed.originalUrl || payload.url,
            },
          });
          importedCount += 1;
          stateChanged = true;
        } catch {
          // Continuar con los demás enlaces pendientes
        }
      }

      if (importedCount > 0) {
        await syncRemoteState().catch(() => {});
      }
    } else {
      for (const entry of inboxItems) {
        const rawCandidate = entry.raw_text || entry.url || '';
        const parsed = parseSharedInput(rawCandidate);
        if (!parsed.isValid) continue;

        const fallbackDefaultId = getDefaultListIdForActiveUser();
        const validList =
          listsStore.find((l) => l.id === entry.list_id) ||
          listsStore.find((l) => l.id === fallbackDefaultId);
        const targetListId = validList ? validList.id : fallbackDefaultId;

        const payload = buildCreateListItemPayload({
          rawUrl: rawCandidate,
          listId: targetListId,
          title: entry.title_hint || null,
        });

        const entryTimeMs = entry.created_at
          ? new Date(entry.created_at).getTime()
          : Date.now();
        const safeTimeMs = Math.max(
          Number.isNaN(entryTimeMs) ? Date.now() : entryTimeMs,
          ...feedStore.map((it) => new Date(it.created_at).getTime() + 1000)
        );

        const newRecord = {
          id:
            entry.id ||
            `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          ...payload,
          url: parsed.originalUrl || payload.url,
          created_at: new Date(safeTimeMs).toISOString(),
        };

        feedStore = [newRecord, ...feedStore];
        importedCount += 1;
        stateChanged = true;
      }
    }
  }

  // Asegurar siempre que el catálogo nativo de listas esté sincronizado para el próximo "Compartir con..."
  await syncNativeListsCatalog(getListsWithCounts());

  if (stateChanged) {
    await writePersistedAppState({
      lists: listsStore,
      items: feedStore,
      users: usersStore,
      listMembers: listMembersStore,
      friends: friendsStore,
      friendInvitations: friendInvitationsStore,
      currentUserId,
      themeId,
      themeMode,
      themeByUserId,
    });
    storeVersion += 1;
    listeners.forEach((fn) => {
      try {
        fn(storeVersion, 'crud');
      } catch {}
    });
  }

  return { importedCount };
}

export function subscribeStore(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getStoreVersion() {
  return storeVersion;
}

/**
 * ============================================================================
 * CONTRATOS JSON PARA LA FUTURA API / BASE DE DATOS (PostgreSQL)
 * ============================================================================
 */

export function buildFeedQueryParams({
  afterId = null,
  pageSize = FEED_PAGE_SIZE,
  listId = null,
  sortOrder = 'desc',
  dateFrom = null,
  dateTo = null,
} = {}) {
  return {
    list_id: listId && listId !== 'all' ? listId : null,
    sort_order: sortOrder === 'asc' ? 'asc' : 'desc',
    date_from: dateFrom || null,
    date_to: dateTo || null,
    after_id: afterId || null,
    limit: pageSize,
  };
}

export function parseLocalDayBounds(ymdStr) {
  if (!ymdStr || typeof ymdStr !== 'string') return null;
  const m = ymdStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const startMs = new Date(year, month, day, 0, 0, 0, 0).getTime();
  const endMs = new Date(year, month, day, 23, 59, 59, 999).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return null;
  return { startMs, endMs };
}
export function buildCreateUserPayload({
  username,
  email,
  password,
  birthdate,
}) {
  return {
    username: String(username || '').trim().replace(/^@/, ''),
    email: String(email || '').trim().toLowerCase(),
    password: String(password || ''),
    birthdate: String(birthdate || '').trim(),
  };
}

export function buildCreateListPayload({ title, isShared = false }) {
  return {
    owner_id: getActiveUserId(),
    title: String(title || '').trim(),
    is_shared: Boolean(isShared),
  };
}

export function buildUpdateListPayload({ title, isShared }) {
  const payload = {};
  if (typeof title === 'string') payload.title = title.trim();
  if (typeof isShared === 'boolean') payload.is_shared = isShared;
  return payload;
}

export function buildCreateListItemPayload({
  rawUrl,
  listId = null,
  title = null,
  description = null,
  resolvedMeta = null,
}) {
  const parsed = parseSharedInput(rawUrl);
  const cleanTitle = title && String(title).trim() ? String(title).trim() : null;
  const cleanDesc =
    description && String(description).trim() ? String(description).trim() : null;
  const targetListId = listId || getDefaultListIdForActiveUser();

  return {
    list_id: targetListId,
    added_by_user_id: getActiveUserId(),
    url: parsed.isValid ? parsed.cleanUrl || parsed.originalUrl : String(rawUrl).trim(),
    original_url: parsed.isValid ? parsed.originalUrl : String(rawUrl).trim(),
    platform: parsed.isValid ? parsed.platform : 'other',
    title: cleanTitle || resolvedMeta?.title || null,
    description: cleanDesc || resolvedMeta?.description || null,
    thumbnail_url: resolvedMeta?.thumbnailUrl || parsed.thumbnailUrl || null,
    can_embed:
      typeof resolvedMeta?.canEmbed === 'boolean' ? resolvedMeta.canEmbed : true,
  };
}

/**
 * ============================================================================
 * AUTENTICACIÓN LOCAL DE USUARIOS (MODO LIBRE O CON CUENTA)
 * ============================================================================
 */

function sanitizeUser(user) {
  if (!user) return null;
  const { password: _pwd, ...safe } = user;
  return safe;
}

export async function registerUser({ username, email, password, birthdate }) {
  const payload = buildCreateUserPayload({
    username,
    email,
    password,
    birthdate,
  });

  const res = await apiRequest('/auth/register', {
    method: 'POST',
    body: payload,
  });

  setAuthToken(res.token);
  saveSecureAuthToken(res.token).catch(() => {});
  remoteCache.user = res.user;
  currentUserId = res.user.id;
  applyThemeForUser(res.user.id, res.user);
  setNativeApiAuthConfig(getApiBaseUrl(), res.token);
  await syncRemoteState();

  return { user: res.user, requestPayload: payload };
}

export async function loginUser({ identifier, password }) {
  const cleanIdentifier = String(identifier || '')
    .trim()
    .replace(/^@/, '')
    .toLowerCase();
  const rawPassword = String(password || '');

  if (!cleanIdentifier || !rawPassword) {
    throw new Error('Ingresa tu username o correo y tu contraseña.');
  }

  const res = await apiRequest('/auth/login', {
    method: 'POST',
    body: { identifier: cleanIdentifier, password: rawPassword },
  });

  setAuthToken(res.token);
  saveSecureAuthToken(res.token).catch(() => {});
  remoteCache.user = res.user;
  currentUserId = res.user.id;
  applyThemeForUser(res.user.id, res.user);
  setNativeApiAuthConfig(getApiBaseUrl(), res.token);
  await syncRemoteState();

  return {
    user: res.user,
    requestPayload: { identifier: cleanIdentifier },
  };
}

export function logoutUser() {
  setAuthToken(null);
  deleteSecureAuthToken().catch(() => {});
  setNativeApiAuthConfig('', '');
  currentUserId = null;
  themeId = 'emerald';
  themeMode = 'light';
  remoteCache = {
    user: null,
    lists: [],
    friends: [],
    receivedFriendInvitations: [],
    sentFriendInvitations: [],
    pendingListInvitations: [],
    notifications: [],
    membersByListId: {},
  };
  emitChange();
}

// Si el backend responde 401 con sesión activa (token expirado/revocado), cerrar sesión limpiamente
setUnauthorizedHandler(() => {
  if (getAuthToken()) {
    logoutUser();
  }
});

/**
 * Mueve los enlaces guardados en la lista default del invitado (modo sin sesión)
 * a la lista default del usuario que acaba de iniciar sesión o registrarse.
 * Si el usuario aún no tiene lista default, se crea una.
 */
function migrateGuestListsToUser(targetUserId) {
  const guestId = GUEST_USER_ID;
  if (targetUserId === guestId) return;

  // Buscar lista default del usuario o crear una
  let userDefaultList = listsStore.find((l) => l.owner_id === targetUserId && l.is_default);

  if (!userDefaultList) {
    const now = new Date().toISOString();
    userDefaultList = {
      id: `list-${targetUserId}-default`,
      owner_id: targetUserId,
      title: 'Mi lista',
      is_default: true,
      is_shared: false,
      share_token: null,
      created_at: now,
      updated_at: now,
    };
    listsStore = [...listsStore, userDefaultList];
  }

  // Buscar lista default del invitado
  const guestDefaultList = listsStore.find((l) => l.id === DEFAULT_LIST_ID && l.owner_id === guestId);

  if (!guestDefaultList) return;

  // Mover items de la lista del invitado a la lista del usuario
  const guestItems = feedStore.filter((it) => it.list_id === DEFAULT_LIST_ID);
  if (guestItems.length > 0) {
    feedStore = feedStore.map((it) =>
      it.list_id === DEFAULT_LIST_ID
        ? { ...it, list_id: userDefaultList.id, added_by_user_id: targetUserId }
        : it
    );
  }

  emitChange();
}

/**
 * ============================================================================
 * OPERACIONES LOCALES DE AMISTAD (SISTEMA DE AMIGOS)
 * ============================================================================
 * Solo usuarios registrados pueden ser amigos. La amistad es bidireccional:
 * si A es amigo de B, entonces B es amigo de A.
 */

export function getFriends() {
  if (isRemoteAuthenticated()) return remoteCache.friends;
  if (!currentUserId) return [];
  const userMap = new Map(usersStore.map((u) => [u.id, u]));

  const friendships = friendsStore.filter(
    (f) => f.user_id === currentUserId || f.friend_id === currentUserId
  );

  // Deduplicar por friendId para evitar claves repetidas cuando la amistad
  // está almacenada en ambas direcciones (A->B y B->A)
  const seenFriendIds = new Set();
  const uniqueFriendships = friendships.filter((f) => {
    const friendId =
      f.user_id === currentUserId ? f.friend_id : f.user_id;
    if (seenFriendIds.has(friendId)) return false;
    seenFriendIds.add(friendId);
    return true;
  });

  return uniqueFriendships.map((f) => {
    const friendId =
      f.user_id === currentUserId ? f.friend_id : f.user_id;
    const friend = userMap.get(friendId);
    return {
      id: friendId,
      username: friend ? friend.username : 'Usuario',
      email: friend ? friend.email : '',
      created_at: f.created_at,
    };
  });
}

export function isFriend(userId) {
  if (isRemoteAuthenticated()) {
    return remoteCache.friends.some((f) => f.id === userId);
  }
  if (!currentUserId || !userId) return false;
  return friendsStore.some(
    (f) =>
      (f.user_id === currentUserId && f.friend_id === userId) ||
      (f.friend_id === currentUserId && f.user_id === userId)
  );
}

export async function removeFriend(userId) {
  if (isRemoteAuthenticated()) {
    const res = await apiRequest(`/friends/${userId}`, { method: 'DELETE' });
    await syncRemoteState();
    return res;
  }
  if (!currentUserId) {
    throw new Error('Inicia sesión para eliminar amigos.');
  }

  const exists = friendsStore.some(
    (f) =>
      (f.user_id === currentUserId && f.friend_id === userId) ||
      (f.friend_id === currentUserId && f.user_id === userId)
  );
  if (!exists) {
    throw new Error('Ese usuario no es tu amigo.');
  }

  friendsStore = friendsStore.filter(
    (f) =>
      !(
        (f.user_id === currentUserId && f.friend_id === userId) ||
        (f.friend_id === currentUserId && f.user_id === userId)
      )
  );
  emitChange();
  return { removedUserId: userId };
}

export async function searchUsers(query) {
  if (isRemoteAuthenticated()) {
    const q = String(query || '').trim();
    if (!q) return [];
    const res = await apiRequest(`/friends/search?q=${encodeURIComponent(q)}`);
    return res.users || [];
  }
  if (!currentUserId) return [];
  const q = String(query || '').trim().replace(/^@/, '').toLowerCase();
  if (!q) return [];

  const friendIds = new Set(
    friendsStore
      .filter((f) => f.user_id === currentUserId || f.friend_id === currentUserId)
      .map((f) => (f.user_id === currentUserId ? f.friend_id : f.user_id))
  );

  const pendingRelatedIds = new Set(
    friendInvitationsStore
      .filter(
        (inv) =>
          inv.status === 'pending' &&
          (inv.from_user_id === currentUserId || inv.to_user_id === currentUserId)
      )
      .map((inv) =>
        inv.from_user_id === currentUserId ? inv.to_user_id : inv.from_user_id
      )
  );

  return usersStore
    .filter(
      (u) =>
        u.id !== currentUserId &&
        !friendIds.has(u.id) &&
        !pendingRelatedIds.has(u.id) &&
        (u.username.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q))
    )
    .map((u) => ({
      id: u.id,
      username: u.username,
      email: u.email,
      isFriend: friendIds.has(u.id),
    }));
}

/**
 * Envía una invitación de amistad a otro usuario registrado.
 */
export async function sendFriendInvitation(usernameOrEmail) {
  if (isRemoteAuthenticated()) {
    const res = await apiRequest('/friends/invitations', {
      method: 'POST',
      body: { usernameOrEmail },
    });
    await syncRemoteState();
    return res;
  }
  if (!currentUserId) {
    throw new Error('Inicia sesión para enviar invitaciones de amistad.');
  }

  const query = String(usernameOrEmail || '')
    .trim()
    .replace(/^@/, '')
    .toLowerCase();
  if (!query) {
    throw new Error('Ingresa el username o correo del usuario.');
  }

  const target = usersStore.find(
    (u) =>
      u.username.toLowerCase() === query ||
      u.email.toLowerCase() === query
  );
  if (!target) {
    throw new Error(
      'No existe un usuario registrado con ese username o correo.'
    );
  }
  if (target.id === currentUserId) {
    throw new Error('No puedes enviarte una invitación a ti mismo.');
  }
  if (isFriend(target.id)) {
    throw new Error(`Ya eres amigo de @${target.username}.`);
  }

  const existingPending = friendInvitationsStore.find(
    (inv) =>
      inv.from_user_id === currentUserId &&
      inv.to_user_id === target.id &&
      inv.status === 'pending'
  );
  if (existingPending) {
    throw new Error(
      `Ya tienes una invitación pendiente con @${target.username}.`
    );
  }

  const incomingPending = friendInvitationsStore.find(
    (inv) =>
      inv.from_user_id === target.id &&
      inv.to_user_id === currentUserId &&
      inv.status === 'pending'
  );
  if (incomingPending) {
    throw new Error(
      `@${target.username} ya te envió una invitación. Acéptala en tus invitaciones pendientes.`
    );
  }

  const now = new Date().toISOString();
  const invitation = {
    id: `fi-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    from_user_id: currentUserId,
    to_user_id: target.id,
    status: 'pending',
    created_at: now,
    responded_at: null,
  };

  friendInvitationsStore = [...friendInvitationsStore, invitation];
  emitChange();
  return {
    invitation,
    invitedUser: {
      id: target.id,
      username: target.username,
      email: target.email,
    },
  };
}

/**
 * Obtiene las invitaciones de amistad recibidas y pendientes para el usuario actual.
 */
export function getPendingFriendInvitationsForCurrentUser() {
  if (isRemoteAuthenticated()) return remoteCache.receivedFriendInvitations;
  if (!currentUserId) return [];
  const userMap = new Map(usersStore.map((u) => [u.id, u]));

  return friendInvitationsStore
    .filter(
      (inv) =>
        inv.to_user_id === currentUserId &&
        inv.from_user_id !== currentUserId &&
        inv.status === 'pending'
    )
    .map((inv) => {
      const fromUser = userMap.get(inv.from_user_id);
      return {
        id: inv.id,
        from_user_id: inv.from_user_id,
        from_username: fromUser ? fromUser.username : 'Usuario',
        from_email: fromUser ? fromUser.email : '',
        status: inv.status,
        created_at: inv.created_at,
      };
    });
}

/**
 * Obtiene las invitaciones de amistad enviadas por el usuario actual.
 */
export function getSentFriendInvitations() {
  if (isRemoteAuthenticated()) return remoteCache.sentFriendInvitations;
  if (!currentUserId) return [];
  const userMap = new Map(usersStore.map((u) => [u.id, u]));

  return friendInvitationsStore
    .filter((inv) => inv.from_user_id === currentUserId)
    .map((inv) => {
      const toUser = userMap.get(inv.to_user_id);
      return {
        id: inv.id,
        to_user_id: inv.to_user_id,
        to_username: toUser ? toUser.username : 'Usuario',
        to_email: toUser ? toUser.email : '',
        status: inv.status,
        created_at: inv.created_at,
        responded_at: inv.responded_at,
      };
    });
}

/**
 * Acepta o rechaza una invitación de amistad recibida.
 * Si se acepta, se crea la amistad bidireccional en friendsStore.
 */
export async function respondToFriendInvitation(invitationId, accept) {
  if (isRemoteAuthenticated()) {
    const res = await apiRequest(`/friends/invitations/${invitationId}/respond`, {
      method: 'POST',
      body: { accept: Boolean(accept) },
    });
    await syncRemoteState();
    return res;
  }
  if (!currentUserId) {
    throw new Error('Inicia sesión para responder invitaciones.');
  }

  const invitation = friendInvitationsStore.find(
    (inv) => inv.id === invitationId && inv.to_user_id === currentUserId
  );
  if (!invitation) {
    throw new Error('No se encontró la invitación.');
  }
  if (invitation.status !== 'pending') {
    throw new Error('Esta invitación ya fue respondida.');
  }

  const now = new Date().toISOString();
  friendInvitationsStore = friendInvitationsStore.map((inv) =>
    inv.id === invitationId
      ? { ...inv, status: accept ? 'accepted' : 'declined', responded_at: now }
      : inv
  );

  if (accept) {
    // Crear amistad bidireccional
    const nowFriendship = new Date().toISOString();
    const newFriendship = [
      { user_id: currentUserId, friend_id: invitation.from_user_id, created_at: nowFriendship },
      { user_id: invitation.from_user_id, friend_id: currentUserId, created_at: nowFriendship },
    ];
    friendsStore = [...friendsStore, ...newFriendship];
  }

  emitChange();
  return {
    invitationId,
    status: accept ? 'accepted' : 'declined',
  };
}

/**
 * ============================================================================
 * OPERACIONES LOCALES DE LISTAS, AMIGOS E INVITACIONES
 * ============================================================================
 */

export function getRegisteredUsersForInvite(listId = null) {
  const activeId = getActiveUserId();
  const membersForList = listId
    ? listMembersStore.filter((m) => m.list_id === listId)
    : [];
  const targetList = listId
    ? listsStore.find((l) => l.id === listId)
    : null;

  return usersStore
    .filter((u) => u.id !== activeId && u.id !== targetList?.owner_id)
    .map((u) => {
      const membership = membersForList.find((m) => m.user_id === u.id);
      return {
        id: u.id,
        username: u.username,
        email: u.email,
        invitation_status: membership ? membership.status : 'none',
      };
    });
}

export function getListMembers(listId) {
  if (isRemoteAuthenticated()) {
    return remoteCache.membersByListId[listId] || [];
  }
  const userMap = new Map(usersStore.map((u) => [u.id, u]));
  const list = listsStore.find((l) => l.id === listId);
  if (!list) return [];

  const owner = userMap.get(list.owner_id);
  const ownerEntry = owner
    ? [
        {
          id: `owner-${list.id}`,
          list_id: list.id,
          user_id: owner.id,
          username: owner.username,
          email: owner.email,
          role: 'owner',
          status: 'accepted',
        },
      ]
    : [];

  const members = listMembersStore
    .filter((m) => m.list_id === listId && m.status !== 'declined')
    .map((m) => {
      const u = userMap.get(m.user_id);
      return {
        ...m,
        username: u ? u.username : 'Usuario',
        email: u ? u.email : '',
      };
    });

  return [...ownerEntry, ...members];
}

export async function fetchListMembers(listId) {
  if (isRemoteAuthenticated()) {
    const res = await apiRequest(`/lists/${listId}/members`);
    remoteCache.membersByListId = {
      ...remoteCache.membersByListId,
      [listId]: res.members || [],
    };
    emitChange('members');
    return res.members || [];
  }
  return getListMembers(listId);
}

export function getPendingInvitationsForCurrentUser() {
  if (isRemoteAuthenticated()) return remoteCache.pendingListInvitations;
  if (!currentUserId) return [];
  const listMap = new Map(listsStore.map((l) => [l.id, l]));
  const userMap = new Map(usersStore.map((u) => [u.id, u]));

  return listMembersStore
    .filter((m) => m.user_id === currentUserId && m.status === 'pending')
    .map((m) => {
      const list = listMap.get(m.list_id);
      const inviter = userMap.get(m.invited_by_user_id);
      const itemCount = feedStore.filter((it) => it.list_id === m.list_id).length;
      return {
        ...m,
        list_title: list ? list.title : 'Lista compartida',
        inviter_username: inviter ? inviter.username : 'alguien',
        item_count: itemCount,
      };
    });
}

export async function inviteUserToList(listId, usernameOrEmailOrId) {
  if (isRemoteAuthenticated()) {
    const res = await apiRequest(`/lists/${listId}/invitations`, {
      method: 'POST',
      body: { usernameOrEmailOrId },
    });
    await syncRemoteState();
    await fetchListMembers(listId);
    return res;
  }
  if (!currentUserId) {
    throw new Error('Inicia sesión para invitar amigos a una lista compartida.');
  }
  const targetList = listsStore.find((l) => l.id === listId);
  if (!targetList) {
    throw new Error('No se encontró la lista.');
  }
  if (targetList.owner_id !== currentUserId) {
    throw new Error('Solo el creador de la lista puede invitar amigos.');
  }

  const query = String(usernameOrEmailOrId || '')
    .trim()
    .replace(/^@/, '')
    .toLowerCase();
  if (!query) {
    throw new Error('Ingresa el username o correo de tu amigo registrado.');
  }

  const friend = usersStore.find(
    (u) =>
      u.id === usernameOrEmailOrId ||
      u.username.toLowerCase() === query ||
      u.email.toLowerCase() === query
  );
  if (!friend) {
    throw new Error('No existe un usuario registrado con ese username o correo.');
  }
  if (friend.id === currentUserId) {
    throw new Error('Ya eres el dueño de esta lista.');
  }
  if (!isFriend(friend.id)) {
    throw new Error(
      `Solo puedes compartir listas con tus amigos. Envía primero una solicitud de amistad a @${friend.username}.`
    );
  }

  const existing = listMembersStore.find(
    (m) => m.list_id === listId && m.user_id === friend.id
  );
  if (existing && existing.status === 'accepted') {
    throw new Error(`@${friend.username} ya forma parte de esta lista.`);
  }
  if (existing && existing.status === 'pending') {
    throw new Error(`Ya enviaste una invitación pendiente a @${friend.username}.`);
  }

  const now = new Date().toISOString();
  if (!targetList.is_shared) {
    listsStore = listsStore.map((l) =>
      l.id === listId
        ? {
            ...l,
            is_shared: true,
            share_token: l.share_token || `shr_${Date.now().toString(36)}`,
            updated_at: now,
          }
        : l
    );
  }

  const newInvitation = {
    id: `lm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    list_id: listId,
    user_id: friend.id,
    invited_by_user_id: currentUserId,
    role: 'editor',
    status: 'pending',
    invited_at: now,
    responded_at: null,
  };

  listMembersStore = [
    ...listMembersStore.filter(
      (m) => !(m.list_id === listId && m.user_id === friend.id)
    ),
    newInvitation,
  ];

  emitChange();
  return {
    invitation: newInvitation,
    invitedUser: sanitizeUser(friend),
  };
}

export async function respondToListInvitation(memberId, accept) {
  if (isRemoteAuthenticated()) {
    const res = await apiRequest(`/lists/invitations/${memberId}/respond`, {
      method: 'POST',
      body: { accept: Boolean(accept) },
    });
    await syncRemoteState();
    return res;
  }
  if (!currentUserId) {
    throw new Error('Inicia sesión para responder invitaciones.');
  }
  const existing = listMembersStore.find(
    (m) => m.id === memberId && m.user_id === currentUserId
  );
  if (!existing) {
    throw new Error('No se encontró la invitación.');
  }

  const now = new Date().toISOString();
  const nextStatus = accept ? 'accepted' : 'declined';

  listMembersStore = listMembersStore.map((m) =>
    m.id === memberId
      ? { ...m, status: nextStatus, responded_at: now }
      : m
  );

  emitChange();
  return { memberId, status: nextStatus };
}

/**
 * Elimina a un miembro (o cancela su invitación pendiente) de una lista compartida.
 * Solo el administrador/creador de la lista puede eliminar miembros.
 */
export async function removeListMember(listId, memberUserId) {
  if (isRemoteAuthenticated()) {
    const res = await apiRequest(`/lists/${listId}/members/${memberUserId}`, {
      method: 'DELETE',
    });
    await syncRemoteState();
    await fetchListMembers(listId);
    return res;
  }
  if (!currentUserId) {
    throw new Error('Inicia sesión para administrar miembros de la lista.');
  }
  const targetList = listsStore.find((l) => l.id === listId);
  if (!targetList) {
    throw new Error('No se encontró la lista.');
  }
  if (targetList.owner_id !== currentUserId) {
    throw new Error('Solo el administrador de la lista puede eliminar miembros.');
  }
  if (memberUserId === currentUserId) {
    throw new Error('No puedes eliminarte a ti mismo como administrador.');
  }

  const beforeCount = listMembersStore.length;
  listMembersStore = listMembersStore.filter(
    (m) => !(m.list_id === listId && m.user_id === memberUserId)
  );

  if (listMembersStore.length === beforeCount) {
    throw new Error('Ese usuario no forma parte de esta lista.');
  }

  emitChange();
  return { listId, removedUserId: memberUserId };
}

export function getListsWithCounts() {
  if (isRemoteAuthenticated()) return remoteCache.lists;
  const activeUserId = getActiveUserId();
  const userMap = new Map(usersStore.map((u) => [u.id, u]));
  const counts = {};
  feedStore.forEach((it) => {
    counts[it.list_id] = (counts[it.list_id] || 0) + 1;
  });

  const accessible = getAccessibleListsForUser(activeUserId);

  // "Mi lista" siempre aparece primero; el resto por fecha de creación
  return [...accessible]
    .sort((a, b) => {
      if (a.is_default && !b.is_default) return -1;
      if (!a.is_default && b.is_default) return 1;
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    })
    .map((list) => {
      const owner = userMap.get(list.owner_id);
      const activeMembersCount = listMembersStore.filter(
        (m) => m.list_id === list.id && m.status === 'accepted'
      ).length;
      const pendingInvitesCount = listMembersStore.filter(
        (m) => m.list_id === list.id && m.status === 'pending'
      ).length;

      return {
        ...list,
        item_count: counts[list.id] || 0,
        is_owner: list.owner_id === activeUserId,
        owner_username: owner ? owner.username : null,
        members_count: activeMembersCount + 1,
        pending_invites_count: pendingInvitesCount,
      };
    });
}

export async function createList({ title, isShared = false, invitedUserIds = [] }) {
  if (isRemoteAuthenticated()) {
    const res = await apiRequest('/lists', {
      method: 'POST',
      body: { title, isShared, invitedUserIds },
    });
    await syncRemoteState();
    return {
      record: res.list,
      requestPayload: { title, isShared, invitedUserIds },
    };
  }
  const hasInvites = Array.isArray(invitedUserIds) && invitedUserIds.length > 0;
  const effectiveShared = Boolean(isShared || hasInvites);
  const payload = buildCreateListPayload({ title, isShared: effectiveShared });
  if (!payload.title) {
    throw new Error('El nombre de la lista es obligatorio.');
  }

  const now = new Date().toISOString();
  const newList = {
    id: `list-${Date.now()}`,
    owner_id: payload.owner_id,
    title: payload.title,
    is_default: false,
    is_shared: payload.is_shared,
    share_token: payload.is_shared ? `shr_${Date.now().toString(36)}` : null,
    created_at: now,
    updated_at: now,
  };

  listsStore = [...listsStore, newList];

  if (currentUserId && hasInvites) {
    const newMembers = invitedUserIds
      .filter((uid) => uid && uid !== currentUserId && isFriend(uid))
      .map((uid, idx) => ({
        id: `lm-${Date.now()}-${idx}`,
        list_id: newList.id,
        user_id: uid,
        invited_by_user_id: currentUserId,
        role: 'editor',
        status: 'pending',
        invited_at: now,
        responded_at: null,
      }));
    listMembersStore = [...listMembersStore, ...newMembers];
  }

  emitChange();
  return { record: newList, requestPayload: payload };
}

export async function updateList(listId, { title, isShared }) {
  if (isRemoteAuthenticated()) {
    const res = await apiRequest(`/lists/${listId}`, {
      method: 'PATCH',
      body: { title, isShared },
    });
    await syncRemoteState();
    return { record: res.list, requestPayload: { title, isShared } };
  }
  const activeUserId = getActiveUserId();
  const target = listsStore.find((l) => l.id === listId);
  if (!target) {
    throw new Error('No se encontró la lista.');
  }
  if (target.is_default) {
    throw new Error('"Mi lista" es la lista por defecto y no se puede renombrar.');
  }
  if (target.owner_id !== activeUserId) {
    throw new Error('Solo el creador de la lista puede editarla.');
  }

  const payload = buildUpdateListPayload({ title, isShared });
  if (payload.title !== undefined && !payload.title) {
    throw new Error('El nombre de la lista no puede quedar vacío.');
  }

  const now = new Date().toISOString();
  let updatedRecord = null;

  listsStore = listsStore.map((list) => {
    if (list.id !== listId) return list;
    updatedRecord = {
      ...list,
      ...payload,
      share_token:
        payload.is_shared && !list.share_token
          ? `shr_${Date.now().toString(36)}`
          : list.share_token,
      updated_at: now,
    };
    return updatedRecord;
  });

  emitChange();
  return { record: updatedRecord, requestPayload: payload };
}

export async function deleteList(listId) {
  if (isRemoteAuthenticated()) {
    await apiRequest(`/lists/${listId}`, { method: 'DELETE' });
    await syncRemoteState();
    return true;
  }
  const activeUserId = getActiveUserId();
  const target = listsStore.find((l) => l.id === listId);
  if (!target) return false;
  if (target.is_default || listId === DEFAULT_LIST_ID) {
    throw new Error('"Mi lista" es la lista principal y no se puede eliminar.');
  }
  if (target.owner_id !== activeUserId) {
    throw new Error('Solo el creador de la lista puede eliminarla.');
  }

  listsStore = listsStore.filter((l) => l.id !== listId);
  listMembersStore = listMembersStore.filter((m) => m.list_id !== listId);
  // Al eliminar una lista personalizada, eliminamos sus elementos asociados (equivalente a ON DELETE CASCADE)
  feedStore = feedStore.filter((item) => item.list_id !== listId);
  emitChange();
  return true;
}

/**
 * ============================================================================
 * OPERACIONES DE ELEMENTOS Y ORDEN CRONOLÓGICO DEL FEED
 * ============================================================================
 * Regla del Feed General:
 *   Incluye las listas propias del usuario activo + listas compartidas aceptadas,
 *   siempre ordenado por el más reciente agregado hasta arriba (`created_at` DESC).
 */

export function canModifyListItem(item) {
  if (!item) return false;
  return item.added_by_user_id === getActiveUserId();
}

function enrichItemWithList(item, listMap, userMap, activeUserId) {
  const list = listMap.get(item.list_id);
  const author = userMap.get(item.added_by_user_id);
  return {
    ...item,
    list_title: list ? list.title : 'Mi lista',
    is_default_list: Boolean(list?.is_default),
    is_shared_list: Boolean(list?.is_shared),
    added_by_username:
      author && item.added_by_user_id !== activeUserId
        ? `@${author.username}`
        : null,
    can_modify: item.added_by_user_id === activeUserId,
  };
}

function getPrioritizedFeedItems({
  filterListId = null,
  sortOrder = 'desc',
  dateFrom = null,
  dateTo = null,
} = {}) {
  const activeUserId = getActiveUserId();
  const accessibleLists = getAccessibleListsForUser(activeUserId);
  const accessibleIds = new Set(accessibleLists.map((l) => l.id));
  const listMap = new Map(accessibleLists.map((l) => [l.id, l]));
  const userMap = new Map(usersStore.map((u) => [u.id, u]));

  const effectiveListId =
    filterListId && filterListId !== 'all' ? filterListId : null;

  const fromBounds = parseLocalDayBounds(dateFrom);
  const toBounds = parseLocalDayBounds(dateTo);

  let minMs = fromBounds ? fromBounds.startMs : null;
  let maxMs = toBounds ? toBounds.endMs : null;

  if (minMs !== null && maxMs !== null && minMs > maxMs) {
    const swappedFrom = toBounds.startMs;
    const swappedTo = fromBounds.endMs;
    minMs = swappedFrom;
    maxMs = swappedTo;
  }

  const filtered = feedStore.filter((it) => {
    if (!accessibleIds.has(it.list_id)) {
      return false;
    }
    if (effectiveListId && it.list_id !== effectiveListId) {
      return false;
    }
    if (minMs !== null || maxMs !== null) {
      const t = new Date(it.created_at).getTime();
      if (minMs !== null && t < minMs) return false;
      if (maxMs !== null && t > maxMs) return false;
    }
    return true;
  });

  const isAsc = sortOrder === 'asc';

  return filtered
    .sort((a, b) => {
      const diff =
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      return isAsc ? -diff : diff;
    })
    .map((it) => enrichItemWithList(it, listMap, userMap, activeUserId));
}

export async function addListItem({
  rawUrl,
  listId = null,
  title = null,
  description = null,
  resolvedMeta = null,
}) {
  const parsed = parseSharedInput(rawUrl);
  if (!parsed.isValid) {
    throw new Error(parsed.error || 'Ingresa un enlace válido.');
  }

  if (isRemoteAuthenticated()) {
    const payload = buildCreateListItemPayload({
      rawUrl,
      listId,
      title,
      description,
      resolvedMeta,
    });
    const res = await apiRequest('/items', {
      method: 'POST',
      body: {
        ...payload,
        url: parsed.originalUrl || payload.url,
      },
    });
    await syncRemoteState();
    return { record: res.item, requestPayload: payload };
  }

  const activeUserId = getActiveUserId();
  const accessible = getAccessibleListsForUser(activeUserId);
  const fallbackDefaultId = getDefaultListIdForActiveUser();

  const validList =
    accessible.find((l) => l.id === listId) ||
    accessible.find((l) => l.id === fallbackDefaultId) ||
    accessible[0];
  const targetListId = validList ? validList.id : fallbackDefaultId;

  const payload = buildCreateListItemPayload({
    rawUrl,
    listId: targetListId,
    title,
    description,
    resolvedMeta,
  });

  const nowMs = Math.max(
    Date.now(),
    ...feedStore.map((it) => new Date(it.created_at).getTime() + 1000)
  );

  const newRecord = {
    id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ...payload,
    url: parsed.originalUrl || payload.url,
    created_at: new Date(nowMs).toISOString(),
  };

  feedStore = [newRecord, ...feedStore];
  emitChange();
  return { record: newRecord, requestPayload: payload };
}

export function buildUpdateListItemPayload({
  rawUrl,
  listId,
  title,
  description,
}) {
  const payload = {};
  if (typeof rawUrl === 'string' && rawUrl.trim()) {
    const parsed = parseSharedInput(rawUrl);
    if (!parsed.isValid) {
      throw new Error(parsed.error || 'Ingresa un enlace válido.');
    }
    payload.url = parsed.originalUrl || parsed.cleanUrl;
    payload.platform = parsed.platform;
  }
  if (typeof listId === 'string' && listId) {
    payload.list_id = listId;
  }
  if (title !== undefined) {
    payload.title = title && String(title).trim() ? String(title).trim() : null;
  }
  if (description !== undefined) {
    payload.description =
      description && String(description).trim()
        ? String(description).trim()
        : null;
  }
  return payload;
}

export async function updateListItem(
  itemId,
  { rawUrl, listId, title, description }
) {
  if (isRemoteAuthenticated()) {
    const payload = buildUpdateListItemPayload({
      rawUrl,
      listId,
      title,
      description,
    });
    const res = await apiRequest(`/items/${itemId}`, {
      method: 'PATCH',
      body: payload,
    });
    await syncRemoteState();
    return { record: res.item, requestPayload: payload };
  }
  const activeUserId = getActiveUserId();
  const existing = feedStore.find((it) => it.id === itemId);
  if (!existing) {
    throw new Error('No se encontró el enlace.');
  }
  if (existing.added_by_user_id !== activeUserId) {
    throw new Error('Solo puedes editar los links que tú agregaste.');
  }

  const payload = buildUpdateListItemPayload({
    rawUrl,
    listId,
    title,
    description,
  });

  let updatedRecord = null;
  feedStore = feedStore.map((it) => {
    if (it.id !== itemId) return it;
    updatedRecord = {
      ...it,
      ...payload,
      updated_at: new Date().toISOString(),
    };
    return updatedRecord;
  });

  emitChange();
  return { record: updatedRecord, requestPayload: payload };
}

export async function toggleItemReaction(itemId, type = 'sparkle_eye') {
  if (!itemId || !isRemoteAuthenticated()) {
    return null;
  }
  return apiRequest(`/items/${itemId}/reaction`, {
    method: 'POST',
    body: { type },
  });
}

export async function fetchItemReactions(itemId) {
  if (!itemId || !isRemoteAuthenticated()) {
    return { reactions: [], reactions_count: 0, reactions_summary: {} };
  }
  return apiRequest(`/items/${itemId}/reactions`);
}

export async function deleteListItem(itemId) {
  if (isRemoteAuthenticated()) {
    await apiRequest(`/items/${itemId}`, { method: 'DELETE' });
    await syncRemoteState();
    return true;
  }
  const activeUserId = getActiveUserId();
  const existing = feedStore.find((it) => it.id === itemId);
  if (!existing) return false;
  if (existing.added_by_user_id !== activeUserId) {
    throw new Error('Solo puedes eliminar los links que tú agregaste.');
  }
  feedStore = feedStore.filter((it) => it.id !== itemId);
  emitChange();
  return true;
}

let remotePageOffsetByKey = new Map();

export async function fetchFeedPage({
  afterId = null,
  pageSize = FEED_PAGE_SIZE,
  listId = null,
  sortOrder = 'desc',
  dateFrom = null,
  dateTo = null,
} = {}) {
  if (isRemoteAuthenticated()) {
    const queryKey = `${listId || 'all'}|${sortOrder}|${dateFrom || ''}|${dateTo || ''}`;
    const offset = afterId ? remotePageOffsetByKey.get(queryKey) || 0 : 0;
    const qs = new URLSearchParams({
      pageSize: String(pageSize),
      offset: String(offset),
      sortOrder: sortOrder === 'asc' ? 'asc' : 'desc',
    });
    if (listId && listId !== 'all') qs.set('listId', listId);
    if (dateFrom) qs.set('dateFrom', dateFrom);
    if (dateTo) qs.set('dateTo', dateTo);

    const res = await apiRequest(`/items?${qs.toString()}`);
    const items = res.items || [];
    remotePageOffsetByKey.set(queryKey, offset + items.length);
    return {
      items,
      total: offset + items.length,
      hasMore: Boolean(res.hasMore),
    };
  }

  const sorted = getPrioritizedFeedItems({
    filterListId: listId,
    sortOrder,
    dateFrom,
    dateTo,
  });
  let startIndex = 0;

  if (afterId) {
    const cursorIndex = sorted.findIndex((item) => item.id === afterId);
    if (cursorIndex === -1) {
      return {
        items: [],
        total: sorted.length,
        hasMore: false,
      };
    }
    startIndex = cursorIndex + 1;
  }

  const items = sorted.slice(startIndex, startIndex + pageSize);
  const hasMore = startIndex + items.length < sorted.length;

  return {
    items,
    total: sorted.length,
    hasMore,
  };
}

export async function fetchNewerFeedItems({
  sinceId = null,
  listId = null,
  sortOrder = 'desc',
  dateFrom = null,
  dateTo = null,
} = {}) {
  if (isRemoteAuthenticated()) {
    const qs = new URLSearchParams({
      pageSize: String(FEED_PAGE_SIZE),
      offset: '0',
      sortOrder: sortOrder === 'asc' ? 'asc' : 'desc',
    });
    if (listId && listId !== 'all') qs.set('listId', listId);
    if (dateFrom) qs.set('dateFrom', dateFrom);
    if (dateTo) qs.set('dateTo', dateTo);

    const res = await apiRequest(`/items?${qs.toString()}`);
    const items = res.items || [];
    if (!sinceId) return { items };
    const topIndex = items.findIndex((it) => it.id === sinceId);
    return { items: topIndex > 0 ? items.slice(0, topIndex) : [] };
  }

  const effectiveListId = listId && listId !== 'all' ? listId : null;

  const sorted = getPrioritizedFeedItems({
    filterListId: effectiveListId,
    sortOrder,
    dateFrom,
    dateTo,
  });
  if (!sinceId) {
    return { items: sorted.slice(0, FEED_PAGE_SIZE) };
  }

  const topIndex = sorted.findIndex((item) => item.id === sinceId);
  const newerItems = topIndex > 0 ? sorted.slice(0, topIndex) : [];

  return {
    items: newerItems,
  };
}

import {
  DEFAULT_LIST_ID,
  DEMO_USER_ID,
  INITIAL_LISTS,
} from '../data/mockLists.js';
import {
  INITIAL_FEED_ITEMS,
  SIMULATED_NEW_TOP_ITEMS,
} from '../data/mockFeedItems.js';
import { parseSharedInput } from '../utils/linkParser.js';
import {
  consumeNativeSharedInbox,
  hasNativeShareStorage,
  readPersistedAppState,
  syncNativeListsCatalog,
  writePersistedAppState,
} from '../../modules/miraesto-share/index.js';

export { DEFAULT_LIST_ID, DEMO_USER_ID };
export const FEED_PAGE_SIZE = 10;

const SIMULATED_LATENCY_MS = 400;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let listsStore = [...INITIAL_LISTS];
let feedStore = [...INITIAL_FEED_ITEMS];
let pendingTopQueue = [...SIMULATED_NEW_TOP_ITEMS];
let storeVersion = 1;
let hasHydratedFromDisk = false;
const listeners = new Set();

function persistStoreSnapshot() {
  if (!hasNativeShareStorage()) return;
  writePersistedAppState({
    lists: listsStore,
    items: feedStore,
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
      if (Array.isArray(savedState.lists) && savedState.lists.length > 0) {
        const hasDefault = savedState.lists.some(
          (l) => l.id === DEFAULT_LIST_ID || l.is_default
        );
        listsStore = hasDefault
          ? savedState.lists
          : [INITIAL_LISTS[0], ...savedState.lists];
        stateChanged = true;
      }
      if (Array.isArray(savedState.items) && savedState.items.length > 0) {
        feedStore = savedState.items;
        stateChanged = true;
      }
    }
  }

  const inboxItems = await consumeNativeSharedInbox();
  let importedCount = 0;

  if (inboxItems.length > 0) {
    for (const entry of inboxItems) {
      const rawCandidate = entry.raw_text || entry.url || '';
      const parsed = parseSharedInput(rawCandidate);
      if (!parsed.isValid) continue;

      const validList =
        listsStore.find((l) => l.id === entry.list_id) ||
        listsStore.find((l) => l.id === DEFAULT_LIST_ID);
      const targetListId = validList ? validList.id : DEFAULT_LIST_ID;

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

  // Asegurar siempre que el catálogo nativo de listas esté sincronizado para el próximo "Compartir con..."
  await syncNativeListsCatalog(getListsWithCounts());

  if (stateChanged) {
    await writePersistedAppState({
      lists: listsStore,
      items: feedStore,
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
export function buildCreateListPayload({ title, isShared = false }) {
  return {
    owner_id: DEMO_USER_ID,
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
  listId = DEFAULT_LIST_ID,
  title = null,
  description = null,
  resolvedMeta = null,
}) {
  const parsed = parseSharedInput(rawUrl);
  const cleanTitle = title && String(title).trim() ? String(title).trim() : null;
  const cleanDesc =
    description && String(description).trim() ? String(description).trim() : null;

  return {
    list_id: listId || DEFAULT_LIST_ID,
    added_by_user_id: DEMO_USER_ID,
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
 * OPERACIONES LOCALES DE LISTAS (CRUD)
 * ============================================================================
 */

export function getListsWithCounts() {
  const counts = {};
  feedStore.forEach((it) => {
    counts[it.list_id] = (counts[it.list_id] || 0) + 1;
  });

  // "Mi lista" siempre aparece primero; el resto por fecha de creación
  return [...listsStore]
    .sort((a, b) => {
      if (a.is_default && !b.is_default) return -1;
      if (!a.is_default && b.is_default) return 1;
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    })
    .map((list) => ({
      ...list,
      item_count: counts[list.id] || 0,
    }));
}

export function createList({ title, isShared = false }) {
  const payload = buildCreateListPayload({ title, isShared });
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
  emitChange();
  return { record: newList, requestPayload: payload };
}

export function updateList(listId, { title, isShared }) {
  const target = listsStore.find((l) => l.id === listId);
  if (!target) {
    throw new Error('No se encontró la lista.');
  }
  if (target.is_default) {
    throw new Error('"Mi lista" es la lista por defecto y no se puede renombrar.');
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
      updated_at: now,
    };
    return updatedRecord;
  });

  emitChange();
  return { record: updatedRecord, requestPayload: payload };
}

export function deleteList(listId) {
  const target = listsStore.find((l) => l.id === listId);
  if (!target) return false;
  if (target.is_default || listId === DEFAULT_LIST_ID) {
    throw new Error('"Mi lista" es la lista principal y no se puede eliminar.');
  }

  listsStore = listsStore.filter((l) => l.id !== listId);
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
 *   Siempre ordenado por el más reciente agregado hasta arriba (`created_at` DESC),
 *   ya sea agregado manualmente desde Nuevo link (a cualquier lista) o recibido por compartida / refresh.
 */

function enrichItemWithList(item, listMap) {
  const list = listMap.get(item.list_id);
  return {
    ...item,
    list_title: list ? list.title : 'Mi lista',
    is_default_list: item.list_id === DEFAULT_LIST_ID,
  };
}

function getPrioritizedFeedItems({
  filterListId = null,
  sortOrder = 'desc',
  dateFrom = null,
  dateTo = null,
} = {}) {
  const listMap = new Map(listsStore.map((l) => [l.id, l]));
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
    .map((it) => enrichItemWithList(it, listMap));
}

export function addListItem({
  rawUrl,
  listId = DEFAULT_LIST_ID,
  title = null,
  description = null,
  resolvedMeta = null,
}) {
  const parsed = parseSharedInput(rawUrl);
  if (!parsed.isValid) {
    throw new Error(parsed.error || 'Ingresa un enlace válido.');
  }

  const validList =
    listsStore.find((l) => l.id === listId) ||
    listsStore.find((l) => l.id === DEFAULT_LIST_ID);
  const targetListId = validList ? validList.id : DEFAULT_LIST_ID;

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

export function updateListItem(
  itemId,
  { rawUrl, listId, title, description }
) {
  const existing = feedStore.find((it) => it.id === itemId);
  if (!existing) {
    throw new Error('No se encontró el enlace.');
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

export function deleteListItem(itemId) {
  const exists = feedStore.some((it) => it.id === itemId);
  if (!exists) return false;
  feedStore = feedStore.filter((it) => it.id !== itemId);
  emitChange();
  return true;
}

export async function fetchFeedPage({
  afterId = null,
  pageSize = FEED_PAGE_SIZE,
  listId = null,
  sortOrder = 'desc',
  dateFrom = null,
  dateTo = null,
} = {}) {
  await wait(SIMULATED_LATENCY_MS);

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
  await wait(SIMULATED_LATENCY_MS);

  const effectiveListId = listId && listId !== 'all' ? listId : null;
  const toBounds = parseLocalDayBounds(dateTo);
  const canReceiveCurrentDayItems = !toBounds || Date.now() <= toBounds.endMs;

  // Tanto en el feed general como dentro de una lista específica, si quedan ítems simulados
  // en cola liberamos 1 asignado a esa lista para probar el apilado superior al refrescar
  if (
    sortOrder !== 'asc' &&
    canReceiveCurrentDayItems &&
    pendingTopQueue.length > 0
  ) {
    const nextIncoming = pendingTopQueue.shift();
    const maxTime = Math.max(
      Date.now(),
      ...feedStore.map((it) => new Date(it.created_at).getTime() + 60000)
    );
    feedStore = [
      {
        ...nextIncoming,
        list_id: effectiveListId || nextIncoming.list_id,
        created_at: new Date(maxTime).toISOString(),
      },
      ...feedStore,
    ];
    emitChange('pull_refresh');
  }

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

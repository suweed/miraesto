import { DEFAULT_LIST_ID, DEMO_USER_ID } from './mockLists.js';

/**
 * 15 elementos únicos iniciales alineados con el JSON de `list_items` para PostgreSQL.
 * Fechas distribuidas en orden estrictamente descendente (hoy, últimos 7 días, últimos 30 días y meses previos)
 * para probar paginación, ordenamiento (recientes/antiguos) y filtro por rango de fechas.
 */
const ITEM_TIMESTAMPS = [
  '2026-12-13T17:30:00Z', // item-1 (hoy)
  '2026-12-13T16:00:00Z', // item-2 (hoy)
  '2026-12-13T14:30:00Z', // item-3 (hoy)
  '2026-12-12T18:00:00Z', // item-4 (últimos 7 días)
  '2026-12-11T18:00:00Z', // item-5 (últimos 7 días)
  '2026-12-09T18:00:00Z', // item-6 (últimos 7 días)
  '2026-12-08T18:00:00Z', // item-7 (últimos 7 días)
  '2026-12-04T18:00:00Z', // item-8 (últimos 30 días)
  '2026-12-01T18:00:00Z', // item-9 (últimos 30 días)
  '2026-11-26T18:00:00Z', // item-10 (últimos 30 días)
  '2026-11-20T18:00:00Z', // item-11 (últimos 30 días)
  '2026-11-10T18:00:00Z', // item-12 (noviembre)
  '2026-11-02T18:00:00Z', // item-13 (noviembre)
  '2026-10-24T18:00:00Z', // item-14 (octubre)
  '2026-10-15T18:00:00Z', // item-15 (octubre, el más antiguo)
];

export const INITIAL_FEED_ITEMS = [
  {
    id: 'item-1',
    list_id: DEFAULT_LIST_ID,
    added_by_user_id: DEMO_USER_ID,
    url: 'https://youtu.be/4ru1SPdDRQw?si=W4TXwWI56GoqWFNi',
    platform: 'youtube',
    title: null,
    description: null,
    thumbnail_url: null,
    can_embed: true,
    created_at: ITEM_TIMESTAMPS[0],
  },
  {
    id: 'item-2',
    list_id: 'list-2',
    added_by_user_id: DEMO_USER_ID,
    url: 'https://www.facebook.com/reel/1964477301202841',
    platform: 'facebook',
    title: null,
    description: null,
    thumbnail_url: null,
    can_embed: true,
    created_at: ITEM_TIMESTAMPS[1],
  },
  {
    id: 'item-3',
    list_id: DEFAULT_LIST_ID,
    added_by_user_id: DEMO_USER_ID,
    url: 'https://x.com/SpaceX/status/1845542074609004971?s=46',
    platform: 'x',
    title: null,
    description: null,
    thumbnail_url: null,
    can_embed: true,
    created_at: ITEM_TIMESTAMPS[2],
  },
  {
    id: 'item-4',
    list_id: 'list-2',
    added_by_user_id: DEMO_USER_ID,
    url: 'https://www.tiktok.com/@scout2015/video/6718335390845095173',
    platform: 'tiktok',
    title: null,
    description: null,
    thumbnail_url: null,
    can_embed: true,
    created_at: ITEM_TIMESTAMPS[3],
  },
  {
    id: 'item-5',
    list_id: DEFAULT_LIST_ID,
    added_by_user_id: DEMO_USER_ID,
    url: 'https://www.instagram.com/reel/CxOWiQNP2MO/?igsh=MzRlODBiNWFlZA==',
    platform: 'instagram',
    title: null,
    description: null,
    thumbnail_url: null,
    can_embed: true,
    created_at: ITEM_TIMESTAMPS[4],
  },
  {
    id: 'item-6',
    list_id: DEFAULT_LIST_ID,
    added_by_user_id: DEMO_USER_ID,
    url: 'https://vimeo.com/76979871',
    platform: 'other',
    title: null,
    description: null,
    thumbnail_url: null,
    can_embed: true,
    created_at: ITEM_TIMESTAMPS[5],
  },
  {
    id: 'item-7',
    list_id: 'list-3',
    added_by_user_id: DEMO_USER_ID,
    url: 'https://www.dailymotion.com/video/x7tgad0',
    platform: 'other',
    title: null,
    description: null,
    thumbnail_url: null,
    can_embed: true,
    created_at: ITEM_TIMESTAMPS[6],
  },
  {
    id: 'item-8',
    list_id: DEFAULT_LIST_ID,
    added_by_user_id: DEMO_USER_ID,
    url: 'https://www.ted.com/talks/sir_ken_robinson_do_schools_kill_creativity',
    platform: 'other',
    title: null,
    description: null,
    thumbnail_url: null,
    can_embed: true,
    created_at: ITEM_TIMESTAMPS[7],
  },
  {
    id: 'item-9',
    list_id: 'list-3',
    added_by_user_id: DEMO_USER_ID,
    url: 'https://github.com/expo/expo',
    platform: 'other',
    title: null,
    description: null,
    thumbnail_url: null,
    can_embed: false,
    created_at: ITEM_TIMESTAMPS[8],
  },
  {
    id: 'item-10',
    list_id: DEFAULT_LIST_ID,
    added_by_user_id: DEMO_USER_ID,
    url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
    platform: 'youtube',
    title: null,
    description: null,
    thumbnail_url: null,
    can_embed: true,
    created_at: ITEM_TIMESTAMPS[9],
  },
  {
    id: 'item-11',
    list_id: 'list-2',
    added_by_user_id: DEMO_USER_ID,
    url: 'https://www.facebook.com/share/v/1ARmNukVU4/',
    platform: 'facebook',
    title: null,
    description: null,
    thumbnail_url: null,
    can_embed: true,
    created_at: ITEM_TIMESTAMPS[10],
  },
  {
    id: 'item-12',
    list_id: 'list-2',
    added_by_user_id: DEMO_USER_ID,
    url: 'https://vimeo.com/22439234',
    platform: 'other',
    title: null,
    description: null,
    thumbnail_url: null,
    can_embed: true,
    created_at: ITEM_TIMESTAMPS[11],
  },
  {
    id: 'item-13',
    list_id: 'list-3',
    added_by_user_id: DEMO_USER_ID,
    url: 'https://github.com/facebook/react-native',
    platform: 'other',
    title: null,
    description: null,
    thumbnail_url: null,
    can_embed: false,
    created_at: ITEM_TIMESTAMPS[12],
  },
  {
    id: 'item-14',
    list_id: 'list-2',
    added_by_user_id: DEMO_USER_ID,
    url: 'https://www.youtube.com/watch?v=eRsGyueVLvQ',
    platform: 'youtube',
    title: null,
    description: null,
    thumbnail_url: null,
    can_embed: true,
    created_at: ITEM_TIMESTAMPS[13],
  },
  {
    id: 'item-15',
    list_id: 'list-3',
    added_by_user_id: DEMO_USER_ID,
    url: 'https://example.com/enlace-mas-antiguo-guardado',
    platform: 'other',
    title: null,
    description: null,
    thumbnail_url: null,
    can_embed: false,
    created_at: ITEM_TIMESTAMPS[14],
  },
];

export const SIMULATED_NEW_TOP_ITEMS = [
  {
    id: 'item-new-1',
    list_id: DEFAULT_LIST_ID,
    added_by_user_id: DEMO_USER_ID,
    url: 'https://www.youtube.com/watch?v=LXb3EKWsInQ',
    platform: 'youtube',
    title: null,
    description: null,
    thumbnail_url: null,
    can_embed: true,
  },
  {
    id: 'item-new-2',
    list_id: DEFAULT_LIST_ID,
    added_by_user_id: DEMO_USER_ID,
    url: 'https://vimeo.com/14875176',
    platform: 'other',
    title: null,
    description: null,
    thumbnail_url: null,
    can_embed: true,
  },
];

export default INITIAL_FEED_ITEMS;

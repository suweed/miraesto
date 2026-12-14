export const DEMO_USER_ID = 'user-demo-1';
export const DEFAULT_LIST_ID = 'list-default';

/**
 * Estructura base alineada con la tabla `lists` de PostgreSQL.
 * "Mi lista" es la lista por defecto del sistema (`is_default: true`).
 */
export const INITIAL_LISTS = [
  {
    id: DEFAULT_LIST_ID,
    owner_id: DEMO_USER_ID,
    title: 'Mi lista',
    is_default: true,
    is_shared: false,
    share_token: null,
    created_at: '2026-12-01T10:00:00.000Z',
    updated_at: '2026-12-01T10:00:00.000Z',
  },
  {
    id: 'list-2',
    owner_id: DEMO_USER_ID,
    title: 'Entretenimiento',
    is_default: false,
    is_shared: false,
    share_token: null,
    created_at: '2026-12-02T12:00:00.000Z',
    updated_at: '2026-12-02T12:00:00.000Z',
  },
  {
    id: 'list-3',
    owner_id: DEMO_USER_ID,
    title: 'Tecnología',
    is_default: false,
    is_shared: false,
    share_token: null,
    created_at: '2026-12-03T15:00:00.000Z',
    updated_at: '2026-12-03T15:00:00.000Z',
  },
];

export default INITIAL_LISTS;

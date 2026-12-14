let MiraEstoShareNative = null;
try {
  // En Expo Go devuelve null sin error; en el APK compilado devuelve el módulo nativo MiraEstoShare
  // eslint-disable-next-line global-require
  const expoPkg = require('expo');
  if (expoPkg && typeof expoPkg.requireOptionalNativeModule === 'function') {
    MiraEstoShareNative = expoPkg.requireOptionalNativeModule('MiraEstoShare');
  }
} catch {
  MiraEstoShareNative = null;
}

export function hasNativeShareStorage() {
  return Boolean(MiraEstoShareNative);
}

export async function readPersistedAppState() {
  if (!MiraEstoShareNative?.readAppStateJson) return null;
  try {
    const raw = await MiraEstoShareNative.readAppStateJson();
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function writePersistedAppState(stateObj) {
  if (!MiraEstoShareNative?.writeAppStateJson) return false;
  try {
    return await MiraEstoShareNative.writeAppStateJson(JSON.stringify(stateObj));
  } catch {
    return false;
  }
}

export async function syncNativeListsCatalog(listsWithCounts) {
  if (!MiraEstoShareNative?.syncListsCatalogJson) return false;
  try {
    const compact = (listsWithCounts || []).map((l) => ({
      id: l.id,
      title: l.title,
      is_default: Boolean(l.is_default),
      item_count: Number(l.item_count || 0),
    }));
    return await MiraEstoShareNative.syncListsCatalogJson(JSON.stringify(compact));
  } catch {
    return false;
  }
}

export async function consumeNativeSharedInbox() {
  if (!MiraEstoShareNative?.consumeSharedInboxJson) return [];
  try {
    const raw = await MiraEstoShareNative.consumeSharedInboxJson();
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

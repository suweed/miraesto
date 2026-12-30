const TOKEN_KEY = 'miraesto_auth_jwt';

let SecureStore = null;
try {
  // eslint-disable-next-line global-require
  SecureStore = require('expo-secure-store');
} catch {
  SecureStore = null;
}

export function isSecureStoreAvailable() {
  return Boolean(
    SecureStore &&
      typeof SecureStore.getItemAsync === 'function' &&
      typeof SecureStore.setItemAsync === 'function' &&
      typeof SecureStore.deleteItemAsync === 'function'
  );
}

export async function getSecureAuthToken() {
  if (!isSecureStoreAvailable()) return null;
  try {
    return (await SecureStore.getItemAsync(TOKEN_KEY)) || null;
  } catch {
    return null;
  }
}

export async function saveSecureAuthToken(token) {
  if (!isSecureStoreAvailable()) return false;
  try {
    if (!token) {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      return true;
    }
    await SecureStore.setItemAsync(TOKEN_KEY, String(token), {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
    return true;
  } catch {
    return false;
  }
}

export async function deleteSecureAuthToken() {
  if (!isSecureStoreAvailable()) return false;
  try {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    return true;
  } catch {
    return false;
  }
}

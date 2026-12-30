import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { apiRequest } from './apiClient';

let Notifications = null;
try {
  // eslint-disable-next-line global-require
  Notifications = require('expo-notifications');
} catch {
  Notifications = null;
}

if (Notifications?.setNotificationHandler) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

let cachedPushToken = null;
let lastPushError = null;

export function getPushStatus() {
  return {
    token: cachedPushToken,
    error: lastPushError,
  };
}

export async function registerDevicePushToken() {
  if (!Notifications || Platform.OS === 'web') {
    lastPushError = 'expo-notifications no disponible';
    return null;
  }

  try {
    lastPushError = null;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('miraesto_alerts', {
        name: 'Alertas de MiraEsto',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
      });
    }

    const { status: existingStatus } =
      await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      lastPushError = 'Permiso de notificaciones denegado';
      return null;
    }

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ||
      Constants.easConfig?.projectId ||
      undefined;

    const tokenRes = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    const token = tokenRes?.data;
    if (!token) {
      lastPushError = 'No se recibió ExpoPushToken';
      return null;
    }

    cachedPushToken = token;
    await apiRequest('/notifications/push-token', {
      method: 'POST',
      body: { token, platform: Platform.OS },
    });
    return token;
  } catch (err) {
    lastPushError = err?.message || 'Error al registrar push token';
    return null;
  }
}

export async function unregisterDevicePushToken() {
  if (!cachedPushToken) return;
  const token = cachedPushToken;
  cachedPushToken = null;
  try {
    await apiRequest('/notifications/push-token', {
      method: 'DELETE',
      body: { token },
    });
  } catch {}
}

export function subscribePushNotifications(onReceived, onResponse) {
  if (!Notifications) return () => {};
  const sub1 = onReceived
    ? Notifications.addNotificationReceivedListener(onReceived)
    : null;
  const sub2 = onResponse
    ? Notifications.addNotificationResponseReceivedListener(onResponse)
    : null;

  return () => {
    sub1?.remove?.();
    sub2?.remove?.();
  };
}

export async function dismissAllNativeNotifications() {
  if (!Notifications?.dismissAllNotificationsAsync) return;
  try {
    await Notifications.dismissAllNotificationsAsync();
  } catch {}
}

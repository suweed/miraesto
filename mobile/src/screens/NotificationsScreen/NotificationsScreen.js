import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import {
  fetchAllNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeStore,
} from '../../services/feedService';
import { useTheme } from '../../context/ThemeContext';
import { useLoading } from '../../context/LoadingContext';
import styles from './NotificationsScreen.styles';

const REACTION_EMOJI = {
  sparkle_eye: '✨',
  star: '⭐',
  heart: '❤️',
  fire: '🔥',
};

function getNotificationMeta(notif) {
  const p = notif?.payload || {};
  const actor = p.actor_username || p.from_username || 'Alguien';

  if (notif.type === 'friend_invite') {
    return {
      icon: '👥',
      title: 'Solicitud de amistad',
      body: `@${actor} te envió una solicitud de amistad.`,
    };
  }

  if (notif.type === 'list_invite') {
    return {
      icon: '📋',
      title: 'Invitación a lista compartida',
      body: `@${actor} te invitó a "${p.list_title || 'una lista'}".`,
    };
  }

  if (notif.type === 'item_reaction') {
    const emoji = REACTION_EMOJI[p.reaction_type] || '✨';
    return {
      icon: emoji,
      title: `Nueva reacción ${emoji}`,
      body: `@${actor} reaccionó a "${p.title || 'un enlace'}" en ${p.list_title || 'una lista'}.`,
    };
  }

  return {
    icon: '🎬',
    title: p.list_title || 'Nuevo video compartido',
    body: `@${actor} agregó "${p.title || 'un nuevo enlace'}".`,
  };
}

function formatNotifDate(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMin = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diffMin < 1) return 'Ahora';
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Hace ${diffHours} h`;
  return date.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function NotificationsScreen({ onOpenNotification }) {
  const { colors } = useTheme();
  const { withLoader } = useLoading();
  const [items, setItems] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadNotifications = useCallback(async ({ showSpinner = false } = {}) => {
    try {
      const data = showSpinner
        ? await withLoader('Cargando notificaciones...', () =>
            fetchAllNotifications()
          )
        : await fetchAllNotifications();
      setItems(data);
    } catch {
      // Silencioso si falla temporalmente
    }
  }, [withLoader]);

  useEffect(() => {
    loadNotifications({ showSpinner: true });
    const unsub = subscribeStore((_v, reason) => {
      if (reason === 'notifications' || reason === 'remote_sync') {
        loadNotifications();
      }
    });
    return unsub;
  }, [loadNotifications]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadNotifications();
    setRefreshing(false);
  };

  const handlePressItem = async (notif) => {
    if (!notif.is_read) {
      setItems((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, is_read: true } : n))
      );
      await markNotificationRead(notif.id);
    }
    if (onOpenNotification) {
      onOpenNotification(notif);
    }
  };

  const handleMarkAll = async () => {
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    await withLoader('Marcando como leídas...', () =>
      markAllNotificationsRead()
    );
  };

  const unreadCount = items.filter((n) => !n.is_read).length;

  return (
    <ScrollView
      style={styles.screenWrap}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={handleRefresh}
          tintColor={colors.accent}
          colors={[colors.accent]}
        />
      }
    >
      <View style={styles.headerRow}>
        <Text style={[styles.headerSub, { color: colors.textMuted }]}>
          {unreadCount > 0
            ? `${unreadCount} sin leer`
            : items.length > 0
              ? 'Todo al día'
              : 'Sin notificaciones'}
        </Text>

        {unreadCount > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Marcar todas como leídas"
            onPress={handleMarkAll}
            style={({ pressed }) => [
              styles.markAllBtn,
              {
                backgroundColor: colors.accentSoft,
                borderColor: colors.accent,
              },
              pressed && styles.cardPressed,
            ]}
          >
            <Text style={[styles.markAllText, { color: colors.accent }]}>
              Marcar todas
            </Text>
          </Pressable>
        )}
      </View>

      {items.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            Aún no tienes notificaciones
          </Text>
          <Text style={[styles.emptySub, { color: colors.textMuted }]}>
            Cuando te envíen solicitudes, compartan videos o reaccionen a tus
            enlaces aparecerán aquí.
          </Text>
        </View>
      ) : (
        items.map((notif) => {
          const meta = getNotificationMeta(notif);
          const isUnread = !notif.is_read;
          return (
            <Pressable
              key={notif.id}
              accessibilityRole="button"
              onPress={() => handlePressItem(notif)}
              style={({ pressed }) => [
                styles.card,
                {
                  backgroundColor: isUnread
                    ? colors.accentSoft
                    : colors.surface,
                  borderColor: isUnread ? colors.accent : colors.border,
                },
                pressed && styles.cardPressed,
              ]}
            >
              <View
                style={[
                  styles.emojiWrap,
                  {
                    backgroundColor: isUnread
                      ? colors.surface
                      : colors.surfaceMuted,
                  },
                ]}
              >
                <Text style={styles.emojiText}>{meta.icon}</Text>
              </View>

              <View style={styles.bodyCol}>
                <View style={styles.titleRow}>
                  <Text
                    style={[
                      styles.title,
                      { color: colors.text },
                      isUnread && styles.titleUnread,
                    ]}
                    numberOfLines={1}
                  >
                    {meta.title}
                  </Text>
                  {isUnread && (
                    <View
                      style={[
                        styles.unreadDot,
                        { backgroundColor: colors.accent },
                      ]}
                    />
                  )}
                </View>

                <Text
                  style={[styles.subtitle, { color: colors.textSecondary }]}
                  numberOfLines={2}
                >
                  {meta.body}
                </Text>

                <Text style={[styles.timeText, { color: colors.textMuted }]}>
                  {formatNotifDate(notif.created_at)}
                </Text>
              </View>
            </Pressable>
          );
        })
      )}
    </ScrollView>
  );
}

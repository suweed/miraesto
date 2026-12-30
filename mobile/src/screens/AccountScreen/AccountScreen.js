import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, ScrollView, Text, View } from 'react-native';
import { LogoutIcon } from '../../components/ActionIcons/ActionIcons';
import { formatYmdHumanEs } from '../../components/FeedFilterSheet/FeedFilterSheet';
import {
  hasNativeShareStorage,
  hasNotificationPermission,
  hasOverlayPermission,
  requestNotificationPermission,
  requestOverlayPermission,
} from '../../../modules/miraesto-share/index';
import {
  getPushStatus,
  registerDevicePushToken,
} from '../../services/pushService';
import { useTheme } from '../../context/ThemeContext';
import { THEME_LIST } from '../../themes';
import styles from './AccountScreen.styles';

export default function AccountScreen({
  user,
  lists = [],
  pendingInvitations = [],
  onOpenLists,
  onLogout,
}) {
  const { themeId, themeMode, isDark, colors, setThemeId, setThemeMode } =
    useTheme();
  const [notifAllowed, setNotifAllowed] = useState(false);
  const [overlayAllowed, setOverlayAllowed] = useState(false);
  const [pushStatus, setPushStatus] = useState(() => getPushStatus());
  const isNativeApk = hasNativeShareStorage();

  const checkPermissions = useCallback(async () => {
    if (!isNativeApk) return;
    const [n, o] = await Promise.all([
      hasNotificationPermission(),
      hasOverlayPermission(),
    ]);
    setNotifAllowed(n);
    setOverlayAllowed(o);
    setPushStatus(getPushStatus());
  }, [isNativeApk]);

  useEffect(() => {
    if (!isNativeApk) return undefined;
    checkPermissions();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') checkPermissions();
    });
    return () => sub?.remove?.();
  }, [isNativeApk, checkPermissions]);

  if (!user) return null;

  const totalLinks = lists.reduce((acc, l) => acc + (l.item_count || 0), 0);
  const sharedListsCount = lists.filter((l) => l.is_shared).length;
  const initialLetter = (user.username || 'U').charAt(0).toUpperCase();

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View
        style={[
          styles.profileCard,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <View style={styles.avatarHeaderRow}>
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarLetter}>{initialLetter}</Text>
          </View>

          <View style={styles.headerInfoCol}>
            <Text style={[styles.usernameTitle, { color: colors.text }]}>
              {`@${user.username}`}
            </Text>
            <Text style={[styles.emailSub, { color: colors.textMuted }]}>
              {user.email}
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cerrar sesión"
            onPress={onLogout}
            style={({ pressed }) => [
              styles.logoutIconBtn,
              isDark && {
                backgroundColor: '#2D1215',
                borderColor: '#7F1D1D',
              },
              pressed && styles.btnPressed,
            ]}
          >
            <LogoutIcon color={isDark ? '#EF4444' : '#DC2626'} />
          </Pressable>
        </View>

        <View style={styles.statsRow}>
          <View
            style={[
              styles.statBox,
              { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.statValue, { color: colors.text }]}>
              {lists.length}
            </Text>
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>
              Listas
            </Text>
          </View>

          <View
            style={[
              styles.statBox,
              { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.statValue, { color: colors.text }]}>
              {sharedListsCount}
            </Text>
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>
              Compartidas
            </Text>
          </View>

          <View
            style={[
              styles.statBox,
              { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.statValue, { color: colors.text }]}>
              {totalLinks}
            </Text>
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>
              Links
            </Text>
          </View>
        </View>

        <View style={styles.detailList}>
          <View
            style={[styles.detailRow, { borderBottomColor: colors.border }]}
          >
            <Text style={[styles.detailLabel, { color: colors.textMuted }]}>
              Username
            </Text>
            <Text style={[styles.detailValue, { color: colors.text }]}>
              {`@${user.username}`}
            </Text>
          </View>

          <View
            style={[styles.detailRow, { borderBottomColor: colors.border }]}
          >
            <Text style={[styles.detailLabel, { color: colors.textMuted }]}>
              Email
            </Text>
            <Text style={[styles.detailValue, { color: colors.text }]}>
              {user.email}
            </Text>
          </View>

          <View
            style={[styles.detailRow, { borderBottomColor: colors.border }]}
          >
            <Text style={[styles.detailLabel, { color: colors.textMuted }]}>
              Cumpleaños
            </Text>
            <Text style={[styles.detailValue, { color: colors.text }]}>
              {formatYmdHumanEs(user.birthdate) || user.birthdate || '—'}
            </Text>
          </View>

          <View
            style={[styles.detailRow, { borderBottomColor: colors.border }]}
          >
            <Text style={[styles.detailLabel, { color: colors.textMuted }]}>
              Miembro desde
            </Text>
            <Text style={[styles.detailValue, { color: colors.text }]}>
              {user.created_at
                ? formatYmdHumanEs(user.created_at.slice(0, 10))
                : '—'}
            </Text>
          </View>
        </View>
      </View>

      {/* Configuración de tema: Tema de color + Modo visual (separados) */}
      <View
        style={[
          styles.invitesCard,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.invitesTitle, { color: colors.text }]}>
          Apariencia
        </Text>

        <Text
          style={[
            styles.invitesSub,
            { color: colors.textMuted, fontWeight: '700', marginTop: 8 },
          ]}
        >
          Tema de color
        </Text>
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 8,
            marginTop: 6,
          }}
        >
          {THEME_LIST.map((t) => {
            const active = themeId === t.id;
            const swatch = isDark ? t.dark.accent : t.light.accent;
            return (
              <Pressable
                key={t.id}
                accessibilityRole="button"
                accessibilityLabel={`Seleccionar tema ${t.name}`}
                onPress={() => setThemeId(t.id)}
                style={({ pressed }) => [
                  styles.goToListsBtn,
                  {
                    flexGrow: 1,
                    flexBasis: '30%',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    paddingHorizontal: 8,
                    backgroundColor: active
                      ? colors.accentSoft
                      : colors.surfaceMuted,
                    borderWidth: 1.5,
                    borderColor: active ? colors.accent : colors.border,
                  },
                  pressed && styles.btnPressed,
                ]}
              >
                <View
                  style={{
                    width: 11,
                    height: 11,
                    borderRadius: 5.5,
                    backgroundColor: swatch,
                  }}
                />
                <Text
                  style={[
                    styles.goToListsBtnText,
                    { color: active ? colors.accent : colors.text, fontSize: 12.5 },
                  ]}
                >
                  {t.name}
                  {active ? ' ✓' : ''}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View
          style={{
            height: 1,
            backgroundColor: colors.border,
            marginVertical: 14,
          }}
        />

        <Text
          style={[
            styles.invitesSub,
            { color: colors.textMuted, fontWeight: '700' },
          ]}
        >
          Modo
        </Text>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Activar tema claro"
            onPress={() => setThemeMode('light')}
            style={({ pressed }) => [
              styles.goToListsBtn,
              {
                flex: 1,
                backgroundColor:
                  themeMode === 'light' ? colors.accent : colors.surfaceMuted,
                borderWidth: 1,
                borderColor:
                  themeMode === 'light' ? colors.accent : colors.border,
              },
              pressed && styles.btnPressed,
            ]}
          >
            <Text
              style={[
                styles.goToListsBtnText,
                {
                  color:
                    themeMode === 'light'
                      ? colors.accentText || '#FFFFFF'
                      : colors.text,
                },
              ]}
            >
              Claro{themeMode === 'light' ? ' ✓' : ''}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Activar tema oscuro"
            onPress={() => setThemeMode('dark')}
            style={({ pressed }) => [
              styles.goToListsBtn,
              {
                flex: 1,
                backgroundColor:
                  themeMode === 'dark' ? colors.accent : colors.surfaceMuted,
                borderWidth: 1,
                borderColor:
                  themeMode === 'dark' ? colors.accent : colors.border,
              },
              pressed && styles.btnPressed,
            ]}
          >
            <Text
              style={[
                styles.goToListsBtnText,
                {
                  color:
                    themeMode === 'dark'
                      ? colors.accentText || '#FFFFFF'
                      : colors.text,
                },
              ]}
            >
              Oscuro{isDark ? ' ✓' : ''}
            </Text>
          </Pressable>
        </View>
      </View>

      {isNativeApk && (
        <View
          style={[
            styles.invitesCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.invitesTitle, { color: colors.text }]}>
            Permisos del teléfono
          </Text>
          <Text style={[styles.invitesSub, { color: colors.textMuted }]}>
            Puedes activar o desactivar las notificaciones y burbujas sobre
            otras apps cuando quieras desde los ajustes del teléfono.
          </Text>

          <View style={{ gap: 8, marginTop: 6 }}>
            <Pressable
              onPress={async () => {
                await requestNotificationPermission();
                checkPermissions();
              }}
              style={({ pressed }) => [
                styles.goToListsBtn,
                {
                  backgroundColor: notifAllowed
                    ? '#16A34A'
                    : colors.surfaceMuted,
                  borderWidth: notifAllowed ? 0 : 1,
                  borderColor: colors.border,
                },
                pressed && styles.btnPressed,
              ]}
            >
              <Text
                style={[
                  styles.goToListsBtnText,
                  { color: notifAllowed ? '#FFFFFF' : colors.text },
                ]}
              >
                {notifAllowed
                  ? 'Notificaciones activas · Desactivar / Ajustar'
                  : 'Permitir notificaciones'}
              </Text>
            </Pressable>

            <Pressable
              onPress={async () => {
                await requestOverlayPermission();
                checkPermissions();
              }}
              style={({ pressed }) => [
                styles.goToListsBtn,
                {
                  backgroundColor: overlayAllowed
                    ? '#16A34A'
                    : colors.surfaceMuted,
                  borderWidth: overlayAllowed ? 0 : 1,
                  borderColor: colors.border,
                },
                pressed && styles.btnPressed,
              ]}
            >
              <Text
                style={[
                  styles.goToListsBtnText,
                  { color: overlayAllowed ? '#FFFFFF' : colors.text },
                ]}
              >
                {overlayAllowed
                  ? 'Burbujas activas · Desactivar / Ajustar'
                  : 'Permitir burbujas sobre otras apps'}
              </Text>
            </Pressable>

            <Pressable
              onPress={async () => {
                await registerDevicePushToken();
                setPushStatus(getPushStatus());
              }}
              style={({ pressed }) => [
                styles.goToListsBtn,
                {
                  backgroundColor: pushStatus.token
                    ? '#16A34A'
                    : colors.surfaceMuted,
                  borderWidth: pushStatus.token ? 0 : 1,
                  borderColor: colors.border,
                },
                pressed && styles.btnPressed,
              ]}
            >
              <Text
                style={[
                  styles.goToListsBtnText,
                  { color: pushStatus.token ? '#FFFFFF' : colors.text },
                ]}
              >
                {pushStatus.token
                  ? 'Push FCM registrado ✓'
                  : 'Reintentar registro Push'}
              </Text>
            </Pressable>

            {pushStatus.error ? (
              <Text style={[styles.invitesSub, { color: '#DC2626', marginTop: 2 }]}>
                Push error: {pushStatus.error}
              </Text>
            ) : null}
          </View>
        </View>
      )}

      {pendingInvitations.length > 0 && (
        <View style={styles.invitesCard}>
          <Text style={styles.invitesTitle}>
            {`Tienes ${pendingInvitations.length} ${
              pendingInvitations.length === 1
                ? 'invitación pendiente'
                : 'invitaciones pendientes'
            }`}
          </Text>
          <Text style={styles.invitesSub}>
            Acéptalas desde la sección Listas para agregar links y verlas en tu
            feed de Inicio.
          </Text>
          {onOpenLists ? (
            <Pressable
              onPress={onOpenLists}
              style={({ pressed }) => [
                styles.goToListsBtn,
                pressed && styles.btnPressed,
              ]}
            >
              <Text style={styles.goToListsBtnText}>Ir a Listas</Text>
            </Pressable>
          ) : null}
        </View>
      )}
    </ScrollView>
  );
}

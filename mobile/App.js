import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Alert, AppState, Image, Text, View } from 'react-native';
import DrawerMenu, {
  HamburgerButton,
} from './src/components/DrawerMenu/DrawerMenu';
import FeedFilterSheet, {
  ActiveFilterBar,
  countActiveFeedFilters,
  DEFAULT_FEED_FILTERS,
  FilterTriggerButton,
} from './src/components/FeedFilterSheet/FeedFilterSheet';
import FeedList from './src/components/FeedList/FeedList';
import AnimatedSplash from './src/components/AnimatedSplash/AnimatedSplash';
import SharedBubbleOverlay from './src/components/SharedBubbleOverlay/SharedBubbleOverlay';
import ShareOverlayPopup from './src/components/ShareOverlayPopup/ShareOverlayPopup';
import useIncomingShare from './src/hooks/useIncomingShare';
import ListsScreen from './src/screens/ListsScreen/ListsScreen';
import NewLinkScreen from './src/screens/NewLinkScreen/NewLinkScreen';
import AuthScreen from './src/screens/AuthScreen/AuthScreen';
import AccountScreen from './src/screens/AccountScreen/AccountScreen';
import FriendsScreen from './src/screens/FriendsScreen/FriendsScreen';
import NotificationsScreen from './src/screens/NotificationsScreen/NotificationsScreen';
import WelcomeScreen from './src/screens/WelcomeScreen/WelcomeScreen';
import {
  FEED_PAGE_SIZE,
  fetchFeedPage,
  fetchNewerFeedItems,
  fetchUnreadNotifications,
  getCurrentUser,
  getListsWithCounts,
  getPendingFriendInvitationsForCurrentUser,
  getPendingInvitationsForCurrentUser,
  getPreferredTheme,
  getPreferredThemeId,
  getStoreVersion,
  getUnreadNotifications,
  logoutUser,
  markNotificationRead,
  setPreferredTheme,
  setPreferredThemeId,
  subscribeStore,
  syncRemoteState,
  syncWithNativeShareStorage,
} from './src/services/feedService';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import { LoadingProvider } from './src/context/LoadingContext';
import {
  consumeSeenNotificationIds,
  hasNativeShareStorage,
  hasNotificationPermission,
  hasOverlayPermission,
  hideOverlayBubbles,
  requestNotificationPermission,
  requestOverlayPermission,
  setNativeApiAuthConfig,
  showNativeNotification,
  showOverlayBubbles,
} from './modules/miraesto-share/index';
import { getApiBaseUrl, getAuthToken } from './src/services/apiClient';
import {
  dismissAllNativeNotifications,
  registerDevicePushToken,
  subscribePushNotifications,
  unregisterDevicePushToken,
} from './src/services/pushService';
import styles from './App.styles';

const SECTION_TITLES = {
  home: 'MiraEsto',
  new_link: 'Nuevo link',
  lists: 'Listas',
  friends: 'Amigos',
  notifications: 'Notificaciones',
  auth: 'Iniciar sesión',
  account: 'Mi cuenta',
};

export default function App() {
  const [persistedThemeId, setPersistedThemeId] = useState(() =>
    getPreferredThemeId()
  );
  const [persistedTheme, setPersistedTheme] = useState(() =>
    getPreferredTheme()
  );
  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    const unsub = subscribeStore(() => {
      const nextId = getPreferredThemeId();
      setPersistedThemeId((curr) => (curr !== nextId ? nextId : curr));
      const next = getPreferredTheme();
      setPersistedTheme((curr) => (curr !== next ? next : curr));
    });
    return unsub;
  }, []);

  return (
    <ThemeProvider
      initialThemeId={persistedThemeId}
      initialMode={persistedTheme}
      onChangeThemeId={(nextId) => {
        setPersistedThemeId(nextId);
        setPreferredThemeId(nextId);
      }}
      onChangeMode={(mode) => {
        setPersistedTheme(mode);
        setPreferredTheme(mode);
      }}
    >
      <LoadingProvider>
        <AppContent />
        {showSplash ? (
          <AnimatedSplash onFinish={() => setShowSplash(false)} />
        ) : null}
      </LoadingProvider>
    </ThemeProvider>
  );
}

function AppContent() {
  const { isDark, colors } = useTheme();
  const [activeSection, setActiveSection] = useState('home');
  const [listsResetNonce, setListsResetNonce] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [storeVersion, setStoreVersion] = useState(() => getStoreVersion());
  const [lists, setLists] = useState(() => getListsWithCounts());
  const [currentUser, setCurrentUser] = useState(() => getCurrentUser());
  const [authInitialMode, setAuthInitialMode] = useState('login');
  const [pendingInvitesCount, setPendingInvitesCount] = useState(0);
  const [pendingFriendInvitesCount, setPendingFriendInvitesCount] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState([]);
  const [bubbleForceOpenId, setBubbleForceOpenId] = useState(null);
  const [targetOpenListId, setTargetOpenListId] = useState(null);
  const [targetFocusItemId, setTargetFocusItemId] = useState(null);

  const [homeFilters, setHomeFilters] = useState(DEFAULT_FEED_FILTERS);
  const [homeFilterOpen, setHomeFilterOpen] = useState(false);

  const { pendingShare, clearPendingShare } = useIncomingShare();

  useEffect(() => {
    const unsubscribe = subscribeStore((nextVersion, reason) => {
      const updatedLists = getListsWithCounts();
      setLists(updatedLists);
      const nextUser = getCurrentUser();
      setCurrentUser(nextUser);
      setPendingInvitesCount(
        nextUser ? getPendingInvitationsForCurrentUser().length : 0
      );
      setPendingFriendInvitesCount(
        nextUser ? getPendingFriendInvitationsForCurrentUser().length : 0
      );
      setUnreadNotifications(nextUser ? getUnreadNotifications() : []);
      setHomeFilters((prev) =>
        prev.listId && !updatedLists.some((l) => l.id === prev.listId)
          ? { ...prev, listId: null }
          : prev
      );
      if (reason !== 'pull_refresh' && reason !== 'notifications') {
        setStoreVersion(nextVersion);
      }
    });
    return unsubscribe;
  }, []);

  // Al abrir o regresar a MiraEsto, importar los links guardados desde el popup transparente nativo
  useEffect(() => {
    syncWithNativeShareStorage();
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        syncWithNativeShareStorage();
      }
    });
    return () => appStateSub?.remove?.();
  }, []);

  // Solicitar permisos de notificaciones y burbujas sobre otras apps desde el inicio (solo APK)
  useEffect(() => {
    if (!hasNativeShareStorage()) return;
    let mounted = true;
    (async () => {
      const notifOk = await hasNotificationPermission();
      if (!notifOk && mounted) {
        await requestNotificationPermission();
      }
      const overlayOk = await hasOverlayPermission();
      if (!overlayOk && mounted) {
        Alert.alert(
          'Permiso para burbujas',
          'Activa "Mostrar sobre otras apps" para ver las burbujas de nuevos videos compartidos fuera de MiraEsto. Puedes desactivarlo cuando quieras desde Mi cuenta.',
          [
            { text: 'Más tarde', style: 'cancel' },
            {
              text: 'Activar',
              onPress: () => requestOverlayPermission(),
            },
          ]
        );
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Sincronizar notificaciones no leídas al iniciar sesión y al volver a la app (sin banner interno ni polling cada 5s)
  useEffect(() => {
    if (!currentUser) {
      setUnreadNotifications([]);
      return undefined;
    }

    let cancelled = false;
    const refreshUnread = async () => {
      try {
        const list = await fetchUnreadNotifications();
        if (!cancelled) {
          setUnreadNotifications(list);
        }
      } catch {}
    };

    refreshUnread();
    const stateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        refreshUnread();
      }
    });

    return () => {
      cancelled = true;
      stateSub?.remove?.();
    };
  }, [currentUser?.id]);

  // Registrar Push Token (FCM / Expo Push) al iniciar sesión en el APK y refrescar al recibir push
  useEffect(() => {
    if (!currentUser || !hasNativeShareStorage()) return undefined;
    setNativeApiAuthConfig(getApiBaseUrl(), getAuthToken() || '');
    registerDevicePushToken().catch(() => {});
    const unsub = subscribePushNotifications(
      () => {
        fetchUnreadNotifications().catch(() => {});
        syncRemoteState().catch(() => {});
      },
      (response) => {
        const data = response?.notification?.request?.content?.data || {};
        if (data.type === 'friend_invite') {
          setActiveSection('friends');
        } else if (data.type === 'list_invite') {
          setTargetFocusItemId(null);
          setListsResetNonce((n) => n + 1);
          setActiveSection('lists');
        } else if (data.type === 'new_shared_item' && data.list_id) {
          setTargetOpenListId(data.list_id);
          setTargetFocusItemId(data.item_id || null);
          setActiveSection('lists');
        } else if (data.type === 'item_reaction' && data.list_id) {
          setTargetOpenListId(data.list_id);
          setTargetFocusItemId(data.item_id || null);
          setActiveSection('lists');
        }
      }
    );
    return unsub;
  }, [currentUser?.id]);

  const sharedItemNotifications = useMemo(
    () => unreadNotifications.filter((n) => n.type === 'new_shared_item'),
    [unreadNotifications]
  );

  // En el APK: mostrar burbujas nativas sobre otras apps cuando MiraEsto pasa a segundo plano,
  // y ocultarlas al volver para que no choquen con la burbuja in-app.
  useEffect(() => {
    if (!hasNativeShareStorage()) return undefined;

    const buildBubbleGroups = (items) => {
      const map = new Map();
      items.forEach((n) => {
        const p = n.payload || {};
        const listId = p.list_id || n.id;
        if (!map.has(listId)) {
          map.set(listId, {
            listId,
            listTitle: p.list_title || 'Lista compartida',
            count: 0,
            platform: p.platform || 'other',
            thumbnailUrl: p.thumbnail_url || '',
            items: [],
          });
        }
        const grp = map.get(listId);
        grp.count += 1;
        grp.items.push({
          id: n.id,
          itemId: p.item_id || '',
          url: p.url || '',
          title: p.title || 'Nuevo video compartido',
          platform: p.platform || 'other',
          thumbnailUrl: p.thumbnail_url || '',
          actorUsername: p.actor_username || 'amigo',
        });
      });
      return Array.from(map.values());
    };

    const sub = AppState.addEventListener('change', async (nextState) => {
      if (nextState === 'active') {
        hideOverlayBubbles();
        dismissAllNativeNotifications();
        const seenIds = await consumeSeenNotificationIds();
        if (seenIds.length > 0) {
          seenIds.forEach((id) => markNotificationRead(id));
          fetchUnreadNotifications().catch(() => {});
        }
      } else if (currentUser && sharedItemNotifications.length > 0) {
        setNativeApiAuthConfig(getApiBaseUrl(), getAuthToken() || '');
        showOverlayBubbles(buildBubbleGroups(sharedItemNotifications));
      }
    });

    if (AppState.currentState === 'active') {
      hideOverlayBubbles();
      dismissAllNativeNotifications();
    }

    return () => sub?.remove?.();
  }, [currentUser, sharedItemNotifications]);

  const handleOpenNotification = useCallback((notif) => {
    if (!notif) return;
    if (notif.type === 'friend_invite') {
      setTargetFocusItemId(null);
      setActiveSection('friends');
    } else if (notif.type === 'list_invite') {
      setTargetFocusItemId(null);
      setListsResetNonce((n) => n + 1);
      setActiveSection('lists');
    } else if (
      (notif.type === 'new_shared_item' || notif.type === 'item_reaction') &&
      notif?.payload?.list_id
    ) {
      setTargetOpenListId(notif.payload.list_id);
      setTargetFocusItemId(notif.payload.item_id || null);
      setActiveSection('lists');
    } else if (notif.type === 'new_shared_item') {
      setTargetFocusItemId(null);
      setListsResetNonce((n) => n + 1);
      setActiveSection('lists');
    }
  }, []);

  const handleOpenSharedItemInApp = useCallback((notif) => {
    const listId = notif?.payload?.list_id || null;
    if (listId) {
      setTargetOpenListId(listId);
      setTargetFocusItemId(notif?.payload?.item_id || null);
    }
    setActiveSection('lists');
  }, []);

  const homeActiveFilterCount = useMemo(
    () => countActiveFeedFilters(homeFilters, { includeList: true }),
    [homeFilters]
  );

  const fetchHomePage = useCallback(
    ({ afterId = null, pageSize = FEED_PAGE_SIZE } = {}) =>
      fetchFeedPage({
        afterId,
        pageSize,
        listId: homeFilters.listId,
        sortOrder: homeFilters.sortOrder,
        dateFrom: homeFilters.dateFrom,
        dateTo: homeFilters.dateTo,
      }),
    [homeFilters]
  );

  const fetchHomeNewer = useCallback(
    ({ sinceId = null } = {}) =>
      fetchNewerFeedItems({
        sinceId,
        listId: homeFilters.listId,
        sortOrder: homeFilters.sortOrder,
        dateFrom: homeFilters.dateFrom,
        dateTo: homeFilters.dateTo,
      }),
    [homeFilters]
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      {/* Barra superior con icono de hamburguesa a la izquierda y botón de filtros en el feed */}
      <View style={styles.topBar}>
        <View style={styles.topBarLeft}>
          <HamburgerButton onPress={() => setDrawerOpen(true)} />
          {activeSection === 'home' ? (
            <Image
              source={
                isDark
                  ? require('./assets/logo-dark.png')
                  : require('./assets/logo-light.png')
              }
              style={styles.brandLogo}
              resizeMode="contain"
              accessibilityLabel="MiraEsto"
            />
          ) : (
            <Text style={[styles.brandTitle, { color: colors.text }]}>
              {SECTION_TITLES[activeSection] || 'MiraEsto'}
            </Text>
          )}
        </View>

        {activeSection === 'home' && currentUser && (
          <FilterTriggerButton
            activeCount={homeActiveFilterCount}
            onPress={() => setHomeFilterOpen(true)}
          />
        )}
      </View>

      {/* Contenido de la sección activa */}
      <View style={styles.contentArea}>
        {activeSection === 'home' && !currentUser && (
          <WelcomeScreen
            onLoginPress={() => {
              setAuthInitialMode('login');
              setActiveSection('auth');
            }}
            onRegisterPress={() => {
              setAuthInitialMode('register');
              setActiveSection('auth');
            }}
          />
        )}

        {activeSection === 'home' && currentUser && (
          <>
            <ActiveFilterBar
              filters={homeFilters}
              lists={lists}
              showListChip
              onOpenFilters={() => setHomeFilterOpen(true)}
              onClearAll={() => setHomeFilters(DEFAULT_FEED_FILTERS)}
            />

            <FeedList
              fetchPage={fetchHomePage}
              fetchNewer={
                homeFilters.sortOrder === 'desc' ? fetchHomeNewer : null
              }
              pageSize={FEED_PAGE_SIZE}
              refreshKey={storeVersion}
              emptyTitle={
                homeActiveFilterCount > 0
                  ? 'Sin resultados con estos filtros'
                  : 'Aún no hay nada por aquí'
              }
              emptyText={
                homeActiveFilterCount > 0
                  ? 'Prueba cambiando el rango de fechas o seleccionando Todas las listas.'
                  : 'Los links que guardes en tus listas aparecerán en este feed.'
              }
            />

            <FeedFilterSheet
              visible={homeFilterOpen}
              lists={lists}
              filters={homeFilters}
              onApply={(nextFilters) => setHomeFilters(nextFilters)}
              onClose={() => setHomeFilterOpen(false)}
            />
          </>
        )}

        {activeSection === 'new_link' && (
          <NewLinkScreen
            onLinkSaved={() => setActiveSection('home')}
            currentUser={currentUser}
          />
        )}

        {activeSection === 'lists' && (
          <ListsScreen
            resetSignal={listsResetNonce}
            openListId={targetOpenListId}
            focusItemId={targetFocusItemId}
            onClearOpenListId={() => setTargetOpenListId(null)}
            onClearFocusItemId={() => setTargetFocusItemId(null)}
          />
        )}

        {activeSection === 'friends' && (
          <FriendsScreen />
        )}

        {activeSection === 'notifications' && currentUser && (
          <NotificationsScreen onOpenNotification={handleOpenNotification} />
        )}

        {activeSection === 'auth' && (
          <AuthScreen
            initialMode={authInitialMode}
            onAuthenticated={(user) => {
              setCurrentUser(user);
              setPendingInvitesCount(
                getPendingInvitationsForCurrentUser().length
              );
              setPendingFriendInvitesCount(
                getPendingFriendInvitationsForCurrentUser().length
              );
              setActiveSection('home');
              setDrawerOpen(false);
            }}
          />
        )}

        {activeSection === 'account' && currentUser && (
          <AccountScreen
            user={currentUser}
            lists={lists}
            pendingInvitations={[]}
            onOpenLists={() => {
              setActiveSection('lists');
              setDrawerOpen(false);
            }}
            onLogout={() => {
              unregisterDevicePushToken();
              logoutUser();
              setCurrentUser(null);
              setPendingInvitesCount(0);
              setPendingFriendInvitesCount(0);
              setActiveSection('home');
              setDrawerOpen(false);
            }}
          />
        )}
      </View>

      {/* Burbuja flotante in-app con badge rojo solo para nuevos videos en listas compartidas */}
      {currentUser && (
        <SharedBubbleOverlay
          notifications={sharedItemNotifications}
          forceOpenId={bubbleForceOpenId}
          onClearForceOpen={() => setBubbleForceOpenId(null)}
          onOpenInApp={handleOpenSharedItemInApp}
          onMarkRead={(id) => markNotificationRead(id)}
        />
      )}

      {/* Menú lateral con opciones de navegación */}
      <DrawerMenu
        visible={drawerOpen}
        activeSection={activeSection}
        currentUser={currentUser}
        pendingInvitesCount={pendingInvitesCount}
        pendingFriendInvitesCount={pendingFriendInvitesCount}
        unreadNotificationsCount={unreadNotifications.length}
        onSelectSection={(key) => {
          setActiveSection(key);
          if (key === 'lists') {
            setListsResetNonce((n) => n + 1);
          }
        }}
        onClose={() => setDrawerOpen(false)}
      />

      {/* Popup flotante autónomo al recibir un link desde "Compartir con -> MiraEsto" */}
      <ShareOverlayPopup
        pendingShare={pendingShare}
        lists={lists}
        onClose={clearPendingShare}
      />
    </View>
  );
}

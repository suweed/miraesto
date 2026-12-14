import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { AppState, Text, View } from 'react-native';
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
import ShareOverlayPopup, {
  ShareSimulatorLauncherModal,
} from './src/components/ShareOverlayPopup/ShareOverlayPopup';
import useIncomingShare from './src/hooks/useIncomingShare';
import ListsScreen from './src/screens/ListsScreen/ListsScreen';
import NewLinkScreen from './src/screens/NewLinkScreen/NewLinkScreen';
import {
  FEED_PAGE_SIZE,
  fetchFeedPage,
  fetchNewerFeedItems,
  getListsWithCounts,
  getStoreVersion,
  subscribeStore,
  syncWithNativeShareStorage,
} from './src/services/feedService';
import { hasNativeShareStorage } from './modules/miraesto-share/index';
import styles from './App.styles';

const SECTION_TITLES = {
  home: 'MiraEsto',
  new_link: 'Nuevo link',
  lists: 'Listas',
};

export default function App() {
  const [activeSection, setActiveSection] = useState('home');
  const [listsResetNonce, setListsResetNonce] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [storeVersion, setStoreVersion] = useState(() => getStoreVersion());
  const [lists, setLists] = useState(() => getListsWithCounts());

  const [homeFilters, setHomeFilters] = useState(DEFAULT_FEED_FILTERS);
  const [homeFilterOpen, setHomeFilterOpen] = useState(false);
  const [shareSimOpen, setShareSimOpen] = useState(false);

  const { pendingShare, openSharePopup, clearPendingShare } =
    useIncomingShare();

  useEffect(() => {
    const unsubscribe = subscribeStore((nextVersion, reason) => {
      const updatedLists = getListsWithCounts();
      setLists(updatedLists);
      setHomeFilters((prev) =>
        prev.listId && !updatedLists.some((l) => l.id === prev.listId)
          ? { ...prev, listId: null }
          : prev
      );
      if (reason !== 'pull_refresh') {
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
    <View style={styles.screen}>
      <StatusBar style="dark" />

      {/* Barra superior con icono de hamburguesa a la izquierda y botón de filtros en el feed */}
      <View style={styles.topBar}>
        <View style={styles.topBarLeft}>
          <HamburgerButton onPress={() => setDrawerOpen(true)} />
          <Text style={styles.brandTitle}>
            {SECTION_TITLES[activeSection] || 'MiraEsto'}
          </Text>
        </View>

        {activeSection === 'home' && (
          <FilterTriggerButton
            activeCount={homeActiveFilterCount}
            onPress={() => setHomeFilterOpen(true)}
          />
        )}
      </View>

      {/* Contenido de la sección activa */}
      <View style={styles.contentArea}>
        {activeSection === 'home' && (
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
          <NewLinkScreen onLinkSaved={() => setActiveSection('home')} />
        )}

        {activeSection === 'lists' && (
          <ListsScreen resetSignal={listsResetNonce} />
        )}
      </View>

      {/* Menú lateral con las 3 opciones: Inicio, Nuevo link, Listas */}
      <DrawerMenu
        visible={drawerOpen}
        activeSection={activeSection}
        onSelectSection={(key) => {
          setActiveSection(key);
          if (key === 'lists') {
            setListsResetNonce((n) => n + 1);
          }
        }}
        onOpenShareSimulator={
          hasNativeShareStorage() ? null : () => setShareSimOpen(true)
        }
        onClose={() => setDrawerOpen(false)}
      />

      {/* Popup flotante autónomo al recibir un link desde "Compartir con -> MiraEsto" */}
      <ShareOverlayPopup
        pendingShare={pendingShare}
        lists={lists}
        onClose={clearPendingShare}
      />

      {/* Lanzador de prueba para Expo Go antes de compilar el APK */}
      <ShareSimulatorLauncherModal
        visible={shareSimOpen}
        onLaunchShare={openSharePopup}
        onClose={() => setShareSimOpen(false)}
      />
    </View>
  );
}

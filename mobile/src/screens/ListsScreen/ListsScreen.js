import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import {
  BackArrowIcon,
  PlusIcon,
} from '../../components/ActionIcons/ActionIcons';
import EditLinkSheet from '../../components/EditLinkSheet/EditLinkSheet';
import FeedFilterSheet, {
  ActiveFilterBar,
  countActiveFeedFilters,
  FilterTriggerButton,
} from '../../components/FeedFilterSheet/FeedFilterSheet';
import FeedList from '../../components/FeedList/FeedList';
import ListFormSheet from '../../components/ListFormSheet/ListFormSheet';
import SwipeableActionRow from '../../components/SwipeableActionRow/SwipeableActionRow';
import {
  createList,
  deleteList,
  deleteListItem,
  FEED_PAGE_SIZE,
  fetchFeedPage,
  fetchNewerFeedItems,
  getListsWithCounts,
  subscribeStore,
  updateList,
} from '../../services/feedService';
import styles from './ListsScreen.styles';

function EyeIcon() {
  return (
    <View style={styles.eyeOuter}>
      <View style={styles.eyePupil} />
    </View>
  );
}

export default function ListsScreen({ resetSignal = 0 }) {
  const [lists, setLists] = useState(() => getListsWithCounts());
  const [listFeedReloadKey, setListFeedReloadKey] = useState(0);
  // null = catálogo de listas | 'all' = todas las listas | 'list-...' = lista específica
  const [viewingListId, setViewingListId] = useState(null);
  const [detailFilterOpen, setDetailFilterOpen] = useState(false);
  const [detailSortAndDates, setDetailSortAndDates] = useState({
    sortOrder: 'desc',
    dateFrom: null,
    dateTo: null,
  });

  // Modal inferior deslizable para Crear (`editingList = null`) o Editar (`editingList = list`)
  const [listFormVisible, setListFormVisible] = useState(false);
  const [editingListTarget, setEditingListTarget] = useState(null);

  const [editingLinkItem, setEditingLinkItem] = useState(null);
  const [showJson, setShowJson] = useState(false);
  const [lastDbEvent, setLastDbEvent] = useState(null);

  useEffect(() => {
    setViewingListId(null);
    setDetailFilterOpen(false);
  }, [resetSignal]);

  useEffect(() => {
    const unsubscribe = subscribeStore(() => {
      const updated = getListsWithCounts();
      setLists(updated);
      setViewingListId((curr) => {
        if (!curr) return null;
        if (curr === 'all') return 'all';
        return updated.some((l) => l.id === curr) ? curr : null;
      });
    });
    return unsubscribe;
  }, []);

  const activeViewedList = useMemo(
    () =>
      viewingListId && viewingListId !== 'all'
        ? lists.find((l) => l.id === viewingListId) || null
        : null,
    [lists, viewingListId]
  );

  const totalAllLinksCount = useMemo(
    () => lists.reduce((acc, l) => acc + (l.item_count || 0), 0),
    [lists]
  );

  const effectiveDetailListId =
    viewingListId && viewingListId !== 'all' ? viewingListId : null;

  const combinedDetailFilters = useMemo(
    () => ({
      listId: effectiveDetailListId,
      sortOrder: detailSortAndDates.sortOrder,
      dateFrom: detailSortAndDates.dateFrom,
      dateTo: detailSortAndDates.dateTo,
    }),
    [effectiveDetailListId, detailSortAndDates]
  );

  const detailActiveFilterCount = useMemo(
    () => countActiveFeedFilters(combinedDetailFilters, { includeList: false }),
    [combinedDetailFilters]
  );

  const fetchListItemsPage = useCallback(
    ({ afterId = null, pageSize = FEED_PAGE_SIZE } = {}) =>
      fetchFeedPage({
        afterId,
        pageSize,
        listId: effectiveDetailListId,
        sortOrder: detailSortAndDates.sortOrder,
        dateFrom: detailSortAndDates.dateFrom,
        dateTo: detailSortAndDates.dateTo,
      }),
    [effectiveDetailListId, detailSortAndDates]
  );

  const fetchListNewerItems = useCallback(
    ({ sinceId = null } = {}) =>
      fetchNewerFeedItems({
        sinceId,
        listId: effectiveDetailListId,
        sortOrder: detailSortAndDates.sortOrder,
        dateFrom: detailSortAndDates.dateFrom,
        dateTo: detailSortAndDates.dateTo,
      }),
    [effectiveDetailListId, detailSortAndDates]
  );

  const handleOpenCreateModal = () => {
    setEditingListTarget(null);
    setListFormVisible(true);
  };

  const handleOpenEditModal = (list) => {
    setEditingListTarget(list);
    setListFormVisible(true);
  };

  const handleSubmitListForm = (titleValue) => {
    if (editingListTarget) {
      const { record, requestPayload } = updateList(editingListTarget.id, {
        title: titleValue,
      });
      setLastDbEvent({
        action: `PATCH /api/lists/${editingListTarget.id}`,
        request: requestPayload,
        saved_record: record,
      });
    } else {
      const { record, requestPayload } = createList({ title: titleValue });
      setLastDbEvent({
        action: 'POST /api/lists',
        request: requestPayload,
        saved_record: record,
      });
    }
  };

  const handleDeleteList = (list) => {
    Alert.alert(
      'Eliminar lista',
      `¿Eliminar la lista "${list.title}" y sus enlaces?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: () => {
            try {
              deleteList(list.id);
              setLastDbEvent({
                action: `DELETE /api/lists/${list.id}`,
                deleted_list_id: list.id,
              });
            } catch {}
          },
        },
      ]
    );
  };

  // ==========================================================================
  // VISTA DETALLE: Feed de los links guardados en una lista específica (o Todas)
  // ==========================================================================
  if (viewingListId === 'all' || activeViewedList) {
    const headerTitle =
      viewingListId === 'all' ? 'Todas las listas' : activeViewedList.title;
    const headerCount =
      viewingListId === 'all' ? totalAllLinksCount : activeViewedList.item_count;

    return (
      <View style={styles.screenWrap}>
        <View style={styles.detailHeaderBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Volver a listas"
            onPress={() => setViewingListId(null)}
            style={({ pressed }) => [
              styles.backIconBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <BackArrowIcon color="#1F2937" />
          </Pressable>

          <View style={styles.detailTitleWrap}>
            <Text style={styles.detailListName} numberOfLines={1}>
              {headerTitle}
            </Text>
            <Text style={styles.detailCountSub}>
              {headerCount} {headerCount === 1 ? 'link' : 'links'}
            </Text>
          </View>

          <FilterTriggerButton
            activeCount={detailActiveFilterCount}
            onPress={() => setDetailFilterOpen(true)}
          />
        </View>

        <ActiveFilterBar
          filters={combinedDetailFilters}
          lists={lists}
          showListChip={false}
          onOpenFilters={() => setDetailFilterOpen(true)}
          onClearAll={() =>
            setDetailSortAndDates({
              sortOrder: 'desc',
              dateFrom: null,
              dateTo: null,
            })
          }
        />

        <FeedList
          key={`list-feed-${viewingListId}`}
          fetchPage={fetchListItemsPage}
          fetchNewer={
            detailSortAndDates.sortOrder === 'desc' ? fetchListNewerItems : null
          }
          pageSize={FEED_PAGE_SIZE}
          refreshKey={listFeedReloadKey}
          enableSwipeActions
          onDeleteItem={(item) => {
            deleteListItem(item.id);
            setListFeedReloadKey((k) => k + 1);
          }}
          onEditItem={(item) => setEditingLinkItem(item)}
          emptyTitle={
            detailActiveFilterCount > 0
              ? 'Sin resultados con estos filtros'
              : 'Esta lista está vacía'
          }
          emptyText={
            detailActiveFilterCount > 0
              ? 'Prueba ampliando el rango de fechas o limpiando los filtros activos.'
              : 'Agrega enlaces desde la sección Nuevo link eligiendo esta lista.'
          }
        />

        <FeedFilterSheet
          visible={detailFilterOpen}
          lists={lists}
          filters={combinedDetailFilters}
          onApply={(nextFilters) => {
            setViewingListId(nextFilters.listId || 'all');
            setDetailSortAndDates({
              sortOrder: nextFilters.sortOrder,
              dateFrom: nextFilters.dateFrom,
              dateTo: nextFilters.dateTo,
            });
          }}
          onClose={() => setDetailFilterOpen(false)}
        />

        <EditLinkSheet
          visible={Boolean(editingLinkItem)}
          item={editingLinkItem}
          lists={lists}
          onSaved={() => setListFeedReloadKey((k) => k + 1)}
          onClose={() => setEditingLinkItem(null)}
        />
      </View>
    );
  }

  // ==========================================================================
  // VISTA CATÁLOGO DE LISTAS
  // ==========================================================================
  return (
    <View style={styles.screenWrap}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Barra de iconos superior: { } JSON y botón + para desplegar formulario de nueva lista */}
        <View style={styles.topActionsBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ver JSON de listas"
            onPress={() => setShowJson((prev) => !prev)}
            style={({ pressed }) => [
              styles.jsonIconBtn,
              showJson && styles.jsonIconBtnActive,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.bracesGlyph}>{'{ }'}</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Agregar nueva lista"
            onPress={handleOpenCreateModal}
            style={({ pressed }) => [
              styles.addListIconBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <PlusIcon color="#FFFFFF" />
          </Pressable>
        </View>

        {/* Catálogo de listas */}
        {lists.map((list) => {
          const cardContent = (
            <View style={styles.listCard}>
              <View style={styles.listMainRow}>
                <View style={styles.listInfoCol}>
                  <View style={styles.titleRow}>
                    <Text style={styles.listTitle}>{list.title}</Text>
                    {list.is_default && (
                      <View style={styles.defaultBadge}>
                        <Text style={styles.defaultBadgeText}>Por defecto</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.countText}>
                    {list.item_count}{' '}
                    {list.item_count === 1 ? 'link guardado' : 'links guardados'}
                  </Text>
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Ver links de ${list.title}`}
                  onPress={() => {
                    setDetailSortAndDates({
                      sortOrder: 'desc',
                      dateFrom: null,
                      dateTo: null,
                    });
                    setViewingListId(list.id);
                  }}
                  style={({ pressed }) => [
                    styles.viewIconBtn,
                    pressed && styles.btnPressed,
                  ]}
                >
                  <EyeIcon />
                </Pressable>
              </View>
            </View>
          );

          if (list.is_default) {
            return <React.Fragment key={list.id}>{cardContent}</React.Fragment>;
          }

          return (
            <SwipeableActionRow
              key={list.id}
              enabled
              canDelete
              canEdit
              bottomOffset={10}
              borderRadius={16}
              onDelete={() => handleDeleteList(list)}
              onEdit={() => handleOpenEditModal(list)}
            >
              {cardContent}
            </SwipeableActionRow>
          );
        })}

        {showJson && (
          <View style={styles.jsonBox}>
            <Text style={styles.jsonTitle}>
              {lastDbEvent
                ? 'Última operación + Tabla lists'
                : 'Tabla lists (estado local)'}
            </Text>
            <Text style={styles.jsonCode}>
              {JSON.stringify(
                lastDbEvent ? { last_operation: lastDbEvent, lists } : lists,
                null,
                2
              )}
            </Text>
          </View>
        )}
      </ScrollView>

      {/* Modal que se desliza desde abajo para Nueva lista / Editar lista */}
      <ListFormSheet
        visible={listFormVisible}
        editingList={editingListTarget}
        onSubmit={handleSubmitListForm}
        onClose={() => setListFormVisible(false)}
      />
    </View>
  );
}

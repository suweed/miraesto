import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import FeedVideoCard from '../FeedVideoCard/FeedVideoCard';
import SwipeableActionRow from '../SwipeableActionRow/SwipeableActionRow';
import styles from './FeedList.styles';

const DEFAULT_PAGE_SIZE = 10;

function appendUniqueById(current, incoming) {
  const seen = new Set(current.map((it) => it.id));
  const fresh = incoming.filter((it) => !seen.has(it.id));
  return [...current, ...fresh];
}

function prependUniqueById(incomingNewest, current) {
  const seen = new Set(current.map((it) => it.id));
  const fresh = incomingNewest.filter((it) => !seen.has(it.id));
  return [...fresh, ...current];
}

/**
 * Listado vertical paginado del feed:
 * - Orden cronológico inverso: más recientes hasta arriba, más antiguos hasta el final.
 * - Carga inicial: primera página de 10 elementos.
 * - Scroll hacia abajo: pide la siguiente página a partir del último elemento cargado;
 *   cuando ya no hay más (`hasMore = false`), se detiene y muestra el aviso de fin.
 * - Pull-to-refresh arriba: busca elementos más recientes que el primero actual y los apila arriba.
 */
export default function FeedList({
  fetchPage,
  fetchNewer = null,
  pageSize = DEFAULT_PAGE_SIZE,
  refreshKey = 0,
  focusItemId = null,
  onClearFocusItem = null,
  enableSwipeActions = false,
  onDeleteItem = null,
  onEditItem = null,
  canDeleteItem = null,
  canEditItem = null,
  emptyTitle = 'Aún no hay nada por aquí',
  emptyText = 'Los links que guardes en tus listas aparecerán en este feed.',
  endMessage = 'No hay más elementos para mostrar',
  ListHeaderComponent = null,
}) {
  const [items, setItems] = useState([]);
  const [hasMore, setHasMore] = useState(true);
  const [visibleIds, setVisibleIds] = useState(() => new Set());
  const [highlightedId, setHighlightedId] = useState(null);

  const [initialLoading, setInitialLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [loadMoreError, setLoadMoreError] = useState(null);

  const requestIdRef = useRef(0);
  const isFetchingRef = useRef(false);
  const itemsRef = useRef([]);
  const flatListRef = useRef(null);
  const focusAttemptsRef = useRef(0);

  const viewabilityConfigRef = useRef({
    itemVisiblePercentThreshold: 20,
    minimumViewTime: 100,
  });
  const onViewableItemsChangedRef = useRef(({ viewableItems }) => {
    const next = new Set();
    viewableItems.forEach((v) => {
      if (v?.item?.id) next.add(v.item.id);
    });
    setVisibleIds(next);
  });

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const loadFirstPage = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    isFetchingRef.current = true;
    setError(null);
    setLoadMoreError(null);
    setInitialLoading(true);

    try {
      const res = await fetchPage({ afterId: null, pageSize });
      if (requestId !== requestIdRef.current) return;
      const firstItems = res.items || [];
      itemsRef.current = firstItems;
      setItems(firstItems);
      setHasMore(Boolean(res.hasMore));
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      setError(err?.message || 'No se pudo cargar el feed.');
    } finally {
      if (requestId === requestIdRef.current) {
        isFetchingRef.current = false;
        setInitialLoading(false);
      }
    }
  }, [fetchPage, pageSize]);

  const loadNextPage = useCallback(async () => {
    const currentItems = itemsRef.current;
    if (
      isFetchingRef.current ||
      !hasMore ||
      initialLoading ||
      refreshing ||
      currentItems.length === 0
    ) {
      return;
    }

    const lastItem = currentItems[currentItems.length - 1];
    const requestId = ++requestIdRef.current;
    isFetchingRef.current = true;
    setLoadingMore(true);
    setLoadMoreError(null);

    try {
      const res = await fetchPage({ afterId: lastItem.id, pageSize });
      if (requestId !== requestIdRef.current) return;

      const incoming = res.items || [];
      if (incoming.length === 0) {
        setHasMore(false);
      } else {
        setItems((prev) => {
          const next = appendUniqueById(prev, incoming);
          itemsRef.current = next;
          return next;
        });
        setHasMore(Boolean(res.hasMore));
      }
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      setLoadMoreError(err?.message || 'No se pudieron cargar más elementos.');
    } finally {
      if (requestId === requestIdRef.current) {
        isFetchingRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [fetchPage, pageSize, hasMore, initialLoading, refreshing]);

  // Al abrir desde una notificación, desplazarse al video exacto y resaltarlo brevemente
  useEffect(() => {
    if (!focusItemId || initialLoading) return undefined;
    const idx = items.findIndex((it) => it.id === focusItemId);
    if (idx !== -1) {
      const scrollTimer = setTimeout(() => {
        flatListRef.current?.scrollToIndex({
          index: idx,
          animated: true,
          viewPosition: 0.06,
        });
      }, 140);
      setHighlightedId(focusItemId);
      focusAttemptsRef.current = 0;
      if (onClearFocusItem) onClearFocusItem();
      const clearHighlightTimer = setTimeout(() => {
        setHighlightedId((curr) => (curr === focusItemId ? null : curr));
      }, 2800);
      return () => {
        clearTimeout(scrollTimer);
        clearTimeout(clearHighlightTimer);
      };
    }

    if (hasMore && !isFetchingRef.current && focusAttemptsRef.current < 5) {
      focusAttemptsRef.current += 1;
      loadNextPage();
    } else if (!hasMore || focusAttemptsRef.current >= 5) {
      focusAttemptsRef.current = 0;
      if (onClearFocusItem) onClearFocusItem();
    }
    return undefined;
  }, [focusItemId, initialLoading, items, hasMore, loadNextPage, onClearFocusItem]);

  const handleRefresh = useCallback(async () => {
    if (isFetchingRef.current || initialLoading) return;

    const currentItems = itemsRef.current;
    // Si la lista estaba vacía, cargamos la primera página normal
    if (!fetchNewer || currentItems.length === 0) {
      await loadFirstPage();
      return;
    }

    const topItem = currentItems[0];
    const requestId = ++requestIdRef.current;
    isFetchingRef.current = true;
    setRefreshing(true);

    try {
      const res = await fetchNewer({ sinceId: topItem.id });
      if (requestId !== requestIdRef.current) return;

      const newerItems = res.items || [];
      if (newerItems.length > 0) {
        setItems((prev) => {
          const next = prependUniqueById(newerItems, prev);
          itemsRef.current = next;
          return next;
        });
      }
    } catch {
      // Si falla la comprobación de nuevos ítems, conservamos la pila actual intacta
    } finally {
      if (requestId === requestIdRef.current) {
        isFetchingRef.current = false;
        setRefreshing(false);
      }
    }
  }, [fetchNewer, initialLoading, loadFirstPage]);

  useEffect(() => {
    loadFirstPage();
  }, [loadFirstPage, refreshKey]);

  const renderFooter = () => {
    if (loadingMore) {
      return (
        <View style={styles.footerLoader}>
          <ActivityIndicator size="small" color="#6B7280" />
        </View>
      );
    }
    if (loadMoreError) {
      return (
        <Pressable style={styles.footerErrorBox} onPress={loadNextPage}>
          <Text style={styles.footerErrorText}>{loadMoreError}</Text>
          <Text style={styles.footerRetryText}>Reintentar</Text>
        </Pressable>
      );
    }
    if (!hasMore && items.length > 0) {
      return (
        <View style={styles.footerEndBox}>
          <Text style={styles.footerEndText}>{endMessage}</Text>
        </View>
      );
    }
    return null;
  };

  const renderEmpty = () => {
    if (initialLoading) {
      return (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color="#111827" />
        </View>
      );
    }
    if (error) {
      return (
        <View style={styles.centerState}>
          <Text style={styles.stateTitle}>Algo salió mal</Text>
          <Text style={styles.stateText}>{error}</Text>
          <Pressable style={styles.retryBtn} onPress={loadFirstPage}>
            <Text style={styles.retryBtnText}>Reintentar</Text>
          </Pressable>
        </View>
      );
    }
    return (
      <View style={styles.centerState}>
        <Text style={styles.stateTitle}>{emptyTitle}</Text>
        <Text style={styles.stateText}>{emptyText}</Text>
      </View>
    );
  };

  return (
    <FlatList
      data={items}
      keyExtractor={(item) => item.id}
      removeClippedSubviews={false}
      windowSize={31}
      ref={flatListRef}
      initialNumToRender={10}
      maxToRenderPerBatch={10}
      viewabilityConfig={viewabilityConfigRef.current}
      onViewableItemsChanged={onViewableItemsChangedRef.current}
      onScrollToIndexFailed={(info) => {
        flatListRef.current?.scrollToOffset({
          offset: Math.max(0, info.averageItemLength * info.index),
          animated: true,
        });
        setTimeout(() => {
          flatListRef.current?.scrollToIndex({
            index: info.index,
            animated: true,
            viewPosition: 0.06,
          });
        }, 220);
      }}
      renderItem={({ item }) => {
        const isCardVisible =
          visibleIds.size === 0 ? true : visibleIds.has(item.id);
        const isHighlighted = highlightedId === item.id;
        const card = (
          <FeedVideoCard
            url={item.url}
            title={item.title}
            description={item.description}
            listTitle={item.list_title}
            isDefaultList={item.is_default_list}
            addedByUsername={item.added_by_username}
            createdAt={item.created_at}
            isVisible={isCardVisible}
            itemId={item.id}
            reactionsCount={item.reactions_count}
            myReaction={item.my_reaction}
            reactionsSummary={item.reactions_summary}
            highlighted={isHighlighted}
          />
        );

        const allowDelete =
          Boolean(onDeleteItem) &&
          (typeof canDeleteItem === 'function' ? canDeleteItem(item) : true);
        const allowEdit =
          Boolean(onEditItem) &&
          (typeof canEditItem === 'function' ? canEditItem(item) : true);

        if (!enableSwipeActions || (!allowDelete && !allowEdit)) {
          return card;
        }

        return (
          <SwipeableActionRow
            enabled
            canDelete={allowDelete}
            canEdit={allowEdit}
            bottomOffset={18}
            borderRadius={18}
            onDelete={() => onDeleteItem && onDeleteItem(item)}
            onEdit={() => onEditItem && onEditItem(item)}
          >
            {card}
          </SwipeableActionRow>
        );
      }}
      ListHeaderComponent={ListHeaderComponent}
      ListFooterComponent={renderFooter}
      ListEmptyComponent={renderEmpty}
      contentContainerStyle={[
        styles.listContent,
        items.length === 0 && styles.listContentEmpty,
      ]}
      onEndReached={loadNextPage}
      onEndReachedThreshold={0.3}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={handleRefresh}
          tintColor="#111827"
          colors={['#111827']}
        />
      }
      showsVerticalScrollIndicator={false}
      removeClippedSubviews={false}
    />
  );
}

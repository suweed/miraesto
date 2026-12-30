import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Image,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { CloseIcon } from '../ActionIcons/ActionIcons';
import FeedVideoCard from '../FeedVideoCard/FeedVideoCard';
import { useTheme } from '../../context/ThemeContext';
import styles from './SharedBubbleOverlay.styles';

const BUBBLE_SIZE = 62;
const BUBBLE_GAP_Y = 86;
const BUBBLE_GAP_X = 76;

function getInitialBubblePosition(stackIndex) {
  const dims = Dimensions.get('window');
  const usableHeight = Math.max(200, dims.height - 260);
  const maxRows = Math.max(2, Math.floor(usableHeight / BUBBLE_GAP_Y));
  const col = Math.floor(stackIndex / maxRows);
  const row = stackIndex % maxRows;

  const baseX = dims.width - BUBBLE_SIZE - 14 - col * BUBBLE_GAP_X;
  const baseY = dims.height - 190 - row * BUBBLE_GAP_Y;

  return {
    x: Math.max(12, Math.min(baseX, dims.width - BUBBLE_SIZE - 10)),
    y: Math.max(96, Math.min(baseY, dims.height - BUBBLE_SIZE - 60)),
  };
}

const PLATFORM_BADGES = {
  youtube: { label: 'YT', bg: '#FF0000' },
  facebook: { label: 'f', bg: '#1877F2' },
  instagram: { label: 'IG', bg: '#E1306C' },
  tiktok: { label: 'TT', bg: '#111827' },
  x: { label: '𝕏', bg: '#0F172A' },
  twitter: { label: '𝕏', bg: '#0F172A' },
  reddit: { label: 'r/', bg: '#FF4500' },
  vimeo: { label: 'V', bg: '#1AB7EA' },
  dailymotion: { label: 'dm', bg: '#0066DC' },
};

function getPlatformBadge(platform) {
  const key = String(platform || '').toLowerCase();
  return PLATFORM_BADGES[key] || { label: '↗', bg: '#2563EB' };
}

function ListBubbleItem({ group, stackIndex, hidden, onOpen }) {
  const [thumbFailed, setThumbFailed] = useState(false);
  const latest = group.items[0];
  const latestPayload = latest?.payload || {};
  const badge = getPlatformBadge(latestPayload.platform);
  const showThumb = Boolean(latestPayload.thumbnail_url && !thumbFailed);

  const initialPos = getInitialBubblePosition(stackIndex);
  const posRef = useRef(initialPos);
  const pan = useRef(new Animated.ValueXY(initialPos)).current;
  const userDraggedRef = useRef(false);
  const dragStartRef = useRef({ x: initialPos.x, y: initialPos.y });
  const movedRef = useRef(false);

  useEffect(() => {
    if (userDraggedRef.current) return;
    const nextPos = getInitialBubblePosition(stackIndex);
    posRef.current = nextPos;
    pan.setValue(nextPos);
  }, [stackIndex, pan]);

  useEffect(() => {
    setThumbFailed(false);
  }, [latest?.id, latestPayload.thumbnail_url]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_evt, gesture) =>
          Math.abs(gesture.dx) > 4 || Math.abs(gesture.dy) > 4,
        onPanResponderGrant: () => {
          movedRef.current = false;
          dragStartRef.current = {
            x: posRef.current.x,
            y: posRef.current.y,
          };
        },
        onPanResponderMove: (_evt, gesture) => {
          if (Math.abs(gesture.dx) > 5 || Math.abs(gesture.dy) > 5) {
            movedRef.current = true;
            userDraggedRef.current = true;
          }
          const dims = Dimensions.get('window');
          const nextX = Math.min(
            Math.max(8, dragStartRef.current.x + gesture.dx),
            dims.width - BUBBLE_SIZE - 8
          );
          const nextY = Math.min(
            Math.max(54, dragStartRef.current.y + gesture.dy),
            dims.height - BUBBLE_SIZE - 48
          );
          posRef.current = { x: nextX, y: nextY };
          pan.setValue({ x: nextX, y: nextY });
        },
        onPanResponderRelease: () => {
          if (!movedRef.current) {
            onOpen(group);
          }
        },
      }),
    [pan, onOpen, group]
  );

  if (hidden) return null;

  const count = group.items.length;

  return (
    <Animated.View
      style={[styles.bubbleContainer, pan.getLayout()]}
      {...panResponder.panHandlers}
    >
      <View style={styles.bubbleTouch}>
        <View
          style={[
            styles.bubbleCircle,
            !showThumb && { backgroundColor: badge.bg },
          ]}
        >
          {showThumb ? (
            <Image
              source={{ uri: latestPayload.thumbnail_url }}
              style={styles.bubbleImage}
              resizeMode="cover"
              onError={() => setThumbFailed(true)}
            />
          ) : (
            <Text style={styles.platformGlyph}>{badge.label}</Text>
          )}
        </View>

        <View style={styles.redBadge}>
          <Text style={styles.redBadgeText}>
            {count > 9 ? '9+' : String(count)}
          </Text>
        </View>
      </View>
    </Animated.View>
  );
}

function ActiveCornerBubble({ notification, onPress }) {
  const [thumbFailed, setThumbFailed] = useState(false);
  const payload = notification?.payload || {};
  const badge = getPlatformBadge(payload.platform);
  const showThumb = Boolean(payload.thumbnail_url && !thumbFailed);

  useEffect(() => {
    setThumbFailed(false);
  }, [notification?.id, payload.thumbnail_url]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Cerrar burbuja"
      onPress={onPress}
      style={styles.modalTopBubble}
    >
      <View style={styles.bubbleTouch}>
        <View
          style={[
            styles.bubbleCircle,
            !showThumb && { backgroundColor: badge.bg },
          ]}
        >
          {showThumb ? (
            <Image
              source={{ uri: payload.thumbnail_url }}
              style={styles.bubbleImage}
              resizeMode="cover"
              onError={() => setThumbFailed(true)}
            />
          ) : (
            <Text style={styles.platformGlyph}>{badge.label}</Text>
          )}
        </View>
      </View>
    </Pressable>
  );
}

/**
 * Burbujas flotantes in-app (una por cada lista compartida con videos nuevos).
 * Al abrir una burbuja y navegar entre los links nuevos, cada video visualizado
 * se marca automáticamente como leído.
 */
export default function SharedBubbleOverlay({
  notifications = [],
  forceOpenId = null,
  onClearForceOpen,
  onOpenInApp,
  onMarkRead,
}) {
  const { colors } = useTheme();
  const [openListId, setOpenListId] = useState(null);
  const [sessionItems, setSessionItems] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const markedIdsRef = useRef(new Set());

  const listGroups = useMemo(() => {
    const map = new Map();
    notifications.forEach((n) => {
      const listId = n?.payload?.list_id || `list-unknown-${n.id}`;
      if (!map.has(listId)) {
        map.set(listId, {
          listId,
          listTitle: n?.payload?.list_title || 'Lista compartida',
          items: [],
        });
      }
      map.get(listId).items.push(n);
    });
    return Array.from(map.values());
  }, [notifications]);

  const markItemSeen = (notif) => {
    if (!notif || !notif.id || markedIdsRef.current.has(notif.id)) return;
    markedIdsRef.current.add(notif.id);
    if (onMarkRead) onMarkRead(notif.id);
  };

  const openGroup = (group, initialIndex = 0) => {
    if (!group || group.items.length === 0) return;
    const snapshot = [...group.items];
    setOpenListId(group.listId);
    setSessionItems(snapshot);
    setActiveIndex(initialIndex);
    markItemSeen(snapshot[initialIndex]);
  };

  useEffect(() => {
    if (!forceOpenId) return;
    for (const group of listGroups) {
      const idx = group.items.findIndex((n) => n.id === forceOpenId);
      if (idx !== -1) {
        openGroup(group, idx);
        break;
      }
    }
    if (onClearForceOpen) onClearForceOpen();
  }, [forceOpenId, listGroups, onClearForceOpen]);

  const activeNotif = sessionItems[activeIndex] || null;
  const activePayload = activeNotif?.payload || {};
  const totalSession = sessionItems.length;

  const handleClosePopup = () => {
    setOpenListId(null);
    setSessionItems([]);
    setActiveIndex(0);
  };

  const handleGoIndex = (nextIdx) => {
    if (nextIdx < 0 || nextIdx >= sessionItems.length) return;
    setActiveIndex(nextIdx);
    markItemSeen(sessionItems[nextIdx]);
  };

  const handleOpenInAppPress = () => {
    if (!activeNotif) return;
    markItemSeen(activeNotif);
    const target = activeNotif;
    handleClosePopup();
    if (onOpenInApp) onOpenInApp(target);
  };

  if (listGroups.length === 0 && !openListId) return null;

  return (
    <>
      {listGroups.map((group, idx) => (
        <ListBubbleItem
          key={group.listId}
          group={group}
          stackIndex={idx}
          hidden={openListId === group.listId}
          onOpen={(g) => openGroup(g, 0)}
        />
      ))}

      <Modal
        visible={Boolean(openListId && activeNotif)}
        transparent
        animationType="fade"
        onRequestClose={handleClosePopup}
      >
        <View style={styles.modalRoot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cerrar popup"
            style={styles.outsideDismiss}
            onPress={handleClosePopup}
          />

          <View
            style={[
              styles.popupCard,
              { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
            ]}
          >
            <ActiveCornerBubble
              notification={activeNotif}
              onPress={handleClosePopup}
            />
            <View style={styles.popupHeader}>
              <View style={styles.popupHeaderInfo}>
                <Text style={[styles.popupTitle, { color: colors.text }]} numberOfLines={1}>
                  {activePayload.list_title || 'Lista compartida'}
                </Text>
                <Text style={[styles.popupSub, { color: colors.textMuted }]} numberOfLines={1}>
                  @{activePayload.actor_username || 'amigo'} agregó un nuevo video
                </Text>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cerrar"
                onPress={handleClosePopup}
                style={({ pressed }) => [
                  styles.closeCircleBtn,
                  pressed && styles.btnPressed,
                ]}
              >
                <CloseIcon color="#374151" />
              </Pressable>
            </View>

            {totalSession > 1 && (
              <View style={styles.pagerRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Video anterior"
                  disabled={activeIndex === 0}
                  onPress={() => handleGoIndex(activeIndex - 1)}
                  style={[
                    styles.pagerBtn,
                    activeIndex === 0 && styles.pagerBtnDisabled,
                  ]}
                >
                  <Text style={styles.pagerBtnText}>‹</Text>
                </Pressable>
                <Text style={styles.pagerCount}>
                  {activeIndex + 1} / {totalSession}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Siguiente video"
                  disabled={activeIndex >= totalSession - 1}
                  onPress={() => handleGoIndex(activeIndex + 1)}
                  style={[
                    styles.pagerBtn,
                    activeIndex >= totalSession - 1 && styles.pagerBtnDisabled,
                  ]}
                >
                  <Text style={styles.pagerBtnText}>›</Text>
                </Pressable>
              </View>
            )}

            <ScrollView
              style={styles.cardScrollWrap}
              showsVerticalScrollIndicator={false}
            >
              {activePayload.url ? (
                <FeedVideoCard
                  key={`bubble-card-${activeNotif.id}`}
                  url={activePayload.url}
                  title={activePayload.title || null}
                  description={activePayload.description || null}
                  listTitle={activePayload.list_title || 'Lista compartida'}
                  isDefaultList={false}
                  itemId={activePayload.item_id || null}
                  onOpenInApp={handleOpenInAppPress}
                />
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

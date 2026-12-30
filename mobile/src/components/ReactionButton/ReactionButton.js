import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { CloseIcon } from '../ActionIcons/ActionIcons';
import { useTheme } from '../../context/ThemeContext';
import {
  fetchItemReactions,
  toggleItemReaction,
} from '../../services/feedService';
import styles from './ReactionButton.styles';

const REACTION_ASSETS = {
  sparkle_eye: require('../../../assets/reactions/sparkle_eye.png'),
  sparkle_eye_gray: require('../../../assets/reactions/sparkle_eye_gray.png'),
  star: require('../../../assets/reactions/star.png'),
  heart: require('../../../assets/reactions/heart.png'),
  fire: require('../../../assets/reactions/fire.png'),
};

const REACTION_OPTIONS = [
  { type: 'sparkle_eye', label: 'Ojo con brillo' },
  { type: 'star', label: 'Estrella' },
  { type: 'heart', label: 'Corazón' },
  { type: 'fire', label: 'Fuego' },
];

export default function ReactionButton({
  itemId,
  initialCount = 0,
  initialMyReaction = null,
  initialSummary = null,
}) {
  const { colors } = useTheme();
  const [count, setCount] = useState(Number(initialCount || 0));
  const [myReaction, setMyReaction] = useState(initialMyReaction || null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerPos, setPickerPos] = useState(null);
  const [summaryCounts, setSummaryCounts] = useState(() =>
    initialSummary && typeof initialSummary === 'object' ? initialSummary : {}
  );
  const [listOpen, setListOpen] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [reactionsList, setReactionsList] = useState([]);

  const btnWrapRef = useRef(null);
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const openPickerAnchored = () => {
    const win = Dimensions.get('window');
    const barW = 248;
    const barH = count > 0 ? 120 : 82;
    fetchItemReactions(itemId)
      .then((res) => {
        if (res?.reactions_summary) {
          setSummaryCounts(res.reactions_summary);
        }
        if (typeof res?.reactions_count === 'number') {
          setCount(res.reactions_count);
        }
      })
      .catch(() => {});
    if (btnWrapRef.current?.measureInWindow) {
      btnWrapRef.current.measureInWindow((x, y, width, height) => {
        const desiredLeft = x + width / 2 - barW / 2;
        const left = Math.max(12, Math.min(desiredLeft, win.width - barW - 12));
        const aboveTop = y - barH - 8;
        const top = aboveTop >= 56 ? aboveTop : y + height + 8;
        setPickerPos({ top, left });
        setPickerOpen(true);
      });
    } else {
      setPickerPos(null);
      setPickerOpen(true);
    }
  };

  useEffect(() => {
    setCount(Number(initialCount || 0));
    setMyReaction(initialMyReaction || null);
    setSummaryCounts(
      initialSummary && typeof initialSummary === 'object' ? initialSummary : {}
    );
  }, [itemId, initialCount, initialMyReaction, initialSummary]);

  if (!itemId) return null;

  const bounce = () => {
    Animated.sequence([
      Animated.spring(scaleAnim, {
        toValue: 1.25,
        useNativeDriver: true,
        speed: 40,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        useNativeDriver: true,
        speed: 28,
      }),
    ]).start();
  };

  const applyReaction = async (chosenType) => {
    setPickerOpen(false);
    const prevReaction = myReaction;
    const prevCount = count;
    const prevSummary = summaryCounts;

    // Actualización optimista instantánea
    let nextReaction = chosenType;
    let nextCount = prevCount;
    const nextSummary = { ...(prevSummary || {}) };
    if (prevReaction === chosenType) {
      nextReaction = null;
      nextCount = Math.max(0, prevCount - 1);
      if (nextSummary[prevReaction]) {
        nextSummary[prevReaction] = Math.max(0, Number(nextSummary[prevReaction]) - 1);
        if (nextSummary[prevReaction] === 0) delete nextSummary[prevReaction];
      }
    } else if (!prevReaction) {
      nextCount = prevCount + 1;
      nextSummary[chosenType] = Number(nextSummary[chosenType] || 0) + 1;
    } else {
      if (nextSummary[prevReaction]) {
        nextSummary[prevReaction] = Math.max(0, Number(nextSummary[prevReaction]) - 1);
        if (nextSummary[prevReaction] === 0) delete nextSummary[prevReaction];
      }
      nextSummary[chosenType] = Number(nextSummary[chosenType] || 0) + 1;
    }

    setMyReaction(nextReaction);
    setCount(nextCount);
    setSummaryCounts(nextSummary);
    bounce();

    try {
      const res = await toggleItemReaction(itemId, chosenType);
      if (res) {
        setMyReaction(res.my_reaction || null);
        setCount(Number(res.reactions_count || 0));
        if (res.reactions_summary) {
          setSummaryCounts(res.reactions_summary);
        }
      }
    } catch {
      setMyReaction(prevReaction);
      setCount(prevCount);
      setSummaryCounts(prevSummary);
    }
  };

  const handleQuickTap = () => {
    // Si ya tiene una reacción activa la quita; si no, activa la default (sparkle_eye)
    applyReaction(myReaction || 'sparkle_eye');
  };

  const handleOpenList = async () => {
    setListOpen(true);
    setLoadingList(true);
    try {
      const res = await fetchItemReactions(itemId);
      setReactionsList(res?.reactions || []);
      if (typeof res?.reactions_count === 'number') {
        setCount(res.reactions_count);
      }
    } catch {
      setReactionsList([]);
    } finally {
      setLoadingList(false);
    }
  };

  // Emojis usados ordenados de mayor a menor frecuencia (máximo 4 tipos)
  let activeTypes = Object.entries(summaryCounts || {})
    .filter(([type, n]) => Number(n) > 0 && REACTION_ASSETS[type])
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .map(([type]) => type);

  if (activeTypes.length === 0 && myReaction && REACTION_ASSETS[myReaction]) {
    activeTypes = [myReaction];
  }

  const isGrouped = activeTypes.length > 1;
  const singleImg =
    activeTypes.length === 1
      ? REACTION_ASSETS[activeTypes[0]]
      : REACTION_ASSETS.sparkle_eye_gray;

  return (
    <View ref={btnWrapRef} collapsable={false} style={styles.wrapper}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Reaccionar al video"
        onPress={handleQuickTap}
        onLongPress={openPickerAnchored}
        delayLongPress={260}
        style={({ pressed }) => [
          styles.iconBtn,
          isGrouped && styles.iconBtnGrouped,
          { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
          myReaction && [
            styles.iconBtnActive,
            { backgroundColor: colors.accentSoft, borderColor: colors.accent },
          ],
          pressed && styles.iconBtnPressed,
        ]}
      >
        {isGrouped ? (
          <Animated.View
            style={[styles.groupedRow, { transform: [{ scale: scaleAnim }] }]}
          >
            {activeTypes.slice(0, 4).map((type, idx) => (
              <View
                key={type}
                style={[
                  styles.groupedIconWrap,
                  {
                    backgroundColor: myReaction
                      ? colors.accentSoft
                      : colors.surfaceMuted,
                    borderColor: colors.surface,
                    zIndex: 10 - idx,
                  },
                  idx > 0 && styles.groupedIconOverlap,
                ]}
              >
                <Image
                  source={REACTION_ASSETS[type]}
                  style={styles.groupedReactionImg}
                  resizeMode="contain"
                />
              </View>
            ))}
          </Animated.View>
        ) : (
          <Animated.Image
            source={singleImg}
            style={[styles.reactionImg, { transform: [{ scale: scaleAnim }] }]}
            resizeMode="contain"
          />
        )}
      </Pressable>

      {count > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Ver ${count} reacciones`}
          hitSlop={10}
          onPress={handleOpenList}
          style={[
            styles.countBadge,
            {
              backgroundColor: colors.accentSoft,
              borderColor: colors.surface,
            },
          ]}
        >
          <Text style={[styles.countText, { color: colors.accent }]}>
            {count > 99 ? '99+' : String(count)}
          </Text>
        </Pressable>
      )}

      {/* Selector flotante de 4 reacciones al mantener presionado */}
      <Modal
        visible={pickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerOpen(false)}
      >
        <Pressable
          style={styles.pickerBackdrop}
          onPress={() => setPickerOpen(false)}
        >
          <View
            style={[
              styles.pickerCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
              pickerPos && {
                position: 'absolute',
                top: pickerPos.top,
                left: pickerPos.left,
              },
            ]}
          >
            <View style={styles.pickerRow}>
              {REACTION_OPTIONS.map((opt) => {
                const selected = myReaction === opt.type;
                const optCount = Number(summaryCounts[opt.type] || 0);
                return (
                  <View key={opt.type} style={styles.pickerOptionWrap}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={opt.label}
                      onPress={() => applyReaction(opt.type)}
                      style={({ pressed }) => [
                        styles.pickerOptionBtn,
                        selected && [
                          styles.pickerOptionSelected,
                          {
                            backgroundColor: colors.accentSoft,
                            borderColor: colors.accent,
                          },
                        ],
                        pressed && styles.iconBtnPressed,
                      ]}
                    >
                      <Image
                        source={REACTION_ASSETS[opt.type]}
                        style={styles.pickerOptionImg}
                        resizeMode="contain"
                      />
                    </Pressable>
                    <View
                      style={[
                        styles.pickerCountBadge,
                        { backgroundColor: colors.accentSoft },
                      ]}
                    >
                      <Text
                        style={[
                          styles.pickerCountText,
                          { color: colors.accent },
                        ]}
                      >
                        {optCount}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
            {count > 0 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Ver quiénes reaccionaron"
                onPress={() => {
                  setPickerOpen(false);
                  handleOpenList();
                }}
                style={({ pressed }) => [
                  styles.pickerViewWhoBtn,
                  {
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.border,
                  },
                  pressed && styles.iconBtnPressed,
                ]}
              >
                <Text
                  style={[styles.pickerViewWhoText, { color: colors.text }]}
                >
                  Ver quiénes ({count})
                </Text>
              </Pressable>
            )}
          </View>
        </Pressable>
      </Modal>

      {/* Modal con la lista de usuarios que reaccionaron */}
      <Modal
        visible={listOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setListOpen(false)}
      >
        <View style={styles.listModalRoot}>
          <Pressable
            style={styles.listModalDismiss}
            onPress={() => setListOpen(false)}
          />
          <View
            style={[
              styles.listSheet,
              { backgroundColor: colors.surface },
            ]}
          >
            <View style={styles.handleBar} />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>
                Reacciones ({count})
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cerrar reacciones"
                onPress={() => setListOpen(false)}
                style={[
                  styles.closeCircleBtn,
                  { backgroundColor: colors.surfaceMuted },
                ]}
              >
                <CloseIcon color={colors.text} />
              </Pressable>
            </View>

            {loadingList ? (
              <ActivityIndicator
                size="small"
                color="#2563EB"
                style={{ paddingVertical: 20 }}
              />
            ) : reactionsList.length === 0 ? (
              <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                Aún no hay reacciones.
              </Text>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false}>
                {reactionsList.map((r) => (
                  <View
                    key={`${r.user_id}-${r.reaction_type}`}
                    style={[
                      styles.reactionRow,
                      { borderBottomColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.reactionUser, { color: colors.text }]}>
                      @{r.username}
                    </Text>
                    <Image
                      source={
                        REACTION_ASSETS[r.reaction_type] ||
                        REACTION_ASSETS.sparkle_eye
                      }
                      style={styles.rowIconImg}
                      resizeMode="contain"
                    />
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import {
  CloseIcon,
  FilterIcon,
  ResetIcon,
  SaveDiskIcon,
} from '../ActionIcons/ActionIcons';
import { useTheme } from '../../context/ThemeContext';
import { useLoading } from '../../context/LoadingContext';
import styles from './FeedFilterSheet.styles';

const MONTHS_SHORT_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

const MONTHS_FULL_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const WEEKDAYS_ES = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];

export const DEFAULT_FEED_FILTERS = {
  listId: null,
  sortOrder: 'desc',
  dateFrom: null,
  dateTo: null,
};

function pad2(n) {
  return n < 10 ? `0${n}` : `${n}`;
}

export function toLocalYmd(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = pad2(dateObj.getMonth() + 1);
  const d = pad2(dateObj.getDate());
  return `${y}-${m}-${d}`;
}

function getPresetRange(daysBack) {
  const end = new Date();
  const start = new Date(
    end.getFullYear(),
    end.getMonth(),
    end.getDate() - daysBack
  );
  return {
    from: toLocalYmd(start),
    to: toLocalYmd(end),
  };
}

export function formatYmdHumanEs(ymdStr, includeYear = true) {
  if (!ymdStr || typeof ymdStr !== 'string') return '';
  const m = ymdStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return ymdStr;
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  const monthLabel = MONTHS_SHORT_ES[monthIdx] || m[2];
  return includeYear ? `${day} ${monthLabel} ${year}` : `${day} ${monthLabel}`;
}

export function formatIsoDateShortEs(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  const nowYear = new Date().getFullYear();
  const day = d.getDate();
  const month = MONTHS_SHORT_ES[d.getMonth()] || '';
  const yr = d.getFullYear();
  return yr === nowYear ? `${day} ${month}` : `${day} ${month} ${yr}`;
}

export function countActiveFeedFilters(filters, { includeList = true } = {}) {
  if (!filters) return 0;
  let count = 0;
  if (includeList && filters.listId && filters.listId !== 'all') count += 1;
  if (filters.sortOrder === 'asc') count += 1;
  if (filters.dateFrom || filters.dateTo) count += 1;
  return count;
}

export function FilterTriggerButton({ activeCount = 0, onPress }) {
  const { colors } = useTheme();
  const isActive = activeCount > 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Abrir filtros del feed"
      onPress={onPress}
      style={({ pressed }) => [
        styles.filterTriggerBtn,
        { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
        isActive && {
          backgroundColor: colors.accent,
          borderColor: colors.accent,
        },
        pressed && styles.btnPressed,
      ]}
    >
      <FilterIcon
        color={isActive ? colors.accentText || '#FFFFFF' : colors.icon}
      />
      {isActive && (
        <View style={styles.activeBadgeDot}>
          <Text style={styles.activeBadgeText}>{activeCount}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function ActiveFilterBar({
  filters,
  lists = [],
  showListChip = true,
  onOpenFilters,
  onClearAll,
}) {
  const chips = [];

  if (showListChip && filters?.listId && filters.listId !== 'all') {
    const found = lists.find((l) => l.id === filters.listId);
    if (found) {
      chips.push({ key: 'list', label: found.title });
    }
  }

  if (filters?.sortOrder === 'asc') {
    chips.push({ key: 'sort', label: 'Más antiguos' });
  }

  if (filters?.dateFrom || filters?.dateTo) {
    let rangeLabel = '';
    if (filters.dateFrom && filters.dateTo) {
      rangeLabel =
        filters.dateFrom === filters.dateTo
          ? formatYmdHumanEs(filters.dateFrom, false)
          : `${formatYmdHumanEs(filters.dateFrom, false)} – ${formatYmdHumanEs(
              filters.dateTo,
              false
            )}`;
    } else if (filters.dateFrom) {
      rangeLabel = `Desde ${formatYmdHumanEs(filters.dateFrom, false)}`;
    } else {
      rangeLabel = `Hasta ${formatYmdHumanEs(filters.dateTo, false)}`;
    }
    chips.push({ key: 'dates', label: rangeLabel });
  }

  if (chips.length === 0) return null;

  return (
    <View style={styles.activeBarWrap}>
      <View style={styles.activeChipsRow}>
        {chips.map((chip) => (
          <Pressable
            key={chip.key}
            onPress={onOpenFilters}
            style={({ pressed }) => [
              styles.activeChip,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.activeChipText}>{chip.label}</Text>
          </Pressable>
        ))}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Limpiar filtros"
        onPress={onClearAll}
        style={({ pressed }) => [
          styles.clearBarIconBtn,
          pressed && styles.btnPressed,
        ]}
      >
        <CloseIcon color="#374151" />
      </Pressable>
    </View>
  );
}

function buildCalendarDays(year, monthIndex) {
  const firstDayJs = new Date(year, monthIndex, 1).getDay(); // 0=Dom .. 6=Sáb
  const mondayOffset = (firstDayJs + 6) % 7; // 0=Lun .. 6=Dom
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < mondayOffset; i += 1) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({
      day,
      ymd: `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`,
    });
  }
  return cells;
}

export default function FeedFilterSheet({
  visible,
  lists = [],
  filters = DEFAULT_FEED_FILTERS,
  showListSelector = true,
  onApply,
  onClose,
}) {
  const { colors, isDark } = useTheme();
  const { withLoader } = useLoading();
  const [draftListId, setDraftListId] = useState(null);
  const [draftSortOrder, setDraftSortOrder] = useState('desc');
  const [draftDateFrom, setDraftDateFrom] = useState(null);
  const [draftDateTo, setDraftDateTo] = useState(null);

  const [listDropdownOpen, setListDropdownOpen] = useState(false);
  // 'from' | 'to' | null
  const [editingDateBound, setEditingDateBound] = useState(null);
  const [calendarCursor, setCalendarCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  const syncDraftFromAppliedFilters = useCallback(() => {
    const normalizedList =
      filters?.listId && filters.listId !== 'all' ? filters.listId : null;
    setDraftListId(normalizedList);
    setDraftSortOrder(filters?.sortOrder === 'asc' ? 'asc' : 'desc');
    setDraftDateFrom(filters?.dateFrom || null);
    setDraftDateTo(filters?.dateTo || null);
    setListDropdownOpen(false);
    setEditingDateBound(null);

    const refYmd = filters?.dateFrom || filters?.dateTo;
    if (refYmd && /^\d{4}-\d{2}-\d{2}$/.test(refYmd)) {
      const [y, m] = refYmd.split('-').map(Number);
      setCalendarCursor({ year: y, month: m - 1 });
    } else {
      const now = new Date();
      setCalendarCursor({ year: now.getFullYear(), month: now.getMonth() });
    }
  }, [filters]);

  useEffect(() => {
    if (visible) {
      syncDraftFromAppliedFilters();
    }
  }, [visible, syncDraftFromAppliedFilters]);

  const handleDismissAndReset = () => {
    syncDraftFromAppliedFilters();
    onClose();
  };

  const totalAllLinks = useMemo(
    () => lists.reduce((acc, l) => acc + (l.item_count || 0), 0),
    [lists]
  );

  const selectedListObj = useMemo(
    () => (draftListId ? lists.find((l) => l.id === draftListId) || null : null),
    [lists, draftListId]
  );

  const calendarCells = useMemo(
    () => buildCalendarDays(calendarCursor.year, calendarCursor.month),
    [calendarCursor]
  );

  const todayRange = useMemo(() => getPresetRange(0), []);
  const last7Range = useMemo(() => getPresetRange(6), []);
  const last30Range = useMemo(() => getPresetRange(29), []);

  const isAllDatesPreset = !draftDateFrom && !draftDateTo;
  const isTodayPreset =
    draftDateFrom === todayRange.from && draftDateTo === todayRange.to;
  const isLast7Preset =
    draftDateFrom === last7Range.from && draftDateTo === last7Range.to;
  const isLast30Preset =
    draftDateFrom === last30Range.from && draftDateTo === last30Range.to;

  const hasAnyNonDefaultDraft = Boolean(
    (showListSelector && draftListId) ||
      draftSortOrder !== 'desc' ||
      draftDateFrom ||
      draftDateTo
  );

  const handleOpenBoundCalendar = (bound) => {
    if (editingDateBound === bound) {
      setEditingDateBound(null);
      return;
    }
    setEditingDateBound(bound);
    const targetYmd = bound === 'from' ? draftDateFrom : draftDateTo;
    if (targetYmd && /^\d{4}-\d{2}-\d{2}$/.test(targetYmd)) {
      const [y, m] = targetYmd.split('-').map(Number);
      setCalendarCursor({ year: y, month: m - 1 });
    }
  };

  const handlePickCalendarDay = (ymd) => {
    if (editingDateBound === 'from') {
      setDraftDateFrom(ymd);
      if (draftDateTo && ymd > draftDateTo) {
        setDraftDateTo(ymd);
      }
      setEditingDateBound('to');
    } else {
      setDraftDateTo(ymd);
      if (draftDateFrom && ymd < draftDateFrom) {
        setDraftDateFrom(ymd);
      }
      setEditingDateBound(null);
    }
  };

  const shiftCalendarMonth = (delta) => {
    setCalendarCursor((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  const handleResetDraft = () => {
    if (showListSelector) {
      setDraftListId(null);
    }
    setDraftSortOrder('desc');
    setDraftDateFrom(null);
    setDraftDateTo(null);
    setEditingDateBound(null);
    setListDropdownOpen(false);
  };

  const handleApply = async () => {
    const nextFilters = {
      listId: showListSelector ? draftListId || null : filters?.listId || null,
      sortOrder: draftSortOrder,
      dateFrom: draftDateFrom || null,
      dateTo: draftDateTo || null,
    };
    onClose();
    await withLoader('Aplicando filtros...', async () => {
      onApply(nextFilters);
      await new Promise((resolve) => setTimeout(resolve, 260));
    });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleDismissAndReset}
    >
      <View style={styles.modalRoot}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar filtros"
          style={styles.outsideDismissArea}
          onPress={handleDismissAndReset}
        />

        <View
          style={[
            styles.sheetContainer,
            { backgroundColor: colors.surface, borderTopColor: colors.border },
          ]}
        >
          <View
            style={[styles.handleBar, { backgroundColor: colors.border }]}
          />

          <View style={styles.sheetHeaderRow}>
            <Text style={[styles.sheetTitle, { color: colors.text }]} numberOfLines={1}>
              Filtrar links
            </Text>

            <View style={styles.headerActionsGroup}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Restablecer filtros"
                disabled={!hasAnyNonDefaultDraft}
                onPress={handleResetDraft}
                style={({ pressed }) => [
                  styles.resetIconBtn,
                  isDark && {
                    backgroundColor: '#2D1215',
                    borderColor: '#7F1D1D',
                  },
                  !hasAnyNonDefaultDraft && styles.btnDisabled,
                  pressed && hasAnyNonDefaultDraft && styles.btnPressed,
                ]}
              >
                <ResetIcon color={isDark ? '#EF4444' : '#DC2626'} />
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancelar"
                onPress={handleDismissAndReset}
                style={({ pressed }) => [
                  styles.cancelIconBtn,
                  {
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.border,
                  },
                  pressed && styles.btnPressed,
                ]}
              >
                <CloseIcon color={colors.text} />
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Aplicar filtros"
                onPress={handleApply}
                style={({ pressed }) => [
                  styles.applyIconBtn,
                  { backgroundColor: colors.accent },
                  pressed && styles.btnPressed,
                ]}
              >
                <SaveDiskIcon color={colors.accentText || '#FFFFFF'} />
              </Pressable>
            </View>
          </View>

          <ScrollView
            contentContainerStyle={styles.scrollBody}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* 1. SELECCIONAR LISTADO O REGRESAR A TODAS (solo en el Feed general de Inicio) */}
            {showListSelector && (
            <View style={styles.sectionBlock}>
              <View style={styles.sectionLabelRow}>
                <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
                  Lista
                </Text>
                {draftListId ? (
                  <Pressable
                    onPress={() => {
                      setDraftListId(null);
                      setListDropdownOpen(false);
                    }}
                    style={({ pressed }) => [
                      styles.backToAllLink,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <Text style={[styles.backToAllText, { color: colors.accent }]}>
                      Todas las listas
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Seleccionar lista para filtrar"
                onPress={() => setListDropdownOpen((prev) => !prev)}
                style={[
                  styles.selectTrigger,
                  {
                    backgroundColor: colors.surfaceMuted,
                    borderColor: listDropdownOpen ? colors.accent : colors.border,
                  },
                ]}
              >
                <View style={styles.selectLeftRow}>
                  <Text
                    style={[styles.selectValueText, { color: colors.text }]}
                    numberOfLines={1}
                  >
                    {selectedListObj
                      ? selectedListObj.title
                      : 'Todas las listas'}
                  </Text>
                  {selectedListObj?.is_default ? (
                    <View
                      style={[
                        styles.defaultBadge,
                        { backgroundColor: colors.accentSoft },
                      ]}
                    >
                      <Text
                        style={[
                          styles.defaultBadgeText,
                          { color: colors.accent },
                        ]}
                      >
                        Por defecto
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text style={[styles.chevronText, { color: colors.textMuted }]}>
                  {listDropdownOpen ? '▴' : '▾'}
                </Text>
              </Pressable>

              {listDropdownOpen && (
                <View
                  style={[
                    styles.inlineOptionsBox,
                    {
                      backgroundColor: colors.surfaceMuted,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Pressable
                    onPress={() => {
                      setDraftListId(null);
                      setListDropdownOpen(false);
                    }}
                    style={[
                      styles.optionRow,
                      { borderBottomColor: colors.border },
                      !draftListId && { backgroundColor: colors.accentSoft },
                    ]}
                  >
                    <Text
                      style={[
                        styles.optionTitleText,
                        { color: colors.text },
                        !draftListId && { color: colors.accent, fontWeight: '800' },
                      ]}
                    >
                      Todas las listas
                    </Text>
                    <View style={styles.optionRightRow}>
                      <Text
                        style={[
                          styles.optionCountText,
                          { color: colors.textMuted },
                        ]}
                      >
                        {totalAllLinks}
                      </Text>
                      {!draftListId && (
                        <Text
                          style={[
                            styles.optionCheckText,
                            { color: colors.accent },
                          ]}
                        >
                          ✓
                        </Text>
                      )}
                    </View>
                  </Pressable>

                  {lists.map((list, index) => {
                    const isSelected = draftListId === list.id;
                    const isLast = index === lists.length - 1;
                    return (
                      <Pressable
                        key={list.id}
                        onPress={() => {
                          setDraftListId(list.id);
                          setListDropdownOpen(false);
                        }}
                        style={[
                          styles.optionRow,
                          { borderBottomColor: colors.border },
                          isLast && styles.optionRowLast,
                          isSelected && { backgroundColor: colors.accentSoft },
                        ]}
                      >
                        <View style={styles.selectLeftRow}>
                          <Text
                            style={[
                              styles.optionTitleText,
                              { color: colors.text },
                              isSelected && {
                                color: colors.accent,
                                fontWeight: '800',
                              },
                            ]}
                            numberOfLines={1}
                          >
                            {list.title}
                          </Text>
                          {list.is_default && (
                            <View
                              style={[
                                styles.defaultBadge,
                                { backgroundColor: colors.accentSoft },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.defaultBadgeText,
                                  { color: colors.accent },
                                ]}
                              >
                                Por defecto
                              </Text>
                            </View>
                          )}
                        </View>
                        <View style={styles.optionRightRow}>
                          <Text
                            style={[
                              styles.optionCountText,
                              { color: colors.textMuted },
                            ]}
                          >
                            {list.item_count || 0}
                          </Text>
                          {isSelected && (
                            <Text
                              style={[
                                styles.optionCheckText,
                                { color: colors.accent },
                              ]}
                            >
                              ✓
                            </Text>
                          )}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>
            )}

            {/* 2. ORDENAR DE MÁS RECIENTES A MÁS ANTIGUOS */}
            <View style={styles.sectionBlock}>
              <View style={styles.sectionLabelRow}>
                <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
                  Orden
                </Text>
              </View>

              <View style={styles.sortToggleRow}>
                <Pressable
                  onPress={() => setDraftSortOrder('desc')}
                  style={[
                    styles.sortOptionBtn,
                    {
                      backgroundColor: colors.surfaceMuted,
                      borderColor: colors.border,
                    },
                    draftSortOrder === 'desc' && {
                      backgroundColor: colors.accent,
                      borderColor: colors.accent,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.sortOptionText,
                      { color: colors.text },
                      draftSortOrder === 'desc' && {
                        color: colors.accentText || '#FFFFFF',
                      },
                    ]}
                  >
                    ↓ Más recientes
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setDraftSortOrder('asc')}
                  style={[
                    styles.sortOptionBtn,
                    {
                      backgroundColor: colors.surfaceMuted,
                      borderColor: colors.border,
                    },
                    draftSortOrder === 'asc' && {
                      backgroundColor: colors.accent,
                      borderColor: colors.accent,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.sortOptionText,
                      { color: colors.text },
                      draftSortOrder === 'asc' && {
                        color: colors.accentText || '#FFFFFF',
                      },
                    ]}
                  >
                    ↑ Más antiguos
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* 3. RANGO DE FECHAS */}
            <View style={styles.sectionBlock}>
              <View style={styles.sectionLabelRow}>
                <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
                  Rango de fechas
                </Text>
              </View>

              <View style={styles.presetsRow}>
                <Pressable
                  onPress={() => {
                    setDraftDateFrom(null);
                    setDraftDateTo(null);
                    setEditingDateBound(null);
                  }}
                  style={[
                    styles.presetPill,
                    {
                      backgroundColor: colors.surfaceMuted,
                      borderColor: colors.border,
                    },
                    isAllDatesPreset && {
                      backgroundColor: colors.accent,
                      borderColor: colors.accent,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.presetPillText,
                      { color: colors.text },
                      isAllDatesPreset && {
                        color: colors.accentText || '#FFFFFF',
                      },
                    ]}
                  >
                    Todas
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    setDraftDateFrom(todayRange.from);
                    setDraftDateTo(todayRange.to);
                    setEditingDateBound(null);
                  }}
                  style={[
                    styles.presetPill,
                    {
                      backgroundColor: colors.surfaceMuted,
                      borderColor: colors.border,
                    },
                    isTodayPreset && {
                      backgroundColor: colors.accent,
                      borderColor: colors.accent,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.presetPillText,
                      { color: colors.text },
                      isTodayPreset && {
                        color: colors.accentText || '#FFFFFF',
                      },
                    ]}
                  >
                    Hoy
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    setDraftDateFrom(last7Range.from);
                    setDraftDateTo(last7Range.to);
                    setEditingDateBound(null);
                  }}
                  style={[
                    styles.presetPill,
                    {
                      backgroundColor: colors.surfaceMuted,
                      borderColor: colors.border,
                    },
                    isLast7Preset && {
                      backgroundColor: colors.accent,
                      borderColor: colors.accent,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.presetPillText,
                      { color: colors.text },
                      isLast7Preset && {
                        color: colors.accentText || '#FFFFFF',
                      },
                    ]}
                  >
                    Últimos 7 días
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    setDraftDateFrom(last30Range.from);
                    setDraftDateTo(last30Range.to);
                    setEditingDateBound(null);
                  }}
                  style={[
                    styles.presetPill,
                    {
                      backgroundColor: colors.surfaceMuted,
                      borderColor: colors.border,
                    },
                    isLast30Preset && {
                      backgroundColor: colors.accent,
                      borderColor: colors.accent,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.presetPillText,
                      { color: colors.text },
                      isLast30Preset && {
                        color: colors.accentText || '#FFFFFF',
                      },
                    ]}
                  >
                    Últimos 30 días
                  </Text>
                </Pressable>
              </View>

              <View style={styles.dateBoxesRow}>
                <Pressable
                  onPress={() => handleOpenBoundCalendar('from')}
                  style={[
                    styles.dateFieldBox,
                    {
                      backgroundColor: colors.surfaceMuted,
                      borderColor:
                        editingDateBound === 'from'
                          ? colors.accent
                          : colors.border,
                    },
                  ]}
                >
                  <View style={styles.dateFieldTopRow}>
                    <Text
                      style={[
                        styles.dateFieldCaption,
                        { color: colors.textMuted },
                      ]}
                    >
                      Desde
                    </Text>
                    {draftDateFrom ? (
                      <Pressable
                        hitSlop={8}
                        onPress={() => setDraftDateFrom(null)}
                        style={styles.dateFieldClearHit}
                      >
                        <Text
                          style={[
                            styles.dateFieldClearText,
                            { color: colors.textMuted },
                          ]}
                        >
                          ✕
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <Text
                    style={[
                      styles.dateFieldValue,
                      {
                        color: draftDateFrom ? colors.text : colors.textMuted,
                      },
                    ]}
                  >
                    {draftDateFrom
                      ? formatYmdHumanEs(draftDateFrom)
                      : 'Sin inicio'}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => handleOpenBoundCalendar('to')}
                  style={[
                    styles.dateFieldBox,
                    {
                      backgroundColor: colors.surfaceMuted,
                      borderColor:
                        editingDateBound === 'to'
                          ? colors.accent
                          : colors.border,
                    },
                  ]}
                >
                  <View style={styles.dateFieldTopRow}>
                    <Text
                      style={[
                        styles.dateFieldCaption,
                        { color: colors.textMuted },
                      ]}
                    >
                      Hasta
                    </Text>
                    {draftDateTo ? (
                      <Pressable
                        hitSlop={8}
                        onPress={() => setDraftDateTo(null)}
                        style={styles.dateFieldClearHit}
                      >
                        <Text
                          style={[
                            styles.dateFieldClearText,
                            { color: colors.textMuted },
                          ]}
                        >
                          ✕
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <Text
                    style={[
                      styles.dateFieldValue,
                      {
                        color: draftDateTo ? colors.text : colors.textMuted,
                      },
                    ]}
                  >
                    {draftDateTo ? formatYmdHumanEs(draftDateTo) : 'Sin límite'}
                  </Text>
                </Pressable>
              </View>

              {editingDateBound && (
                <View
                  style={[
                    styles.calendarCard,
                    {
                      backgroundColor: colors.surfaceMuted,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <View style={styles.calendarHeaderRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Mes anterior"
                      onPress={() => shiftCalendarMonth(-1)}
                      style={[
                        styles.calNavBtn,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[styles.calNavGlyph, { color: colors.text }]}
                      >
                        ‹
                      </Text>
                    </Pressable>

                    <Text
                      style={[styles.calMonthTitle, { color: colors.text }]}
                    >
                      {`${MONTHS_FULL_ES[calendarCursor.month]} ${
                        calendarCursor.year
                      }`}
                    </Text>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Mes siguiente"
                      onPress={() => shiftCalendarMonth(1)}
                      style={[
                        styles.calNavBtn,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[styles.calNavGlyph, { color: colors.text }]}
                      >
                        ›
                      </Text>
                    </Pressable>
                  </View>

                  <View style={styles.calWeekRow}>
                    {WEEKDAYS_ES.map((wd) => (
                      <Text
                        key={wd}
                        style={[
                          styles.calWeekDayText,
                          { color: colors.textMuted },
                        ]}
                      >
                        {wd}
                      </Text>
                    ))}
                  </View>

                  <View style={styles.calGridWrap}>
                    {calendarCells.map((cell, idx) => {
                      if (!cell) {
                        return (
                          <View
                            key={`empty-${idx}`}
                            style={styles.calDayCell}
                          />
                        );
                      }

                      const isStart = draftDateFrom === cell.ymd;
                      const isEnd = draftDateTo === cell.ymd;
                      const isEndpoint = isStart || isEnd;
                      const isInRange =
                        !isEndpoint &&
                        Boolean(
                          draftDateFrom &&
                            draftDateTo &&
                            cell.ymd > draftDateFrom &&
                            cell.ymd < draftDateTo
                        );

                      return (
                        <Pressable
                          key={cell.ymd}
                          onPress={() => handlePickCalendarDay(cell.ymd)}
                          style={[
                            styles.calDayCell,
                            isInRange && {
                              backgroundColor: colors.accentSoft,
                            },
                            isEndpoint && {
                              backgroundColor: colors.accent,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.calDayText,
                              { color: colors.text },
                              isInRange && { color: colors.accent },
                              isEndpoint && {
                                color: colors.accentText || '#FFFFFF',
                                fontWeight: '800',
                              },
                            ]}
                          >
                            {cell.day}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

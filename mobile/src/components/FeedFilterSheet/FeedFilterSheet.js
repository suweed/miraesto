import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import {
  CloseIcon,
  FilterIcon,
  ResetIcon,
  SaveDiskIcon,
} from '../ActionIcons/ActionIcons';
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
  const isActive = activeCount > 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Abrir filtros del feed"
      onPress={onPress}
      style={({ pressed }) => [
        styles.filterTriggerBtn,
        isActive && styles.filterTriggerBtnActive,
        pressed && styles.btnPressed,
      ]}
    >
      <FilterIcon color={isActive ? '#FFFFFF' : '#1F2937'} />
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
  onApply,
  onClose,
}) {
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

  useEffect(() => {
    if (visible) {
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
    }
  }, [visible, filters]);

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
    draftListId || draftSortOrder !== 'desc' || draftDateFrom || draftDateTo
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
    setDraftListId(null);
    setDraftSortOrder('desc');
    setDraftDateFrom(null);
    setDraftDateTo(null);
    setEditingDateBound(null);
    setListDropdownOpen(false);
  };

  const handleApply = () => {
    onApply({
      listId: draftListId || null,
      sortOrder: draftSortOrder,
      dateFrom: draftDateFrom || null,
      dateTo: draftDateTo || null,
    });
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.modalRoot}>
        <Pressable style={styles.backdrop} onPress={onClose} />

        <View style={styles.sheetContainer}>
          <View style={styles.handleBar} />

          <View style={styles.sheetHeaderRow}>
            <Text style={styles.sheetTitle}>Filtrar links</Text>
          </View>

          <ScrollView
            contentContainerStyle={styles.scrollBody}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* 1. SELECCIONAR LISTADO O REGRESAR A TODAS */}
            <View style={styles.sectionBlock}>
              <View style={styles.sectionLabelRow}>
                <Text style={styles.sectionLabel}>Lista</Text>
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
                    <Text style={styles.backToAllText}>Todas las listas</Text>
                  </Pressable>
                ) : null}
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Seleccionar lista para filtrar"
                onPress={() => setListDropdownOpen((prev) => !prev)}
                style={[
                  styles.selectTrigger,
                  listDropdownOpen && styles.selectTriggerOpen,
                ]}
              >
                <View style={styles.selectLeftRow}>
                  <Text style={styles.selectValueText} numberOfLines={1}>
                    {selectedListObj
                      ? selectedListObj.title
                      : 'Todas las listas'}
                  </Text>
                  {selectedListObj?.is_default ? (
                    <View style={styles.defaultBadge}>
                      <Text style={styles.defaultBadgeText}>Por defecto</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.chevronText}>
                  {listDropdownOpen ? '▴' : '▾'}
                </Text>
              </Pressable>

              {listDropdownOpen && (
                <View style={styles.inlineOptionsBox}>
                  <Pressable
                    onPress={() => {
                      setDraftListId(null);
                      setListDropdownOpen(false);
                    }}
                    style={[
                      styles.optionRow,
                      !draftListId && styles.optionRowSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.optionTitleText,
                        !draftListId && styles.optionTitleSelected,
                      ]}
                    >
                      Todas las listas
                    </Text>
                    <View style={styles.optionRightRow}>
                      <Text style={styles.optionCountText}>{totalAllLinks}</Text>
                      {!draftListId && (
                        <Text style={styles.optionCheckText}>✓</Text>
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
                          isLast && styles.optionRowLast,
                          isSelected && styles.optionRowSelected,
                        ]}
                      >
                        <View style={styles.selectLeftRow}>
                          <Text
                            style={[
                              styles.optionTitleText,
                              isSelected && styles.optionTitleSelected,
                            ]}
                            numberOfLines={1}
                          >
                            {list.title}
                          </Text>
                          {list.is_default && (
                            <View style={styles.defaultBadge}>
                              <Text style={styles.defaultBadgeText}>
                                Por defecto
                              </Text>
                            </View>
                          )}
                        </View>
                        <View style={styles.optionRightRow}>
                          <Text style={styles.optionCountText}>
                            {list.item_count || 0}
                          </Text>
                          {isSelected && (
                            <Text style={styles.optionCheckText}>✓</Text>
                          )}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>

            {/* 2. ORDENAR DE MÁS RECIENTES A MÁS ANTIGUOS */}
            <View style={styles.sectionBlock}>
              <View style={styles.sectionLabelRow}>
                <Text style={styles.sectionLabel}>Orden</Text>
              </View>

              <View style={styles.sortToggleRow}>
                <Pressable
                  onPress={() => setDraftSortOrder('desc')}
                  style={[
                    styles.sortOptionBtn,
                    draftSortOrder === 'desc' && styles.sortOptionBtnActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.sortOptionText,
                      draftSortOrder === 'desc' && styles.sortOptionTextActive,
                    ]}
                  >
                    ↓ Más recientes
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setDraftSortOrder('asc')}
                  style={[
                    styles.sortOptionBtn,
                    draftSortOrder === 'asc' && styles.sortOptionBtnActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.sortOptionText,
                      draftSortOrder === 'asc' && styles.sortOptionTextActive,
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
                <Text style={styles.sectionLabel}>Rango de fechas</Text>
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
                    isAllDatesPreset && styles.presetPillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.presetPillText,
                      isAllDatesPreset && styles.presetPillTextActive,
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
                    isTodayPreset && styles.presetPillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.presetPillText,
                      isTodayPreset && styles.presetPillTextActive,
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
                    isLast7Preset && styles.presetPillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.presetPillText,
                      isLast7Preset && styles.presetPillTextActive,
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
                    isLast30Preset && styles.presetPillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.presetPillText,
                      isLast30Preset && styles.presetPillTextActive,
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
                    editingDateBound === 'from' && styles.dateFieldBoxEditing,
                  ]}
                >
                  <View style={styles.dateFieldTopRow}>
                    <Text style={styles.dateFieldCaption}>Desde</Text>
                    {draftDateFrom ? (
                      <Pressable
                        hitSlop={8}
                        onPress={() => setDraftDateFrom(null)}
                        style={styles.dateFieldClearHit}
                      >
                        <Text style={styles.dateFieldClearText}>✕</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <Text
                    style={[
                      styles.dateFieldValue,
                      !draftDateFrom && styles.dateFieldPlaceholder,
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
                    editingDateBound === 'to' && styles.dateFieldBoxEditing,
                  ]}
                >
                  <View style={styles.dateFieldTopRow}>
                    <Text style={styles.dateFieldCaption}>Hasta</Text>
                    {draftDateTo ? (
                      <Pressable
                        hitSlop={8}
                        onPress={() => setDraftDateTo(null)}
                        style={styles.dateFieldClearHit}
                      >
                        <Text style={styles.dateFieldClearText}>✕</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <Text
                    style={[
                      styles.dateFieldValue,
                      !draftDateTo && styles.dateFieldPlaceholder,
                    ]}
                  >
                    {draftDateTo ? formatYmdHumanEs(draftDateTo) : 'Sin límite'}
                  </Text>
                </Pressable>
              </View>

              {editingDateBound && (
                <View style={styles.calendarCard}>
                  <View style={styles.calendarHeaderRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Mes anterior"
                      onPress={() => shiftCalendarMonth(-1)}
                      style={styles.calNavBtn}
                    >
                      <Text style={styles.calNavGlyph}>‹</Text>
                    </Pressable>

                    <Text style={styles.calMonthTitle}>
                      {`${MONTHS_FULL_ES[calendarCursor.month]} ${
                        calendarCursor.year
                      }`}
                    </Text>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Mes siguiente"
                      onPress={() => shiftCalendarMonth(1)}
                      style={styles.calNavBtn}
                    >
                      <Text style={styles.calNavGlyph}>›</Text>
                    </Pressable>
                  </View>

                  <View style={styles.calWeekRow}>
                    {WEEKDAYS_ES.map((wd) => (
                      <Text key={wd} style={styles.calWeekDayText}>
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
                      const isActiveTarget =
                        (editingDateBound === 'from' && isStart) ||
                        (editingDateBound === 'to' && isEnd);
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
                            isInRange && styles.calDayInRange,
                            isEndpoint &&
                              (isActiveTarget
                                ? styles.calDayEndpointBlue
                                : styles.calDayEndpoint),
                          ]}
                        >
                          <Text
                            style={[
                              styles.calDayText,
                              isInRange && styles.calDayTextInRange,
                              isEndpoint && styles.calDayTextEndpoint,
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

          {/* BOTONES DE ACCIÓN SOLO CON ICONOS */}
          <View style={styles.footerActionsRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Restablecer filtros"
              disabled={!hasAnyNonDefaultDraft}
              onPress={handleResetDraft}
              style={({ pressed }) => [
                styles.resetIconBtn,
                !hasAnyNonDefaultDraft && styles.btnDisabled,
                pressed && hasAnyNonDefaultDraft && styles.btnPressed,
              ]}
            >
              <ResetIcon color="#DC2626" />
            </Pressable>

            <View style={styles.rightButtonsGroup}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancelar"
                onPress={onClose}
                style={({ pressed }) => [
                  styles.cancelIconBtn,
                  pressed && styles.btnPressed,
                ]}
              >
                <CloseIcon color="#374151" />
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Aplicar filtros"
                onPress={handleApply}
                style={({ pressed }) => [
                  styles.applyIconBtn,
                  pressed && styles.btnPressed,
                ]}
              >
                <SaveDiskIcon color="#FFFFFF" />
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

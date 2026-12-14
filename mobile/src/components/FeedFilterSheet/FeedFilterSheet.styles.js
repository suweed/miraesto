import { StyleSheet } from 'react-native';

export default StyleSheet.create({
  // Botón disparador del icono de filtro en barras superiores
  filterTriggerBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterTriggerBtnActive: {
    backgroundColor: '#111827',
    borderColor: '#111827',
  },
  activeBadgeDot: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: '#2563EB',
    borderWidth: 1.5,
    borderColor: '#F5F6F8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },

  // Barra resumen de filtros activos debajo del header
  activeBarWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 8,
    gap: 8,
  },
  activeChipsRow: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  activeChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#E0E7FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  activeChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#1E40AF',
  },
  clearBarIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Modal inferior deslizable
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  sheetContainer: {
    maxHeight: '86%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    paddingBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.16,
    shadowRadius: 14,
    elevation: 16,
  },
  handleBar: {
    width: 42,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: '#D1D5DB',
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    marginBottom: 8,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#111827',
  },
  scrollBody: {
    paddingHorizontal: 18,
    paddingBottom: 8,
  },

  sectionBlock: {
    marginTop: 12,
  },
  sectionLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 7,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1F2937',
  },
  backToAllLink: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  backToAllText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#1D4ED8',
  },

  // Selector desplegable inline de listas
  selectTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  selectTriggerOpen: {
    borderColor: '#111827',
    backgroundColor: '#FFFFFF',
  },
  selectLeftRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginRight: 8,
  },
  selectValueText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
    flexShrink: 1,
  },
  defaultBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#DBEAFE',
  },
  defaultBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  chevronText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#4B5563',
  },
  inlineOptionsBox: {
    marginTop: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#F9FAFB',
    overflow: 'hidden',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2F6',
  },
  optionRowLast: {
    borderBottomWidth: 0,
  },
  optionRowSelected: {
    backgroundColor: '#EFF6FF',
  },
  optionTitleText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1F2937',
    flexShrink: 1,
  },
  optionTitleSelected: {
    fontWeight: '700',
    color: '#1D4ED8',
  },
  optionRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  optionCountText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6B7280',
  },
  optionCheckText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#1D4ED8',
  },

  // Ordenamiento (Más recientes / Más antiguos)
  sortToggleRow: {
    flexDirection: 'row',
    gap: 10,
  },
  sortOptionBtn: {
    flex: 1,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sortOptionBtnActive: {
    backgroundColor: '#111827',
    borderColor: '#111827',
  },
  sortOptionText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#374151',
  },
  sortOptionTextActive: {
    color: '#FFFFFF',
  },

  // Atajos rápidos de rango de fechas
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginBottom: 10,
  },
  presetPill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  presetPillActive: {
    backgroundColor: '#DBEAFE',
    borderColor: '#93C5FD',
  },
  presetPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4B5563',
  },
  presetPillTextActive: {
    color: '#1D4ED8',
  },

  // Cajas Desde / Hasta
  dateBoxesRow: {
    flexDirection: 'row',
    gap: 10,
  },
  dateFieldBox: {
    flex: 1,
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  dateFieldBoxEditing: {
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
  },
  dateFieldTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dateFieldCaption: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6B7280',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  dateFieldClearHit: {
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  dateFieldClearText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#6B7280',
  },
  dateFieldValue: {
    marginTop: 3,
    fontSize: 13.5,
    fontWeight: '700',
    color: '#111827',
  },
  dateFieldPlaceholder: {
    color: '#9CA3AF',
    fontWeight: '500',
  },

  // Calendario visual compacto
  calendarCard: {
    marginTop: 10,
    backgroundColor: '#F9FAFB',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 10,
  },
  calendarHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  calNavBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calNavGlyph: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1F2937',
    includeFontPadding: false,
  },
  calMonthTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#111827',
  },
  calWeekRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  calWeekDayText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    color: '#6B7280',
  },
  calGridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calDayCell: {
    width: '14.2857%',
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    marginVertical: 1,
  },
  calDayInRange: {
    backgroundColor: '#DBEAFE',
    borderRadius: 0,
  },
  calDayEndpoint: {
    backgroundColor: '#111827',
    borderRadius: 8,
  },
  calDayEndpointBlue: {
    backgroundColor: '#2563EB',
    borderRadius: 8,
  },
  calDayText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1F2937',
  },
  calDayTextInRange: {
    color: '#1E40AF',
    fontWeight: '700',
  },
  calDayTextEndpoint: {
    color: '#FFFFFF',
    fontWeight: '800',
  },

  // Botonera inferior solo con iconos
  footerActionsRow: {
    marginTop: 14,
    paddingHorizontal: 18,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rightButtonsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  resetIconBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelIconBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyIconBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: {
    opacity: 0.35,
  },
  btnPressed: {
    opacity: 0.75,
  },
});

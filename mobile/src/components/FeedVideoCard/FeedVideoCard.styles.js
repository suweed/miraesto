import { StyleSheet } from 'react-native';

export default StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 18,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  topMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 9,
    gap: 8,
  },
  footer: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    lineHeight: 21,
  },
  description: {
    fontSize: 13,
    color: '#6B7280',
    marginTop: 4,
    lineHeight: 18,
  },
  bottomRow: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  sourceDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  sourceLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6B7280',
    letterSpacing: 0.3,
  },
  listPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#F3F4F6',
  },
  listPillDefault: {
    backgroundColor: '#DBEAFE',
  },
  listPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#4B5563',
  },
  listPillTextDefault: {
    color: '#1D4ED8',
  },
  authorTag: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4F46E5',
  },
  dateText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#9CA3AF',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnPrimary: {
    backgroundColor: '#111827',
    borderColor: '#111827',
  },
  iconBtnPressed: {
    opacity: 0.72,
  },
  // Icono vectorial de Compartir (3 nodos conectados)
  shareIconBox: {
    width: 16,
    height: 16,
    position: 'relative',
  },
  shareNode: {
    position: 'absolute',
    width: 4.6,
    height: 4.6,
    borderRadius: 2.3,
    backgroundColor: '#1F2937',
  },
  shareNodeLeft: {
    left: 1,
    top: 5.7,
  },
  shareNodeTopRight: {
    right: 1.2,
    top: 1,
  },
  shareNodeBottomRight: {
    right: 1.2,
    bottom: 1,
  },
  shareLine: {
    position: 'absolute',
    width: 9.5,
    height: 1.7,
    backgroundColor: '#1F2937',
    left: 3.4,
  },
  shareLineTop: {
    top: 4.6,
    transform: [{ rotate: '-27deg' }],
  },
  shareLineBottom: {
    bottom: 4.6,
    transform: [{ rotate: '27deg' }],
  },
  glyphText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1F2937',
    includeFontPadding: false,
  },
  glyphTextLight: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
    includeFontPadding: false,
  },

  // Tarjeta compacta para enlaces sin video, sin imagen y sin metadatos
  compactCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 13,
    paddingVertical: 11,
    marginBottom: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  compactAccentBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactAccentInitial: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  compactTextCol: {
    flex: 1,
  },
  compactTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    lineHeight: 19,
  },
  compactDescription: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
});

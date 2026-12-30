import { Platform, StatusBar as RNStatusBar, StyleSheet } from 'react-native';

const TOP_SAFE_PADDING =
  Platform.OS === 'android' ? (RNStatusBar.currentHeight || 28) + 16 : 56;

export default StyleSheet.create({
  hamburgerBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  hamburgerBtnPressed: {
    opacity: 0.55,
  },
  hamburgerBar: {
    width: 20,
    height: 2.2,
    borderRadius: 1.5,
    backgroundColor: '#111827',
    marginVertical: 2.2,
  },

  overlayRoot: {
    flex: 1,
    flexDirection: 'row',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.38)',
  },
  drawerPanel: {
    width: 268,
    maxWidth: '78%',
    backgroundColor: '#FFFFFF',
    paddingTop: TOP_SAFE_PADDING,
    paddingHorizontal: 20,
    paddingBottom: 28,
    justifyContent: 'space-between',
    shadowColor: '#000000',
    shadowOffset: { width: 4, height: 0 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 10,
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 16,
    marginBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  drawerLogo: {
    width: 52,
    height: 32,
  },
  drawerBrand: {
    fontSize: 21,
    fontWeight: '800',
    color: '#111827',
    letterSpacing: -0.3,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeGlyph: {
    fontSize: 16,
    fontWeight: '700',
    color: '#64748B',
  },

  menuList: {
    gap: 4,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 4,
    gap: 14,
  },
  menuItemPressed: {
    opacity: 0.6,
  },
  menuIconWrap: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuItemLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#475569',
  },
  menuItemLabelActive: {
    color: '#2563EB',
    fontWeight: '800',
  },
  inviteBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },

  // Icono Inicio (Casa geométrica limpia)
  homeIconBox: {
    width: 18,
    height: 17,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  homeRoof: {
    width: 12,
    height: 12,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    transform: [{ rotate: '45deg' }],
    position: 'absolute',
    top: 2,
  },
  homeBase: {
    width: 13,
    height: 9,
    borderWidth: 2,
    borderTopWidth: 0,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },

  // Icono Nuevo link (Símbolo + en recuadro redondeado)
  plusBox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusBarH: {
    position: 'absolute',
    width: 8,
    height: 2,
    borderRadius: 1,
  },
  plusBarV: {
    position: 'absolute',
    width: 2,
    height: 8,
    borderRadius: 1,
  },

  // Icono Listas (3 líneas horizontales)
  listIconBox: {
    width: 18,
    height: 15,
    justifyContent: 'space-between',
  },
  listIconLine: {
    width: 18,
    height: 2,
    borderRadius: 1,
  },
  listIconLineShort: {
    width: 13,
  },

  drawerFooterBox: {
    gap: 10,
  },
  footerAuthBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingVertical: 10,
    paddingHorizontal: 8,
    gap: 10,
    borderRadius: 10,
    backgroundColor: 'transparent',
  },
  footerAuthBtnActive: {
    backgroundColor: '#EFF6FF',
  },
  footerAuthLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  shareSimBtn: {
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignSelf: 'flex-start',
  },
  shareSimBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  drawerFooterNote: {
    fontSize: 12,
    color: '#94A3B8',
  },
});

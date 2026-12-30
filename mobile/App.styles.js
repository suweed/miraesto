import { Platform, StatusBar as RNStatusBar, StyleSheet } from 'react-native';

const TOP_SAFE_PADDING =
  Platform.OS === 'android' ? (RNStatusBar.currentHeight || 28) + 8 : 50;

export default StyleSheet.create({
  screen: {
    flex: 1,
    // Gris muy clarito mate para todo el fondo de la aplicación
    backgroundColor: '#F5F6F8',
  },
  topBar: {
    paddingTop: TOP_SAFE_PADDING,
    paddingBottom: 8,
    paddingHorizontal: 12,
    // Header transparente sin borde ni caja blanca
    backgroundColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  topBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  brandLogo: {
    width: 48,
    height: 30,
  },
  brandTitle: {
    fontSize: 21,
    fontWeight: '800',
    color: '#111827',
    letterSpacing: -0.3,
  },
  contentArea: {
    flex: 1,
  },
});

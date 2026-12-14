import { StyleSheet } from 'react-native';

export default StyleSheet.create({
  mediaContainer: {
    width: '100%',
    backgroundColor: '#0B0F19',
    overflow: 'hidden',
  },
  // Sección multimedia más grande y protagonista a todo el ancho de la tarjeta
  mediaHorizontal: {
    width: '100%',
    aspectRatio: 16 / 9.4,
    minHeight: 224,
  },
  mediaVertical: {
    width: '100%',
    height: 510,
  },
  mediaTikTok: {
    width: '100%',
    height: 540,
  },
  mediaInstagram: {
    width: '100%',
    height: 540,
  },
  webviewWrapper: {
    flex: 1,
    backgroundColor: '#000000',
  },
  webview: {
    flex: 1,
    backgroundColor: '#000000',
  },
  hiddenResolverWebview: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(11, 15, 25, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  posterButton: {
    flex: 1,
    position: 'relative',
  },
  thumbnail: {
    width: '100%',
    height: '100%',
  },
  posterOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageOnlyOverlay: {
    backgroundColor: 'rgba(0, 0, 0, 0.08)',
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
    padding: 12,
  },
  playCircle: {
    width: 66,
    height: 66,
    borderRadius: 33,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 5,
  },
  playTriangle: {
    width: 0,
    height: 0,
    backgroundColor: 'transparent',
    borderStyle: 'solid',
    borderLeftWidth: 18,
    borderTopWidth: 11,
    borderBottomWidth: 11,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: '#FFFFFF',
    marginLeft: 4,
  },
  cornerExternalBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cornerExternalGlyph: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },
});

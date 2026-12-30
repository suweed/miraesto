import { StyleSheet } from 'react-native';

export default StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  content: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
  },
  eyeWrap: {
    width: 76,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyeOutline: {
    width: 48,
    height: 48,
    borderWidth: 3.5,
    borderColor: '#FFFFFF',
    borderTopLeftRadius: 44,
    borderBottomRightRadius: 44,
    borderTopRightRadius: 6,
    borderBottomLeftRadius: 6,
    transform: [{ rotate: '45deg' }],
    backgroundColor: 'transparent',
  },
  eyePupil: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
  },
  label: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    letterSpacing: 0.2,
  },
});

import { StyleSheet } from 'react-native';

export const ACTION_WIDTH = 74;

export default StyleSheet.create({
  wrapper: {
    position: 'relative',
    width: '100%',
  },
  actionsBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'stretch',
    overflow: 'hidden',
  },
  actionSlotLeft: {
    width: ACTION_WIDTH,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
    borderTopLeftRadius: 16,
    borderBottomLeftRadius: 16,
  },
  actionSlotRight: {
    width: ACTION_WIDTH,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    borderTopRightRadius: 16,
    borderBottomRightRadius: 16,
    marginLeft: 'auto',
  },
  actionPressable: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

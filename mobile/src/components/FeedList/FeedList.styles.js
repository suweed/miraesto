import { StyleSheet } from 'react-native';

export default StyleSheet.create({
  listContent: {
    paddingHorizontal: 12,
    paddingTop: 14,
    paddingBottom: 40,
  },
  listContentEmpty: {
    flexGrow: 1,
  },
  footerLoader: {
    paddingVertical: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerEndBox: {
    marginTop: 4,
    marginBottom: 12,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 12,
    backgroundColor: '#E5E7EB',
    alignSelf: 'center',
  },
  footerEndText: {
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '600',
    color: '#4B5563',
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 60,
  },
  stateTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
  },
  stateText: {
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  retryBtn: {
    marginTop: 16,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: '#111827',
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  footerErrorBox: {
    paddingVertical: 14,
    alignItems: 'center',
  },
  footerErrorText: {
    fontSize: 12,
    color: '#B91C1C',
  },
  footerRetryText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#111827',
    marginTop: 6,
  },
});

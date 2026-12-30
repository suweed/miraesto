import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import GlobalLoader from '../components/GlobalLoader/GlobalLoader';

const LoadingContext = createContext({
  isLoading: false,
  showLoader: () => {},
  hideLoader: () => {},
  withLoader: async (_msg, fn) => fn(),
});

export function LoadingProvider({ children }) {
  const [state, setState] = useState({ visible: false, message: '' });

  const showLoader = useCallback((message = 'Cargando...') => {
    setState({ visible: true, message });
  }, []);

  const hideLoader = useCallback(() => {
    setState({ visible: false, message: '' });
  }, []);

  const withLoader = useCallback(async (message, asyncFn) => {
    setState({ visible: true, message: message || 'Cargando...' });
    try {
      return await asyncFn();
    } finally {
      setState({ visible: false, message: '' });
    }
  }, []);

  const value = useMemo(
    () => ({
      isLoading: state.visible,
      showLoader,
      hideLoader,
      withLoader,
    }),
    [state.visible, showLoader, hideLoader, withLoader]
  );

  return (
    <LoadingContext.Provider value={value}>
      {children}
      <GlobalLoader visible={state.visible} message={state.message} />
    </LoadingContext.Provider>
  );
}

export function useLoading() {
  return useContext(LoadingContext);
}

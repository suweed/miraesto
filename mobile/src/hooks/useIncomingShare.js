import { useCallback, useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { parseSharedInput } from '../utils/linkParser';

/**
 * Extrae el texto/URL compartido desde un deep link `miraesto://share?text=...` o `exp://.../--/share?url=...`.
 * Cuando se compile el APK nativo (Fase 4), este mismo hook recibirá el `EXTRA_TEXT` directo de:
 * - Android: `ShareReceiverActivity` transparente (`Theme.Translucent.NoTitleBar`, `excludeFromRecents=true`)
 *   para mostrar únicamente el popup encima de la red social sin abrir `MainActivity` de MiraEsto.
 * - iOS: `Share Extension` nativa sobre la app de origen sin abrir la app principal.
 */
export function extractSharedTextFromDeepLink(incomingUrl = '') {
  if (!incomingUrl || typeof incomingUrl !== 'string') return null;

  try {
    const hasSharePath =
      /\/--\/share(?:\?|\/|$)/i.test(incomingUrl) ||
      /^miraesto:\/\/share(?:\?|\/|$)/i.test(incomingUrl);
    if (!hasSharePath) return null;

    const queryIndex = incomingUrl.indexOf('?');
    if (queryIndex === -1) return null;

    const params = new URLSearchParams(incomingUrl.slice(queryIndex + 1));
    const rawCandidate =
      params.get('text') || params.get('url') || params.get('sharedText');
    return rawCandidate && rawCandidate.trim() ? rawCandidate.trim() : null;
  } catch {
    return null;
  }
}

export default function useIncomingShare() {
  // { rawText: string, sourceAppLabel?: string, simulatedExternalBackdrop?: boolean } | null
  const [pendingShare, setPendingShare] = useState(null);

  const openSharePopup = useCallback(
    (rawText, { sourceAppLabel = null, simulatedExternalBackdrop = false } = {}) => {
      const cleaned = String(rawText || '').trim();
      if (!cleaned) return false;
      const parsed = parseSharedInput(cleaned);
      if (!parsed.isValid) return false;

      setPendingShare({
        rawText: cleaned,
        parsed,
        sourceAppLabel,
        simulatedExternalBackdrop,
      });
      return true;
    },
    []
  );

  const clearPendingShare = useCallback(() => {
    setPendingShare(null);
  }, []);

  useEffect(() => {
    let mounted = true;

    Linking.getInitialURL()
      .then((initialUrl) => {
        if (!mounted || !initialUrl) return;
        const sharedText = extractSharedTextFromDeepLink(initialUrl);
        if (sharedText) {
          openSharePopup(sharedText);
        }
      })
      .catch(() => {});

    const subscription = Linking.addEventListener('url', (event) => {
      const sharedText = extractSharedTextFromDeepLink(event?.url || '');
      if (sharedText) {
        openSharePopup(sharedText);
      }
    });

    return () => {
      mounted = false;
      subscription?.remove?.();
    };
  }, [openSharePopup]);

  return {
    pendingShare,
    openSharePopup,
    clearPendingShare,
  };
}

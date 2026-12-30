import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CloseIcon, SaveDiskIcon } from '../ActionIcons/ActionIcons';
import { PLATFORM_THEME } from '../../hooks/useResolvedMedia';
import { DEFAULT_LIST_ID, addListItem } from '../../services/feedService';
import { parseSharedInput } from '../../utils/linkParser';
import styles from './ShareOverlayPopup.styles';

const SAMPLE_EXTERNAL_SHARES = [
  {
    app: 'YouTube',
    text: 'Mira este video en YouTube https://youtu.be/LXb3EKWsInQ?si=share_native',
  },
  {
    app: 'TikTok',
    text: 'https://www.tiktok.com/@scout2015/video/6718335390845095173',
  },
  {
    app: 'Facebook',
    text: 'https://www.facebook.com/share/v/1ARmNukVU4/',
  },
  {
    app: 'Instagram',
    text: 'https://www.instagram.com/reel/CxOWiQNP2MO/?igsh=MzRlODBiNWFlZA==',
  },
  {
    app: 'Reddit',
    text: 'https://www.reddit.com/r/Unexpected/comments/18g8z8p/wait_for_it/',
  },
  {
    app: 'X',
    text: 'https://x.com/SpaceX/status/1845542074609004971?s=46',
  },
];

/**
 * Popup flotante rápido de "Compartir con MiraEsto":
 * - Diseñado para renderizarse de forma autónoma sobre la red social de origen
 *   (mediante Activity transparente `Theme.Translucent.NoTitleBar` en Android o `Share Extension` en iOS)
 *   sin abrir ni mostrar la pantalla principal de MiraEsto.
 * - Preselecciona "Mi lista" por defecto, permite cambiar de lista en 1 toque y guarda con el icono de disquete.
 */
export default function ShareOverlayPopup({
  pendingShare,
  lists = [],
  onSaved,
  onClose,
}) {
  const [selectedListId, setSelectedListId] = useState(DEFAULT_LIST_ID);
  const [savedListName, setSavedListName] = useState(null);

  const visible = Boolean(pendingShare);

  const resetSelectionState = useCallback(() => {
    const defaultExists = lists.some((l) => l.id === DEFAULT_LIST_ID);
    setSelectedListId(
      defaultExists ? DEFAULT_LIST_ID : lists[0]?.id || DEFAULT_LIST_ID
    );
    setSavedListName(null);
  }, [lists]);

  useEffect(() => {
    if (visible) {
      resetSelectionState();
    }
  }, [visible, resetSelectionState]);

  const handleDismissAndReset = () => {
    resetSelectionState();
    onClose();
  };

  const parsedInfo = useMemo(() => {
    if (!pendingShare) return null;
    return pendingShare.parsed || parseSharedInput(pendingShare.rawText);
  }, [pendingShare]);

  if (!visible || !parsedInfo) {
    return null;
  }

  const platformKey = parsedInfo.platform || 'other';
  const baseTheme = PLATFORM_THEME[platformKey] || PLATFORM_THEME.other;
  const platformLabel =
    platformKey === 'other'
      ? parsedInfo.domainName || 'Web'
      : baseTheme.label;
  const displayUrl = parsedInfo.originalUrl || parsedInfo.cleanUrl || pendingShare.rawText;

  const handleConfirmSave = () => {
    if (savedListName) return;
    try {
      const targetList =
        lists.find((l) => l.id === selectedListId) || lists[0] || null;
      const result = addListItem({
        rawUrl: pendingShare.rawText,
        listId: selectedListId || DEFAULT_LIST_ID,
      });
      setSavedListName(targetList ? targetList.title : 'Mi lista');

      setTimeout(() => {
        if (onSaved) onSaved(result);
        onClose();
      }, 480);
    } catch {
      onClose();
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleDismissAndReset}
    >
      <View style={styles.modalRoot}>
        {pendingShare.simulatedExternalBackdrop ? (
          <Pressable
            style={styles.simulatedExternalScreen}
            onPress={handleDismissAndReset}
          >
            <View style={styles.simulatedExternalTopPill}>
              <View
                style={[
                  styles.simulatedExternalDot,
                  { backgroundColor: baseTheme.color },
                ]}
              />
              <Text style={styles.simulatedExternalHint}>
                {`Sigues dentro de ${
                  pendingShare.sourceAppLabel || platformLabel
                } (MiraEsto no se abrió)`}
              </Text>
            </View>

            <View style={styles.simulatedVideoPlaceholder}>
              <Text style={styles.simulatedExternalAppTitle}>
                {`Pantalla de ${pendingShare.sourceAppLabel || platformLabel}`}
              </Text>
              <Text style={styles.simulatedExternalAppSub}>
                En el APK nativo este fondo es transparente y sigues viendo tu
                video o feed original debajo del popup.
              </Text>
            </View>
          </Pressable>
        ) : (
          <Pressable
            style={styles.outsideDismissArea}
            onPress={handleDismissAndReset}
          />
        )}

        <View style={styles.popupCard}>
          <View style={styles.handleBar} />

          <View style={styles.headerRow}>
            <View style={styles.brandMiniRow}>
              <View style={styles.brandBadge}>
                <Text style={styles.brandBadgeLetter}>M</Text>
              </View>
              <Text style={styles.popupTitle} numberOfLines={1}>
                Guardar en MiraEsto
              </Text>
            </View>

            {!savedListName && (
              <View style={styles.headerActionsGroup}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Cancelar"
                  onPress={handleDismissAndReset}
                  style={({ pressed }) => [
                    styles.cancelIconBtn,
                    pressed && styles.btnPressed,
                  ]}
                >
                  <CloseIcon color="#374151" />
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Guardar link compartido"
                  onPress={handleConfirmSave}
                  style={({ pressed }) => [
                    styles.saveIconBtn,
                    pressed && styles.btnPressed,
                  ]}
                >
                  <SaveDiskIcon color="#FFFFFF" />
                </Pressable>
              </View>
            )}
          </View>

          <View style={styles.linkPreviewBox}>
            <View
              style={[
                styles.platformPill,
                { backgroundColor: baseTheme.color },
              ]}
            >
              <Text style={styles.platformPillText}>{platformLabel}</Text>
            </View>
            <View style={styles.linkTextCol}>
              <Text style={styles.linkCleanUrl} numberOfLines={1}>
                {displayUrl}
              </Text>
            </View>
          </View>

          {savedListName ? (
            <View style={styles.savedBanner}>
              <Text style={styles.savedBannerText}>
                {`✓ Guardado en ${savedListName}`}
              </Text>
            </View>
          ) : (
            <>
              <Text style={styles.sectionLabel}>Selecciona una lista</Text>

              <ScrollView
                style={styles.listsScroll}
                showsVerticalScrollIndicator={false}
              >
                {lists.map((list) => {
                  const isSelected = list.id === selectedListId;
                  return (
                    <Pressable
                      key={list.id}
                      onPress={() => setSelectedListId(list.id)}
                      style={[
                        styles.listOptionRow,
                        isSelected && styles.listOptionRowSelected,
                      ]}
                    >
                      <View style={styles.listOptionLeft}>
                        <View
                          style={[
                            styles.radioOuter,
                            isSelected && styles.radioOuterSelected,
                          ]}
                        >
                          {isSelected && <View style={styles.radioInner} />}
                        </View>

                        <Text
                          style={[
                            styles.listOptionTitle,
                            isSelected && styles.listOptionTitleSelected,
                          ]}
                          numberOfLines={1}
                        >
                          {list.title}
                        </Text>

                        {list.is_default && (
                          <View style={styles.defaultTag}>
                            <Text style={styles.defaultTagText}>
                              Por defecto
                            </Text>
                          </View>
                        )}
                      </View>

                      <Text style={styles.listCountText}>
                        {list.item_count || 0}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

/**
 * Lanzador de prueba para Expo Go: permite simular la acción nativa "Compartir con -> MiraEsto"
 * desde cualquier red social (o pegando un link real copiado en el teléfono) antes de compilar el APK.
 */
export function ShareSimulatorLauncherModal({
  visible,
  onLaunchShare,
  onClose,
}) {
  const [rawInput, setRawInput] = useState(SAMPLE_EXTERNAL_SHARES[0].text);
  const [sourceApp, setSourceApp] = useState(SAMPLE_EXTERNAL_SHARES[0].app);
  const [errorMsg, setErrorMsg] = useState(null);

  const resetSimulatorDraft = useCallback(() => {
    setRawInput(SAMPLE_EXTERNAL_SHARES[0].text);
    setSourceApp(SAMPLE_EXTERNAL_SHARES[0].app);
    setErrorMsg(null);
  }, []);

  useEffect(() => {
    if (visible) {
      resetSimulatorDraft();
    }
  }, [visible, resetSimulatorDraft]);

  const handleDismissSimulator = () => {
    Keyboard.dismiss();
    resetSimulatorDraft();
    onClose();
  };

  const handleTrigger = () => {
    const ok = onLaunchShare(rawInput, {
      sourceAppLabel: sourceApp,
      simulatedExternalBackdrop: true,
    });
    if (!ok) {
      setErrorMsg('Ingresa o pega un texto con un link válido.');
      return;
    }
    Keyboard.dismiss();
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleDismissSimulator}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalRoot}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar simulador"
          style={styles.outsideDismissArea}
          onPress={handleDismissSimulator}
        />

        <View style={styles.simSheetCard}>
          <View style={styles.handleBar} />

          <View style={styles.headerRow}>
            <Text style={styles.popupTitle} numberOfLines={1}>
              Simular &quot;Compartir con...&quot;
            </Text>

            <View style={styles.headerActionsGroup}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cerrar simulador"
                onPress={handleDismissSimulator}
                style={({ pressed }) => [
                  styles.cancelIconBtn,
                  pressed && styles.btnPressed,
                ]}
              >
                <CloseIcon color="#374151" />
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Probar popup de compartir"
                disabled={!rawInput.trim()}
                onPress={handleTrigger}
                style={({ pressed }) => [
                  styles.saveIconBtn,
                  !rawInput.trim() && styles.btnDisabled,
                  pressed && rawInput.trim() && styles.btnPressed,
                ]}
              >
                <Text style={styles.simLaunchGlyph}>↗</Text>
              </Pressable>
            </View>
          </View>

          <Text style={styles.simSubtitle}>
            Elige un ejemplo o pega un link copiado desde otra app para ver cómo
            aparecerá el popup flotante sin abrir MiraEsto.
          </Text>

          <View style={styles.simChipsRow}>
            {SAMPLE_EXTERNAL_SHARES.map((sample) => (
              <Pressable
                key={sample.app}
                onPress={() => {
                  setErrorMsg(null);
                  setSourceApp(sample.app);
                  setRawInput(sample.text);
                }}
                style={({ pressed }) => [
                  styles.simSampleChip,
                  pressed && styles.btnPressed,
                ]}
              >
                <Text style={styles.simSampleChipText}>{sample.app}</Text>
              </Pressable>
            ))}
          </View>

          <TextInput
            style={styles.simInput}
            value={rawInput}
            onChangeText={(txt) => {
              setErrorMsg(null);
              setSourceApp(null);
              setRawInput(txt);
            }}
            placeholder="Pega aquí cualquier link o texto compartido..."
            placeholderTextColor="#9CA3AF"
            autoCapitalize="none"
            autoCorrect={false}
          />

          {errorMsg ? (
            <Text style={styles.simErrorText}>{errorMsg}</Text>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

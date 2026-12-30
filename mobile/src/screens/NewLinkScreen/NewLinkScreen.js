import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CloseIcon, SaveDiskIcon } from '../../components/ActionIcons/ActionIcons';
import FeedVideoCard from '../../components/FeedVideoCard/FeedVideoCard';
import ListSelect from '../../components/ListSelect/ListSelect';
import {
  addListItem,
  DEFAULT_LIST_ID,
  getDefaultListIdForActiveUser,
  getListsWithCounts,
  subscribeStore,
} from '../../services/feedService';
import { parseSharedInput } from '../../utils/linkParser';
import { useTheme } from '../../context/ThemeContext';
import { useLoading } from '../../context/LoadingContext';
import styles from './NewLinkScreen.styles';

export default function NewLinkScreen({ onLinkSaved, currentUser = null }) {
  const { colors } = useTheme();
  const { withLoader } = useLoading();
  const isGuest = !currentUser;
  const [lists, setLists] = useState(() => getListsWithCounts());
  const defaultListId = getDefaultListIdForActiveUser();
  const [selectedListId, setSelectedListId] = useState(defaultListId);

  const [rawUrl, setRawUrl] = useState('');
  const [debouncedUrl, setDebouncedUrl] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [customDescription, setCustomDescription] = useState('');
  const [resolvedMeta, setResolvedMeta] = useState(null);
  const [formError, setFormError] = useState(null);

  useEffect(() => {
    const unsubscribe = subscribeStore(() => {
      const updated = getListsWithCounts();
      setLists(updated);
      const nextDefault = isGuest ? defaultListId : DEFAULT_LIST_ID;
      setSelectedListId((prev) =>
        updated.some((l) => l.id === prev) ? prev : nextDefault
      );
    });
    return unsubscribe;
  }, [isGuest, defaultListId]);

  useEffect(() => {
    setResolvedMeta(null);
    const timer = setTimeout(() => {
      setDebouncedUrl(rawUrl.trim());
    }, 420);
    return () => clearTimeout(timer);
  }, [rawUrl]);

  const parsedImmediate = useMemo(() => parseSharedInput(rawUrl), [rawUrl]);
  const parsedPreview = useMemo(
    () => parseSharedInput(debouncedUrl),
    [debouncedUrl]
  );

  const selectedList = useMemo(
    () => lists.find((l) => l.id === selectedListId) || lists[0],
    [lists, selectedListId]
  );

  const handleSave = async () => {
    setFormError(null);
    try {
      await withLoader('Guardando enlace...', () =>
        addListItem({
          rawUrl,
          listId: selectedListId,
          title: customTitle,
          description: customDescription,
          resolvedMeta,
        })
      );
      setRawUrl('');
      setDebouncedUrl('');
      setCustomTitle('');
      setCustomDescription('');
      setResolvedMeta(null);
      if (onLinkSaved) {
        onLinkSaved();
      }
    } catch (err) {
      setFormError(err?.message || 'No se pudo guardar el enlace.');
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 80}
    >
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 140 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
      <View
        style={[
          styles.formCard,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.fieldLabel, { color: colors.text }]}>
          Enlace para guardar
        </Text>
        <View style={styles.urlInputRow}>
          <TextInput
            style={[
              styles.textInput,
              styles.urlInput,
              {
                backgroundColor: colors.surfaceMuted,
                borderColor: colors.border,
                color: colors.text,
              },
            ]}
            value={rawUrl}
            onChangeText={(text) => {
              setFormError(null);
              setRawUrl(text);
            }}
            placeholder="https://..."
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
          />
          {rawUrl.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Limpiar enlace"
              onPress={() => {
                setRawUrl('');
                setDebouncedUrl('');
                setResolvedMeta(null);
              }}
              style={[
                styles.clearUrlBtn,
                {
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                },
              ]}
            >
              <CloseIcon color={colors.text} />
            </Pressable>
          )}
        </View>

        <Text
          style={[
            styles.fieldLabel,
            styles.fieldLabelSpacing,
            { color: colors.text },
          ]}
        >
          Guardar en lista
        </Text>
        {!isGuest && (
          <ListSelect
            lists={lists}
            selectedListId={selectedListId}
            onSelectList={setSelectedListId}
          />
        )}
        {isGuest && (
          <Text style={[styles.fieldLabelSpacing, { color: colors.textMuted }]}>
            Los links se guardan en tu lista predeterminada (modo invitado).
          </Text>
        )}

        <Text
          style={[
            styles.fieldLabel,
            styles.fieldLabelSpacing,
            { color: colors.text },
          ]}
        >
          Título opcional
        </Text>
        <TextInput
          style={[
            styles.textInput,
            {
              backgroundColor: colors.surfaceMuted,
              borderColor: colors.border,
              color: colors.text,
            },
          ]}
          value={customTitle}
          onChangeText={setCustomTitle}
          placeholder="Se detectará automáticamente si lo dejas vacío"
          placeholderTextColor={colors.textMuted}
        />

        <Text
          style={[
            styles.fieldLabel,
            styles.fieldLabelSpacing,
            { color: colors.text },
          ]}
        >
          Descripción corta opcional
        </Text>
        <TextInput
          style={[
            styles.textInput,
            {
              backgroundColor: colors.surfaceMuted,
              borderColor: colors.border,
              color: colors.text,
            },
          ]}
          value={customDescription}
          onChangeText={setCustomDescription}
          placeholder="Nota breve opcional"
          placeholderTextColor={colors.textMuted}
        />

        {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

        {/* Botón de guardar */}
        <View style={styles.actionsRow}>
          <View />

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Guardar link"
            disabled={!parsedImmediate.isValid}
            onPress={handleSave}
            style={({ pressed }) => [
              styles.saveIconBtn,
              { backgroundColor: colors.accent },
              !parsedImmediate.isValid && styles.saveBtnDisabled,
              pressed && parsedImmediate.isValid && styles.btnPressed,
            ]}
          >
            <SaveDiskIcon color={colors.accentText || '#FFFFFF'} />
          </Pressable>
        </View>
      </View>

      {parsedPreview.isValid && (
        <View style={styles.previewSection}>
          <Text style={[styles.previewHeader, { color: colors.textMuted }]}>
            Vista previa del enlace
          </Text>
          <FeedVideoCard
            key={`preview-${debouncedUrl}`}
            url={debouncedUrl}
            title={customTitle.trim() || null}
            description={customDescription.trim() || null}
            listTitle={selectedList?.title || 'Mi lista'}
            isDefaultList={selectedList?.is_default}
            onResolvedMeta={setResolvedMeta}
          />
        </View>
      )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import {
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
  buildCreateListItemPayload,
  DEFAULT_LIST_ID,
  getListsWithCounts,
  subscribeStore,
} from '../../services/feedService';
import { parseSharedInput } from '../../utils/linkParser';
import styles from './NewLinkScreen.styles';

export default function NewLinkScreen({ onLinkSaved }) {
  const [lists, setLists] = useState(() => getListsWithCounts());
  const [selectedListId, setSelectedListId] = useState(DEFAULT_LIST_ID);

  const [rawUrl, setRawUrl] = useState('');
  const [debouncedUrl, setDebouncedUrl] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [customDescription, setCustomDescription] = useState('');
  const [resolvedMeta, setResolvedMeta] = useState(null);
  const [showJsonPreview, setShowJsonPreview] = useState(false);
  const [formError, setFormError] = useState(null);

  useEffect(() => {
    const unsubscribe = subscribeStore(() => {
      const updated = getListsWithCounts();
      setLists(updated);
      setSelectedListId((prev) =>
        updated.some((l) => l.id === prev) ? prev : DEFAULT_LIST_ID
      );
    });
    return unsubscribe;
  }, []);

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

  const dbJsonPreview = useMemo(
    () =>
      buildCreateListItemPayload({
        rawUrl,
        listId: selectedListId,
        title: customTitle,
        description: customDescription,
        resolvedMeta,
      }),
    [rawUrl, selectedListId, customTitle, customDescription, resolvedMeta]
  );

  const handleSave = () => {
    setFormError(null);
    try {
      addListItem({
        rawUrl,
        listId: selectedListId,
        title: customTitle,
        description: customDescription,
        resolvedMeta,
      });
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
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.formCard}>
        <Text style={styles.fieldLabel}>Enlace para guardar</Text>
        <View style={styles.urlInputRow}>
          <TextInput
            style={[styles.textInput, styles.urlInput]}
            value={rawUrl}
            onChangeText={(text) => {
              setFormError(null);
              setRawUrl(text);
            }}
            placeholder="https://..."
            placeholderTextColor="#9CA3AF"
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
              style={styles.clearUrlBtn}
            >
              <CloseIcon color="#374151" />
            </Pressable>
          )}
        </View>

        <Text style={[styles.fieldLabel, styles.fieldLabelSpacing]}>
          Guardar en lista
        </Text>
        <ListSelect
          lists={lists}
          selectedListId={selectedListId}
          onSelectList={setSelectedListId}
        />

        <Text style={[styles.fieldLabel, styles.fieldLabelSpacing]}>
          Título opcional
        </Text>
        <TextInput
          style={styles.textInput}
          value={customTitle}
          onChangeText={setCustomTitle}
          placeholder="Se detectará automáticamente si lo dejas vacío"
          placeholderTextColor="#9CA3AF"
        />

        <Text style={[styles.fieldLabel, styles.fieldLabelSpacing]}>
          Descripción corta opcional
        </Text>
        <TextInput
          style={styles.textInput}
          value={customDescription}
          onChangeText={setCustomDescription}
          placeholder="Nota breve opcional"
          placeholderTextColor="#9CA3AF"
        />

        {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

        {/* Botones de acción solo con icono */}
        <View style={styles.actionsRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ver JSON de base de datos"
            onPress={() => setShowJsonPreview((prev) => !prev)}
            style={({ pressed }) => [
              styles.iconCircleBtn,
              showJsonPreview && styles.iconCircleBtnActive,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.bracesGlyph}>{'{ }'}</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Guardar link"
            disabled={!parsedImmediate.isValid}
            onPress={handleSave}
            style={({ pressed }) => [
              styles.saveIconBtn,
              !parsedImmediate.isValid && styles.saveBtnDisabled,
              pressed && parsedImmediate.isValid && styles.btnPressed,
            ]}
          >
            <SaveDiskIcon color="#FFFFFF" />
          </Pressable>
        </View>

        {showJsonPreview && (
          <View style={styles.jsonBox}>
            <Text style={styles.jsonTitle}>
              Payload JSON -> tabla list_items
            </Text>
            <Text style={styles.jsonCode}>
              {JSON.stringify(dbJsonPreview, null, 2)}
            </Text>
          </View>
        )}
      </View>

      {parsedPreview.isValid && (
        <View style={styles.previewSection}>
          <Text style={styles.previewHeader}>Vista previa del enlace</Text>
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
  );
}

import React, { useCallback, useEffect, useState } from 'react';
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
import ListSelect from '../ListSelect/ListSelect';
import {
  DEFAULT_LIST_ID,
  updateListItem,
} from '../../services/feedService';
import { useTheme } from '../../context/ThemeContext';
import { useLoading } from '../../context/LoadingContext';
import styles from './EditLinkSheet.styles';

export default function EditLinkSheet({
  visible,
  item,
  lists = [],
  onClose,
  onSaved,
}) {
  const { colors } = useTheme();
  const { withLoader } = useLoading();
  const [rawUrl, setRawUrl] = useState('');
  const [selectedListId, setSelectedListId] = useState(DEFAULT_LIST_ID);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [errorMsg, setErrorMsg] = useState(null);

  const resetFormState = useCallback(() => {
    setRawUrl(item?.url || '');
    setSelectedListId(item?.list_id || DEFAULT_LIST_ID);
    setTitle(item?.title || '');
    setDescription(item?.description || '');
    setErrorMsg(null);
  }, [item]);

  useEffect(() => {
    if (visible) {
      resetFormState();
    }
  }, [visible, resetFormState]);

  const handleDismissAndReset = () => {
    Keyboard.dismiss();
    resetFormState();
    onClose();
  };

  const handleSave = async () => {
    if (!item) return;
    setErrorMsg(null);
    try {
      const result = await withLoader('Guardando cambios...', () =>
        updateListItem(item.id, {
          rawUrl,
          listId: selectedListId,
          title,
          description,
        })
      );
      Keyboard.dismiss();
      if (onSaved) onSaved(result);
      onClose();
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo actualizar el enlace.');
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleDismissAndReset}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalRoot}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar edición"
          style={styles.outsideDismissArea}
          onPress={handleDismissAndReset}
        />

        <View
          style={[
            styles.sheetContainer,
            { backgroundColor: colors.surface },
          ]}
        >
          <View
            style={[styles.handleBar, { backgroundColor: colors.border }]}
          />

          <View style={styles.headerRow}>
            <Text style={[styles.sheetTitle, { color: colors.text }]} numberOfLines={1}>
              Editar link
            </Text>

            <View style={styles.headerActionsGroup}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancelar"
                onPress={handleDismissAndReset}
                style={({ pressed }) => [
                  styles.cancelIconBtn,
                  {
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.border,
                  },
                  pressed && styles.btnPressed,
                ]}
              >
                <CloseIcon color={colors.text} />
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Guardar cambios"
                onPress={handleSave}
                style={({ pressed }) => [
                  styles.saveIconBtn,
                  { backgroundColor: colors.accent },
                  pressed && styles.btnPressed,
                ]}
              >
                <SaveDiskIcon color={colors.accentText || '#FFFFFF'} />
              </Pressable>
            </View>
          </View>

          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={[styles.fieldLabel, styles.firstFieldLabel, { color: colors.text }]}>
              Enlace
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
              value={rawUrl}
              onChangeText={(txt) => {
                setErrorMsg(null);
                setRawUrl(txt);
              }}
              placeholder="https://..."
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
            />

            <Text style={[styles.fieldLabel, { color: colors.text }]}>Lista</Text>
            <ListSelect
              lists={lists}
              selectedListId={selectedListId}
              onSelectList={setSelectedListId}
            />

            <Text style={[styles.fieldLabel, { color: colors.text }]}>Título</Text>
            <TextInput
              style={[
                styles.textInput,
                {
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
              value={title}
              onChangeText={setTitle}
              placeholder="Automático si se deja vacío"
              placeholderTextColor={colors.textMuted}
            />

            <Text style={[styles.fieldLabel, { color: colors.text }]}>
              Descripción corta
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
              value={description}
              onChangeText={setDescription}
              placeholder="Nota breve opcional"
              placeholderTextColor={colors.textMuted}
            />

            {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

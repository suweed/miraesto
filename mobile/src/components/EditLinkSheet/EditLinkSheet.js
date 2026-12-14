import React, { useEffect, useState } from 'react';
import {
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
import styles from './EditLinkSheet.styles';

export default function EditLinkSheet({
  visible,
  item,
  lists = [],
  onClose,
  onSaved,
}) {
  const [rawUrl, setRawUrl] = useState('');
  const [selectedListId, setSelectedListId] = useState(DEFAULT_LIST_ID);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [errorMsg, setErrorMsg] = useState(null);

  useEffect(() => {
    if (item) {
      setRawUrl(item.url || '');
      setSelectedListId(item.list_id || DEFAULT_LIST_ID);
      setTitle(item.title || '');
      setDescription(item.description || '');
      setErrorMsg(null);
    }
  }, [item, visible]);

  const handleSave = () => {
    if (!item) return;
    setErrorMsg(null);
    try {
      const result = updateListItem(item.id, {
        rawUrl,
        listId: selectedListId,
        title,
        description,
      });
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
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalRoot}
      >
        <Pressable style={styles.backdrop} onPress={onClose} />

        <View style={styles.sheetContainer}>
          <View style={styles.handleBar} />

          <View style={styles.headerRow}>
            <Text style={styles.sheetTitle}>Editar link</Text>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={[styles.fieldLabel, styles.firstFieldLabel]}>
              Enlace
            </Text>
            <TextInput
              style={styles.textInput}
              value={rawUrl}
              onChangeText={(txt) => {
                setErrorMsg(null);
                setRawUrl(txt);
              }}
              placeholder="https://..."
              placeholderTextColor="#9CA3AF"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
            />

            <Text style={styles.fieldLabel}>Lista</Text>
            <ListSelect
              lists={lists}
              selectedListId={selectedListId}
              onSelectList={setSelectedListId}
            />

            <Text style={styles.fieldLabel}>Título</Text>
            <TextInput
              style={styles.textInput}
              value={title}
              onChangeText={setTitle}
              placeholder="Automático si se deja vacío"
              placeholderTextColor="#9CA3AF"
            />

            <Text style={styles.fieldLabel}>Descripción corta</Text>
            <TextInput
              style={styles.textInput}
              value={description}
              onChangeText={setDescription}
              placeholder="Nota breve opcional"
              placeholderTextColor="#9CA3AF"
            />

            {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

            {/* Acciones solo con icono: Cancelar (✕) y Guardar (✓) */}
            <View style={styles.buttonsRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancelar"
                onPress={onClose}
                style={({ pressed }) => [
                  styles.cancelIconBtn,
                  pressed && styles.btnPressed,
                ]}
              >
                <CloseIcon color="#374151" />
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Guardar cambios"
                onPress={handleSave}
                style={({ pressed }) => [
                  styles.saveIconBtn,
                  pressed && styles.btnPressed,
                ]}
              >
                <SaveDiskIcon color="#FFFFFF" />
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

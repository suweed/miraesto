import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CloseIcon, SaveDiskIcon } from '../ActionIcons/ActionIcons';
import styles from './ListFormSheet.styles';

/**
 * Modal deslizable desde abajo para Crear o Editar una lista.
 * Botones de acción exclusivamente con icono (Cancelar ✕ y Guardar ✓).
 */
export default function ListFormSheet({
  visible,
  editingList = null,
  onSubmit,
  onClose,
}) {
  const [title, setTitle] = useState('');
  const [errorMsg, setErrorMsg] = useState(null);

  const isEditMode = Boolean(editingList);

  useEffect(() => {
    if (visible) {
      setTitle(editingList ? editingList.title : '');
      setErrorMsg(null);
    }
  }, [visible, editingList]);

  const handleSave = () => {
    setErrorMsg(null);
    try {
      onSubmit(title);
      setTitle('');
      onClose();
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo guardar la lista.');
    }
  };

  const canSave = Boolean(title.trim());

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

          <Text style={styles.sheetTitle}>
            {isEditMode ? 'Editar lista' : 'Nueva lista'}
          </Text>

          <Text style={styles.fieldLabel}>Nombre</Text>
          <TextInput
            style={styles.textInput}
            value={title}
            onChangeText={(txt) => {
              setErrorMsg(null);
              setTitle(txt);
            }}
            placeholder="Nombre de la lista..."
            placeholderTextColor="#9CA3AF"
            autoFocus
            onSubmitEditing={() => {
              if (canSave) handleSave();
            }}
          />

          {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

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
              accessibilityLabel={isEditMode ? 'Guardar edición' : 'Crear lista'}
              disabled={!canSave}
              onPress={handleSave}
              style={({ pressed }) => [
                styles.saveIconBtn,
                isEditMode && styles.saveIconBtnEdit,
                !canSave && styles.saveBtnDisabled,
                pressed && canSave && styles.btnPressed,
              ]}
            >
              <SaveDiskIcon color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

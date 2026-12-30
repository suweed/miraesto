import React, { useCallback, useEffect, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CloseIcon, SaveDiskIcon } from '../ActionIcons/ActionIcons';
import styles from './ListFormSheet.styles';

/**
 * Modal deslizable desde abajo para Crear o Editar una lista.
 * Cuando hay sesión iniciada permite marcarla como compartida e invitar amigos registrados.
 */
export default function ListFormSheet({
  visible,
  editingList = null,
  isAuthenticated = false,
  availableFriends = [],
  onSubmit,
  onClose,
}) {
  const [title, setTitle] = useState('');
  const [isShared, setIsShared] = useState(false);
  const [selectedFriendIds, setSelectedFriendIds] = useState([]);
  const [errorMsg, setErrorMsg] = useState(null);

  const isEditMode = Boolean(editingList);

  const resetFormState = useCallback(() => {
    setTitle(editingList ? editingList.title : '');
    setIsShared(Boolean(editingList?.is_shared));
    setSelectedFriendIds([]);
    setErrorMsg(null);
  }, [editingList]);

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

  const toggleFriend = (uid) => {
    setSelectedFriendIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSave = async () => {
    setErrorMsg(null);
    try {
      await onSubmit({
        title,
        isShared: isAuthenticated ? isShared : false,
        invitedUserIds:
          !isEditMode && isAuthenticated && isShared ? selectedFriendIds : [],
      });
      Keyboard.dismiss();
      setTitle('');
      setSelectedFriendIds([]);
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
      onRequestClose={handleDismissAndReset}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalRoot}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar formulario"
          style={styles.outsideDismissArea}
          onPress={handleDismissAndReset}
        />

        <View style={styles.sheetContainer}>
          <View style={styles.handleBar} />

          <View style={styles.headerRow}>
            <Text style={styles.sheetTitle} numberOfLines={1}>
              {isEditMode ? 'Editar lista' : 'Nueva lista'}
            </Text>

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
                accessibilityLabel={
                  isEditMode ? 'Guardar edición' : 'Crear lista'
                }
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

          {isAuthenticated && (
            <>
              <View style={styles.shareToggleRow}>
                <View style={styles.shareToggleLeft}>
                  <Text style={styles.shareToggleTitle}>
                    Lista compartida con amigos
                  </Text>
                  <Text style={styles.shareToggleSub}>
                    Todos los invitados pueden ver y agregar links; cada uno
                    edita/elimina solo los suyos.
                  </Text>
                </View>
                <Switch
                  value={isShared}
                  onValueChange={(val) => {
                    setIsShared(val);
                    if (!val) setSelectedFriendIds([]);
                  }}
                  trackColor={{ false: '#D1D5DB', true: '#93C5FD' }}
                  thumbColor={isShared ? '#2563EB' : '#F9FAFB'}
                />
              </View>

              {!isEditMode && isShared && availableFriends.length > 0 && (
                <View style={styles.friendsSection}>
                  <Text style={styles.fieldLabel}>
                    Invitar amigos registrados
                  </Text>
                  <View style={styles.friendsChipsWrap}>
                    {availableFriends.map((friend) => {
                      const active = selectedFriendIds.includes(friend.id);
                      return (
                        <Pressable
                          key={friend.id}
                          onPress={() => toggleFriend(friend.id)}
                          style={[
                            styles.friendChip,
                            active && styles.friendChipSelected,
                          ]}
                        >
                          <Text
                            style={[
                              styles.friendChipText,
                              active && styles.friendChipTextSelected,
                            ]}
                          >
                            {active
                              ? `@${friend.username} ✕`
                              : `+ @${friend.username}`}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}
            </>
          )}

          {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

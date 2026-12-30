import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import styles from './ListSelect.styles';

export default function ListSelect({
  lists = [],
  selectedListId,
  onSelectList,
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);

  const selectedList = useMemo(
    () => lists.find((l) => l.id === selectedListId) || lists[0] || null,
    [lists, selectedListId]
  );

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Seleccionar lista"
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.selectTrigger,
          {
            backgroundColor: colors.surfaceMuted,
            borderColor: colors.border,
          },
          pressed && styles.selectTriggerPressed,
        ]}
      >
        <View style={styles.selectValueRow}>
          <Text
            style={[styles.selectValueText, { color: colors.text }]}
            numberOfLines={1}
          >
            {selectedList ? selectedList.title : 'Mi lista'}
          </Text>
          {selectedList?.is_default && (
            <View
              style={[
                styles.defaultTag,
                { backgroundColor: colors.accentSoft },
              ]}
            >
              <Text style={[styles.defaultTagText, { color: colors.accent }]}>
                Por defecto
              </Text>
            </View>
          )}
        </View>
        <Text style={[styles.chevron, { color: colors.textMuted }]}>▾</Text>
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setOpen(false)}
        >
          <Pressable
            style={[
              styles.dropdownSheet,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth: 1,
              },
            ]}
            onPress={() => {}}
          >
            <Text style={[styles.dropdownHeader, { color: colors.textMuted }]}>
              Selecciona una lista
            </Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              {lists.map((list) => {
                const isSelected = list.id === selectedList?.id;
                return (
                  <Pressable
                    key={list.id}
                    onPress={() => {
                      onSelectList(list.id);
                      setOpen(false);
                    }}
                    style={[
                      styles.optionRow,
                      isSelected && [
                        styles.optionRowSelected,
                        { backgroundColor: colors.accentSoft },
                      ],
                    ]}
                  >
                    <View style={styles.optionLeft}>
                      <Text
                        style={[
                          styles.optionTitle,
                          { color: colors.text },
                          isSelected && [
                            styles.optionTitleSelected,
                            { color: colors.accent },
                          ],
                        ]}
                        numberOfLines={1}
                      >
                        {list.title}
                      </Text>
                      {list.is_default && (
                        <View
                          style={[
                            styles.defaultTag,
                            { backgroundColor: colors.accentSoft },
                          ]}
                        >
                          <Text
                            style={[
                              styles.defaultTagText,
                              { color: colors.accent },
                            ]}
                          >
                            Por defecto
                          </Text>
                        </View>
                      )}
                    </View>
                    {isSelected && (
                      <Text
                        style={[styles.checkMark, { color: colors.accent }]}
                      >
                        ✓
                      </Text>
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

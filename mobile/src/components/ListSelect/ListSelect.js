import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import styles from './ListSelect.styles';

export default function ListSelect({
  lists = [],
  selectedListId,
  onSelectList,
}) {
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
          pressed && styles.selectTriggerPressed,
        ]}
      >
        <View style={styles.selectValueRow}>
          <Text style={styles.selectValueText} numberOfLines={1}>
            {selectedList ? selectedList.title : 'Mi lista'}
          </Text>
          {selectedList?.is_default && (
            <View style={styles.defaultTag}>
              <Text style={styles.defaultTagText}>Por defecto</Text>
            </View>
          )}
        </View>
        <Text style={styles.chevron}>▾</Text>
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
          <Pressable style={styles.dropdownSheet} onPress={() => {}}>
            <Text style={styles.dropdownHeader}>Selecciona una lista</Text>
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
                      isSelected && styles.optionRowSelected,
                    ]}
                  >
                    <View style={styles.optionLeft}>
                      <Text
                        style={[
                          styles.optionTitle,
                          isSelected && styles.optionTitleSelected,
                        ]}
                        numberOfLines={1}
                      >
                        {list.title}
                      </Text>
                      {list.is_default && (
                        <View style={styles.defaultTag}>
                          <Text style={styles.defaultTagText}>Por defecto</Text>
                        </View>
                      )}
                    </View>
                    {isSelected && <Text style={styles.checkMark}>✓</Text>}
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

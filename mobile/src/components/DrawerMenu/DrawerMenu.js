import React from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import styles from './DrawerMenu.styles';

export const MENU_SECTIONS = [
  { key: 'home', label: 'Inicio' },
  { key: 'new_link', label: 'Nuevo link' },
  { key: 'lists', label: 'Listas' },
];

const ACTIVE_COLOR = '#2563EB';
const INACTIVE_COLOR = '#475569';

function MenuSectionIcon({ sectionKey, active }) {
  const color = active ? ACTIVE_COLOR : INACTIVE_COLOR;

  if (sectionKey === 'home') {
    return (
      <View style={styles.menuIconWrap}>
        <View style={styles.homeIconBox}>
          <View style={[styles.homeRoof, { borderColor: color }]} />
          <View style={[styles.homeBase, { borderColor: color }]} />
        </View>
      </View>
    );
  }

  if (sectionKey === 'new_link') {
    return (
      <View style={styles.menuIconWrap}>
        <View style={[styles.plusBox, { borderColor: color }]}>
          <View style={[styles.plusBarH, { backgroundColor: color }]} />
          <View style={[styles.plusBarV, { backgroundColor: color }]} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.menuIconWrap}>
      <View style={styles.listIconBox}>
        <View style={[styles.listIconLine, { backgroundColor: color }]} />
        <View style={[styles.listIconLine, { backgroundColor: color }]} />
        <View
          style={[
            styles.listIconLine,
            styles.listIconLineShort,
            { backgroundColor: color },
          ]}
        />
      </View>
    </View>
  );
}

export function HamburgerButton({ onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Abrir menú principal"
      onPress={onPress}
      style={({ pressed }) => [
        styles.hamburgerBtn,
        pressed && styles.hamburgerBtnPressed,
      ]}
    >
      <View style={styles.hamburgerBar} />
      <View style={styles.hamburgerBar} />
      <View style={styles.hamburgerBar} />
    </Pressable>
  );
}

export default function DrawerMenu({
  visible,
  activeSection,
  onSelectSection,
  onOpenShareSimulator,
  onClose,
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlayRoot}>
        <Pressable style={styles.backdrop} onPress={onClose} />

        <View style={styles.drawerPanel}>
          <View>
            <View style={styles.drawerHeader}>
              <Text style={styles.drawerBrand}>MiraEsto</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cerrar menú"
                onPress={onClose}
                style={styles.closeBtn}
              >
                <Text style={styles.closeGlyph}>✕</Text>
              </Pressable>
            </View>

            <View style={styles.menuList}>
              {MENU_SECTIONS.map((section) => {
                const isActive = activeSection === section.key;
                return (
                  <Pressable
                    key={section.key}
                    onPress={() => {
                      onSelectSection(section.key);
                      onClose();
                    }}
                    style={({ pressed }) => [
                      styles.menuItem,
                      pressed && styles.menuItemPressed,
                    ]}
                  >
                    <MenuSectionIcon
                      sectionKey={section.key}
                      active={isActive}
                    />
                    <Text
                      style={[
                        styles.menuItemLabel,
                        isActive && styles.menuItemLabelActive,
                      ]}
                    >
                      {section.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.drawerFooterBox}>
            {onOpenShareSimulator ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Probar Compartir con MiraEsto"
                onPress={() => {
                  onClose();
                  onOpenShareSimulator();
                }}
                style={({ pressed }) => [
                  styles.shareSimBtn,
                  pressed && styles.menuItemPressed,
                ]}
              >
                <Text style={styles.shareSimBtnText}>
                  Probar &quot;Compartir con...&quot;
                </Text>
              </Pressable>
            ) : null}
            <Text style={styles.drawerFooterNote}>Modo local · Pre-API</Text>
          </View>
        </View>
      </View>
    </Modal>
  );
}

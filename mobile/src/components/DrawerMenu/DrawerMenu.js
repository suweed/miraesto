import React from 'react';
import { Image, Modal, Pressable, Text, View } from 'react-native';
import { BellIcon, UserIcon, UsersIcon } from '../ActionIcons/ActionIcons';
import { useTheme } from '../../context/ThemeContext';
import styles from './DrawerMenu.styles';

export const BASE_MENU_SECTIONS = [
  { key: 'home', label: 'Inicio' },
  { key: 'new_link', label: 'Nuevo link' },
  { key: 'lists', label: 'Listas' },
  { key: 'friends', label: 'Amigos' },
  { key: 'notifications', label: 'Notificaciones' },
];

const ACTIVE_COLOR = '#10B981';
const INACTIVE_COLOR = '#6B7280';

function MenuSectionIcon({ sectionKey, active, activeColor = ACTIVE_COLOR, inactiveColor = INACTIVE_COLOR }) {
  const color = active ? activeColor : inactiveColor;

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

  if (sectionKey === 'auth' || sectionKey === 'account') {
    return (
      <View style={styles.menuIconWrap}>
        <UserIcon color={color} />
      </View>
    );
  }

  if (sectionKey === 'friends') {
    return (
      <View style={styles.menuIconWrap}>
        <UsersIcon color={color} />
      </View>
    );
  }

  if (sectionKey === 'notifications') {
    return (
      <View style={styles.menuIconWrap}>
        <BellIcon color={color} />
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
  const { colors } = useTheme();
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
      <View style={[styles.hamburgerBar, { backgroundColor: colors.icon }]} />
      <View style={[styles.hamburgerBar, { backgroundColor: colors.icon }]} />
      <View style={[styles.hamburgerBar, { backgroundColor: colors.icon }]} />
    </Pressable>
  );
}

export default function DrawerMenu({
  visible,
  activeSection,
  currentUser = null,
  pendingInvitesCount = 0,
  pendingFriendInvitesCount = 0,
  unreadNotificationsCount = 0,
  onSelectSection,
  onOpenShareSimulator,
  onClose,
}) {
  const { isDark, colors } = useTheme();
  // Sin sesión solo se muestra Inicio; Nuevo link, Listas y Amigos requieren sesión
  const menuSections = currentUser
    ? BASE_MENU_SECTIONS
    : BASE_MENU_SECTIONS.filter((s) => s.key === 'home');

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlayRoot}>
        <Pressable style={styles.backdrop} onPress={onClose} />

        <View
          style={[
            styles.drawerPanel,
            { backgroundColor: colors.surface },
          ]}
        >
          <View>
            <View
              style={[
                styles.drawerHeader,
                { borderBottomColor: colors.border },
              ]}
            >
              <Image
                source={
                  isDark
                    ? require('../../../assets/logo-dark.png')
                    : require('../../../assets/logo-light.png')
                }
                style={styles.drawerLogo}
                resizeMode="contain"
                accessibilityLabel="MiraEsto"
              />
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
              {menuSections.map((section) => {
                const isActive = activeSection === section.key;
                const badgeCount =
                  section.key === 'lists'
                    ? pendingInvitesCount
                    : section.key === 'friends'
                      ? pendingFriendInvitesCount
                      : section.key === 'notifications'
                        ? unreadNotificationsCount
                        : 0;
                const showInviteDot = badgeCount > 0;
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
                      activeColor={colors.accent}
                      inactiveColor={colors.textMuted}
                    />
                    <Text
                      style={[
                        styles.menuItemLabel,
                        isDark && { color: colors.textSecondary },
                        isActive && [
                          styles.menuItemLabelActive,
                          { color: colors.accent },
                        ],
                      ]}
                    >
                      {section.label}
                    </Text>
                    {showInviteDot && (
                      <View
                        style={[
                          styles.inviteBadge,
                          { backgroundColor: colors.accent },
                        ]}
                      >
                        <Text
                          style={[
                            styles.inviteBadgeText,
                            { color: colors.accentText || '#FFFFFF' },
                          ]}
                        >
                          {badgeCount}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.drawerFooterBox}>
            {currentUser ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Cuenta de ${currentUser.username}`}
                onPress={() => {
                  onClose();
                  onSelectSection('account');
                }}
                style={({ pressed }) => [
                  styles.footerAuthBtn,
                  activeSection === 'account' && [
                    styles.footerAuthBtnActive,
                    { backgroundColor: colors.accentSoft },
                  ],
                  pressed && styles.btnPressed,
                ]}
              >
                <UserIcon color={colors.accent} />
                <Text
                  style={[
                    styles.footerAuthLabel,
                    { color: colors.accent, fontWeight: '800' },
                  ]}
                  numberOfLines={1}
                >
                  {`@${currentUser.username}`}
                </Text>
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Iniciar sesión / Registro"
                onPress={() => {
                  onClose();
                  onSelectSection('auth');
                }}
                style={({ pressed }) => [
                  styles.footerAuthBtn,
                  activeSection === 'auth' && [
                    styles.footerAuthBtnActive,
                    { backgroundColor: colors.accentSoft },
                  ],
                  pressed && styles.btnPressed,
                ]}
              >
                <UserIcon
                  color={
                    activeSection === 'auth' ? colors.accent : colors.textMuted
                  }
                />
                <Text
                  style={[
                    styles.footerAuthLabel,
                    {
                      color:
                        activeSection === 'auth'
                          ? colors.accent
                          : colors.textSecondary,
                    },
                  ]}
                >
                  Iniciar sesión / Registro
                </Text>
              </Pressable>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

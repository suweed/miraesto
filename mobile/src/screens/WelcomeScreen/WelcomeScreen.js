import React from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import styles from './WelcomeScreen.styles';

const FEATURES = [
  {
    color: '#2563EB',
    text: 'Guarda videos y links de YouTube, Facebook, TikTok, Instagram, X y Reddit.',
  },
  {
    color: '#4F46E5',
    text: 'Organiza listas personales o compártelas con tus amigos.',
  },
  {
    color: '#DC2626',
    text: 'Recibe alertas push y míralos rápido en burbujas flotantes.',
  },
];

export default function WelcomeScreen({ onLoginPress, onRegisterPress }) {
  const { isDark, colors } = useTheme();
  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Image
          source={
            isDark
              ? require('../../../assets/logo-dark.png')
              : require('../../../assets/logo-light.png')
          }
          style={styles.logoImage}
          resizeMode="contain"
          accessibilityLabel="MiraEsto"
        />

        <Text style={[styles.title, { color: colors.text }]}>MiraEsto</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Tu feed personal de videos guardados para ver después o compartir con
          tus amigos.
        </Text>

        <View style={styles.featuresList}>
          {FEATURES.map((feat, idx) => (
            <View
              key={idx}
              style={[
                styles.featureRow,
                {
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                },
              ]}
            >
              <View
                style={[styles.featureDot, { backgroundColor: feat.color }]}
              />
              <Text style={[styles.featureText, { color: colors.text }]}>
                {feat.text}
              </Text>
            </View>
          ))}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Iniciar sesión"
          onPress={onLoginPress}
          style={({ pressed }) => [
            styles.primaryBtn,
            { backgroundColor: colors.accent },
            pressed && styles.btnPressed,
          ]}
        >
          <Text
            style={[
              styles.primaryBtnText,
              { color: colors.accentText || '#FFFFFF' },
            ]}
          >
            Iniciar sesión
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Crear cuenta"
          onPress={onRegisterPress}
          style={({ pressed }) => [
            styles.secondaryBtn,
            {
              backgroundColor: colors.surfaceMuted,
              borderColor: colors.border,
            },
            pressed && styles.btnPressed,
          ]}
        >
          <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
            Crear cuenta
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

import React, { useMemo, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import {
  Platform,
  Pressable,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import DynamicVideoCard from './src/components/DynamicVideoCard';
import { parseSharedInput } from './src/utils/linkParser';

const SAMPLE_INPUTS = [
  {
    id: 'c_opengraph',
    group: 'C',
    platform: 'other',
    label: 'C · OpenGraph (Web)',
    raw: 'https://github.com/expo/expo',
    fallbackTitle: null,
  },
  {
    id: 'fbk_blocked',
    group: 'FALLBACK',
    platform: 'other',
    label: 'Fallback · Bloqueado / Sin meta',
    raw: 'https://example.com/video-restringido-solo-en-app',
    fallbackTitle: null,
  },
  {
    id: 'b_vimeo',
    group: 'B',
    platform: 'other',
    label: 'B · Vimeo',
    raw: 'https://vimeo.com/76979871',
    fallbackTitle: null,
  },
  {
    id: 'b_dailymotion',
    group: 'B',
    platform: 'other',
    label: 'B · Dailymotion',
    raw: 'https://www.dailymotion.com/video/x7tgad0',
    fallbackTitle: null,
  },
  {
    id: 'b_ted',
    group: 'B',
    platform: 'other',
    label: 'B · TED Talk',
    raw: 'https://www.ted.com/talks/sir_ken_robinson_do_schools_kill_creativity',
    fallbackTitle: null,
  },
  {
    id: 'tt_video',
    group: 'A',
    platform: 'tiktok',
    label: 'A · TikTok',
    raw: 'https://www.tiktok.com/@scout2015/video/6718335390845095173',
    fallbackTitle: null,
  },
  {
    id: 'ig_reel',
    group: 'A',
    platform: 'instagram',
    label: 'A · Instagram',
    raw: 'https://www.instagram.com/reel/CxOWiQNP2MO/?igsh=MzRlODBiNWFlZA==',
    fallbackTitle: null,
  },
  {
    id: 'x_share',
    group: 'A',
    platform: 'x',
    label: 'A · X',
    raw: 'https://x.com/SpaceX/status/1845542074609004971?s=46',
    fallbackTitle: 'Mechazilla has caught the Super Heavy booster! — SpaceX',
  },
  {
    id: 'fb_share',
    group: 'A',
    platform: 'facebook',
    label: 'A · Facebook',
    raw: 'https://www.facebook.com/share/v/1ARmNukVU4/',
    fallbackTitle: null,
  },
  {
    id: 'yt_share',
    group: 'A',
    platform: 'youtube',
    label: 'A · YouTube',
    raw: 'https://youtu.be/4ru1SPdDRQw?si=W4TXwWI56GoqWFNi',
    fallbackTitle:
      '失敗すれば人類滅亡。全力疾走で使徒をキャッチ🏃💨 | ヱヴァンゲリヲン新劇場版:破 | Netflix Japan',
  },
];

const CHIP_COLORS = {
  tiktok: '#111827',
  instagram: '#E1306C',
  x: '#0F172A',
  facebook: '#1877F2',
  youtube: '#DC2626',
  other: '#0D9488',
  groupC: '#4F46E5',
  groupFallback: '#475569',
};

export default function App() {
  const [selectedPresetId, setSelectedPresetId] = useState('c_opengraph');
  const [inputText, setInputText] = useState(SAMPLE_INPUTS[0].raw);
  const [extraFeedItems, setExtraFeedItems] = useState([]);

  const parsedCurrent = useMemo(() => {
    const preset = SAMPLE_INPUTS.find((p) => p.raw === inputText.trim());
    const result = parseSharedInput(inputText);
    return {
      ...result,
      fallbackTitle: preset ? preset.fallbackTitle : null,
    };
  }, [inputText]);

  const handleSelectPreset = (preset) => {
    setSelectedPresetId(preset.id);
    setInputText(preset.raw);
  };

  const handleAddToMiniFeed = () => {
    if (!parsedCurrent.isValid) return;
    setExtraFeedItems((prev) => [
      {
        ...parsedCurrent,
        feedKey: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      },
      ...prev,
    ]);
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Encabezado */}
        <Text style={styles.headerTitle}>MiraEsto — Pipeline Completo</Text>
        <Text style={styles.headerSubtitle}>
          Camino A (5 grandes) -> Camino B (oEmbed) -> Camino C (OpenGraph) -> Fallback directo a origen.
        </Text>

        {/* Selector rápido de todos los caminos */}
        <Text style={styles.sectionLabel}>Pruebas rápidas (Caminos C, Fallback, B y A)</Text>
        <View style={styles.chipsRow}>
          {SAMPLE_INPUTS.map((preset) => {
            const active = selectedPresetId === preset.id && inputText === preset.raw;
            const activeBg =
              preset.group === 'C'
                ? CHIP_COLORS.groupC
                : preset.group === 'FALLBACK'
                ? CHIP_COLORS.groupFallback
                : CHIP_COLORS[preset.platform] || '#0D9488';
            return (
              <Pressable
                key={preset.id}
                style={[
                  styles.chip,
                  preset.group === 'B' && !active && styles.chipCaminoBIdle,
                  preset.group === 'C' && !active && styles.chipCaminoCIdle,
                  preset.group === 'FALLBACK' && !active && styles.chipFallbackIdle,
                  active && { backgroundColor: activeBg, borderColor: activeBg },
                ]}
                onPress={() => handleSelectPreset(preset)}
              >
                <Text
                  style={[
                    styles.chipText,
                    preset.group === 'B' && !active && styles.chipTextCaminoBIdle,
                    preset.group === 'C' && !active && styles.chipTextCaminoCIdle,
                    preset.group === 'FALLBACK' && !active && styles.chipTextFallbackIdle,
                    active && styles.chipTextActive,
                  ]}
                >
                  {preset.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Entrada editable */}
        <View style={styles.inputCard}>
          <Text style={styles.inputLabel}>
            Pega un link de otra red con oEmbed (Vimeo, Dailymotion, TED, SoundCloud, Spotify...) o de las 5 grandes:
          </Text>
          <TextInput
            style={styles.textInput}
            value={inputText}
            onChangeText={(txt) => {
              setSelectedPresetId('custom');
              setInputText(txt);
            }}
            placeholder="Pega aquí cualquier URL para probar Camino A -> Camino B..."
            placeholderTextColor="#9CA3AF"
            multiline
            autoCapitalize="none"
            autoCorrect={false}
          />
          <View style={styles.inputActions}>
            <Pressable
              style={styles.clearBtn}
              onPress={() => {
                setSelectedPresetId('custom');
                setInputText('');
              }}
            >
              <Text style={styles.clearBtnText}>Limpiar</Text>
            </Pressable>

            <Pressable
              style={[
                styles.addFeedBtn,
                !parsedCurrent.isValid && styles.addFeedBtnDisabled,
              ]}
              disabled={!parsedCurrent.isValid}
              onPress={handleAddToMiniFeed}
            >
              <Text style={styles.addFeedBtnText}>+ Apilar abajo en el feed</Text>
            </Pressable>
          </View>
        </View>

        {/* Tarjeta dinámica resultante */}
        <Text style={styles.sectionLabel}>Vista previa de tarjeta en el Feed</Text>
        {parsedCurrent.isValid ? (
          <DynamicVideoCard
            key={`${parsedCurrent.platform}-${parsedCurrent.originalUrl}-${parsedCurrent.inputKind}`}
            item={parsedCurrent}
          />
        ) : (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{parsedCurrent.error}</Text>
          </View>
        )}

        {/* Mini-feed apilado */}
        {extraFeedItems.length > 0 && (
          <View style={styles.feedSection}>
            <View style={styles.feedHeaderRow}>
              <Text style={styles.sectionLabel}>
                Mini-Feed apilado ({extraFeedItems.length})
              </Text>
              <Pressable onPress={() => setExtraFeedItems([])}>
                <Text style={styles.resetFeedText}>Vaciar</Text>
              </Pressable>
            </View>
            {extraFeedItems.map((feedItem) => (
              <DynamicVideoCard key={feedItem.feedKey} item={feedItem} />
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const TOP_SAFE_PADDING =
  Platform.OS === 'android' ? (RNStatusBar.currentHeight || 28) + 12 : 54;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  scrollContent: {
    paddingTop: TOP_SAFE_PADDING,
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#111827',
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#4B5563',
    marginTop: 4,
    marginBottom: 16,
    lineHeight: 20,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#374151',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 8,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  chip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipCaminoBIdle: {
    borderColor: '#0D9488',
    backgroundColor: '#F0FDFA',
  },
  chipCaminoCIdle: {
    borderColor: '#4F46E5',
    backgroundColor: '#EEF2FF',
  },
  chipFallbackIdle: {
    borderColor: '#64748B',
    backgroundColor: '#F1F5F9',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
  },
  chipTextCaminoBIdle: {
    color: '#0F766E',
  },
  chipTextCaminoCIdle: {
    color: '#4338CA',
  },
  chipTextFallbackIdle: {
    color: '#475569',
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  inputCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 18,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4B5563',
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: '#111827',
    minHeight: 62,
    textAlignVertical: 'top',
  },
  inputActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  clearBtn: {
    paddingVertical: 7,
    paddingHorizontal: 10,
  },
  clearBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6B7280',
  },
  addFeedBtn: {
    backgroundColor: '#2563EB',
    borderRadius: 9,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  addFeedBtnDisabled: {
    opacity: 0.45,
  },
  addFeedBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  errorBox: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 13,
    fontWeight: '500',
  },
  feedSection: {
    marginTop: 8,
  },
  feedHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  resetFeedText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#DC2626',
    marginBottom: 8,
  },
});

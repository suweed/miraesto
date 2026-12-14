import React, { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import DynamicMediaPlayer from '../DynamicMediaPlayer/DynamicMediaPlayer';
import { formatIsoDateShortEs } from '../FeedFilterSheet/FeedFilterSheet';
import useResolvedMedia from '../../hooks/useResolvedMedia';
import styles from './FeedVideoCard.styles';

function IconActionButton({ onPress, primary = false, accessibilityLabel, children }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [
        styles.iconBtn,
        primary && styles.iconBtnPrimary,
        pressed && styles.iconBtnPressed,
      ]}
    >
      {children}
    </Pressable>
  );
}

function ShareIcon() {
  return (
    <View style={styles.shareIconBox}>
      <View style={[styles.shareLine, styles.shareLineTop]} />
      <View style={[styles.shareLine, styles.shareLineBottom]} />
      <View style={[styles.shareNode, styles.shareNodeLeft]} />
      <View style={[styles.shareNode, styles.shareNodeTopRight]} />
      <View style={[styles.shareNode, styles.shareNodeBottomRight]} />
    </View>
  );
}

export default function FeedVideoCard({
  url,
  title: customTitle = null,
  description: customDescription = null,
  listTitle = null,
  isDefaultList = false,
  createdAt = null,
  onResolvedMeta = null,
}) {
  const {
    item,
    theme,
    metadata,
    oembedState,
    resolvedUrl,
    resolvedMediaId,
    igMediaType,
    resolveStage,
    isVertical,
    loadingMeta,
    isPreloadedEmbedPlatform,
    markEmbedRestricted,
    handleWebViewRedirectCheck,
  } = useResolvedMedia(url, customTitle);

  const [isPlayingInline, setIsPlayingInline] = useState(false);
  const [thumbLoadFailed, setThumbLoadFailed] = useState(false);

  const isResolvingInitial = loadingMeta || oembedState.searching;

  useEffect(() => {
    if (!onResolvedMeta || !item.isValid || isResolvingInitial) return;
    onResolvedMeta({
      platform: item.platform,
      cleanUrl: resolvedUrl || item.cleanUrl,
      title: metadata.title,
      description: metadata.description,
      thumbnailUrl: thumbLoadFailed ? null : metadata.thumbnailUrl,
      canEmbed: metadata.canEmbed,
    });
  }, [
    onResolvedMeta,
    item.isValid,
    item.platform,
    item.cleanUrl,
    resolvedUrl,
    isResolvingInitial,
    metadata.title,
    metadata.description,
    metadata.thumbnailUrl,
    metadata.canEmbed,
    thumbLoadFailed,
  ]);

  if (!item.isValid) {
    return null;
  }

  const handleOpenExternal = async () => {
    const targetUrl = item.originalUrl || resolvedUrl || item.cleanUrl;
    if (!targetUrl) return;
    try {
      await Linking.openURL(targetUrl);
    } catch {
      if (resolvedUrl && resolvedUrl !== targetUrl) {
        await Linking.openURL(resolvedUrl);
      }
    }
  };

  const hasValidThumbnail = Boolean(metadata.thumbnailUrl && !thumbLoadFailed);

  // Enlace sin video, sin imagen y sin metas -> Tarjeta compacta pequeña
  const isCompactCard =
    !isResolvingInitial && !metadata.canEmbed && !hasValidThumbnail;

  const displayTitle = customTitle || metadata.title || theme.label;
  const displayDescription =
    customDescription || metadata.description || item.domainName || null;
  const formattedDate = useMemo(
    () => formatIsoDateShortEs(createdAt),
    [createdAt]
  );

  if (isCompactCard) {
    const badgeLetter = (theme.label || 'L').charAt(0).toUpperCase();
    return (
      <Pressable
        style={({ pressed }) => [
          styles.compactCard,
          pressed && styles.iconBtnPressed,
        ]}
        onPress={handleOpenExternal}
      >
        <View style={[styles.compactAccentBox, { backgroundColor: theme.color }]}>
          <Text style={styles.compactAccentInitial}>{badgeLetter}</Text>
        </View>

        <View style={styles.compactTextCol}>
          <Text style={styles.compactTitle} numberOfLines={1}>
            {displayTitle}
          </Text>
          {displayDescription || listTitle ? (
            <Text style={styles.compactDescription} numberOfLines={1}>
              {listTitle
                ? `${listTitle}${displayDescription ? ` · ${displayDescription}` : ''}`
                : displayDescription}
            </Text>
          ) : null}
        </View>

        <View style={styles.actionsRow}>
          <IconActionButton
            onPress={() => {}}
            accessibilityLabel="Compartir enlace"
          >
            <ShareIcon />
          </IconActionButton>

          <IconActionButton
            onPress={handleOpenExternal}
            accessibilityLabel={`Abrir en ${theme.label}`}
          >
            <Text style={styles.glyphText}>↗</Text>
          </IconActionButton>
        </View>
      </Pressable>
    );
  }

  return (
    <View style={styles.card}>
      {/* Protagonista: Video dinámico o imagen de portada a todo el ancho */}
      <DynamicMediaPlayer
        item={item}
        theme={theme}
        metadata={metadata}
        oembedState={oembedState}
        resolvedUrl={resolvedUrl}
        resolvedMediaId={resolvedMediaId}
        igMediaType={igMediaType}
        resolveStage={resolveStage}
        isVertical={isVertical}
        isPlayingInline={isPlayingInline}
        isPreloadedEmbedPlatform={isPreloadedEmbedPlatform}
        reloadNonce={0}
        onStartInlinePlay={() => setIsPlayingInline(true)}
        onOpenExternal={handleOpenExternal}
        onEmbedRestricted={() => {
          setIsPlayingInline(false);
          markEmbedRestricted();
        }}
        onWebViewRedirectCheck={handleWebViewRedirectCheck}
        onThumbnailError={() => setThumbLoadFailed(true)}
      />

      {/* Información mínima: Título (clicable al enlace) + Descripción corta + Botones solo con icono */}
      <View style={styles.footer}>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`Abrir ${displayTitle}`}
          onPress={handleOpenExternal}
          style={({ pressed }) => pressed && styles.iconBtnPressed}
        >
          <Text style={styles.title} numberOfLines={2}>
            {displayTitle}
          </Text>
        </Pressable>

        {displayDescription ? (
          <Text style={styles.description} numberOfLines={2}>
            {displayDescription}
          </Text>
        ) : null}

        <View style={styles.bottomRow}>
          <View style={styles.sourceRow}>
            <View style={[styles.sourceDot, { backgroundColor: theme.color }]} />
            <Text style={styles.sourceLabel} numberOfLines={1}>
              {theme.label}
            </Text>
            {listTitle ? (
              <View
                style={[
                  styles.listPill,
                  isDefaultList && styles.listPillDefault,
                ]}
              >
                <Text
                  style={[
                    styles.listPillText,
                    isDefaultList && styles.listPillTextDefault,
                  ]}
                  numberOfLines={1}
                >
                  {listTitle}
                </Text>
              </View>
            ) : null}
            {formattedDate ? (
              <Text style={styles.dateText} numberOfLines={1}>
                {formattedDate}
              </Text>
            ) : null}
          </View>

          <View style={styles.actionsRow}>
            <IconActionButton
              accessibilityLabel="Compartir enlace"
              onPress={() => {}}
            >
              <ShareIcon />
            </IconActionButton>

            <IconActionButton
              accessibilityLabel={`Abrir en ${theme.label}`}
              onPress={handleOpenExternal}
            >
              <Text style={styles.glyphText}>↗</Text>
            </IconActionButton>
          </View>
        </View>
      </View>
    </View>
  );
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, Share, Text, View } from 'react-native';
import DynamicMediaPlayer from '../DynamicMediaPlayer/DynamicMediaPlayer';
import { formatIsoDateShortEs } from '../FeedFilterSheet/FeedFilterSheet';
import ReactionButton from '../ReactionButton/ReactionButton';
import useResolvedMedia from '../../hooks/useResolvedMedia';
import { useTheme } from '../../context/ThemeContext';
import styles from './FeedVideoCard.styles';

function IconActionButton({ onPress, primary = false, accessibilityLabel, children }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [
        styles.iconBtn,
        { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
        primary && {
          backgroundColor: colors.accent,
          borderColor: colors.accent,
        },
        pressed && styles.iconBtnPressed,
      ]}
    >
      {children}
    </Pressable>
  );
}

function ShareIcon() {
  const { colors } = useTheme();
  return (
    <View style={styles.shareIconBox}>
      <View style={[styles.shareLine, styles.shareLineTop, { backgroundColor: colors.text }]} />
      <View style={[styles.shareLine, styles.shareLineBottom, { backgroundColor: colors.text }]} />
      <View style={[styles.shareNode, styles.shareNodeLeft, { backgroundColor: colors.text }]} />
      <View style={[styles.shareNode, styles.shareNodeTopRight, { backgroundColor: colors.text }]} />
      <View style={[styles.shareNode, styles.shareNodeBottomRight, { backgroundColor: colors.text }]} />
    </View>
  );
}

export default function FeedVideoCard({
  url,
  title: customTitle = null,
  description: customDescription = null,
  listTitle = null,
  isDefaultList = false,
  addedByUsername = null,
  createdAt = null,
  onResolvedMeta = null,
  onOpenInApp = null,
  isVisible = true,
  itemId = null,
  reactionsCount = 0,
  myReaction = null,
  reactionsSummary = null,
  highlighted = false,
}) {
  const { colors } = useTheme();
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
  const [stopNonce, setStopNonce] = useState(0);
  const wasVisibleRef = useRef(isVisible);
  const fbInteractedRef = useRef(false);

  // En Facebook, cuando ya cargó el preview, pasar directo al reproductor oficial para evitar el primer clic
  useEffect(() => {
    if (
      item.platform === 'facebook' &&
      isVisible &&
      !loadingMeta &&
      metadata.canEmbed &&
      metadata.thumbnailUrl &&
      !isPlayingInline
    ) {
      setIsPlayingInline(true);
    }
  }, [
    item.platform,
    isVisible,
    loadingMeta,
    metadata.canEmbed,
    metadata.thumbnailUrl,
    isPlayingInline,
  ]);

  // Detener y liberar memoria al salir de vista:
  // - Facebook solo se desmonta si el usuario llegó a tocar/reproducir el video.
  // - Reddit / oEmbed se desmontan siempre que estuvieran reproduciendo.
  // - X (directVideoUrl) y YouTube se pausan sin recargar vía ref en DynamicMediaPlayer.
  useEffect(() => {
    if (wasVisibleRef.current && !isVisible) {
      if (item.platform === 'facebook') {
        if (fbInteractedRef.current) {
          fbInteractedRef.current = false;
          setIsPlayingInline(false);
        }
      } else {
        const keepMounted =
          item.platform === 'x' ||
          item.platform === 'youtube' ||
          item.platform === 'instagram' ||
          item.platform === 'tiktok';
        if (!keepMounted) {
          setIsPlayingInline(false);
        }
      }
    }
    wasVisibleRef.current = isVisible;
  }, [isVisible, item.platform]);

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
  const handleShare = async () => {
    const targetUrl = item.originalUrl || resolvedUrl || item.cleanUrl || url;
    if (!targetUrl) return;
    try {
      const shareTitle =
        displayTitle && displayTitle !== theme.label
          ? displayTitle
          : 'Compartir enlace';
      const message =
        displayTitle && displayTitle !== theme.label
          ? `${displayTitle}\n${targetUrl}`
          : targetUrl;
      await Share.share(
        {
          title: shareTitle,
          message,
          url: targetUrl,
        },
        { dialogTitle: 'Compartir enlace' }
      );
    } catch {
      // Cancelado o no disponible
    }
  };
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
          { backgroundColor: colors.surface, borderColor: colors.border },
          highlighted && { borderColor: colors.accent, borderWidth: 2 },
          pressed && styles.iconBtnPressed,
        ]}
        onPress={handleOpenExternal}
      >
        <View style={[styles.compactAccentBox, { backgroundColor: theme.color }]}>
          <Text style={styles.compactAccentInitial}>{badgeLetter}</Text>
        </View>

        <View style={styles.compactTextCol}>
          <Text
            style={[styles.compactTitle, { color: colors.text }]}
            numberOfLines={1}
          >
            {displayTitle}
          </Text>
          {displayDescription || listTitle ? (
            <Text
              style={[styles.compactDescription, { color: colors.textMuted }]}
              numberOfLines={1}
            >
              {listTitle
                ? `${listTitle}${displayDescription ? ` · ${displayDescription}` : ''}`
                : displayDescription}
            </Text>
          ) : null}
        </View>

        <View style={styles.actionsRow}>
          {itemId ? (
            <ReactionButton
              itemId={itemId}
              initialCount={reactionsCount}
              initialMyReaction={myReaction}
              initialSummary={reactionsSummary}
            />
          ) : null}

          {onOpenInApp ? (
            <IconActionButton
              primary
              onPress={onOpenInApp}
              accessibilityLabel="Ver en la app"
            >
              <Text style={styles.glyphTextLight}>▤</Text>
            </IconActionButton>
          ) : null}

          <IconActionButton
            onPress={handleShare}
            accessibilityLabel="Compartir enlace"
          >
            <ShareIcon />
          </IconActionButton>

          <IconActionButton
            onPress={handleOpenExternal}
            accessibilityLabel={`Abrir en ${theme.label}`}
          >
            <Text style={[styles.glyphText, { color: colors.text }]}>↗</Text>
          </IconActionButton>
        </View>
      </Pressable>
    );
  }

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
        highlighted && { borderColor: colors.accent, borderWidth: 2 },
      ]}
    >
      {/* Cabecera superior con nombre de la lista y quién lo compartió */}
      {listTitle || addedByUsername ? (
        <View style={styles.topMetaRow}>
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
          ) : (
            <View />
          )}

          {addedByUsername ? (
            <Text style={[styles.authorTag, { color: colors.accent }]} numberOfLines={1}>
              {`por ${addedByUsername}`}
            </Text>
          ) : null}
        </View>
      ) : null}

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
        reloadNonce={stopNonce}
        isVisible={isVisible}
        onMediaInteract={() => {
          fbInteractedRef.current = true;
        }}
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
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
            {displayTitle}
          </Text>
        </Pressable>

        {displayDescription ? (
          <Text
            style={[styles.description, { color: colors.textSecondary }]}
            numberOfLines={2}
          >
            {displayDescription}
          </Text>
        ) : null}

        <View style={styles.bottomRow}>
          <View style={styles.sourceRow}>
            <View style={[styles.sourceDot, { backgroundColor: theme.color }]} />
            <Text
              style={[styles.sourceLabel, { color: colors.textMuted }]}
              numberOfLines={1}
            >
              {theme.label}
            </Text>
            {formattedDate ? (
              <Text style={styles.dateText} numberOfLines={1}>
                {formattedDate}
              </Text>
            ) : null}
          </View>

          <View style={styles.actionsRow}>
            {itemId ? (
              <ReactionButton
                itemId={itemId}
                initialCount={reactionsCount}
                initialMyReaction={myReaction}
                initialSummary={reactionsSummary}
              />
            ) : null}

            {onOpenInApp ? (
              <IconActionButton
                primary
                accessibilityLabel="Ver en la app"
                onPress={onOpenInApp}
              >
                <Text style={styles.glyphTextLight}>▤</Text>
              </IconActionButton>
            ) : null}

            <IconActionButton
              accessibilityLabel="Compartir enlace"
              onPress={handleShare}
            >
              <ShareIcon />
            </IconActionButton>

            <IconActionButton
              accessibilityLabel={`Abrir en ${theme.label}`}
              onPress={handleOpenExternal}
            >
              <Text style={[styles.glyphText, { color: colors.text }]}>↗</Text>
            </IconActionButton>
          </View>
        </View>
      </View>
    </View>
  );
}

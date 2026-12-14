import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import {
  buildFacebookEmbedPluginUrl,
  buildInstagramEmbedUrl,
  buildTikTokPlayerUrl,
} from '../../utils/linkParser';
import styles from './DynamicMediaPlayer.styles';

const PLAYER_ORIGIN = 'https://miraesto.app';

/**
 * Cola de carga de reproductores de Facebook:
 * Si varias tarjetas del mismo video (o de varios videos) se montan a la vez, Facebook
 * deja una sola carga completa y las demás se quedan en negro. Por eso cada reproductor
 * de Facebook espera su turno y carga de forma independiente, uno por uno.
 */
const FB_SLOT_RELEASE_AFTER_READY_MS = 1200;
const FB_SLOT_MAX_HOLD_MS = 6000;
const fbLoadQueue = [];
let fbActiveSlotId = null;

function pumpFacebookQueue() {
  if (fbActiveSlotId !== null || fbLoadQueue.length === 0) return;
  const next = fbLoadQueue.shift();
  fbActiveSlotId = next.id;
  next.grant();
}

function requestFacebookSlot(id, grant) {
  if (fbActiveSlotId === id || fbLoadQueue.some((q) => q.id === id)) return;
  fbLoadQueue.push({ id, grant });
  pumpFacebookQueue();
}

function releaseFacebookSlot(id) {
  const queuedIndex = fbLoadQueue.findIndex((q) => q.id === id);
  if (queuedIndex >= 0) fbLoadQueue.splice(queuedIndex, 1);
  if (fbActiveSlotId === id) {
    fbActiveSlotId = null;
    pumpFacebookQueue();
  }
}

let playerInstanceCounter = 0;

function buildYouTubePlayerHtml(videoId, autoplay = true) {
  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <meta name="referrer" content="strict-origin-when-cross-origin" />
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body { width: 100%; height: 100%; background-color: #000; overflow: hidden; }
      #player { width: 100%; height: 100%; border: 0; }
    </style>
  </head>
  <body>
    <div id="player"></div>
    <script>
      function notify(payload) {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify(payload));
        }
      }
      var tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      var firstScriptTag = document.getElementsByTagName('script')[0];
      firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);

      function onYouTubeIframeAPIReady() {
        new YT.Player('player', {
          videoId: '${videoId}',
          playerVars: {
            autoplay: ${autoplay ? 1 : 0},
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            origin: '${PLAYER_ORIGIN}',
            widget_referrer: '${PLAYER_ORIGIN}'
          },
          events: {
            onReady: function () { notify({ type: 'ready' }); },
            onError: function (event) { notify({ type: 'error', code: event.data }); }
          }
        });
      }
    </script>
  </body>
</html>`;
}

function buildFacebookIframeHtml(videoHref, width, height, instanceId = '') {
  const basePluginSrc = buildFacebookEmbedPluginUrl(videoHref, width, height, false);
  // Identificador único por tarjeta: evita que dos tarjetas del mismo video compartan la misma carga
  const pluginSrc = instanceId
    ? `${basePluginSrc}&mi_instance=${encodeURIComponent(instanceId)}`
    : basePluginSrc;
  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body { width: 100%; height: 100%; background-color: #000; overflow: hidden; }
      iframe { width: 100%; height: 100%; border: 0; overflow: hidden; display: block; }
    </style>
  </head>
  <body>
    <iframe
      src="${pluginSrc}"
      scrolling="no"
      frameborder="0"
      allowfullscreen="true"
      allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
      onload="window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'ready' }))"
    ></iframe>
  </body>
</html>`;
}

function buildXWidgetHtml(tweetId) {
  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body { width: 100%; background-color: #000; overflow: hidden; }
      #tweet-root { width: 100%; display: flex; justify-content: center; padding: 2px 4px; }
      .twitter-tweet { margin: 0 !important; }
    </style>
  </head>
  <body>
    <div id="tweet-root"></div>
    <script async src="https://platform.twitter.com/widgets.js" charset="utf-8"></script>
    <script>
      var mountTries = 0;
      function notify(payload) {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify(payload));
        }
      }
      function reportHeight() {
        var root = document.getElementById('tweet-root');
        if (!root) return;
        var h = Math.ceil(root.getBoundingClientRect().height);
        if (h > 90) notify({ type: 'resize', height: h + 4 });
      }
      function mountTweet() {
        mountTries++;
        if (!window.twttr || !window.twttr.widgets) {
          if (mountTries > 65) { notify({ type: 'embed_restricted' }); return; }
          setTimeout(mountTweet, 120);
          return;
        }
        var root = document.getElementById('tweet-root');
        if (typeof ResizeObserver !== 'undefined') {
          new ResizeObserver(reportHeight).observe(root);
        }
        window.twttr.widgets
          .createTweet('${tweetId}', root, {
            theme: 'dark',
            conversation: 'none',
            dnt: true,
            lang: 'es',
            align: 'center'
          })
          .then(function (el) {
            if (!el) { notify({ type: 'embed_restricted' }); return; }
            reportHeight();
            setTimeout(reportHeight, 350);
            setTimeout(reportHeight, 1000);
            notify({ type: 'ready' });
          })
          .catch(function () { notify({ type: 'embed_restricted' }); });
      }
      mountTweet();
    </script>
  </body>
</html>`;
}

function buildTikTokIframeHtml(videoId) {
  const playerSrc = buildTikTokPlayerUrl(videoId);
  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <meta name="referrer" content="strict-origin-when-cross-origin" />
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body { width: 100%; height: 100%; background-color: #000; overflow: hidden; }
      iframe { width: 100%; height: 100%; border: 0; display: block; }
    </style>
  </head>
  <body>
    <iframe
      src="${playerSrc}"
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      allowfullscreen="true"
      referrerpolicy="strict-origin-when-cross-origin"
      onload="window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'ready' }))"
    ></iframe>
    <script>
      window.addEventListener('message', function (event) {
        try {
          var data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
          if (data && data['x-tiktok-player']) {
            if (data.type === 'onPlayerReady') {
              window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'ready' }));
            } else if (data.type === 'onError') {
              window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'embed_restricted' }));
            }
          }
        } catch (_) {}
      });
    </script>
  </body>
</html>`;
}

function buildInstagramIframeHtml(shortcode, mediaType = 'reel') {
  const embedSrc = buildInstagramEmbedUrl(shortcode, mediaType);
  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body { width: 100%; height: 100%; background-color: #000; overflow: hidden; }
      iframe { width: 100%; height: 100%; border: 0; display: block; background-color: #FFF; }
    </style>
  </head>
  <body>
    <iframe
      src="${embedSrc}"
      scrolling="no"
      frameborder="0"
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      allowfullscreen="true"
      onload="window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'ready' }))"
    ></iframe>
  </body>
</html>`;
}

function buildUniversalOEmbedHtml(iframeSrc, rawOEmbedHtml) {
  if (iframeSrc) {
    return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <meta name="referrer" content="strict-origin-when-cross-origin" />
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body { width: 100%; height: 100%; background-color: #000; overflow: hidden; }
      .player-wrap { position: relative; width: 100%; height: 100%; }
      iframe { position: absolute; top: 0; left: 0; width: 100% !important; height: 100% !important; border: 0 !important; display: block; }
    </style>
  </head>
  <body>
    <div class="player-wrap">
      <iframe
        src="${iframeSrc}"
        frameborder="0"
        allow="autoplay; fullscreen; picture-in-picture; encrypted-media; clipboard-write; web-share"
        allowfullscreen="true"
        referrerpolicy="strict-origin-when-cross-origin"
        onload="window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'ready' }))"
      ></iframe>
    </div>
  </body>
</html>`;
  }

  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body { width: 100%; background-color: #000; overflow: hidden; }
      #oembed-root { width: 100%; }
      #oembed-root iframe { max-width: 100% !important; width: 100% !important; }
    </style>
  </head>
  <body>
    <div id="oembed-root">${rawOEmbedHtml || ''}</div>
    <script>
      function notify(payload) {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify(payload));
        }
      }
      function reportHeight() {
        var root = document.getElementById('oembed-root');
        if (!root) return;
        var h = Math.ceil(root.getBoundingClientRect().height);
        if (h > 80) notify({ type: 'resize', height: h + 4 });
      }
      window.addEventListener('load', function () {
        reportHeight();
        setTimeout(reportHeight, 500);
        setTimeout(reportHeight, 1400);
        notify({ type: 'ready' });
      });
      var rootEl = document.getElementById('oembed-root');
      if (rootEl && typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(reportHeight).observe(rootEl);
      }
    </script>
  </body>
</html>`;
}

export default function DynamicMediaPlayer({
  item,
  theme,
  metadata,
  oembedState,
  resolvedUrl,
  resolvedMediaId,
  igMediaType,
  resolveStage,
  isVertical,
  isPlayingInline,
  isPreloadedEmbedPlatform,
  reloadNonce,
  onStartInlinePlay,
  onOpenExternal,
  onEmbedRestricted,
  onWebViewRedirectCheck,
  onThumbnailError,
}) {
  const isExternal = item.platform === 'other';
  const isFacebook = item.platform === 'facebook';
  const isX = item.platform === 'x';
  const isTikTok = item.platform === 'tiktok';
  const isInstagram = item.platform === 'instagram';

  const [playerReady, setPlayerReady] = useState(false);
  const [measuredSize, setMeasuredSize] = useState(null);
  const [lockedFbSize, setLockedFbSize] = useState(null);
  const [dynamicWidgetHeight, setDynamicWidgetHeight] = useState(400);
  const [fbSlotGranted, setFbSlotGranted] = useState(false);

  const instanceIdRef = useRef(null);
  if (instanceIdRef.current === null) {
    playerInstanceCounter += 1;
    instanceIdRef.current = `p${playerInstanceCounter}_${Date.now().toString(36)}`;
  }
  const instanceId = instanceIdRef.current;

  useEffect(() => {
    setPlayerReady(false);
  }, [reloadNonce, isPlayingInline, isVertical, resolvedUrl, resolvedMediaId]);

  useEffect(() => {
    setMeasuredSize(null);
    setLockedFbSize(null);
  }, [isVertical, resolvedUrl]);

  useEffect(() => {
    if (!isFacebook || !measuredSize) return;
    setLockedFbSize((prev) => prev || measuredSize);
  }, [isFacebook, measuredSize]);

  // Pedir turno en la cola de Facebook cuando el reproductor ya está listo para montarse
  const fbWantsToMount =
    isFacebook &&
    metadata.canEmbed &&
    resolveStage === 'ready' &&
    Boolean(lockedFbSize) &&
    Boolean(resolvedUrl);

  useEffect(() => {
    if (!fbWantsToMount) {
      setFbSlotGranted(false);
      releaseFacebookSlot(instanceId);
      return undefined;
    }

    let cancelled = false;
    requestFacebookSlot(instanceId, () => {
      if (!cancelled) setFbSlotGranted(true);
    });

    return () => {
      cancelled = true;
      releaseFacebookSlot(instanceId);
    };
  }, [fbWantsToMount, instanceId, resolvedUrl, reloadNonce]);

  // Liberar el turno cuando este reproductor terminó de cargar (o tras un tiempo máximo)
  useEffect(() => {
    if (!fbSlotGranted) return undefined;
    const holdMs = playerReady
      ? FB_SLOT_RELEASE_AFTER_READY_MS
      : FB_SLOT_MAX_HOLD_MS;
    const timer = setTimeout(() => releaseFacebookSlot(instanceId), holdMs);
    return () => clearTimeout(timer);
  }, [fbSlotGranted, playerReady, instanceId]);

  const youtubePlayerHtml = useMemo(() => {
    if (item.platform === 'youtube' && item.videoId) {
      return buildYouTubePlayerHtml(item.videoId, true);
    }
    return '';
  }, [item.platform, item.videoId]);

  const facebookIframeHtml = useMemo(() => {
    if (!isFacebook || !resolvedUrl || !lockedFbSize) return '';
    return buildFacebookIframeHtml(
      resolvedUrl,
      lockedFbSize.width,
      lockedFbSize.height,
      instanceId
    );
  }, [isFacebook, resolvedUrl, lockedFbSize, instanceId]);

  const xWidgetHtml = useMemo(() => {
    if (!isX || !resolvedMediaId) return '';
    return buildXWidgetHtml(resolvedMediaId);
  }, [isX, resolvedMediaId]);

  const tikTokIframeHtml = useMemo(() => {
    if (!isTikTok || !resolvedMediaId) return '';
    return buildTikTokIframeHtml(resolvedMediaId);
  }, [isTikTok, resolvedMediaId]);

  const instagramIframeHtml = useMemo(() => {
    if (!isInstagram || !resolvedMediaId) return '';
    return buildInstagramIframeHtml(resolvedMediaId, igMediaType);
  }, [isInstagram, resolvedMediaId, igMediaType]);

  const oembedPlayerHtml = useMemo(() => {
    if (!isExternal || !oembedState.found) return '';
    return buildUniversalOEmbedHtml(
      oembedState.iframeSrc,
      oembedState.oembedHtml
    );
  }, [isExternal, oembedState.found, oembedState.iframeSrc, oembedState.oembedHtml]);

  const handleShouldStartRequest = (request) => {
    const reqUrl = request?.url || '';

    if (
      !reqUrl.startsWith('http://') &&
      !reqUrl.startsWith('https://') &&
      !reqUrl.startsWith('about:') &&
      !reqUrl.startsWith('data:') &&
      !reqUrl.startsWith('blob:')
    ) {
      onOpenExternal();
      return false;
    }

    if (request?.isTopFrame === false || isExternal) {
      return true;
    }

    if (!reqUrl.startsWith(PLAYER_ORIGIN) && !reqUrl.startsWith('about:')) {
      if (
        /^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\//i.test(reqUrl) ||
        /^https?:\/\/t\.co\//i.test(reqUrl) ||
        /^https?:\/\/(?:www\.|m\.)?facebook\.com\/(?!plugins\/|v\d+\.\d+\/plugins\/|tr\/|ajax\/)/i.test(
          reqUrl
        ) ||
        /^https?:\/\/(?:www\.|m\.|vm\.|vt\.)?tiktok\.com\/@[^/]+\/(?:video|photo)\//i.test(
          reqUrl
        ) ||
        /^https?:\/\/(?:www\.)?instagram\.com\/(?:reel|reels|p|tv)\/[^/]+\/?(?:\?|$)/i.test(
          reqUrl
        )
      ) {
        onOpenExternal();
        return false;
      }
    }

    return true;
  };

  const handlePlayerMessage = (event) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg.type === 'ready') {
        setPlayerReady(true);
      } else if (msg.type === 'resize' && typeof msg.height === 'number') {
        const clamped = Math.max(200, Math.min(760, Math.ceil(msg.height)));
        setDynamicWidgetHeight((prev) =>
          Math.abs(prev - clamped) > 4 ? clamped : prev
        );
      } else if (msg.type === 'embed_restricted' || msg.type === 'error') {
        onEmbedRestricted();
      }
    } catch {
      // Ignorar mensajes externos
    }
  };

  const containerDimensionsStyle =
    isX && metadata.canEmbed
      ? { height: dynamicWidgetHeight }
      : isInstagram && metadata.canEmbed
      ? styles.mediaInstagram
      : isTikTok && metadata.canEmbed
      ? styles.mediaTikTok
      : isExternal && oembedState.found && oembedState.compactHeight
      ? { height: oembedState.compactHeight }
      : isExternal && oembedState.found && !oembedState.iframeSrc
      ? { height: dynamicWidgetHeight }
      : isVertical
      ? styles.mediaVertical
      : styles.mediaHorizontal;

  return (
    <View
      style={[styles.mediaContainer, containerDimensionsStyle]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width > 0 && height > 0) {
          const next = { width: Math.round(width), height: Math.round(height) };
          setMeasuredSize((prev) =>
            !prev ||
            Math.abs(prev.width - next.width) > 2 ||
            Math.abs(prev.height - next.height) > 2
              ? next
              : prev
          );
        }
      }}
    >
      {isPreloadedEmbedPlatform && metadata.canEmbed ? (
        <View style={styles.webviewWrapper}>
          {resolveStage === 'webview_redirect' && (
            <WebView
              key={`redirect-${item.platform}`}
              source={{ uri: item.originalUrl || item.cleanUrl }}
              style={styles.hiddenResolverWebview}
              javaScriptEnabled
              domStorageEnabled
              setSupportMultipleWindows={false}
              onShouldStartLoadWithRequest={(req) => {
                const reqUrl = req?.url || '';
                if (onWebViewRedirectCheck(reqUrl)) return false;
                return /^https?:\/\//i.test(reqUrl);
              }}
              onNavigationStateChange={(navState) => {
                onWebViewRedirectCheck(navState?.url || '');
              }}
            />
          )}

          {isFacebook &&
          resolveStage === 'ready' &&
          lockedFbSize &&
          fbSlotGranted &&
          facebookIframeHtml ? (
            <WebView
              key={`fb-${instanceId}-${resolvedUrl}-${lockedFbSize.width}x${lockedFbSize.height}-${reloadNonce}`}
              source={{
                html: facebookIframeHtml,
                baseUrl: `${PLAYER_ORIGIN}/?player=${instanceId}`,
              }}
              style={styles.webview}
              androidLayerType="hardware"
              javaScriptEnabled
              domStorageEnabled
              thirdPartyCookiesEnabled
              sharedCookiesEnabled
              scrollEnabled={false}
              bounces={false}
              setSupportMultipleWindows={false}
              allowsFullscreenVideo
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              originWhitelist={['*']}
              onShouldStartLoadWithRequest={handleShouldStartRequest}
              onMessage={handlePlayerMessage}
            />
          ) : null}

          {isX && resolvedMediaId && xWidgetHtml ? (
            <WebView
              key={`x-${resolvedMediaId}-${reloadNonce}`}
              source={{ html: xWidgetHtml, baseUrl: PLAYER_ORIGIN }}
              style={styles.webview}
              androidLayerType="hardware"
              javaScriptEnabled
              domStorageEnabled
              thirdPartyCookiesEnabled
              sharedCookiesEnabled
              scrollEnabled={false}
              bounces={false}
              setSupportMultipleWindows={false}
              allowsFullscreenVideo
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              originWhitelist={['*']}
              onShouldStartLoadWithRequest={handleShouldStartRequest}
              onMessage={handlePlayerMessage}
            />
          ) : null}

          {isTikTok && resolveStage === 'ready' && resolvedMediaId && tikTokIframeHtml ? (
            <WebView
              key={`tt-${resolvedMediaId}-${reloadNonce}`}
              source={{ html: tikTokIframeHtml, baseUrl: PLAYER_ORIGIN }}
              style={styles.webview}
              androidLayerType="hardware"
              javaScriptEnabled
              domStorageEnabled
              thirdPartyCookiesEnabled
              sharedCookiesEnabled
              scrollEnabled={false}
              bounces={false}
              setSupportMultipleWindows={false}
              allowsFullscreenVideo
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              originWhitelist={['*']}
              onShouldStartLoadWithRequest={handleShouldStartRequest}
              onMessage={handlePlayerMessage}
            />
          ) : null}

          {isInstagram &&
          resolveStage === 'ready' &&
          resolvedMediaId &&
          instagramIframeHtml ? (
            <WebView
              key={`ig-${igMediaType}-${resolvedMediaId}-${reloadNonce}`}
              source={{ html: instagramIframeHtml, baseUrl: PLAYER_ORIGIN }}
              style={styles.webview}
              androidLayerType="hardware"
              javaScriptEnabled
              domStorageEnabled
              thirdPartyCookiesEnabled
              sharedCookiesEnabled
              scrollEnabled={false}
              bounces={false}
              setSupportMultipleWindows={false}
              allowsFullscreenVideo
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              originWhitelist={['*']}
              onShouldStartLoadWithRequest={handleShouldStartRequest}
              onMessage={handlePlayerMessage}
            />
          ) : null}

          {isExternal && oembedState.found && oembedPlayerHtml ? (
            <WebView
              key={`oembed-${resolvedUrl}-${oembedState.providerOrigin}-${reloadNonce}`}
              source={{
                html: oembedPlayerHtml,
                baseUrl: oembedState.providerOrigin || PLAYER_ORIGIN,
              }}
              style={styles.webview}
              androidLayerType="hardware"
              javaScriptEnabled
              domStorageEnabled
              allowsProtectedMedia
              mixedContentMode="compatibility"
              thirdPartyCookiesEnabled
              sharedCookiesEnabled
              scrollEnabled={false}
              bounces={false}
              setSupportMultipleWindows={false}
              allowsFullscreenVideo
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              originWhitelist={['*']}
              onShouldStartLoadWithRequest={handleShouldStartRequest}
              onMessage={handlePlayerMessage}
            />
          ) : null}

          {isFacebook && resolveStage === 'ready' && lockedFbSize && fbSlotGranted && facebookIframeHtml ? null : null}
          {(oembedState.searching ||
            resolveStage !== 'ready' ||
            (!isFacebook && !isExternal && !resolvedMediaId) ||
            !playerReady) && (
            <View style={styles.loadingOverlay} pointerEvents="none">
              <ActivityIndicator size="large" color="#FFFFFF" />
            </View>
          )}
        </View>
      ) : isPlayingInline && metadata.canEmbed ? (
        <View style={styles.webviewWrapper}>
          {isExternal && oembedState.found && oembedPlayerHtml ? (
            <WebView
              key={`oembed-play-${resolvedUrl}-${oembedState.providerOrigin}-${reloadNonce}`}
              source={{
                html: oembedPlayerHtml,
                baseUrl: oembedState.providerOrigin || PLAYER_ORIGIN,
              }}
              style={styles.webview}
              androidLayerType="hardware"
              javaScriptEnabled
              domStorageEnabled
              allowsProtectedMedia
              mixedContentMode="compatibility"
              thirdPartyCookiesEnabled
              sharedCookiesEnabled
              scrollEnabled={false}
              bounces={false}
              setSupportMultipleWindows={false}
              allowsFullscreenVideo
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              originWhitelist={['*']}
              onShouldStartLoadWithRequest={handleShouldStartRequest}
              onMessage={handlePlayerMessage}
            />
          ) : (
            <WebView
              key={`yt-play-${item.videoId}-${reloadNonce}`}
              source={{ html: youtubePlayerHtml, baseUrl: PLAYER_ORIGIN }}
              style={styles.webview}
              androidLayerType="hardware"
              javaScriptEnabled
              domStorageEnabled
              setSupportMultipleWindows={false}
              allowsFullscreenVideo
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              originWhitelist={['*']}
              onShouldStartLoadWithRequest={handleShouldStartRequest}
              onMessage={handlePlayerMessage}
            />
          )}
          {!playerReady && (
            <View style={styles.loadingOverlay} pointerEvents="none">
              <ActivityIndicator size="large" color="#FFFFFF" />
            </View>
          )}
        </View>
      ) : (
        <Pressable
          style={styles.posterButton}
          onPress={() => {
            if (metadata.canEmbed) {
              onStartInlinePlay();
            } else {
              onOpenExternal();
            }
          }}
        >
          {metadata.thumbnailUrl ? (
            <Image
              source={{ uri: metadata.thumbnailUrl }}
              style={styles.thumbnail}
              resizeMode="cover"
              onError={onThumbnailError}
            />
          ) : null}

          <View
            style={[
              styles.posterOverlay,
              !metadata.canEmbed && styles.imageOnlyOverlay,
            ]}
          >
            {metadata.canEmbed ? (
              <View style={[styles.playCircle, { backgroundColor: theme.color }]}>
                <View style={styles.playTriangle} />
              </View>
            ) : (
              <View style={styles.cornerExternalBadge}>
                <Text style={styles.cornerExternalGlyph}>↗</Text>
              </View>
            )}
          </View>
        </Pressable>
      )}
    </View>
  );
}

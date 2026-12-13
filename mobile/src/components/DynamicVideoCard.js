import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { WebView } from 'react-native-webview';
import {
  buildFacebookEmbedPluginUrl,
  buildInstagramEmbedUrl,
  buildTikTokPlayerUrl,
  discoverOEmbedMetadata,
  extractInstagramShortcodeFromUrlString,
  extractTikTokIdFromUrlString,
  fetchFacebookMetadata,
  fetchInstagramMetadata,
  fetchTikTokMetadata,
  fetchXMetadata,
  fetchYouTubeOEmbed,
  isResolvedFacebookMediaPath,
  normalizeFacebookCanonicalUrl,
} from '../utils/linkParser';

const PLAYER_ORIGIN = 'https://miraesto.app';

const PLATFORM_THEME = {
  youtube: { label: 'YOUTUBE', color: '#DC2626', appName: 'YouTube' },
  facebook: { label: 'FACEBOOK', color: '#1877F2', appName: 'Facebook' },
  x: { label: 'X', color: '#0F172A', appName: 'X' },
  tiktok: { label: 'TIKTOK', color: '#111827', appName: 'TikTok' },
  instagram: { label: 'INSTAGRAM', color: '#E1306C', appName: 'Instagram' },
  other: { label: 'OEMBED', color: '#0D9488', appName: 'Navegador' },
};

const INPUT_KIND_LABELS = {
  // YouTube
  watch_url: 'URL navegador (watch?v=)',
  share_short_url: 'Botón Compartir (youtu.be)',
  iframe_embed: 'Código HTML <iframe>',
  embed_url: 'URL /embed/',
  shorts_url: 'YouTube Shorts',
  live_url: 'YouTube Live',
  // Facebook
  fb_share_video: 'Compartir Facebook (/share/v/)',
  fb_share_reel: 'Compartir Reel (/share/r/)',
  fb_reel: 'Facebook Reel (/reel/)',
  fb_watch: 'Facebook Watch',
  fb_short_watch: 'Enlace corto (fb.watch)',
  fb_video_url: 'Video de Facebook',
  fb_iframe_embed: 'Código <iframe> Facebook',
  // X
  x_status_url: 'Link de post (x.com)',
  x_mobile_share: 'Compartir app móvil X',
  x_twitter_legacy: 'Link twitter.com',
  x_short_tco: 'Enlace corto (t.co)',
  x_embed_code: 'Código embed X (<blockquote>)',
  // TikTok
  tiktok_video_url: 'Video de TikTok',
  tiktok_short_share: 'Compartir móvil (vm/vt.tiktok)',
  tiktok_mobile_share: 'Compartir app TikTok',
  tiktok_embed_code: 'Código embed TikTok',
  // Instagram
  ig_reel_url: 'Instagram Reel (/reel/)',
  ig_post_url: 'Publicación Instagram (/p/)',
  ig_mobile_share: 'Compartir app Instagram (?igsh=)',
  ig_share_link: 'Enlace Compartir (/share/)',
  ig_embed_code: 'Código embed Instagram',
  // Camino B (oEmbed universal)
  oembed_discovery: 'Camino B · Autodescubrimiento oEmbed',
  oembed_direct_iframe: 'Camino B · Código <iframe> directo',
};

function buildYouTubePlayerHtml(videoId, autoplay = true) {
  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"
    />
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

      var player;
      function onYouTubeIframeAPIReady() {
        player = new YT.Player('player', {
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
            onReady: function () {
              notify({ type: 'ready' });
            },
            onError: function (event) {
              notify({ type: 'error', code: event.data });
            }
          }
        });
      }
    </script>
  </body>
</html>`;
}

function buildFacebookIframeHtml(videoHref, width, height) {
  const pluginSrc = buildFacebookEmbedPluginUrl(videoHref, width, height, false);
  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"
    />
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body {
        width: 100%;
        height: 100%;
        background-color: #000;
        overflow: hidden;
      }
      iframe {
        width: 100%;
        height: 100%;
        border: 0;
        overflow: hidden;
        display: block;
      }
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
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"
    />
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body {
        width: 100%;
        background-color: #000000;
        overflow: hidden;
      }
      #tweet-root {
        width: 100%;
        display: flex;
        justify-content: center;
        padding: 2px 4px;
      }
      .twitter-tweet {
        margin: 0 !important;
      }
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
        if (h > 90) {
          notify({ type: 'resize', height: h + 4 });
        }
      }

      function mountTweet() {
        mountTries++;
        if (!window.twttr || !window.twttr.widgets) {
          if (mountTries > 65) {
            notify({
              type: 'embed_restricted',
              reason: 'No se pudo cargar el widget oficial de X.'
            });
            return;
          }
          setTimeout(mountTweet, 120);
          return;
        }

        var root = document.getElementById('tweet-root');
        if (typeof ResizeObserver !== 'undefined') {
          var ro = new ResizeObserver(function () {
            reportHeight();
          });
          ro.observe(root);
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
            if (!el) {
              notify({
                type: 'embed_restricted',
                reason: 'Este post de X restringe inserción externa (contenido +18/sensible o cuenta privada).'
              });
              return;
            }
            reportHeight();
            setTimeout(reportHeight, 350);
            setTimeout(reportHeight, 1000);
            notify({ type: 'ready' });
          })
          .catch(function () {
            notify({
              type: 'embed_restricted',
              reason: 'No se pudo insertar este post de X.'
            });
          });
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
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"
    />
    <meta name="referrer" content="strict-origin-when-cross-origin" />
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body {
        width: 100%;
        height: 100%;
        background-color: #000000;
        overflow: hidden;
      }
      iframe {
        width: 100%;
        height: 100%;
        border: 0;
        display: block;
      }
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
              window.ReactNativeWebView.postMessage(
                JSON.stringify({
                  type: 'embed_restricted',
                  reason: 'El creador de TikTok desactivó la reproducción fuera de TikTok.'
                })
              );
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
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"
    />
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body {
        width: 100%;
        height: 100%;
        background-color: #000000;
        overflow: hidden;
      }
      iframe {
        width: 100%;
        height: 100%;
        border: 0;
        display: block;
        background-color: #FFFFFF;
      }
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

/**
 * Contenedor universal para Camino B (oEmbed):
 * - Si el JSON oEmbed entregó un `<iframe src="...">` (Vimeo, Dailymotion, TED, Streamable, Spotify, SoundCloud, Loom, PeerTube...),
 *   lo adapta al 100% del ancho/alto móvil ignorando anchos fijos de escritorio (`width="640"`).
 * - Si entregó un widget rico con `<script>` (ej. Reddit o CodePen), lo monta y auto-mide su altura con ResizeObserver.
 */
function buildUniversalOEmbedHtml(iframeSrc, rawOEmbedHtml) {
  if (iframeSrc) {
    return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"
    />
    <meta name="referrer" content="strict-origin-when-cross-origin" />
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body {
        width: 100%;
        height: 100%;
        background-color: #000000;
        overflow: hidden;
      }
      .player-wrap {
        position: relative;
        width: 100%;
        height: 100%;
      }
      iframe {
        position: absolute;
        top: 0;
        left: 0;
        width: 100% !important;
        height: 100% !important;
        border: 0 !important;
        display: block;
      }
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
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"
    />
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body {
        width: 100%;
        background-color: #000000;
        overflow: hidden;
      }
      #oembed-root {
        width: 100%;
      }
      #oembed-root iframe {
        max-width: 100% !important;
        width: 100% !important;
      }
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
        if (h > 80) {
          notify({ type: 'resize', height: h + 4 });
        }
      }
      window.addEventListener('load', function () {
        reportHeight();
        setTimeout(reportHeight, 500);
        setTimeout(reportHeight, 1400);
        notify({ type: 'ready' });
      });
      var rootEl = document.getElementById('oembed-root');
      if (rootEl && typeof ResizeObserver !== 'undefined') {
        var ro = new ResizeObserver(reportHeight);
        ro.observe(rootEl);
      }
    </script>
  </body>
</html>`;
}

function unwrapAndroidIntentFallbackUrl(navUrl = '') {
  if (!navUrl.startsWith('intent://')) return navUrl;
  const fallbackMatch = navUrl.match(/S\.browser_fallback_url=([^;&]+)/i);
  if (fallbackMatch && fallbackMatch[1]) {
    try {
      return decodeURIComponent(fallbackMatch[1]);
    } catch {
      return '';
    }
  }
  return '';
}

function extractResolvedFacebookUrlFromNav(navUrl = '') {
  const candidate = unwrapAndroidIntentFallbackUrl(navUrl);
  if (!/^https?:\/\//i.test(candidate)) return null;

  try {
    const u = new URL(candidate);
    if (
      (u.pathname.includes('/login') || u.pathname.includes('/checkpoint')) &&
      u.searchParams.get('next')
    ) {
      return extractResolvedFacebookUrlFromNav(u.searchParams.get('next'));
    }

    const normalized = normalizeFacebookCanonicalUrl(u.toString());
    if (isResolvedFacebookMediaPath(normalized)) {
      return normalized;
    }
  } catch {
    return null;
  }

  return null;
}

function extractResolvedTikTokFromNav(navUrl = '') {
  const candidate = unwrapAndroidIntentFallbackUrl(navUrl);
  if (!candidate) return null;
  const id = extractTikTokIdFromUrlString(candidate);
  if (!id) return null;
  return {
    videoId: id,
    isPhoto: /\/photo\/\d+/i.test(candidate),
  };
}

function extractResolvedInstagramFromNav(navUrl = '') {
  const candidate = unwrapAndroidIntentFallbackUrl(navUrl);
  if (!/^https?:\/\//i.test(candidate)) return null;
  try {
    const u = new URL(candidate);
    if (u.pathname.includes('/accounts/login') && u.searchParams.get('next')) {
      const nextParam = u.searchParams.get('next');
      const fullNext = nextParam.startsWith('http')
        ? nextParam
        : `https://www.instagram.com${nextParam}`;
      return extractResolvedInstagramFromNav(fullNext);
    }
    return extractInstagramShortcodeFromUrlString(u.pathname);
  } catch {
    return null;
  }
}

function isAutoplayingOEmbedProvider(urlStr = '') {
  return /dailymotion\.com|dai\.ly/i.test(urlStr);
}

function getDailymotionFallbackThumb(urlStr = '') {
  const m =
    urlStr.match(/[?&]video=([a-zA-Z0-9]+)/i) ||
    urlStr.match(/\/(?:embed\/)?video\/([a-zA-Z0-9]+)/i);
  return m && m[1] ? `https://www.dailymotion.com/thumbnail/video/${m[1]}` : null;
}

export default function DynamicVideoCard({ item, defaultPlaying = false }) {
  const isCaminoB = item.platform === 'other';
  const isFacebook = item.platform === 'facebook';
  const isX = item.platform === 'x';
  const isTikTok = item.platform === 'tiktok';
  const isInstagram = item.platform === 'instagram';

  const [isPlayingInline, setIsPlayingInline] = useState(defaultPlaying);
  const [playerReady, setPlayerReady] = useState(false);
  const [isVertical, setIsVertical] = useState(Boolean(item.isVertical));
  const [reloadNonce, setReloadNonce] = useState(0);

  const [measuredSize, setMeasuredSize] = useState(null);
  const [lockedFbSize, setLockedFbSize] = useState(null);
  const [dynamicWidgetHeight, setDynamicWidgetHeight] = useState(380);
  const [thumbLoadFailed, setThumbLoadFailed] = useState(false);

  // Estado del pipeline externo (Camino B -> Camino C -> Fallback)
  // resolvedPath: 'SEARCHING' | 'B' | 'C' | 'FALLBACK'
  const [oembedState, setOembedState] = useState({
    searching: isCaminoB && !item.directIframeSrc,
    found: Boolean(item.directIframeSrc),
    resolvedPath: item.directIframeSrc ? 'B' : 'SEARCHING',
    requiresFacadeBeforePlay: Boolean(
      item.directIframeSrc && isAutoplayingOEmbedProvider(item.directIframeSrc)
    ),
    providerName: null,
    providerOrigin: item.directIframeSrc
      ? (() => {
          try {
            return new URL(item.directIframeSrc).origin;
          } catch {
            return PLAYER_ORIGIN;
          }
        })()
      : PLAYER_ORIGIN,
    discoveryMethod: item.directIframeSrc ? 'direct_iframe' : null,
    oembedEndpoint: null,
    iframeSrc: item.directIframeSrc || null,
    oembedHtml: null,
    compactHeight: null,
  });

  const baseTheme = PLATFORM_THEME[item.platform] || PLATFORM_THEME.other;
  const externalBadgeColor =
    oembedState.resolvedPath === 'C'
      ? '#4F46E5'
      : oembedState.resolvedPath === 'FALLBACK'
      ? '#475569'
      : '#0D9488';

  const theme = isCaminoB
    ? {
        ...baseTheme,
        color: externalBadgeColor,
        label: (
          oembedState.providerName ||
          item.domainName ||
          'ORIGEN'
        ).toUpperCase(),
        appName: oembedState.providerName || item.domainName || 'Origen',
      }
    : baseTheme;

  const usesClickToMountFacade =
    item.platform === 'youtube' ||
    (isCaminoB && oembedState.found && oembedState.requiresFacadeBeforePlay);

  const isPreloadedEmbedPlatform =
    isFacebook ||
    isX ||
    isTikTok ||
    isInstagram ||
    (isCaminoB &&
      (oembedState.searching ||
        (oembedState.found && !oembedState.requiresFacadeBeforePlay)));

  const [resolvedUrl, setResolvedUrl] = useState(item.cleanUrl);
  const [resolvedMediaId, setResolvedMediaId] = useState(item.videoId || null);
  const [igMediaType, setIgMediaType] = useState(item.igMediaType || 'reel');

  const [resolveStage, setResolveStage] = useState(
    (isFacebook || isTikTok || isInstagram) && item.needsRedirectResolution
      ? 'fetching'
      : 'ready'
  );
  const redirectTimerRef = useRef(null);

  const [metadata, setMetadata] = useState({
    title: item.fallbackTitle || null,
    description: null,
    authorName: item.authorHandle ? `@${item.authorHandle}` : null,
    thumbnailUrl: item.thumbnailUrl,
    canEmbed:
      item.platform === 'youtube' ||
      item.platform === 'facebook' ||
      item.platform === 'x' ||
      (item.platform === 'tiktok' && !item.isPhotoPost) ||
      item.platform === 'instagram' ||
      isCaminoB,
    embedBlockedReason: item.isPhotoPost
      ? 'Carrusel de fotos de TikTok; ábrelo directamente en TikTok.'
      : null,
  });
  const [loadingMeta, setLoadingMeta] = useState(false);

  useEffect(() => {
    if (!isFacebook || !measuredSize) return;
    setLockedFbSize((prev) => {
      if (!prev) return measuredSize;
      return prev;
    });
  }, [isFacebook, measuredSize]);

  useEffect(() => {
    let isMounted = true;
    setIsPlayingInline(defaultPlaying);
    setPlayerReady(false);
    setThumbLoadFailed(false);
    setIsVertical(Boolean(item.isVertical));
    setMeasuredSize(null);
    setLockedFbSize(null);
    setDynamicWidgetHeight(380);
    setResolvedUrl(item.cleanUrl);
    setResolvedMediaId(item.videoId || null);
    setIgMediaType(item.igMediaType || 'reel');
    setResolveStage(
      (item.platform === 'facebook' ||
        item.platform === 'tiktok' ||
        item.platform === 'instagram') &&
        item.needsRedirectResolution
        ? 'fetching'
        : 'ready'
    );

    if (redirectTimerRef.current) {
      clearTimeout(redirectTimerRef.current);
      redirectTimerRef.current = null;
    }

    if (item.platform === 'youtube' && item.cleanUrl) {
      setLoadingMeta(true);
      fetchYouTubeOEmbed(item.cleanUrl, item.thumbnailUrl).then((res) => {
        if (!isMounted) return;
        setMetadata((prev) => ({
          title: res.title || item.fallbackTitle || prev.title,
          authorName: res.authorName,
          thumbnailUrl: res.thumbnailUrl || item.thumbnailUrl,
          canEmbed: res.canEmbed,
          embedBlockedReason: res.embedBlockedReason,
        }));
        setLoadingMeta(false);
      });
    } else if (item.platform === 'facebook' && (item.originalUrl || item.cleanUrl)) {
      setLoadingMeta(true);
      fetchFacebookMetadata(item.originalUrl || item.cleanUrl, item.isVertical).then(
        (res) => {
          if (!isMounted) return;
          const nextUrl = res.resolvedUrl || item.cleanUrl;
          setResolvedUrl(nextUrl);
          if (res.isVertical !== Boolean(item.isVertical)) {
            setMeasuredSize(null);
            setLockedFbSize(null);
            setIsVertical(Boolean(res.isVertical));
          }
          setMetadata({
            title: res.title || item.fallbackTitle || null,
            authorName: res.authorName || null,
            thumbnailUrl: res.thumbnailUrl || null,
            canEmbed: true,
            embedBlockedReason: null,
          });
          setLoadingMeta(false);

          if (item.needsRedirectResolution && !res.isResolvedCanonical) {
            setResolveStage('webview_redirect');
          } else {
            setResolveStage('ready');
          }
        }
      );
    } else if (item.platform === 'x') {
      setLoadingMeta(true);
      setMetadata({
        title: item.fallbackTitle || null,
        authorName: item.authorHandle ? `@${item.authorHandle}` : null,
        thumbnailUrl: null,
        canEmbed: true,
        embedBlockedReason: null,
      });
      fetchXMetadata(item.originalUrl || item.cleanUrl, item.videoId).then((res) => {
        if (!isMounted) return;
        if (res.tweetId) {
          setResolvedMediaId(res.tweetId);
        }
        if (res.resolvedUrl) {
          setResolvedUrl(res.resolvedUrl);
        }
        setMetadata((prev) => ({
          title: res.title || item.fallbackTitle || prev.title,
          authorName:
            res.authorName ||
            (item.authorHandle ? `@${item.authorHandle}` : prev.authorName),
          thumbnailUrl: null,
          canEmbed: res.canEmbed,
          embedBlockedReason: res.embedBlockedReason,
        }));
        setLoadingMeta(false);
      });
    } else if (item.platform === 'tiktok') {
      setLoadingMeta(true);
      setMetadata({
        title: item.fallbackTitle || null,
        authorName: item.authorHandle ? `@${item.authorHandle}` : null,
        thumbnailUrl: null,
        canEmbed: !item.isPhotoPost,
        embedBlockedReason: item.isPhotoPost
          ? 'Carrusel de fotos de TikTok; ábrelo directamente en TikTok.'
          : null,
      });
      fetchTikTokMetadata(
        item.originalUrl || item.cleanUrl,
        item.videoId,
        item.isPhotoPost
      ).then((res) => {
        if (!isMounted) return;
        if (res.videoId) {
          setResolvedMediaId(res.videoId);
        }
        if (res.resolvedUrl) {
          setResolvedUrl(res.resolvedUrl);
        }
        setMetadata({
          title: res.title || item.fallbackTitle || null,
          authorName:
            res.authorName ||
            (item.authorHandle ? `@${item.authorHandle}` : null),
          thumbnailUrl: res.thumbnailUrl || null,
          canEmbed: res.videoId ? res.canEmbed : true,
          embedBlockedReason: res.embedBlockedReason,
        });
        setLoadingMeta(false);

        if (!res.videoId && item.needsRedirectResolution) {
          setResolveStage('webview_redirect');
        } else {
          setResolveStage('ready');
        }
      });
    } else if (item.platform === 'instagram') {
      setLoadingMeta(true);
      setMetadata({
        title: item.fallbackTitle || null,
        authorName: null,
        thumbnailUrl: null,
        canEmbed: true,
        embedBlockedReason: null,
      });
      fetchInstagramMetadata(
        item.originalUrl || item.cleanUrl,
        item.videoId,
        item.igMediaType
      ).then((res) => {
        if (!isMounted) return;
        if (res.shortcode) {
          setResolvedMediaId(res.shortcode);
        }
        if (res.mediaType) {
          setIgMediaType(res.mediaType);
        }
        if (res.resolvedUrl) {
          setResolvedUrl(res.resolvedUrl);
        }
        setMetadata({
          title: res.title || item.fallbackTitle || null,
          authorName: res.authorName || null,
          thumbnailUrl: res.thumbnailUrl || null,
          canEmbed: true,
          embedBlockedReason: null,
        });
        setLoadingMeta(false);

        if (!res.shortcode && item.needsRedirectResolution) {
          setResolveStage('webview_redirect');
        } else {
          setResolveStage('ready');
        }
      });
    } else {
      // ======================================================================
      // FLUJO EXTERNO: Camino B (oEmbed) -> Camino C (OpenGraph) -> Fallback Final
      // ======================================================================
      if (item.directIframeSrc) {
        let directOrigin = PLAYER_ORIGIN;
        try {
          directOrigin = new URL(item.directIframeSrc).origin;
        } catch {}
        const needsFacade = isAutoplayingOEmbedProvider(item.directIframeSrc);
        setOembedState({
          searching: false,
          found: true,
          resolvedPath: 'B',
          requiresFacadeBeforePlay: needsFacade,
          providerName: item.domainName || 'Embed',
          providerOrigin: directOrigin,
          discoveryMethod: 'direct_iframe',
          oembedEndpoint: null,
          iframeSrc: item.directIframeSrc,
          oembedHtml: null,
          compactHeight: null,
        });
        setMetadata({
          title: item.fallbackTitle || `Reproductor embebido (${item.domainName})`,
          description: null,
          authorName: null,
          thumbnailUrl: needsFacade
            ? getDailymotionFallbackThumb(item.directIframeSrc)
            : null,
          canEmbed: true,
          embedBlockedReason: null,
        });
        setLoadingMeta(false);
      } else {
        setLoadingMeta(true);
        setOembedState({
          searching: true,
          found: false,
          resolvedPath: 'SEARCHING',
          requiresFacadeBeforePlay: false,
          providerName: null,
          providerOrigin: PLAYER_ORIGIN,
          discoveryMethod: null,
          oembedEndpoint: null,
          iframeSrc: null,
          oembedHtml: null,
          compactHeight: null,
        });
        setMetadata({
          title: item.fallbackTitle || item.cleanUrl,
          description: null,
          authorName: item.domainName || null,
          thumbnailUrl: null,
          canEmbed: true,
          embedBlockedReason: null,
        });

        discoverOEmbedMetadata(item.originalUrl || item.cleanUrl).then((res) => {
          if (!isMounted) return;
          if (res.resolvedUrl) {
            setResolvedUrl(res.resolvedUrl);
          }

          if (res.oembedFound) {
            const needsFacade = isAutoplayingOEmbedProvider(
              res.iframeSrc || res.resolvedUrl || ''
            );
            setIsVertical(Boolean(res.isVertical));
            setOembedState({
              searching: false,
              found: true,
              resolvedPath: 'B',
              requiresFacadeBeforePlay: needsFacade,
              providerName: res.providerName || item.domainName,
              providerOrigin: res.providerOrigin || PLAYER_ORIGIN,
              discoveryMethod: res.discoveryMethod,
              oembedEndpoint: res.oembedEndpoint,
              iframeSrc: res.iframeSrc,
              oembedHtml: res.oembedHtml,
              compactHeight: res.compactHeight,
            });
            setMetadata({
              title: res.title || item.fallbackTitle || item.cleanUrl,
              description: null,
              authorName: res.authorName || res.providerName || item.domainName,
              thumbnailUrl:
                res.thumbnailUrl ||
                (needsFacade
                  ? getDailymotionFallbackThumb(res.iframeSrc || res.resolvedUrl)
                  : null),
              canEmbed: true,
              embedBlockedReason: null,
            });
          } else if (res.resolvedPath === 'C') {
            // CAMINO C: Vista previa OpenGraph / Twitter Card con apertura directa en origen
            setOembedState({
              searching: false,
              found: false,
              resolvedPath: 'C',
              requiresFacadeBeforePlay: false,
              providerName: res.providerName || item.domainName || null,
              providerOrigin: PLAYER_ORIGIN,
              discoveryMethod: 'opengraph_meta',
              oembedEndpoint: null,
              iframeSrc: null,
              oembedHtml: null,
              compactHeight: null,
            });
            setMetadata({
              title: res.title || item.fallbackTitle || item.cleanUrl,
              description: res.description || null,
              authorName: res.authorName || item.domainName || null,
              thumbnailUrl: res.thumbnailUrl || null,
              canEmbed: false,
              embedBlockedReason:
                'Vista previa OpenGraph (este sitio no ofrece reproductor embebido; ábrelo en origen).',
            });
          } else {
            // FALLBACK FINAL: Sin soporte en A, B ni C (o enlace bloqueado) -> Ir a app de origen
            setOembedState({
              searching: false,
              found: false,
              resolvedPath: 'FALLBACK',
              requiresFacadeBeforePlay: false,
              providerName: null,
              providerOrigin: PLAYER_ORIGIN,
              discoveryMethod: null,
              oembedEndpoint: null,
              iframeSrc: null,
              oembedHtml: null,
              compactHeight: null,
            });
            setMetadata({
              title: item.fallbackTitle || res.title || item.cleanUrl,
              description: null,
              authorName: item.domainName || null,
              thumbnailUrl: null,
              canEmbed: false,
              embedBlockedReason:
                res.fallbackReason ||
                'Este enlace requiere abrirse directamente en su app o navegador de origen.',
            });
          }
          setLoadingMeta(false);
        });
      }
    }

    return () => {
      isMounted = false;
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, [
    item.cleanUrl,
    item.originalUrl,
    item.platform,
    item.videoId,
    item.igMediaType,
    item.isPhotoPost,
    item.authorHandle,
    item.domainName,
    item.directIframeSrc,
    item.thumbnailUrl,
    item.fallbackTitle,
    item.isVertical,
    item.needsRedirectResolution,
    defaultPlaying,
  ]);

  useEffect(() => {
    if (resolveStage === 'webview_redirect') {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
      redirectTimerRef.current = setTimeout(() => {
        if ((isTikTok || isInstagram) && !resolvedMediaId) {
          setMetadata((prev) => ({
            ...prev,
            canEmbed: false,
            embedBlockedReason: `No se pudo expandir el enlace corto; ábrelo directamente en ${theme.appName}.`,
          }));
        }
        setResolveStage('ready');
      }, 3000);
    }
    return () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
  }, [resolveStage, isTikTok, isInstagram, resolvedMediaId, theme.appName]);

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
      lockedFbSize.height
    );
  }, [isFacebook, resolvedUrl, lockedFbSize]);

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

  const caminoBPlayerHtml = useMemo(() => {
    if (!isCaminoB || !oembedState.found) return '';
    return buildUniversalOEmbedHtml(
      oembedState.iframeSrc,
      oembedState.oembedHtml
    );
  }, [isCaminoB, oembedState.found, oembedState.iframeSrc, oembedState.oembedHtml]);

  const handleOpenNativeApp = async () => {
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

  const handleWebViewRedirectCheck = (navUrl = '') => {
    if (!navUrl) return false;

    if (isFacebook) {
      const fbCandidate = extractResolvedFacebookUrlFromNav(navUrl);
      if (fbCandidate) {
        if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
        setResolvedUrl(fbCandidate);
        if (/\/reel(s)?\//i.test(fbCandidate) && !isVertical) {
          setMeasuredSize(null);
          setLockedFbSize(null);
          setIsVertical(true);
        }
        setPlayerReady(false);
        setResolveStage('ready');
        return true;
      }
    } else if (isTikTok) {
      const ttCandidate = extractResolvedTikTokFromNav(navUrl);
      if (ttCandidate && ttCandidate.videoId) {
        if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
        setResolvedMediaId(ttCandidate.videoId);
        setResolvedUrl(`https://www.tiktok.com/@tiktok/video/${ttCandidate.videoId}`);
        if (ttCandidate.isPhoto) {
          setMetadata((prev) => ({
            ...prev,
            canEmbed: false,
            embedBlockedReason:
              'Carrusel de fotos de TikTok; ábrelo directamente en TikTok.',
          }));
        }
        setPlayerReady(false);
        setResolveStage('ready');
        return true;
      }
    } else if (isInstagram) {
      const igCandidate = extractResolvedInstagramFromNav(navUrl);
      if (igCandidate && igCandidate.shortcode) {
        if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
        setResolvedMediaId(igCandidate.shortcode);
        setIgMediaType(igCandidate.mediaType);
        setResolvedUrl(
          `https://www.instagram.com/${igCandidate.mediaType}/${igCandidate.shortcode}/`
        );
        setPlayerReady(false);
        setResolveStage('ready');
        return true;
      }
    }

    return false;
  };

  const handlePlayerShouldStartRequest = (request) => {
    const reqUrl = request?.url || '';

    // 1. Interceptar esquemas nativos de apps (fb://, instagram://, tiktok://, vimeo://, spotify://, intent://, etc.)
    if (
      !reqUrl.startsWith('http://') &&
      !reqUrl.startsWith('https://') &&
      !reqUrl.startsWith('about:') &&
      !reqUrl.startsWith('data:') &&
      !reqUrl.startsWith('blob:')
    ) {
      handleOpenNativeApp();
      return false;
    }

    // Nota importante de Android WebView (`RNCWebViewClient.java`):
    // Android NO informa `isTopFrame` en `onShouldStartLoadWithRequest` y dispara este callback
    // también en redirecciones internas de `<iframe>` (como geo.dailymotion.com y player.vimeo.com).
    // Por eso:
    // - En iOS, si `request.isTopFrame === false`, siempre permitimos el subframe.
    // - En Camino B (oEmbed universal), permitimos todas las navegaciones HTTP/HTTPS internas del reproductor.
    // - En Camino A, solo interceptamos clics explícitos a páginas de vista fuera de `/embed/`, `/player/` o `/plugins/`.
    if (request?.isTopFrame === false || isCaminoB) {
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
        handleOpenNativeApp();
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
        const clamped = Math.max(160, Math.min(720, Math.ceil(msg.height)));
        setDynamicWidgetHeight((prev) =>
          Math.abs(prev - clamped) > 4 ? clamped : prev
        );
      } else if (msg.type === 'embed_restricted') {
        setIsPlayingInline(false);
        setMetadata((prev) => ({
          ...prev,
          canEmbed: false,
          embedBlockedReason:
            msg.reason ||
            `Este contenido no permite reproducción embebida fuera de ${theme.appName}.`,
        }));
      } else if (msg.type === 'error') {
        const restrictedCodes = [101, 150, 153];
        const reason = restrictedCodes.includes(Number(msg.code))
          ? `El propietario del video restringe reproducirlo fuera de ${theme.appName} (código ${msg.code}).`
          : `No se pudo reproducir embebido (código ${msg.code}).`;

        setIsPlayingInline(false);
        setMetadata((prev) => ({
          ...prev,
          canEmbed: false,
          embedBlockedReason: reason,
        }));
      }
    } catch {
      // Ignorar mensajes externos
    }
  };

  // Cálculo dinámico de dimensiones según red (Camino A) o respuesta oEmbed (Camino B)
  const containerDimensionsStyle =
    isX && metadata.canEmbed
      ? { height: dynamicWidgetHeight }
      : isInstagram && metadata.canEmbed
      ? styles.mediaInstagram
      : isTikTok && metadata.canEmbed
      ? styles.mediaTikTok
      : isCaminoB && oembedState.found && oembedState.compactHeight
      ? { height: oembedState.compactHeight }
      : isCaminoB && oembedState.found && !oembedState.iframeSrc
      ? { height: dynamicWidgetHeight }
      : isVertical
      ? styles.mediaVertical
      : styles.mediaHorizontal;

  const activeWidth = lockedFbSize?.width || measuredSize?.width || 350;
  const activeHeight = lockedFbSize?.height || measuredSize?.height || 197;

  const computedEmbedPreview = isFacebook
    ? buildFacebookEmbedPluginUrl(
        resolvedUrl || item.cleanUrl,
        activeWidth,
        activeHeight,
        false
      )
    : isX && resolvedMediaId
    ? `https://platform.twitter.com/embed/Tweet.html?id=${resolvedMediaId}`
    : isTikTok && resolvedMediaId
    ? buildTikTokPlayerUrl(resolvedMediaId)
    : isInstagram && resolvedMediaId
    ? buildInstagramEmbedUrl(resolvedMediaId, igMediaType)
    : isCaminoB && oembedState.found
    ? oembedState.iframeSrc || 'Widget HTML oEmbed'
    : item.embedUrl;

  const activePathLabel = isCaminoB
    ? oembedState.searching
      ? 'Evaluando Camino B -> C -> Fallback...'
      : oembedState.resolvedPath === 'B'
      ? `B (oEmbed · ${
          oembedState.discoveryMethod === 'link_tag_html'
            ? '<link json+oembed>'
            : oembedState.discoveryMethod === 'direct_iframe'
            ? 'iframe directo'
            : 'endpoint oEmbed'
        })`
      : oembedState.resolvedPath === 'C'
      ? 'C (Tarjeta OpenGraph -> Abrir en origen)'
      : 'Fallback (Bloqueado / Sin metadatos -> App de origen)'
    : metadata.canEmbed
    ? `A (5 grandes · ${theme.appName})`
    : `A restringido -> Fallback a ${theme.appName}`;

  const headerRightLabel = isCaminoB
    ? oembedState.searching
      ? 'Analizando enlace...'
      : oembedState.resolvedPath === 'B'
      ? 'Camino B · Reproductor oEmbed'
      : oembedState.resolvedPath === 'C'
      ? 'Camino C · Vista previa OpenGraph'
      : 'Fallback · Directo a origen'
    : !metadata.canEmbed
    ? 'Restringido · Abrir en app'
    : INPUT_KIND_LABELS[item.inputKind] || item.inputKind;

  const hasValidThumbnail = Boolean(metadata.thumbnailUrl && !thumbLoadFailed);
  const isCleanOpenGraphPreview =
    isCaminoB && oembedState.resolvedPath === 'C' && hasValidThumbnail;

  const fallbackCardTitle = isFacebook
    ? isVertical
      ? 'Reel compartido de Facebook'
      : 'Video compartido de Facebook'
    : isX
    ? 'Publicación compartida de X'
    : isTikTok
    ? 'Video compartido de TikTok'
    : isInstagram
    ? 'Reel compartido de Instagram'
    : `Contenido de ${theme.appName}`;

  return (
    <View style={styles.card}>
      {/* Cabecera con red detectada y camino aplicado */}
      <View style={styles.cardHeader}>
        <View style={[styles.platformBadge, { backgroundColor: theme.color }]}>
          <Text style={styles.platformBadgeText}>{theme.label}</Text>
        </View>
        <Text style={styles.kindLabel} numberOfLines={1}>
          {headerRightLabel}
        </Text>
      </View>

      {/* Contenedor multimedia dinámico */}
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
                  if (handleWebViewRedirectCheck(reqUrl)) {
                    return false;
                  }
                  return /^https?:\/\//i.test(reqUrl);
                }}
                onNavigationStateChange={(navState) => {
                  handleWebViewRedirectCheck(navState?.url || '');
                }}
              />
            )}

            {/* CAMINO A: FACEBOOK */}
            {isFacebook && resolveStage === 'ready' && lockedFbSize && facebookIframeHtml ? (
              <WebView
                key={`fb-${resolvedUrl}-${lockedFbSize.width}x${lockedFbSize.height}-${reloadNonce}`}
                source={{ html: facebookIframeHtml, baseUrl: PLAYER_ORIGIN }}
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
                onShouldStartLoadWithRequest={handlePlayerShouldStartRequest}
                onMessage={handlePlayerMessage}
              />
            ) : null}

            {/* CAMINO A: X */}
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
                onShouldStartLoadWithRequest={handlePlayerShouldStartRequest}
                onMessage={handlePlayerMessage}
              />
            ) : null}

            {/* CAMINO A: TIKTOK */}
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
                onShouldStartLoadWithRequest={handlePlayerShouldStartRequest}
                onMessage={handlePlayerMessage}
              />
            ) : null}

            {/* CAMINO A: INSTAGRAM */}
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
                onShouldStartLoadWithRequest={handlePlayerShouldStartRequest}
                onMessage={handlePlayerMessage}
              />
            ) : null}

            {/* CAMINO B: REPRODUCTOR UNIVERSAL OEMBED DESCUBIERTO */}
            {isCaminoB && oembedState.found && caminoBPlayerHtml ? (
              <WebView
                key={`oembed-${resolvedUrl}-${oembedState.providerOrigin}-${reloadNonce}`}
                source={{
                  html: caminoBPlayerHtml,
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
                onShouldStartLoadWithRequest={handlePlayerShouldStartRequest}
                onMessage={handlePlayerMessage}
              />
            ) : null}

            {(oembedState.searching ||
              resolveStage !== 'ready' ||
              (!isFacebook && !isCaminoB && !resolvedMediaId) ||
              !playerReady) && (
              <View style={styles.loadingOverlay} pointerEvents="none">
                <ActivityIndicator size="large" color="#FFFFFF" />
                <Text style={styles.loadingText}>
                  {oembedState.searching
                    ? `Buscando reproductor oEmbed en ${item.domainName}...`
                    : resolveStage !== 'ready' ||
                      (!isFacebook && !isCaminoB && !resolvedMediaId)
                    ? `Resolviendo enlace de ${theme.appName}...`
                    : `Cargando reproductor de ${theme.appName}...`}
                </Text>
              </View>
            )}
          </View>
        ) : isPlayingInline && metadata.canEmbed ? (
          /* REPRODUCTORES CON FACHADA PREVIA (YouTube y proveedores oEmbed con autostart como Dailymotion) */
          <View style={styles.webviewWrapper}>
            {isCaminoB && oembedState.found && caminoBPlayerHtml ? (
              <WebView
                key={`oembed-play-${resolvedUrl}-${oembedState.providerOrigin}-${reloadNonce}`}
                source={{
                  html: caminoBPlayerHtml,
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
                onShouldStartLoadWithRequest={handlePlayerShouldStartRequest}
                onMessage={handlePlayerMessage}
              />
            ) : (
              <WebView
                key={`yt-play-${item.videoId}`}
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
                onShouldStartLoadWithRequest={handlePlayerShouldStartRequest}
                onMessage={handlePlayerMessage}
              />
            )}
            {!playerReady && (
              <View style={styles.loadingOverlay} pointerEvents="none">
                <ActivityIndicator size="large" color="#FFFFFF" />
                <Text style={styles.loadingText}>Cargando reproductor...</Text>
              </View>
            )}
          </View>
        ) : (
          /* FACHADA YOUTUBE / CAMINO C (OPENGRAPH) / TARJETA FALLBACK BLOQUEADA */
          <Pressable
            style={styles.posterButton}
            onPress={() => {
              if (metadata.canEmbed) {
                setPlayerReady(false);
                setIsPlayingInline(true);
              } else {
                handleOpenNativeApp();
              }
            }}
          >
            {hasValidThumbnail ? (
              <Image
                source={{ uri: metadata.thumbnailUrl }}
                style={styles.thumbnail}
                resizeMode="cover"
                onError={() => setThumbLoadFailed(true)}
              />
            ) : (
              <View style={styles.placeholderThumb}>
                <View style={styles.fallbackIconCircle}>
                  <Text style={styles.fallbackIconText}>↗</Text>
                </View>
                <Text style={styles.placeholderBrand}>{theme.label}</Text>
              </View>
            )}

            <View
              style={[
                styles.posterOverlay,
                isCleanOpenGraphPreview && styles.openGraphCornerOverlay,
              ]}
            >
              {metadata.canEmbed ? (
                <View style={[styles.playCircle, { backgroundColor: theme.color }]}>
                  <Text style={styles.playIcon}>▶</Text>
                </View>
              ) : isCleanOpenGraphPreview ? (
                /* Camino C con imagen OpenGraph: dejamos lucir la portada limpia con pill inferior */
                <View style={[styles.openNativePill, { backgroundColor: theme.color }]}>
                  <Text style={styles.openNativePillText}>
                    Abrir en {theme.appName} ↗
                  </Text>
                </View>
              ) : (
                /* Fallback Final y enlaces con embed bloqueado: tarjeta clara de acceso a app de origen */
                <View style={styles.externalNoticeBox}>
                  <Text style={styles.externalNoticeTitle}>
                    Abrir en app o sitio de origen
                  </Text>
                  {metadata.embedBlockedReason ? (
                    <Text style={styles.externalNoticeReason}>
                      {metadata.embedBlockedReason}
                    </Text>
                  ) : null}
                  <View style={[styles.openNativePill, { backgroundColor: theme.color }]}>
                    <Text style={styles.openNativePillText}>
                      Ir a {theme.appName} ↗
                    </Text>
                  </View>
                </View>
              )}
            </View>
          </Pressable>
        )}
      </View>

      {/* Metadatos, diagnóstico del camino tomado y acciones */}
      <View style={styles.cardBody}>
        {loadingMeta ? (
          <Text style={styles.metaHint}>
            {isCaminoB
              ? 'Autodescubriendo endpoint oEmbed y metadatos...'
              : 'Obteniendo metadatos...'}
          </Text>
        ) : (
          <>
            <Text style={styles.videoTitle} numberOfLines={2}>
              {metadata.title || fallbackCardTitle}
            </Text>
            {metadata.authorName ? (
              <Text style={styles.authorText}>{metadata.authorName}</Text>
            ) : null}
            {metadata.description ? (
              <Text style={styles.descriptionText} numberOfLines={2}>
                {metadata.description}
              </Text>
            ) : null}
          </>
        )}

        <View style={styles.debugBox}>
          <Text style={styles.debugLine} numberOfLines={1}>
            <Text style={styles.debugKey}>Camino: </Text>
            {activePathLabel}
          </Text>
          <Text style={styles.debugLine} numberOfLines={1}>
            <Text style={styles.debugKey}>Original: </Text>
            {item.originalUrl}
          </Text>
          {isCaminoB && oembedState.oembedEndpoint ? (
            <Text style={styles.debugLine} numberOfLines={1}>
              <Text style={styles.debugKey}>oEmbed API: </Text>
              {oembedState.oembedEndpoint}
            </Text>
          ) : null}
          <Text style={styles.debugLine} numberOfLines={1}>
            <Text style={styles.debugKey}>Embed: </Text>
            {computedEmbedPreview || 'Sin embed'}
          </Text>
        </View>

        <View style={styles.actionsRow}>
          {usesClickToMountFacade && metadata.canEmbed && (
            <Pressable
              style={[
                styles.actionBtn,
                isPlayingInline ? styles.secondaryBtn : styles.primaryBtn,
              ]}
              onPress={() => {
                setPlayerReady(false);
                setIsPlayingInline((prev) => !prev);
              }}
            >
              <Text
                style={
                  isPlayingInline ? styles.secondaryBtnText : styles.primaryBtnText
                }
              >
                {isPlayingInline ? 'Cerrar reproductor' : '▶ Reproducir aquí'}
              </Text>
            </Pressable>
          )}

          {isPreloadedEmbedPlatform && metadata.canEmbed && !oembedState.searching && (
            <Pressable
              style={[styles.actionBtn, styles.secondaryBtn]}
              onPress={() => {
                setPlayerReady(false);
                setReloadNonce((n) => n + 1);
              }}
            >
              <Text style={styles.secondaryBtnText}>↻ Reiniciar</Text>
            </Pressable>
          )}

          {isFacebook && metadata.canEmbed && (
            <Pressable
              style={[styles.actionBtn, styles.outlineBtn]}
              onPress={() => {
                setPlayerReady(false);
                setMeasuredSize(null);
                setLockedFbSize(null);
                setIsVertical((prev) => !prev);
              }}
            >
              <Text style={styles.outlineBtnText}>
                ↕ {isVertical ? 'Ver 16:9' : 'Ver Vertical'}
              </Text>
            </Pressable>
          )}

          <Pressable style={[styles.actionBtn, styles.outlineBtn]} onPress={handleOpenNativeApp}>
            <Text style={styles.outlineBtnText}>Abrir en {theme.appName} ↗</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#F9FAFB',
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  platformBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  platformBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  kindLabel: {
    fontSize: 12,
    color: '#6B7280',
    fontWeight: '500',
    marginLeft: 8,
    flexShrink: 1,
  },
  mediaContainer: {
    width: '100%',
    backgroundColor: '#000000',
  },
  mediaHorizontal: {
    aspectRatio: 16 / 9,
  },
  mediaVertical: {
    width: '78%',
    aspectRatio: 9 / 16,
    maxHeight: 460,
    alignSelf: 'center',
  },
  mediaTikTok: {
    width: '82%',
    aspectRatio: 9 / 16,
    maxHeight: 490,
    alignSelf: 'center',
  },
  mediaInstagram: {
    width: '88%',
    height: 500,
    alignSelf: 'center',
  },
  webviewWrapper: {
    flex: 1,
    backgroundColor: '#000000',
  },
  webview: {
    flex: 1,
    backgroundColor: '#000000',
  },
  hiddenResolverWebview: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  loadingText: {
    color: '#FFFFFF',
    fontSize: 13,
    marginTop: 8,
    textAlign: 'center',
  },
  posterButton: {
    flex: 1,
    position: 'relative',
  },
  thumbnail: {
    width: '100%',
    height: '100%',
  },
  placeholderThumb: {
    flex: 1,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  fallbackIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-end',
    marginRight: 14,
  },
  fallbackIconText: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 16,
    fontWeight: '700',
  },
  placeholderBrand: {
    color: 'rgba(255,255,255,0.2)',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  posterOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  openGraphCornerOverlay: {
    backgroundColor: 'rgba(0,0,0,0.14)',
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
    padding: 12,
  },
  playCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playIcon: {
    color: '#FFFFFF',
    fontSize: 24,
    marginLeft: 3,
  },
  externalNoticeBox: {
    backgroundColor: 'rgba(17, 24, 39, 0.88)',
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    maxWidth: '92%',
  },
  externalNoticeTitle: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
    marginBottom: 4,
    textAlign: 'center',
  },
  externalNoticeReason: {
    color: '#D1D5DB',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 10,
  },
  openNativePill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  openNativePillText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12,
  },
  cardBody: {
    padding: 14,
  },
  metaHint: {
    fontSize: 13,
    color: '#6B7280',
    marginBottom: 8,
  },
  videoTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    lineHeight: 21,
  },
  authorText: {
    fontSize: 13,
    color: '#4B5563',
    marginTop: 3,
  },
  descriptionText: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 5,
    lineHeight: 17,
  },
  debugBox: {
    marginTop: 10,
    backgroundColor: '#F3F4F6',
    borderRadius: 8,
    padding: 10,
    gap: 3,
  },
  debugLine: {
    fontSize: 12,
    color: '#374151',
  },
  debugKey: {
    fontWeight: '700',
    color: '#111827',
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  actionBtn: {
    paddingVertical: 9,
    paddingHorizontal: 13,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtn: {
    backgroundColor: '#111827',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  secondaryBtn: {
    backgroundColor: '#E5E7EB',
  },
  secondaryBtnText: {
    color: '#111827',
    fontSize: 13,
    fontWeight: '600',
  },
  outlineBtn: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#FFFFFF',
  },
  outlineBtnText: {
    color: '#1F2937',
    fontSize: 13,
    fontWeight: '600',
  },
});

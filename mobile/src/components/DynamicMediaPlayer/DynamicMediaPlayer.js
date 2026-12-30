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

function escapeHtmlAttr(value = '') {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function isSafeHttpUrl(rawUrl = '') {
  return /^https?:\/\//i.test(String(rawUrl || '').trim());
}

const ALLOWED_OEMBED_SCRIPT_HOSTS = new Set(['embed.reddit.com', 'platform.twitter.com', 'www.tiktok.com', 'www.instagram.com']);

function isAllowedScriptSrc(src = '') {
  try {
    const parsed = new URL(String(src).trim());
    return parsed.protocol === 'https:' && ALLOWED_OEMBED_SCRIPT_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function sanitizeOEmbedHtml(rawHtml = '') {
  if (!rawHtml) return '';
  return String(rawHtml)
    // Permitir únicamente scripts oficiales de embeds confiables (sin código inline); eliminar todo lo demás
    .replace(/<\s*script\b([^>]*)>([\s\S]*?)<\s*\/\s*script\s*>/gi, (full, attrs, inner) => {
      if (String(inner || '').trim().length > 0) return '';
      const srcMatch = String(attrs || '').match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const src = srcMatch ? srcMatch[1] || srcMatch[2] || srcMatch[3] || '' : '';
      return isAllowedScriptSrc(src)
        ? `<script async src="${escapeHtmlAttr(src)}" charset="UTF-8"></script>`
        : '';
    })
    // Eliminar etiquetas <style>, <object>, <embed>, <link>, <meta>
    .replace(/<\s*(style|object|embed|link|meta)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(style|object|embed|link|meta)[^>]*\/?\s*>/gi, '')
    // Eliminar manejadores de eventos inline (onload, onerror, onclick, etc.)
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    // Neutralizar URLs javascript:/vbscript:/data: en href/src
    .replace(/\b(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data):[^"']*\2/gi, '$1=$2#$2');
}

/**
 * Cola por URL de reproductores de Facebook:
 * - Videos/Reels con URLs distintas se cargan en paralelo sin bloquearse entre sí.
 * - Dos tarjetas que apuntan exactamente al mismo video dentro de una lista esperan turno
 *   para que ninguna de las dos se quede en negro.
 */
const FB_SLOT_RELEASE_AFTER_READY_MS = 450;
const FB_SLOT_MAX_HOLD_MS = 3000;
const fbQueuesByUrl = new Map();

function normalizeFbQueueKey(videoUrl = '') {
  return String(videoUrl || '').trim().toLowerCase() || '__default__';
}

function getFbBucket(videoKey) {
  let bucket = fbQueuesByUrl.get(videoKey);
  if (!bucket) {
    bucket = { activeId: null, queue: [] };
    fbQueuesByUrl.set(videoKey, bucket);
  }
  return bucket;
}

function pumpFacebookQueue(videoKey) {
  const bucket = fbQueuesByUrl.get(videoKey);
  if (!bucket || bucket.activeId !== null || bucket.queue.length === 0) return;
  const next = bucket.queue.shift();
  bucket.activeId = next.id;
  next.grant();
}

function requestFacebookSlot(videoKey, id, grant) {
  const bucket = getFbBucket(videoKey);
  if (bucket.activeId === id || bucket.queue.some((q) => q.id === id)) return;
  bucket.queue.push({ id, grant });
  pumpFacebookQueue(videoKey);
}

function releaseFacebookSlot(videoKey, id) {
  const bucket = fbQueuesByUrl.get(videoKey);
  if (!bucket) return;
  const idx = bucket.queue.findIndex((q) => q.id === id);
  if (idx >= 0) bucket.queue.splice(idx, 1);
  if (bucket.activeId === id) {
    bucket.activeId = null;
    pumpFacebookQueue(videoKey);
  }
  if (bucket.activeId === null && bucket.queue.length === 0) {
    fbQueuesByUrl.delete(videoKey);
  }
}

const FB_RESOLVER_INJECTED_JS = `
(function () {
  function report(candidate) {
    if (candidate && window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'fb_resolved', url: candidate }));
    }
  }
  function scan() {
    try {
      var href = window.location.href || '';
      if (/\\/(?:reels?|videos)\\/[0-9a-zA-Z_-]+|\\watch\\/?\\?v=\\d+/i.test(href)) {
        report(href);
        return;
      }
      var og = document.querySelector('meta[property="og:url"], link[rel="canonical"]');
      var ogVal = og && (og.getAttribute('content') || og.getAttribute('href'));
      if (ogVal && /\\/(?:reels?|videos)\\/[0-9a-zA-Z_-]+|\\watch\\/?\\?v=\\d+/i.test(ogVal)) {
        report(ogVal);
        return;
      }
      var html = document.documentElement ? document.documentElement.innerHTML.slice(0, 120000) : '';
      var reelM = html.match(/https?:\\\\?\\/\\\\?\\/(?:www|m)\\.facebook\\.com\\\\?\\/reels?\\\\?\\/(\\d{8,24})/i);
      if (reelM && reelM[1]) {
        report('https://www.facebook.com/reel/' + reelM[1]);
        return;
      }
      var vidM = html.match(/"video_id"\\s*:\\s*"(\\d{8,24})"/);
      if (vidM && vidM[1]) {
        report('https://www.facebook.com/watch/?v=' + vidM[1]);
      }
    } catch (_) {}
  }
  scan();
  setTimeout(scan, 350);
  setTimeout(scan, 900);
})();
true;
`;

let playerInstanceCounter = 0;

// Coordinador ligero global: garantiza un solo video inline reproduciéndose a la vez
let currentActivePlayerId = null;
const activePlayerSubscribers = new Set();

function claimActivePlayer(instanceId) {
  currentActivePlayerId = instanceId;
  activePlayerSubscribers.forEach((cb) => {
    try {
      cb(instanceId);
    } catch {}
  });
}

function buildDirectVideoHtml(videoUrl, posterUrl = '') {
  const safeVideo = isSafeHttpUrl(videoUrl) ? escapeHtmlAttr(videoUrl) : '';
  const safePoster = isSafeHttpUrl(posterUrl) ? escapeHtmlAttr(posterUrl) : '';
  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="referrer" content="no-referrer" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body { width: 100%; height: 100%; background: #000; overflow: hidden; display: flex; align-items: center; justify-content: center; }
      video { width: 100%; height: 100%; object-fit: contain; background: #000; display: block; }
    </style>
  </head>
  <body>
    <video
      id="v"
      ${safePoster ? `poster="${safePoster}"` : ''}
      controls
      autoplay
      playsinline
      webkit-playsinline
      preload="auto"
      onloadeddata="notifyReady();"
      oncanplay="notifyReady();"
      onplaying="notifyReady();"
      onerror="notifyReady();"
    >
      <source src="${safeVideo}" type="video/mp4" />
    </video>
    <script>
      function notifyReady() {
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'ready' }));
        }
      }
      var v = document.getElementById('v');
      if (v) {
        v.addEventListener('error', function () { notifyReady(); }, true);
        setTimeout(function () {
          try { var p = v.play(); if (p && p.catch) p.catch(function(){}); } catch (_) {}
        }, 120);
      }
    </script>
  </body>
</html>`;
}

function buildYouTubePlayerHtml(videoId, autoplay = true) {
  const safeVideoId = /^[a-zA-Z0-9_-]{11}$/.test(String(videoId || ''))
    ? String(videoId)
    : '';
  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <meta name="referrer" content="strict-origin-when-cross-origin" />
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body { width: 100vw; height: 100vh; max-width: 100%; max-height: 100%; background-color: #000; overflow: hidden; }
      #player, iframe { position: fixed; inset: 0; width: 100vw !important; height: 100vh !important; max-width: 100% !important; max-height: 100% !important; border: 0; display: block; }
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
        window.__miYtPlayer = new YT.Player('player', {
          width: '100%',
          height: '100%',
          videoId: '${safeVideoId}',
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

function buildFacebookIframeHtml(videoHref, width, height, instanceId = '', autoplay = false) {
  const basePluginSrc = buildFacebookEmbedPluginUrl(videoHref, width, height, autoplay);
  // Identificador único por tarjeta: evita que dos tarjetas del mismo video compartan la misma carga
  const pluginSrc = escapeHtmlAttr(
    instanceId
      ? `${basePluginSrc}&mi_instance=${encodeURIComponent(instanceId)}`
      : basePluginSrc
  );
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
  const safeTweetId = /^\d+$/.test(String(tweetId || '')) ? String(tweetId) : '';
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
          .createTweet('${safeTweetId}', root, {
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
  const safeVideoId = /^\d+$/.test(String(videoId || '')) ? String(videoId) : '';
  const playerSrc = escapeHtmlAttr(buildTikTokPlayerUrl(safeVideoId));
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
  const safeShortcode = /^[a-zA-Z0-9_-]+$/.test(String(shortcode || ''))
    ? String(shortcode)
    : '';
  const embedSrc = escapeHtmlAttr(buildInstagramEmbedUrl(safeShortcode, mediaType));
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

function buildRedditPostHtml(iframeSrc, rawOEmbedHtml) {
  const safeIframeSrc = isSafeHttpUrl(iframeSrc) ? escapeHtmlAttr(iframeSrc) : '';
  if (safeIframeSrc) {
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
        src="${safeIframeSrc}"
        frameborder="0"
        allow="fullscreen; picture-in-picture; encrypted-media"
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
      #reddit-root { width: 100%; }
      #reddit-root iframe { max-width: 100% !important; width: 100% !important; display: block; }
    </style>
  </head>
  <body>
    <div id="reddit-root">${sanitizeOEmbedHtml(rawOEmbedHtml)}</div>
    <script>
      function notify(payload) {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify(payload));
        }
      }
      function stripIframeAutoplay(root) {
        if (!root) return;
        var frames = root.querySelectorAll('iframe');
        for (var i = 0; i < frames.length; i++) {
          var f = frames[i];
          var allowAttr = f.getAttribute('allow') || '';
          if (/autoplay/i.test(allowAttr)) {
            var cleaned = allowAttr
              .split(';')
              .map(function (s) { return s.trim(); })
              .filter(function (s) { return s && !/^autoplay\\b/i.test(s); })
              .join('; ');
            f.setAttribute('allow', cleaned || 'fullscreen; picture-in-picture; encrypted-media');
          } else if (!allowAttr) {
            f.setAttribute('allow', 'fullscreen; picture-in-picture; encrypted-media');
          }
        }
      }
      function reportHeight() {
        var root = document.getElementById('reddit-root');
        if (!root) return;
        stripIframeAutoplay(root);
        var h = Math.ceil(root.getBoundingClientRect().height);
        if (h > 80) notify({ type: 'resize', height: h + 4 });
      }
      var rootEl = document.getElementById('reddit-root');
      if (rootEl && typeof MutationObserver !== 'undefined') {
        new MutationObserver(function () {
          stripIframeAutoplay(rootEl);
          reportHeight();
        }).observe(rootEl, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['allow', 'src'],
        });
      }
      if (rootEl && typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(reportHeight).observe(rootEl);
      }
      window.addEventListener('load', function () {
        stripIframeAutoplay(rootEl);
        reportHeight();
        setTimeout(reportHeight, 500);
        setTimeout(reportHeight, 1400);
        notify({ type: 'ready' });
      });
    </script>
  </body>
</html>`;
}

function buildUniversalOEmbedHtml(iframeSrc, rawOEmbedHtml) {
  const safeIframeSrc = isSafeHttpUrl(iframeSrc) ? escapeHtmlAttr(iframeSrc) : '';
  if (safeIframeSrc) {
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
        src="${safeIframeSrc}"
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
    <div id="oembed-root">${sanitizeOEmbedHtml(rawOEmbedHtml)}</div>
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
  isVisible = true,
  onMediaInteract = null,
}) {
  const isExternal = item.platform === 'other';
  const isFacebook = item.platform === 'facebook';
  const isX = item.platform === 'x';
  const isTikTok = item.platform === 'tiktok';
  const isInstagram = item.platform === 'instagram';
  const isReddit = item.platform === 'reddit';

  const [playerReady, setPlayerReady] = useState(false);
  const [measuredSize, setMeasuredSize] = useState(null);
  const [lockedFbSize, setLockedFbSize] = useState(null);
  const [dynamicWidgetHeight, setDynamicWidgetHeight] = useState(400);
  const [fbSlotGranted, setFbSlotGranted] = useState(false);

  const instanceIdRef = useRef(null);
  const lockedWidgetHeightRef = useRef(null);
  const ytWebViewRef = useRef(null);
  const directVideoWebViewRef = useRef(null);
  const touchStartRef = useRef(null);
  const [tikTokInteracted, setTikTokInteracted] = useState(false);
  const [tikTokResetKey, setTikTokResetKey] = useState(0);
  const [igInteracted, setIgInteracted] = useState(false);
  const [igResetKey, setIgResetKey] = useState(0);

  const handleMediaTouchStart = (e) => {
    const t = e?.nativeEvent;
    touchStartRef.current = {
      x: t?.pageX ?? 0,
      y: t?.pageY ?? 0,
      time: Date.now(),
    };
  };

  const handleMediaTouchEnd = (e, onTap) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const t = e?.nativeEvent;
    const dx = Math.abs((t?.pageX ?? 0) - start.x);
    const dy = Math.abs((t?.pageY ?? 0) - start.y);
    const dt = Date.now() - start.time;
    // Ignorar arrastres de scroll; solo marcar como iniciado si fue un tap real
    if (dx < 12 && dy < 12 && dt < 400) {
      onTap();
    }
  };
  if (instanceIdRef.current === null) {
    playerInstanceCounter += 1;
    instanceIdRef.current = `p${playerInstanceCounter}_${Date.now().toString(36)}`;
  }
  const instanceId = instanceIdRef.current;

  const pauseInlineWithoutReload = () => {
    if (ytWebViewRef.current) {
      ytWebViewRef.current.injectJavaScript(
        'try { if (window.__miYtPlayer && window.__miYtPlayer.pauseVideo) window.__miYtPlayer.pauseVideo(); } catch (_) {} true;'
      );
    }
    if (directVideoWebViewRef.current) {
      directVideoWebViewRef.current.injectJavaScript(
        'try { var v = document.querySelector("video"); if (v) v.pause(); } catch (_) {} true;'
      );
    }
  };

  // Reclamar foco de reproducción cuando inicia un video inline (no Facebook auto-montado)
  useEffect(() => {
    if (isPlayingInline && !isFacebook) {
      claimActivePlayer(instanceId);
    }
  }, [isPlayingInline, isFacebook, instanceId]);

  // Pausar sin recargar si otro video empezó a reproducirse
  useEffect(() => {
    const onActiveChange = (activeId) => {
      if (activeId && activeId !== instanceId) {
        pauseInlineWithoutReload();
      }
    };
    activePlayerSubscribers.add(onActiveChange);
    return () => {
      activePlayerSubscribers.delete(onActiveChange);
      if (currentActivePlayerId === instanceId) {
        currentActivePlayerId = null;
      }
    };
  }, [instanceId]);

  // Pausar sin recargar cuando el video sale de la vista al hacer scroll
  useEffect(() => {
    if (!isVisible) {
      pauseInlineWithoutReload();
      if (isTikTok && tikTokInteracted) {
        setTikTokInteracted(false);
        setTikTokResetKey((k) => k + 1);
      }
      if (isInstagram && igInteracted) {
        setIgInteracted(false);
        setIgResetKey((k) => k + 1);
      }
    }
  }, [isVisible, isTikTok, tikTokInteracted, isInstagram, igInteracted]);

  useEffect(() => {
    setPlayerReady(false);
  }, [reloadNonce, isPlayingInline, isVertical, resolvedUrl, resolvedMediaId]);

  useEffect(() => {
    setMeasuredSize(null);
    setLockedFbSize(null);
    lockedWidgetHeightRef.current = null;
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

  const fbQueueKey = useMemo(
    () => normalizeFbQueueKey(resolvedUrl),
    [resolvedUrl]
  );

  useEffect(() => {
    if (!fbWantsToMount) {
      setFbSlotGranted(false);
      releaseFacebookSlot(fbQueueKey, instanceId);
      return undefined;
    }

    let cancelled = false;
    requestFacebookSlot(fbQueueKey, instanceId, () => {
      if (!cancelled) setFbSlotGranted(true);
    });

    return () => {
      cancelled = true;
      releaseFacebookSlot(fbQueueKey, instanceId);
    };
  }, [fbWantsToMount, fbQueueKey, instanceId, reloadNonce]);

  // Liberar el turno cuando este reproductor terminó de cargar (o tras un tiempo máximo)
  useEffect(() => {
    if (!fbSlotGranted) return undefined;
    const holdMs = playerReady
      ? FB_SLOT_RELEASE_AFTER_READY_MS
      : FB_SLOT_MAX_HOLD_MS;
    const timer = setTimeout(
      () => releaseFacebookSlot(fbQueueKey, instanceId),
      holdMs
    );
    return () => clearTimeout(timer);
  }, [fbSlotGranted, playerReady, fbQueueKey, instanceId]);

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

  const redditPostHtml = useMemo(() => {
    if (!isReddit || !oembedState.found) return '';
    return buildRedditPostHtml(oembedState.iframeSrc, oembedState.oembedHtml);
  }, [isReddit, oembedState.found, oembedState.iframeSrc, oembedState.oembedHtml]);

  const oembedPlayerHtml = useMemo(() => {
    if (!isExternal || !oembedState.found) return '';
    return buildUniversalOEmbedHtml(
      oembedState.iframeSrc,
      oembedState.oembedHtml
    );
  }, [
    isExternal,
    oembedState.found,
    oembedState.iframeSrc,
    oembedState.oembedHtml,
  ]);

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

    if (
      isReddit &&
      /^https?:\/\/(?:www\.|old\.|new\.|m\.)?reddit\.com\/r\//i.test(reqUrl) &&
      !/embed\.reddit\.com/i.test(reqUrl)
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
        /^https?:\/\/(?:www\.|old\.|new\.|m\.)?reddit\.com\/r\//i.test(reqUrl) ||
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
        // Evitar que al recargar/detener un embed (ej. Reddit) al hacer scroll,
        // la tarjeta se encoja y vuelva a crecer provocando saltos en el listado.
        if (
          reloadNonce > 0 &&
          lockedWidgetHeightRef.current !== null &&
          clamped < lockedWidgetHeightRef.current - 20
        ) {
          return;
        }
        setDynamicWidgetHeight((prev) => {
          const next = Math.abs(prev - clamped) > 4 ? clamped : prev;
          if (
            lockedWidgetHeightRef.current === null ||
            next > lockedWidgetHeightRef.current
          ) {
            lockedWidgetHeightRef.current = next;
          }
          return next;
        });
      } else if (msg.type === 'embed_restricted' || msg.type === 'error') {
        onEmbedRestricted();
      }
    } catch {
      // Ignorar mensajes externos
    }
  };

  const containerDimensionsStyle =
    isX && metadata.canEmbed && !metadata.directVideoUrl && !metadata.thumbnailUrl
      ? { height: dynamicWidgetHeight }
      : isInstagram && metadata.canEmbed
      ? styles.mediaInstagram
      : isTikTok && metadata.canEmbed
      ? styles.mediaTikTok
      : isExternal && oembedState.found && oembedState.compactHeight
      ? { height: oembedState.compactHeight }
      : (isExternal || (isReddit && isPlayingInline && !metadata.directVideoUrl)) &&
        metadata.canEmbed &&
        oembedState.found &&
        !oembedState.iframeSrc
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
              originWhitelist={['*']}
              javaScriptEnabled
              domStorageEnabled
              thirdPartyCookiesEnabled
              sharedCookiesEnabled
              setSupportMultipleWindows={false}
              injectedJavaScript={isFacebook ? FB_RESOLVER_INJECTED_JS : undefined}
              onShouldStartLoadWithRequest={(req) => {
                const reqUrl = req?.url || '';
                if (onWebViewRedirectCheck(reqUrl)) return false;
                return /^https?:\/\//i.test(reqUrl);
              }}
              onNavigationStateChange={(navState) => {
                onWebViewRedirectCheck(navState?.url || '');
              }}
              onMessage={(event) => {
                try {
                  const data = JSON.parse(event.nativeEvent.data);
                  if (data?.type === 'fb_resolved' && data.url) {
                    onWebViewRedirectCheck(data.url);
                  }
                } catch {}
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
            <View
              style={styles.webviewWrapper}
              onTouchStart={handleMediaTouchStart}
              onTouchEnd={(e) =>
                handleMediaTouchEnd(e, () => {
                  if (!tikTokInteracted) setTikTokInteracted(true);
                })
              }
            >
              <WebView
                key={`tt-${resolvedMediaId}-${reloadNonce}-${tikTokResetKey}`}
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
            </View>
          ) : null}

          {isInstagram &&
          resolveStage === 'ready' &&
          resolvedMediaId &&
          instagramIframeHtml ? (
            <View
              style={styles.webviewWrapper}
              onTouchStart={handleMediaTouchStart}
              onTouchEnd={(e) =>
                handleMediaTouchEnd(e, () => {
                  if (!igInteracted) setIgInteracted(true);
                })
              }
            >
              <WebView
                key={`ig-${igMediaType}-${resolvedMediaId}-${reloadNonce}-${igResetKey}`}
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
            </View>
          ) : null}

          {isReddit && oembedState.found && redditPostHtml ? (
            <WebView
              key={`reddit-${resolvedUrl}-${reloadNonce}`}
              source={{
                html: redditPostHtml,
                baseUrl: PLAYER_ORIGIN,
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
              mediaPlaybackRequiresUserAction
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

          {(oembedState.searching ||
            resolveStage !== 'ready' ||
            (!isFacebook && !isExternal && !isReddit && !resolvedMediaId) ||
            !playerReady) && (
            <View style={styles.loadingOverlay} pointerEvents="none">
              <ActivityIndicator size="large" color="#FFFFFF" />
            </View>
          )}
        </View>
      ) : isPlayingInline && metadata.canEmbed ? (
        <View style={styles.webviewWrapper}>
          {metadata.directVideoUrl ? (
            <WebView
              ref={directVideoWebViewRef}
              key={`direct-video-${metadata.directVideoUrl}-${reloadNonce}`}
              source={{
                html: buildDirectVideoHtml(
                  metadata.directVideoUrl,
                  metadata.thumbnailUrl || ''
                ),
                baseUrl: 'https://twitter.com',
              }}
              style={styles.webview}
              androidLayerType="hardware"
              javaScriptEnabled
              domStorageEnabled
              mixedContentMode="always"
              scrollEnabled={false}
              bounces={false}
              allowsFullscreenVideo
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              originWhitelist={['*']}
              onMessage={handlePlayerMessage}
            />
          ) : isX && resolvedMediaId && xWidgetHtml ? (
            <WebView
              key={`x-play-${resolvedMediaId}-${reloadNonce}`}
              source={{ html: xWidgetHtml, baseUrl: PLAYER_ORIGIN }}
              style={styles.webview}
              androidLayerType="hardware"
              javaScriptEnabled
              domStorageEnabled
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
          ) : isReddit && oembedState.found && redditPostHtml ? (
            <WebView
              key={`reddit-play-${resolvedUrl}-${reloadNonce}`}
              source={{
                html: redditPostHtml,
                baseUrl: PLAYER_ORIGIN,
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
              setSupportMultipleWindows
              onOpenWindow={() => onOpenExternal()}
              allowsFullscreenVideo
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              originWhitelist={['*']}
              onShouldStartLoadWithRequest={handleShouldStartRequest}
              onMessage={handlePlayerMessage}
            />
          ) : isFacebook && resolvedUrl ? (
            <View
              style={styles.webviewWrapper}
              onTouchStart={handleMediaTouchStart}
              onTouchEnd={(e) =>
                handleMediaTouchEnd(e, () => {
                  if (onMediaInteract) onMediaInteract();
                })
              }
            >
              <WebView
                key={`fb-play-${instanceId}-${resolvedUrl}-${reloadNonce}`}
                source={{
                  html: buildFacebookIframeHtml(
                    resolvedUrl,
                    lockedFbSize?.width || 360,
                    lockedFbSize?.height || (isVertical ? 510 : 224),
                    instanceId,
                    true
                  ),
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
                onLoadEnd={() => setPlayerReady(true)}
                onError={() => setPlayerReady(true)}
                onMessage={handlePlayerMessage}
              />
            </View>
          ) : isExternal && oembedState.found && oembedPlayerHtml ? (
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
              ref={ytWebViewRef}
              key={`yt-play-${item.videoId}-${reloadNonce}`}
              source={{ html: youtubePlayerHtml, baseUrl: PLAYER_ORIGIN }}
              style={styles.webview}
              androidLayerType="hardware"
              javaScriptEnabled
              domStorageEnabled
              scrollEnabled={false}
              bounces={false}
              scalesPageToFit={false}
              overScrollMode="never"
              showsHorizontalScrollIndicator={false}
              showsVerticalScrollIndicator={false}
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

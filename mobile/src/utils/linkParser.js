/**
 * Pipeline de detección de enlaces de MiraEsto:
 * - Camino A (Fase 1): Detección directa por dominio de las 5 grandes
 *     (YouTube, Facebook, X, TikTok, Instagram).
 * - Camino B (Fase 2): Si NO es ninguna de las 5 grandes, autodescubrimiento universal `oEmbed`
 *     buscando `<link rel="alternate" type="application/json+oembed" href="...">` en el HTML
 *     (con respaldo de endpoints estándar oEmbed) para montar su reproductor oficial sin programar cada red.
 * - Camino C (Fase 3): Si tampoco tiene `oEmbed`, extrae etiquetas universales `OpenGraph / Twitter Card`
 *     (`og:title`, `og:image`, `og:description`, `og:site_name`) para armar una tarjeta rica con vista previa.
 * - Fallback Final: Si el enlace bloquea lectura externa (403/login/anti-bot) o no expone ningún metadato,
 *     muestra la tarjeta de enlace restringido con acceso directo a la app/sitio de origen.
 */

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

export function extractFirstUrl(rawText = '') {
  const trimmed = String(rawText).trim();
  if (!trimmed) return { url: null, fromIframe: false, fromBlockquote: false };

  // 1. Si viene un <iframe ... src="...">
  const iframeSrcMatch = trimmed.match(/<iframe[^>]+src=["']([^"']+)["']/i);
  if (iframeSrcMatch && iframeSrcMatch[1]) {
    const rawSrc = decodeHtmlEntities(iframeSrcMatch[1].trim());
    return {
      url: rawSrc.startsWith('//') ? `https:${rawSrc}` : rawSrc,
      fromIframe: true,
      fromBlockquote: false,
    };
  }

  // 2. Si viene código oficial de embed de TikTok (<blockquote class="tiktok-embed" cite="https://...">)
  if (/tiktok-embed/i.test(trimmed)) {
    const citeMatch = trimmed.match(/cite=["'](https?:\/\/[^"']+)["']/i);
    if (citeMatch && citeMatch[1]) {
      return {
        url: decodeHtmlEntities(citeMatch[1].trim()),
        fromIframe: false,
        fromBlockquote: true,
      };
    }
  }

  // 3. Si viene código oficial de embed de Instagram (<blockquote class="instagram-media" data-instgrm-permalink="https://...">)
  if (/instagram-media|data-instgrm-permalink/i.test(trimmed)) {
    const igPermalinkMatch = trimmed.match(
      /data-instgrm-permalink=["'](https?:\/\/[^"']+)["']/i
    );
    if (igPermalinkMatch && igPermalinkMatch[1]) {
      return {
        url: decodeHtmlEntities(igPermalinkMatch[1].trim()),
        fromIframe: false,
        fromBlockquote: true,
      };
    }
  }

  // 4. Si viene código oficial de embed de Reddit (<blockquote class="reddit-embed-bq">...<a href="https://www.reddit.com/...">)
  if (/reddit-embed-bq/i.test(trimmed)) {
    const redditHref = trimmed.match(
      /href=["'](https?:\/\/(?:www\.|old\.)?reddit\.com\/[^"']+)["']/i
    );
    if (redditHref && redditHref[1]) {
      return {
        url: decodeHtmlEntities(redditHref[1].trim()),
        fromIframe: false,
        fromBlockquote: true,
      };
    }
  }

  // 5. Si viene código oficial de embed de X/Twitter (<blockquote class="twitter-tweet">...<a href=".../status/123">)
  if (/<blockquote/i.test(trimmed) || /twitter-tweet/i.test(trimmed)) {
    const statusInQuote = trimmed.match(
      /https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/[^"'\s<>]+\/status(?:es)?\/\d+[^"'\s<>]*/i
    );
    if (statusInQuote && statusInQuote[0]) {
      return {
        url: decodeHtmlEntities(statusInQuote[0].trim()),
        fromIframe: false,
        fromBlockquote: true,
      };
    }
  }

  // 5. Si viene Markdown como [Texto](https://...)
  const markdownLinkMatch = trimmed.match(/\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/i);
  if (markdownLinkMatch && markdownLinkMatch[1]) {
    return {
      url: markdownLinkMatch[1].trim(),
      fromIframe: false,
      fromBlockquote: false,
    };
  }

  // 6. Texto libre o menú Compartir móvil
  const urlMatch = trimmed.match(/https?:\/\/[^\s"'<>)\]]+/i);
  if (urlMatch && urlMatch[0]) {
    return {
      url: urlMatch[0].trim(),
      fromIframe: false,
      fromBlockquote: false,
    };
  }

  return { url: null, fromIframe: false, fromBlockquote: false };
}

export function decodeHtmlEntities(str = '') {
  return String(str)
    .replace(/\\u0026/gi, '&')
    .replace(/\\u0025/gi, '%')
    .replace(/\\u003d/gi, '=')
    .replace(/\\\//g, '/')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#039;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&mdash;/gi, '—')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      try {
        return String.fromCodePoint(parseInt(hex, 16));
      } catch {
        return _;
      }
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      try {
        return String.fromCodePoint(parseInt(dec, 10));
      } catch {
        return _;
      }
    });
}

/**
 * Camino A: Detección rápida por dominio de las 5 redes principales.
 * Si no es ninguna de las 5, devuelve 'other' para activar el Camino B (Autodescubrimiento oEmbed).
 */
export function detectPlatform(hostname = '') {
  const host = hostname
    .toLowerCase()
    .replace(/^www\./, '')
    .replace(/^m\./, '')
    .replace(/^mobile\./, '')
    .replace(/^web\./, '');

  if (
    host === 'youtube.com' ||
    host === 'youtu.be' ||
    host === 'youtube-nocookie.com' ||
    host === 'music.youtube.com'
  ) {
    return 'youtube';
  }
  if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
    return 'tiktok';
  }
  if (
    host === 'instagram.com' ||
    host.endsWith('.instagram.com') ||
    host === 'instagr.am'
  ) {
    return 'instagram';
  }
  if (
    host === 'x.com' ||
    host.includes('twitter.com') ||
    host === 't.co' ||
    host === 'fxtwitter.com' ||
    host === 'vxtwitter.com' ||
    host === 'fixupx.com'
  ) {
    return 'x';
  }
  if (host.includes('facebook.com') || host === 'fb.watch' || host === 'fb.gg') {
    return 'facebook';
  }
  if (
    host === 'reddit.com' ||
    host.endsWith('.reddit.com') ||
    host === 'redd.it' ||
    host.endsWith('.redd.it') ||
    host === 'redditmedia.com' ||
    host.endsWith('.redditmedia.com')
  ) {
    return 'reddit';
  }
  return 'other';
}

export function extractYouTubeInfo(urlObj, fromIframe = false) {
  const host = urlObj.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  const segments = urlObj.pathname.split('/').filter(Boolean);

  let videoId = null;
  let inputKind = fromIframe ? 'iframe_embed' : 'watch_url';
  let isVertical = false;

  if (host === 'youtu.be') {
    videoId = segments[0] || null;
    inputKind = 'share_short_url';
  } else if (segments[0] === 'embed' && segments[1]) {
    videoId = segments[1];
    inputKind = fromIframe ? 'iframe_embed' : 'embed_url';
  } else if (segments[0] === 'shorts' && segments[1]) {
    videoId = segments[1];
    inputKind = 'shorts_url';
    isVertical = true;
  } else if (segments[0] === 'live' && segments[1]) {
    videoId = segments[1];
    inputKind = 'live_url';
  } else {
    videoId = urlObj.searchParams.get('v');
    inputKind = 'watch_url';
  }

  if (videoId && !YOUTUBE_ID_REGEX.test(videoId)) {
    videoId = null;
  }

  return { videoId, inputKind, isVertical };
}

export function normalizeFacebookCanonicalUrl(rawUrl = '') {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();

    if (host === 'fb.watch') {
      return u.toString();
    }

    if (host.endsWith('facebook.com')) {
      u.hostname = 'www.facebook.com';
      u.protocol = 'https:';
      const keepParams = ['v', 'id', 'story_fbid'];
      const nextParams = new URLSearchParams();
      keepParams.forEach((key) => {
        if (u.searchParams.has(key)) {
          nextParams.set(key, u.searchParams.get(key));
        }
      });
      const qs = nextParams.toString();
      u.search = qs ? `?${qs}` : '';
      return u.toString();
    }

    return rawUrl;
  } catch {
    return rawUrl;
  }
}

export function buildFacebookEmbedPluginUrl(
  videoHref,
  width = 360,
  height = 203,
  autoplay = false
) {
  const safeWidth = Math.max(220, Math.round(width));
  const safeHeight = Math.max(140, Math.round(height));
  const autoParam = autoplay ? '&autoplay=true' : '';
  return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(
    videoHref
  )}&width=${safeWidth}&height=${safeHeight}&show_text=false${autoParam}&appId`;
}

export function extractFacebookInfo(urlObj, fromIframe = false) {
  let targetUrlObj = urlObj;
  let unwrappedFromPlugin = false;

  if (
    urlObj.pathname.includes('/plugins/video.php') &&
    urlObj.searchParams.get('href')
  ) {
    try {
      targetUrlObj = new URL(urlObj.searchParams.get('href'));
      unwrappedFromPlugin = true;
    } catch {
      // Continuar con urlObj original
    }
  }

  const host = targetUrlObj.hostname
    .toLowerCase()
    .replace(/^www\./, '')
    .replace(/^m\./, '')
    .replace(/^web\./, '');
  const segments = targetUrlObj.pathname.split('/').filter(Boolean);

  let inputKind = fromIframe || unwrappedFromPlugin ? 'fb_iframe_embed' : 'fb_video_url';
  let isVertical = false;
  let videoId = null;
  let needsRedirectResolution = false;

  if (host === 'fb.watch') {
    inputKind = 'fb_short_watch';
    videoId = segments[0] || null;
    needsRedirectResolution = true;
  } else if (segments[0] === 'share') {
    const shareType = segments[1];
    videoId = segments[2] || segments[1] || null;
    if (shareType === 'r' || shareType === 's') {
      inputKind = 'fb_share_reel';
      isVertical = true;
    } else {
      inputKind = 'fb_share_video';
    }
    needsRedirectResolution = true;
  } else if (segments[0] === 'stories' || targetUrlObj.pathname.includes('/story.php')) {
    inputKind = 'fb_story_reel';
    videoId = segments[2] || segments[1] || targetUrlObj.searchParams.get('story_fbid') || null;
    isVertical = true;
    needsRedirectResolution = true;
  } else if (segments[0] === 'reel' || segments[0] === 'reels') {
    inputKind = fromIframe || unwrappedFromPlugin ? 'fb_iframe_embed' : 'fb_reel';
    videoId = segments[1] || null;
    isVertical = true;
  } else if (segments[0] === 'watch') {
    inputKind = 'fb_watch';
    videoId = targetUrlObj.searchParams.get('v') || segments[1] || null;
  } else if (segments.includes('videos')) {
    inputKind = fromIframe || unwrappedFromPlugin ? 'fb_iframe_embed' : 'fb_video_url';
    const idx = segments.indexOf('videos');
    videoId = segments[idx + 1] || null;
  } else if (targetUrlObj.searchParams.get('v')) {
    videoId = targetUrlObj.searchParams.get('v');
  }

  const cleanUrl = normalizeFacebookCanonicalUrl(targetUrlObj.toString());

  return {
    videoId,
    inputKind,
    isVertical,
    cleanUrl,
    needsRedirectResolution,
  };
}

export function extractXInfo(urlObj, { fromIframe = false, fromBlockquote = false } = {}) {
  const host = urlObj.hostname
    .toLowerCase()
    .replace(/^www\./, '')
    .replace(/^mobile\./, '');

  if (host === 'platform.twitter.com' && urlObj.searchParams.get('id')) {
    const id = urlObj.searchParams.get('id');
    if (/^\d+$/.test(id)) {
      return {
        tweetId: id,
        handle: null,
        inputKind: 'x_embed_code',
        needsRedirectResolution: false,
        cleanUrl: `https://x.com/i/status/${id}`,
        embedUrl: `https://platform.twitter.com/embed/Tweet.html?id=${id}&theme=dark&dnt=true`,
      };
    }
  }

  if (host === 't.co') {
    return {
      tweetId: null,
      handle: null,
      inputKind: 'x_short_tco',
      needsRedirectResolution: true,
      cleanUrl: urlObj.toString(),
      embedUrl: null,
    };
  }

  const statusMatch = urlObj.pathname.match(
    /\/(?:([^/]+)\/)?status(?:es)?\/(\d{5,25})/i
  );
  const handle =
    statusMatch && statusMatch[1] && statusMatch[1].toLowerCase() !== 'i'
      ? statusMatch[1]
      : null;
  const tweetId = statusMatch ? statusMatch[2] : null;

  let inputKind = 'x_status_url';
  if (fromBlockquote || fromIframe) {
    inputKind = 'x_embed_code';
  } else if (urlObj.searchParams.has('s') || urlObj.searchParams.has('t')) {
    inputKind = 'x_mobile_share';
  } else if (host.includes('twitter.com')) {
    inputKind = 'x_twitter_legacy';
  }

  const cleanUrl = tweetId
    ? `https://x.com/${handle || 'i'}/status/${tweetId}`
    : urlObj.toString();

  return {
    tweetId,
    handle,
    inputKind,
    needsRedirectResolution: !tweetId,
    cleanUrl,
    embedUrl: tweetId
      ? `https://platform.twitter.com/embed/Tweet.html?id=${tweetId}&theme=dark&dnt=true`
      : null,
  };
}

export function buildTikTokPlayerUrl(videoId) {
  return `https://www.tiktok.com/player/v1/${videoId}?rel=0&music_info=1&description=0`;
}

export function extractTikTokIdFromUrlString(urlStr = '') {
  const m =
    urlStr.match(/\/(?:video|photo)\/(\d{15,23})/i) ||
    urlStr.match(/\/v\/(\d{15,23})(?:\.html)?/i) ||
    urlStr.match(/\/(?:player\/v1|embed(?:\/v2)?)\/(\d{15,23})/i);
  return m ? m[1] : null;
}

export function extractTikTokInfo(
  urlObj,
  { fromIframe = false, fromBlockquote = false } = {}
) {
  const host = urlObj.hostname.toLowerCase();
  const path = urlObj.pathname;
  const videoId = extractTikTokIdFromUrlString(path);
  const handleMatch = path.match(/\/@([^/?#]+)/);
  const handle = handleMatch ? handleMatch[1] : null;
  const isPhotoPost = /\/photo\/\d+/i.test(path);

  const isShortShare =
    host === 'vm.tiktok.com' ||
    host === 'vt.tiktok.com' ||
    /^\/t\/[A-Za-z0-9_-]+/i.test(path);

  let inputKind = 'tiktok_video_url';
  if (fromIframe || fromBlockquote || /\/(?:player|embed)\//i.test(path)) {
    inputKind = 'tiktok_embed_code';
  } else if (
    isShortShare ||
    urlObj.searchParams.has('_r') ||
    urlObj.searchParams.has('is_from_webapp')
  ) {
    inputKind = isShortShare ? 'tiktok_short_share' : 'tiktok_mobile_share';
  }

  const cleanUrl = videoId
    ? `https://www.tiktok.com/${handle ? `@${handle}` : '@tiktok'}/video/${videoId}`
    : urlObj.toString();

  return {
    videoId,
    handle,
    isPhotoPost,
    inputKind,
    isVertical: true,
    needsRedirectResolution: !videoId,
    cleanUrl,
    embedUrl: videoId && !isPhotoPost ? buildTikTokPlayerUrl(videoId) : null,
  };
}

export function buildInstagramEmbedUrl(shortcode, mediaType = 'reel') {
  const normalizedType = mediaType === 'p' || mediaType === 'tv' ? mediaType : 'reel';
  return `https://www.instagram.com/${normalizedType}/${shortcode}/embed/`;
}

export function extractInstagramShortcodeFromUrlString(urlStr = '') {
  if (/\/share\/(?:reel|reels|p|tv)\//i.test(urlStr)) {
    return null;
  }
  const m = urlStr.match(/\/(reel|reels|p|tv)\/([A-Za-z0-9_-]{5,25})/i);
  if (!m) return null;
  const rawType = m[1].toLowerCase();
  const mediaType = rawType === 'reels' ? 'reel' : rawType;
  return {
    mediaType,
    shortcode: m[2],
  };
}

export function extractInstagramInfo(
  urlObj,
  { fromIframe = false, fromBlockquote = false } = {}
) {
  const path = urlObj.pathname;
  const isShareLink = /^\/share\//i.test(path);
  const parsed = isShareLink ? null : extractInstagramShortcodeFromUrlString(path);

  const shortcode = parsed ? parsed.shortcode : null;
  const mediaType = parsed ? parsed.mediaType : 'reel';

  let inputKind = mediaType === 'p' ? 'ig_post_url' : 'ig_reel_url';
  if (fromIframe || fromBlockquote || /\/embed\/?$/i.test(path)) {
    inputKind = 'ig_embed_code';
  } else if (isShareLink) {
    inputKind = 'ig_share_link';
  } else if (urlObj.searchParams.has('igsh') || urlObj.searchParams.has('igshid')) {
    inputKind = 'ig_mobile_share';
  }

  const cleanUrl = shortcode
    ? `https://www.instagram.com/${mediaType}/${shortcode}/`
    : urlObj.toString();

  return {
    shortcode,
    mediaType,
    inputKind,
    isVertical: true,
    needsRedirectResolution: !shortcode,
    cleanUrl,
    embedUrl: shortcode ? buildInstagramEmbedUrl(shortcode, mediaType) : null,
  };
}

export function extractRedditInfo(
  urlObj,
  { fromIframe = false, fromBlockquote = false } = {}
) {
  const host = urlObj.hostname.toLowerCase().replace(/^www\./, '');
  const path = urlObj.pathname;

  const subMatch = path.match(/\/r\/([A-Za-z0-9_]{2,30})/i);
  const subreddit = subMatch ? `r/${subMatch[1]}` : null;

  const commentsMatch = path.match(/\/comments\/([a-z0-9]{4,12})/i);
  const shortHostMatch =
    host === 'redd.it' ? path.match(/^\/([a-z0-9]{4,12})(?:\/|$)/i) : null;
  const postId =
    (commentsMatch && commentsMatch[1]) ||
    (shortHostMatch && shortHostMatch[1]) ||
    null;

  const isMobileShareLink = /\/s\/[A-Za-z0-9_-]+/i.test(path);
  const isEmbedHost =
    fromIframe ||
    host === 'embed.reddit.com' ||
    host.endsWith('redditmedia.com');

  let inputKind = 'reddit_post_url';
  if (isEmbedHost || fromBlockquote) {
    inputKind = 'reddit_embed_code';
  } else if (isMobileShareLink || host === 'redd.it' || host === 'v.redd.it') {
    inputKind = 'reddit_mobile_share';
  }

  const cleanUrl = urlObj.toString();

  return {
    postId,
    subreddit,
    inputKind,
    needsRedirectResolution: Boolean(
      isMobileShareLink || host === 'v.redd.it' || (!postId && !isEmbedHost)
    ),
    directIframeSrc: isEmbedHost && fromIframe ? cleanUrl : null,
    cleanUrl,
  };
}

export function parseSharedInput(rawText = '') {
  const { url, fromIframe, fromBlockquote } = extractFirstUrl(rawText);

  if (!url) {
    return {
      isValid: false,
      rawInput: rawText,
      error: 'No se encontró una URL válida en el texto ingresado.',
    };
  }

  try {
    const urlObj = new URL(url);
    const platform = detectPlatform(urlObj.hostname);

    if (platform === 'youtube') {
      const { videoId, inputKind, isVertical } = extractYouTubeInfo(urlObj, fromIframe);
      if (!videoId) {
        return {
          isValid: false,
          rawInput: rawText,
          platform,
          originalUrl: url,
          error: 'Se detectó un enlace de YouTube, pero no contiene un ID de video válido.',
        };
      }

      return {
        isValid: true,
        detectionPath: 'A',
        rawInput: rawText,
        platform: 'youtube',
        inputKind,
        isVertical,
        videoId,
        originalUrl: url,
        cleanUrl: `https://www.youtube.com/watch?v=${videoId}`,
        embedUrl: `https://www.youtube.com/embed/${videoId}`,
        thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      };
    }

    if (platform === 'facebook') {
      const fbInfo = extractFacebookInfo(urlObj, fromIframe);
      return {
        isValid: true,
        detectionPath: 'A',
        rawInput: rawText,
        platform: 'facebook',
        inputKind: fbInfo.inputKind,
        isVertical: fbInfo.isVertical,
        videoId: fbInfo.videoId,
        needsRedirectResolution: fbInfo.needsRedirectResolution,
        originalUrl: url,
        cleanUrl: fbInfo.cleanUrl,
        embedUrl: buildFacebookEmbedPluginUrl(
          fbInfo.cleanUrl,
          360,
          fbInfo.isVertical ? 640 : 203,
          false
        ),
        thumbnailUrl: null,
      };
    }

    if (platform === 'x') {
      const xInfo = extractXInfo(urlObj, { fromIframe, fromBlockquote });
      if (!xInfo.tweetId && !xInfo.needsRedirectResolution) {
        return {
          isValid: false,
          rawInput: rawText,
          platform: 'x',
          originalUrl: url,
          error:
            'Se detectó un enlace de X, pero no apunta a una publicación específica (/status/...).',
        };
      }

      return {
        isValid: true,
        detectionPath: 'A',
        rawInput: rawText,
        platform: 'x',
        inputKind: xInfo.inputKind,
        isVertical: false,
        videoId: xInfo.tweetId,
        authorHandle: xInfo.handle,
        needsRedirectResolution: xInfo.needsRedirectResolution,
        originalUrl: url,
        cleanUrl: xInfo.cleanUrl,
        embedUrl: xInfo.embedUrl,
        thumbnailUrl: null,
      };
    }

    if (platform === 'tiktok') {
      const ttInfo = extractTikTokInfo(urlObj, { fromIframe, fromBlockquote });
      if (!ttInfo.videoId && !ttInfo.needsRedirectResolution) {
        return {
          isValid: false,
          rawInput: rawText,
          platform: 'tiktok',
          originalUrl: url,
          error: 'Se detectó un enlace de TikTok, pero no apunta a un video específico.',
        };
      }

      return {
        isValid: true,
        detectionPath: 'A',
        rawInput: rawText,
        platform: 'tiktok',
        inputKind: ttInfo.inputKind,
        isVertical: true,
        videoId: ttInfo.videoId,
        isPhotoPost: ttInfo.isPhotoPost,
        authorHandle: ttInfo.handle,
        needsRedirectResolution: ttInfo.needsRedirectResolution,
        originalUrl: url,
        cleanUrl: ttInfo.cleanUrl,
        embedUrl: ttInfo.embedUrl,
        thumbnailUrl: null,
      };
    }

    if (platform === 'instagram') {
      const igInfo = extractInstagramInfo(urlObj, { fromIframe, fromBlockquote });
      if (!igInfo.shortcode && !igInfo.needsRedirectResolution) {
        return {
          isValid: false,
          rawInput: rawText,
          platform: 'instagram',
          originalUrl: url,
          error:
            'Se detectó un enlace de Instagram, pero no apunta a un Reel o publicación (/reel/ o /p/).',
        };
      }

      return {
        isValid: true,
        detectionPath: 'A',
        rawInput: rawText,
        platform: 'instagram',
        inputKind: igInfo.inputKind,
        isVertical: true,
        videoId: igInfo.shortcode,
        igMediaType: igInfo.mediaType,
        needsRedirectResolution: igInfo.needsRedirectResolution,
        originalUrl: url,
        cleanUrl: igInfo.cleanUrl,
        embedUrl: igInfo.embedUrl,
        thumbnailUrl: null,
      };
    }

    if (platform === 'reddit') {
      const rdInfo = extractRedditInfo(urlObj, { fromIframe, fromBlockquote });
      return {
        isValid: true,
        detectionPath: 'A',
        rawInput: rawText,
        platform: 'reddit',
        inputKind: rdInfo.inputKind,
        isVertical: false,
        videoId: rdInfo.postId,
        subreddit: rdInfo.subreddit,
        needsRedirectResolution: rdInfo.needsRedirectResolution,
        directIframeSrc: rdInfo.directIframeSrc,
        originalUrl: url,
        cleanUrl: rdInfo.cleanUrl,
        embedUrl: rdInfo.directIframeSrc,
        thumbnailUrl: null,
      };
    }

    // No pertenece a las 6 principales -> Pasa a Camino B (Autodescubrimiento oEmbed)
    // Si el usuario pegó directamente un <iframe src="..."> de un reproductor externo, ya tenemos su src embebible
    return {
      isValid: true,
      detectionPath: 'B',
      rawInput: rawText,
      platform: 'other',
      domainName: urlObj.hostname.replace(/^www\./i, ''),
      inputKind: fromIframe ? 'oembed_direct_iframe' : 'oembed_discovery',
      isVertical: false,
      videoId: null,
      directIframeSrc: fromIframe ? url : null,
      originalUrl: url,
      cleanUrl: url,
      embedUrl: fromIframe ? url : null,
      thumbnailUrl: null,
    };
  } catch {
    return {
      isValid: false,
      rawInput: rawText,
      error: 'El formato del enlace no es válido.',
    };
  }
}

/**
 * ============================================================================
 * CAMINO B — Autodescubrimiento Universal oEmbed (Estándar oembed.com)
 * ============================================================================
 * 1. Escanea las etiquetas `<link ... type="application/json+oembed" href="...">`
 *    (o `text/json+oembed`) en el HTML de cualquier sitio web sin importar el orden de atributos.
 * 2. Incluye respaldo de endpoints estándar `oembed.com` por si un proveedor sirve un shell SPA
 *    sin `<head>` completo en peticiones móviles.
 * 3. Consulta el JSON oEmbed y extrae `html` (`<iframe ...>` o widget), dimensiones, título y autor.
 */
export function extractOEmbedEndpointFromHtml(html = '', baseUrl = '') {
  if (!html) return null;

  const linkTags = html.match(/<link\b[^>]*>/gi);
  if (!linkTags) return null;

  for (const tag of linkTags) {
    // Aceptar application/json+oembed o text/json+oembed en cualquier posición del tag
    if (!/type=["'](?:application|text)\/json\+oembed["']/i.test(tag)) {
      continue;
    }
    const hrefMatch = tag.match(/href=["']([^"']+)["']/i);
    if (hrefMatch && hrefMatch[1]) {
      const decodedHref = decodeHtmlEntities(hrefMatch[1].trim());
      try {
        return baseUrl ? new URL(decodedHref, baseUrl).toString() : decodedHref;
      } catch {
        return decodedHref;
      }
    }
  }

  return null;
}

export function buildKnownOEmbedFallbackEndpoint(targetUrl = '') {
  try {
    const u = new URL(targetUrl);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const encoded = encodeURIComponent(targetUrl);

    if (host === 'vimeo.com' || host.endsWith('.vimeo.com')) {
      return `https://vimeo.com/api/oembed.json?url=${encoded}`;
    }
    if (host === 'dailymotion.com' || host === 'dai.ly') {
      return `https://www.dailymotion.com/services/oembed?format=json&url=${encoded}`;
    }
    if (host === 'ted.com' || host.endsWith('.ted.com')) {
      return `https://www.ted.com/services/v1/oembed.json?url=${encoded}`;
    }
    if (host === 'soundcloud.com' || host.endsWith('.soundcloud.com')) {
      return `https://soundcloud.com/oembed?format=json&url=${encoded}`;
    }
    if (host === 'open.spotify.com' || host === 'spotify.link') {
      return `https://open.spotify.com/oembed?url=${encoded}`;
    }
    if (host === 'streamable.com') {
      return `https://api.streamable.com/oembed.json?url=${encoded}`;
    }
    if (host === 'loom.com' || host.endsWith('.loom.com')) {
      return `https://www.loom.com/v1/oembed?url=${encoded}`;
    }
    if (host === 'reddit.com' || host.endsWith('.reddit.com') || host === 'redd.it') {
      return `https://www.reddit.com/oembed?url=${encoded}`;
    }
    if (host === 'codepen.io') {
      return `https://codepen.io/api/oembed?format=json&url=${encoded}`;
    }
    if (host.includes('wistia.com') || host === 'wi.st') {
      return `https://fast.wistia.com/oembed?url=${encoded}`;
    }
  } catch {
    return null;
  }
  return null;
}

export function optimizeOEmbedPlayerUrl(rawIframeSrc = '') {
  if (!rawIframeSrc) return null;
  try {
    const u = new URL(
      rawIframeSrc.startsWith('//') ? `https:${rawIframeSrc}` : rawIframeSrc
    );
    const host = u.hostname.toLowerCase();

    // Vimeo en WebView móvil requiere playsinline=1 y autopause=0 para no quedar girando esperando fullscreen/postMessage
    if (host === 'player.vimeo.com') {
      if (!u.searchParams.has('playsinline')) u.searchParams.set('playsinline', '1');
      if (!u.searchParams.has('autopause')) u.searchParams.set('autopause', '0');
      if (!u.searchParams.has('dnt')) u.searchParams.set('dnt', '1');
    }

    return u.toString();
  } catch {
    return rawIframeSrc;
  }
}

export function normalizeOEmbedHtml(rawHtml = '') {
  const trimmed = String(rawHtml).trim();
  if (!trimmed) return { cleanHtml: null, iframeSrc: null };

  // Asegurar https: en atributos src="//..." relativos a protocolo
  const cleanHtml = trimmed.replace(/\bsrc=(["'])\/\//gi, 'src=$1https://');

  const iframeMatch = cleanHtml.match(/<iframe[^>]+src=["']([^"']+)["']/i);
  const rawSrc =
    iframeMatch && iframeMatch[1] ? decodeHtmlEntities(iframeMatch[1].trim()) : null;
  const iframeSrc = rawSrc ? optimizeOEmbedPlayerUrl(rawSrc) : null;

  return { cleanHtml, iframeSrc };
}

const BOT_OR_ERROR_TITLE_REGEX =
  /^(just a moment\.{0,3}|attention required!.*|access denied|403 forbidden|404 not found|page not found|robot or human\??|verify you are human|security check|ddos-guard|error \d+)$/i;

function isBlockedOrErrorTitle(text = '') {
  const clean = String(text).trim();
  if (!clean) return true;
  return BOT_OR_ERROR_TITLE_REGEX.test(clean);
}

function resolveRelativeUrl(candidateUrl = '', baseUrl = '') {
  const trimmed = String(candidateUrl).trim();
  if (!trimmed) return null;
  try {
    return baseUrl ? new URL(trimmed, baseUrl).toString() : trimmed;
  } catch {
    return trimmed.startsWith('http') ? trimmed : null;
  }
}

export function buildHumanFallbackTitleFromUrl(targetUrl = '') {
  try {
    const u = new URL(targetUrl);
    const host = u.hostname.replace(/^www\./i, '');
    const segments = u.pathname.split('/').filter(Boolean);
    if (segments.length === 0) {
      return `Enlace compartido de ${host}`;
    }
    const lastSegment = decodeURIComponent(segments[segments.length - 1])
      .replace(/[-_]+/g, ' ')
      .replace(/\.\w{2,5}$/, '')
      .trim();
    if (lastSegment && lastSegment.length >= 3) {
      return `${lastSegment.charAt(0).toUpperCase()}${lastSegment.slice(1)} (${host})`;
    }
    return `Contenido en ${host}`;
  } catch {
    return 'Contenido externo compartido';
  }
}

/**
 * Extrae metadatos OpenGraph / Twitter Card desde el HTML ya descargado (Camino C).
 */
export function extractOpenGraphFromHtml(html = '', baseUrl = '') {
  if (!html) {
    return {
      hasOpenGraph: false,
      title: null,
      description: null,
      thumbnailUrl: null,
      siteName: null,
    };
  }

  const rawOgTitle =
    extractMetaTag(html, 'og:title') || extractMetaTag(html, 'twitter:title');
  const rawOgDesc =
    extractMetaTag(html, 'og:description') ||
    extractMetaTag(html, 'twitter:description');
  const rawOgImage =
    extractMetaTag(html, 'og:image') ||
    extractMetaTag(html, 'og:image:secure_url') ||
    extractMetaTag(html, 'twitter:image') ||
    extractMetaTag(html, 'twitter:image:src');
  const rawSiteName =
    extractMetaTag(html, 'og:site_name') || extractMetaTag(html, 'application-name');

  const cleanOgTitle = rawOgTitle ? decodeHtmlEntities(rawOgTitle).trim() : null;
  const validOgTitle =
    cleanOgTitle && !isBlockedOrErrorTitle(cleanOgTitle) ? cleanOgTitle : null;

  const cleanOgDesc = rawOgDesc ? decodeHtmlEntities(rawOgDesc).trim() : null;
  const cleanSiteName = rawSiteName ? decodeHtmlEntities(rawSiteName).trim() : null;

  let cleanOgImage = null;
  if (rawOgImage) {
    const decodedImg = decodeHtmlEntities(rawOgImage).trim();
    cleanOgImage = resolveRelativeUrl(decodedImg, baseUrl);
  }

  const hasOpenGraph = Boolean(validOgTitle || cleanOgImage || cleanOgDesc);

  return {
    hasOpenGraph,
    title: validOgTitle,
    description: cleanOgDesc,
    thumbnailUrl: cleanOgImage,
    siteName: cleanSiteName,
  };
}

/**
 * Ejecuta en una sola pasada de red el flujo externo:
 *   Camino B (oEmbed) -> Camino C (OpenGraph) -> Fallback Final (Bloqueado / Sin metadatos)
 */
export async function discoverOEmbedMetadata(targetUrl) {
  let finalUrl = targetUrl;
  let discoveredEndpoint = null;
  let discoveryMethod = null;
  let downloadedHtml = '';
  let httpStatus = null;
  let fetchBlockedOrFailed = false;

  // Paso 1: Seguir redirecciones HTTP y descargar el HTML una sola vez (sirve para Camino B y Camino C)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    const pageRes = await fetch(targetUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    clearTimeout(timer);

    httpStatus = pageRes.status;
    if (pageRes.url) {
      finalUrl = pageRes.url;
    }

    if (pageRes.ok) {
      downloadedHtml = (await pageRes.text()).slice(0, 130000);
      const htmlEndpoint = extractOEmbedEndpointFromHtml(downloadedHtml, finalUrl);
      if (htmlEndpoint) {
        discoveredEndpoint = htmlEndpoint;
        discoveryMethod = 'link_tag_html';
      }
    } else {
      fetchBlockedOrFailed = true;
    }
  } catch {
    fetchBlockedOrFailed = true;
  }

  // Paso 2: Respaldo de endpoints oEmbed estándar si el HTML móvil no trajo <link>
  if (!discoveredEndpoint) {
    const fallbackEndpoint =
      buildKnownOEmbedFallbackEndpoint(finalUrl) ||
      buildKnownOEmbedFallbackEndpoint(targetUrl);
    if (fallbackEndpoint) {
      discoveredEndpoint = fallbackEndpoint;
      discoveryMethod = 'standard_oembed_endpoint';
    }
  }

  // Paso 3: Si encontramos candidato oEmbed (Camino B), consultamos su JSON
  let oembedPartialMeta = null;
  if (discoveredEndpoint) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5500);
      const oembedRes = await fetch(discoveredEndpoint, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          Accept: 'application/json, text/plain, */*',
        },
      });
      clearTimeout(timer);

      if (oembedRes.ok) {
        const data = await oembedRes.json();
        const { cleanHtml, iframeSrc } = normalizeOEmbedHtml(data.html || '');

        if (cleanHtml) {
          const numWidth = Number(data.width || 0);
          const numHeight = Number(data.height || 0);
          const isVertical = numWidth > 0 && numHeight > 0 && numHeight > numWidth;
          const isCompactAudioOrCard =
            !isVertical &&
            numHeight >= 80 &&
            numHeight <= 360 &&
            numWidth >= 280 &&
            data.type === 'rich' &&
            Boolean(iframeSrc);

          let providerOrigin = null;
          try {
            providerOrigin = new URL(data.provider_url || finalUrl).origin;
          } catch {
            try {
              providerOrigin = new URL(finalUrl).origin;
            } catch {
              providerOrigin = 'https://miraesto.app';
            }
          }

          return {
            resolvedPath: 'B',
            oembedFound: true,
            resolvedUrl: finalUrl,
            providerOrigin,
            discoveryMethod,
            oembedEndpoint: discoveredEndpoint,
            oembedType: data.type || 'video',
            providerName: data.provider_name || null,
            title: data.title || null,
            authorName: data.author_name || null,
            thumbnailUrl: data.thumbnail_url || null,
            oembedHtml: cleanHtml,
            iframeSrc,
            width: numWidth || null,
            height: numHeight || null,
            isVertical,
            compactHeight: isCompactAudioOrCard ? numHeight : null,
          };
        }

        if (data.title || data.thumbnail_url) {
          oembedPartialMeta = {
            title: data.title || null,
            authorName: data.author_name || null,
            providerName: data.provider_name || null,
            thumbnailUrl: data.thumbnail_url || null,
          };
        }
      }
    } catch {
      // Continuar a Camino C
    }
  }

  // Paso 4 (Camino C): Extraer etiquetas OpenGraph / Twitter Card del HTML descargado
  const og = extractOpenGraphFromHtml(downloadedHtml, finalUrl);
  if (og.hasOpenGraph || oembedPartialMeta) {
    return {
      resolvedPath: 'C',
      oembedFound: false,
      resolvedUrl: finalUrl,
      discoveryMethod: 'opengraph_meta',
      oembedEndpoint: null,
      providerName: og.siteName || oembedPartialMeta?.providerName || null,
      title:
        og.title ||
        oembedPartialMeta?.title ||
        buildHumanFallbackTitleFromUrl(finalUrl),
      description: og.description || null,
      authorName: oembedPartialMeta?.authorName || og.siteName || null,
      thumbnailUrl: og.thumbnailUrl || oembedPartialMeta?.thumbnailUrl || null,
    };
  }

  // Paso 5 (Fallback Final): El sitio bloqueó la lectura (403/anti-bot/login), falló o no tiene metadatos A/B/C
  const statusDetail = httpStatus && httpStatus >= 400 ? ` (HTTP ${httpStatus})` : '';
  const fallbackReason = fetchBlockedOrFailed
    ? `Este sitio restringe vistas previas externas${statusDetail}. Ábrelo directamente en su app o navegador.`
    : 'Este enlace no permite inserción ni expone vista previa pública. Ábrelo en su app o sitio de origen.';

  return {
    resolvedPath: 'FALLBACK',
    oembedFound: false,
    resolvedUrl: finalUrl,
    discoveryMethod: null,
    oembedEndpoint: null,
    providerName: null,
    title: buildHumanFallbackTitleFromUrl(finalUrl),
    description: null,
    authorName: null,
    thumbnailUrl: null,
    fallbackReason,
  };
}

export async function fetchYouTubeOEmbed(cleanUrl, fallbackThumbnail) {
  try {
    const endpoint = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      cleanUrl
    )}&format=json`;
    const response = await fetch(endpoint);

    if (response.status === 401 || response.status === 403) {
      return {
        title: null,
        authorName: null,
        thumbnailUrl: fallbackThumbnail,
        canEmbed: false,
        embedBlockedReason: 'El canal desactivó la inserción externa (oEmbed restringido).',
      };
    }

    if (!response.ok) {
      return {
        title: null,
        authorName: null,
        thumbnailUrl: fallbackThumbnail,
        canEmbed: true,
        embedBlockedReason: null,
      };
    }

    const data = await response.json();
    return {
      title: data.title || null,
      authorName: data.author_name || null,
      thumbnailUrl: data.thumbnail_url || fallbackThumbnail,
      canEmbed: true,
      embedBlockedReason: null,
    };
  } catch {
    return {
      title: null,
      authorName: null,
      thumbnailUrl: fallbackThumbnail,
      canEmbed: true,
      embedBlockedReason: null,
    };
  }
}

function stripHtmlTags(html = '') {
  return decodeHtmlEntities(
    String(html)
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/https?:\/\/t\.co\/\S+/gi, '')
      .replace(/pic\.twitter\.com\/\S+/gi, '')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

export async function fetchXMetadata(targetUrl, initialTweetId = null) {
  let tweetId = initialTweetId;
  let resolvedUrl = targetUrl;

  if (!tweetId && targetUrl) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5500);
      const res = await fetch(targetUrl, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
      });
      clearTimeout(timer);

      const finalUrl = res.url || targetUrl;
      const m = finalUrl.match(/\/(?:([^/]+)\/)?status(?:es)?\/(\d{5,25})/i);
      if (m && m[2]) {
        tweetId = m[2];
        const handle = m[1] && m[1].toLowerCase() !== 'i' ? m[1] : 'i';
        resolvedUrl = `https://x.com/${handle}/status/${tweetId}`;
      } else {
        const html = (await res.text()).slice(0, 40000);
        const htmlMatch = html.match(/\/(?:([^/"'\s<>]+)\/)?status(?:es)?\/(\d{5,25})/i);
        if (htmlMatch && htmlMatch[2]) {
          tweetId = htmlMatch[2];
          resolvedUrl = `https://x.com/i/status/${tweetId}`;
        }
      }
    } catch {
      // Continuar
    }
  }

  if (!tweetId) {
    return {
      tweetId: null,
      resolvedUrl,
      title: null,
      authorName: null,
      canEmbed: false,
      embedBlockedReason: 'No se pudo obtener el ID del post de X desde el enlace corto.',
    };
  }

  // 1. Intentar api.fxtwitter.com para obtener el video .mp4 directo y la miniatura limpia (sin tarjeta de post)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const fxRes = await fetch(`https://api.fxtwitter.com/status/${tweetId}`, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timer);

    if (fxRes.ok) {
      const fxData = await fxRes.json();
      const tweet = fxData?.tweet || null;
      if (tweet) {
        const video = tweet.media?.videos?.[0] || null;
        const photo = tweet.media?.photos?.[0] || null;
        const handle = tweet.author?.screen_name || tweet.author?.name || null;
        const authorName = handle ? `@${handle}` : null;
        const title = tweet.text ? String(tweet.text).trim() : null;

        if (video?.url || (Array.isArray(video?.formats) && video.formats.length > 0)) {
          const formats = Array.isArray(video.formats) ? video.formats : [];
          const mp4Formats = formats
            .filter(
              (f) =>
                f?.url &&
                (f.container === 'mp4' ||
                  String(f.content_type || '').includes('mp4') ||
                  /\.mp4(?:\?|$)/i.test(f.url))
            )
            .sort((a, b) => Number(b.bitrate || 0) - Number(a.bitrate || 0));
          const pickedUrl = mp4Formats[0]?.url || video.url;
          const w = Number(video.width || 0);
          const h = Number(video.height || 0);
          return {
            tweetId,
            resolvedUrl: tweet.url || resolvedUrl,
            title,
            authorName,
            thumbnailUrl: video.thumbnail_url || null,
            directVideoUrl: pickedUrl,
            isVertical: w > 0 && h > 0 ? h > w : false,
            canEmbed: true,
            embedBlockedReason: null,
          };
        }

        if (photo?.url) {
          const w = Number(photo.width || 0);
          const h = Number(photo.height || 0);
          return {
            tweetId,
            resolvedUrl: tweet.url || resolvedUrl,
            title,
            authorName,
            thumbnailUrl: photo.url,
            directVideoUrl: null,
            isVertical: w > 0 && h > 0 ? h > w : false,
            canEmbed: false,
            embedBlockedReason: null,
          };
        }
      }
    }
  } catch {
    // Continuar con oEmbed oficial como respaldo
  }

  try {
    const oembedTarget = `https://twitter.com/i/status/${tweetId}`;
    const endpoint = `https://publish.twitter.com/oembed?url=${encodeURIComponent(
      oembedTarget
    )}&omit_script=true&dnt=true&lang=es`;

    const response = await fetch(endpoint);
    if (response.status === 404 || response.status === 403 || response.status === 401) {
      return {
        tweetId,
        resolvedUrl,
        title: null,
        authorName: null,
        canEmbed: false,
        embedBlockedReason:
          'Este post de X es de una cuenta protegida, fue eliminado o requiere abrirse en X.',
      };
    }

    if (response.ok) {
      const data = await response.json();
      const paragraphMatch = String(data.html || '').match(/<p[^>]*>([\s\S]*?)<\/p>/i);
      const cleanTweetText = paragraphMatch ? stripHtmlTags(paragraphMatch[1]) : null;
      const authorName = data.author_name ? `@${data.author_name}` : null;

      return {
        tweetId,
        resolvedUrl,
        title: cleanTweetText || null,
        authorName,
        canEmbed: true,
        embedBlockedReason: null,
      };
    }
  } catch {
    // Permitir que widgets.js intente renderizarlo
  }

  return {
    tweetId,
    resolvedUrl,
    title: null,
    authorName: null,
    canEmbed: true,
    embedBlockedReason: null,
  };
}

export async function fetchTikTokMetadata(
  targetUrl,
  initialVideoId = null,
  isPhotoPost = false
) {
  let videoId = initialVideoId;
  let resolvedUrl = targetUrl;
  let detectedPhoto = isPhotoPost;
  let title = null;
  let authorName = null;
  let thumbnailUrl = null;

  try {
    const oembedEndpoint = `https://www.tiktok.com/oembed?url=${encodeURIComponent(
      targetUrl
    )}`;
    const oembedRes = await fetch(oembedEndpoint);
    if (oembedRes.ok) {
      const data = await oembedRes.json();
      if (
        !videoId &&
        data.embed_product_id &&
        /^\d+$/.test(String(data.embed_product_id))
      ) {
        videoId = String(data.embed_product_id);
      }
      title = data.title || null;
      authorName = data.author_unique_id
        ? `@${data.author_unique_id}`
        : data.author_name || null;
      thumbnailUrl = data.thumbnail_url || null;
      if (videoId) {
        const handlePart = data.author_unique_id ? `@${data.author_unique_id}` : '@tiktok';
        resolvedUrl = `https://www.tiktok.com/${handlePart}/video/${videoId}`;
      }
    }
  } catch {
    // Continuar
  }

  if (!videoId && targetUrl) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5500);
      const res = await fetch(targetUrl, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
      });
      clearTimeout(timer);

      const finalUrl = res.url || targetUrl;
      if (/\/photo\/\d+/i.test(finalUrl)) {
        detectedPhoto = true;
      }
      const extracted = extractTikTokIdFromUrlString(finalUrl);
      if (extracted) {
        videoId = extracted;
        resolvedUrl = finalUrl.split('?')[0];
      } else {
        const html = (await res.text()).slice(0, 60000);
        const fromHtml = extractTikTokIdFromUrlString(html);
        if (fromHtml) {
          videoId = fromHtml;
          resolvedUrl = `https://www.tiktok.com/@tiktok/video/${videoId}`;
        }
      }
    } catch {
      // Continuar
    }
  }

  if (detectedPhoto) {
    return {
      videoId,
      resolvedUrl,
      title,
      authorName,
      thumbnailUrl,
      canEmbed: false,
      embedBlockedReason:
        'Esta publicación de TikTok es un carrusel de fotos; ábrela directamente en TikTok.',
    };
  }

  if (!videoId) {
    return {
      videoId: null,
      resolvedUrl,
      title,
      authorName,
      thumbnailUrl,
      canEmbed: false,
      embedBlockedReason:
        'No se pudo extraer el ID del video de TikTok; ábrelo directamente en la app de TikTok.',
    };
  }

  return {
    videoId,
    resolvedUrl,
    title,
    authorName,
    thumbnailUrl,
    canEmbed: true,
    embedBlockedReason: null,
  };
}

function extractMetaTag(html, attrValue) {
  const escaped = attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const r1 = new RegExp(
    `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
    'i'
  );
  const m1 = html.match(r1);
  if (m1 && m1[1]) return m1[1];

  const r2 = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`,
    'i'
  );
  const m2 = html.match(r2);
  if (m2 && m2[1]) return m2[1];

  return null;
}

function unwrapInstagramRedirectUrl(rawCandidate = '') {
  if (!rawCandidate) return null;
  try {
    const u = new URL(rawCandidate);
    if (u.pathname.includes('/accounts/login') && u.searchParams.get('next')) {
      const nextParam = u.searchParams.get('next');
      const fullNext = nextParam.startsWith('http')
        ? nextParam
        : `https://www.instagram.com${nextParam}`;
      return unwrapInstagramRedirectUrl(fullNext);
    }
    return u.toString();
  } catch {
    return null;
  }
}

export async function fetchInstagramMetadata(
  targetUrl,
  initialShortcode = null,
  initialMediaType = 'reel'
) {
  let shortcode = initialShortcode;
  let mediaType = initialMediaType || 'reel';
  let resolvedUrl = shortcode
    ? `https://www.instagram.com/${mediaType}/${shortcode}/`
    : targetUrl;
  let title = null;
  let authorName = null;
  let thumbnailUrl = null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    const res = await fetch(targetUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    clearTimeout(timer);

    if (res.url) {
      const unwrapped = unwrapInstagramRedirectUrl(res.url);
      const parsed = extractInstagramShortcodeFromUrlString(unwrapped || res.url);
      if (parsed) {
        shortcode = parsed.shortcode;
        mediaType = parsed.mediaType;
        resolvedUrl = `https://www.instagram.com/${mediaType}/${shortcode}/`;
      }
    }

    const html = (await res.text()).slice(0, 90000);
    if (html) {
      if (!shortcode) {
        const ogUrl = extractMetaTag(html, 'og:url');
        const parsedOg = ogUrl
          ? extractInstagramShortcodeFromUrlString(decodeHtmlEntities(ogUrl))
          : null;
        if (parsedOg) {
          shortcode = parsedOg.shortcode;
          mediaType = parsedOg.mediaType;
          resolvedUrl = `https://www.instagram.com/${mediaType}/${shortcode}/`;
        }
      }

      const rawTitle =
        extractMetaTag(html, 'og:title') || extractMetaTag(html, 'twitter:title');
      if (rawTitle) {
        const decoded = decodeHtmlEntities(rawTitle).trim();
        if (decoded && !/^instagram$/i.test(decoded) && !/login|iniciar sesi/i.test(decoded)) {
          title = decoded;
        }
      }

      const rawImg =
        extractMetaTag(html, 'og:image') || extractMetaTag(html, 'twitter:image');
      if (rawImg) {
        const cleanImg = decodeHtmlEntities(rawImg);
        if (!cleanImg.includes('rsrc.php')) {
          thumbnailUrl = cleanImg;
        }
      }
    }
  } catch {
    // Continuar
  }

  return {
    shortcode,
    mediaType,
    resolvedUrl,
    isResolvedCanonical: Boolean(shortcode),
    title,
    authorName,
    thumbnailUrl,
    canEmbed: true,
    embedBlockedReason: null,
  };
}

function unwrapFacebookCandidateUrl(rawCandidate) {
  if (!rawCandidate) return null;
  try {
    const u = new URL(rawCandidate);
    if (
      (u.pathname.includes('/login') || u.pathname.includes('/checkpoint')) &&
      u.searchParams.get('next')
    ) {
      return unwrapFacebookCandidateUrl(u.searchParams.get('next'));
    }
    return normalizeFacebookCanonicalUrl(u.toString());
  } catch {
    return null;
  }
}

export function isResolvedFacebookMediaPath(urlStr = '') {
  return (
    /\/reel(s)?\/[0-9a-zA-Z_-]+/i.test(urlStr) ||
    /\/videos\/[0-9a-zA-Z_-]+/i.test(urlStr) ||
    /\/watch\/?\?v=[0-9a-zA-Z_-]+/i.test(urlStr)
  );
}

export async function fetchRedditMetadata(
  targetUrl,
  initialPostId = null,
  initialSubreddit = null
) {
  let resolvedUrl = targetUrl;
  let postId = initialPostId;
  let subreddit = initialSubreddit;
  let title = null;
  let authorName = null;
  let thumbnailUrl = null;
  let directVideoUrl = null;
  let oembedHtml = null;
  let iframeSrc = null;
  let isVertical = false;
  let hasEmbeddableContent = false;

  // 1. Seguir redirecciones (especialmente enlaces móviles /r/.../s/XXXX o v.redd.it) y leer OpenGraph
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const pageRes = await fetch(targetUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    clearTimeout(timer);

    if (pageRes.url) {
      resolvedUrl = pageRes.url;
    }

    const subMatch = resolvedUrl.match(/\/r\/([A-Za-z0-9_]{2,30})/i);
    if (subMatch && subMatch[1]) {
      subreddit = `r/${subMatch[1]}`;
    }
    const idMatch = resolvedUrl.match(/\/comments\/([a-z0-9]{4,12})/i);
    if (idMatch && idMatch[1]) {
      postId = idMatch[1];
    }

    if (pageRes.ok) {
      const html = (await pageRes.text()).slice(0, 110000);
      const og = extractOpenGraphFromHtml(html, resolvedUrl);
      if (og.title && !/^reddit/i.test(og.title.trim())) {
        title = og.title.replace(/\s*:\s*r\/[A-Za-z0-9_]+\s*$/i, '').trim();
      }
      if (
        og.thumbnailUrl &&
        !/redditstatic\.com.*(?:icon|logo|snoo)/i.test(og.thumbnailUrl)
      ) {
        thumbnailUrl = og.thumbnailUrl;
      }
    }
  } catch {
    // Continuar con oEmbed / JSON
  }

  // Limpiar query params de tracking en la URL canónica de comentarios para oEmbed
  let cleanCommentsUrl = resolvedUrl;
  try {
    const u = new URL(resolvedUrl);
    if (/\/comments\/[a-z0-9]{4,12}/i.test(u.pathname)) {
      u.hostname = 'www.reddit.com';
      u.search = '';
      u.hash = '';
      cleanCommentsUrl = u.toString();
    }
  } catch {}

  // 2. Consultar en paralelo JSON del post (miniatura nítida + dimensiones reales de video) y oEmbed oficial
  await Promise.all([
    (async () => {
      if (!postId) return;
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3800);
        const jsonRes = await fetch(
          `https://www.reddit.com/comments/${postId}.json?raw_json=1`,
          {
            method: 'GET',
            signal: controller.signal,
            headers: { Accept: 'application/json' },
          }
        );
        clearTimeout(timer);
        if (!jsonRes.ok) return;
        const payload = await jsonRes.json();
        const post =
          payload?.[0]?.data?.children?.[0]?.data || null;
        if (!post) return;

        if (post.title) title = post.title;
        if (post.subreddit_name_prefixed) {
          subreddit = post.subreddit_name_prefixed;
        }
        if (post.author) {
          authorName = `u/${post.author}`;
        }

        const previewImg = post.preview?.images?.[0]?.source?.url;
        if (previewImg && /^https?:\/\//i.test(previewImg)) {
          thumbnailUrl = decodeHtmlEntities(previewImg);
        } else if (
          !thumbnailUrl &&
          typeof post.thumbnail === 'string' &&
          /^https?:\/\//i.test(post.thumbnail)
        ) {
          thumbnailUrl = decodeHtmlEntities(post.thumbnail);
        }

        const rv =
          post.secure_media?.reddit_video ||
          post.media?.reddit_video ||
          post.crosspost_parent_list?.[0]?.secure_media?.reddit_video ||
          post.crosspost_parent_list?.[0]?.media?.reddit_video ||
          null;

        if (rv) {
          hasEmbeddableContent = true;
          if (rv.fallback_url && /^https?:\/\//i.test(rv.fallback_url)) {
            directVideoUrl = decodeHtmlEntities(rv.fallback_url);
          }
          if (Number(rv.height) > 0 && Number(rv.width) > 0) {
            isVertical = Number(rv.height) > Number(rv.width);
          }
        } else if (post.is_video || post.media_embed?.content) {
          hasEmbeddableContent = true;
        }
      } catch {
        // Ignorar si Reddit limita el endpoint .json
      }
    })(),
    (async () => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4500);
        const oembedRes = await fetch(
          `https://www.reddit.com/oembed?url=${encodeURIComponent(
            cleanCommentsUrl
          )}`,
          {
            method: 'GET',
            signal: controller.signal,
            headers: { Accept: 'application/json' },
          }
        );
        clearTimeout(timer);
        if (!oembedRes.ok) return;
        const data = await oembedRes.json();
        if (!title && data.title) title = data.title;
        if (!authorName && data.author_name) {
          authorName = data.author_name.startsWith('u/')
            ? data.author_name
            : `u/${data.author_name}`;
        }
        if (!thumbnailUrl && data.thumbnail_url) {
          thumbnailUrl = data.thumbnail_url;
        }
        const normalized = normalizeOEmbedHtml(data.html || '');
        if (normalized.cleanHtml) {
          oembedHtml = normalized.cleanHtml;
          iframeSrc = normalized.iframeSrc;
          hasEmbeddableContent = true;
        }
      } catch {
        // Continuar
      }
    })(),
  ]);

  // Si no respondió oEmbed pero sí tenemos URL canónica de post de Reddit, armar widget oficial bajo demanda
  if (!oembedHtml && /\/comments\/[a-z0-9]{4,12}/i.test(cleanCommentsUrl)) {
    oembedHtml = `<blockquote class="reddit-embed-bq" data-embed-height="360"><a href="${cleanCommentsUrl}">Ver en Reddit</a></blockquote><script async src="https://embed.reddit.com/widgets.js" charset="UTF-8"></script>`;
    hasEmbeddableContent = true;
  }

  // Extraer share_id si viene en el enlace de compartir móvil para obtener la imagen real del post
  let shareParam = null;
  try {
    const uOrig = new URL(resolvedUrl || targetUrl);
    shareParam =
      uOrig.searchParams.get('share_id') || uOrig.searchParams.get('share') || null;
  } catch {}

  // Si Reddit devolvió share.redd.it/preview/post/ directo (banner genérico), pasarlo por Microlink
  if (
    thumbnailUrl &&
    /^https?:\/\/share\.redd\.it\/preview\/post\//i.test(thumbnailUrl)
  ) {
    thumbnailUrl = `https://s.microlink.io/?c=1&o1=ro&url=${encodeURIComponent(
      thumbnailUrl
    )}`;
  } else if (!thumbnailUrl && postId) {
    const rawPreviewUrl = shareParam
      ? `https://share.redd.it/preview/post/${postId}?share=${encodeURIComponent(
          shareParam
        )}`
      : `https://share.redd.it/preview/post/${postId}`;
    thumbnailUrl = `https://s.microlink.io/?c=1&o1=ro&url=${encodeURIComponent(
      rawPreviewUrl
    )}`;
  }

  const descriptionParts = [subreddit, authorName].filter(Boolean);

  return {
    resolvedUrl: cleanCommentsUrl,
    postId,
    subreddit,
    title,
    description:
      descriptionParts.length > 0
        ? descriptionParts.join(' · ')
        : 'Compartido desde Reddit',
    authorName,
    thumbnailUrl,
    directVideoUrl: null,
    oembedHtml,
    iframeSrc,
    isVertical,
    canEmbed: Boolean(hasEmbeddableContent && (oembedHtml || iframeSrc)),
  };
}

export async function fetchFacebookMetadata(targetUrl, initialIsVertical = false) {
  let resolvedUrl = normalizeFacebookCanonicalUrl(targetUrl);
  let title = null;
  let authorName = null;
  let thumbnailUrl = null;
  let isVertical = initialIsVertical;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3200);

    const response = await fetch(targetUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    clearTimeout(timeoutId);

    if (response.url) {
      const unwrapped = unwrapFacebookCandidateUrl(response.url);
      if (
        unwrapped &&
        (isResolvedFacebookMediaPath(unwrapped) || !isResolvedFacebookMediaPath(resolvedUrl))
      ) {
        if (!/\/login/i.test(unwrapped)) {
          resolvedUrl = unwrapped;
        }
      }
    }

    const html = (await response.text()).slice(0, 120000);
    if (html) {
      const ogUrl = extractMetaTag(html, 'og:url');
      const canonicalMatch = html.match(
        /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i
      );
      const rawMetaUrl = ogUrl || (canonicalMatch && canonicalMatch[1]);
      if (rawMetaUrl) {
        const candidate = unwrapFacebookCandidateUrl(decodeHtmlEntities(rawMetaUrl));
        if (candidate && isResolvedFacebookMediaPath(candidate)) {
          resolvedUrl = candidate;
        }
      }

      if (!isResolvedFacebookMediaPath(resolvedUrl)) {
        const reelMatch = html.match(
          /https?:\\?\/\\?\/(?:www|m)\.facebook\.com\\?\/reel\\?\/(\d{8,22})/i
        );
        const videoPermMatch = html.match(
          /https?:\\?\/\\?\/(?:www|m)\.facebook\.com\\?\/[^"'\s\\]+\\?\/videos\\?\/(\d{8,22})/i
        );
        const videoIdJsonMatch = html.match(/"video_id"\s*:\s*"(\d{8,22})"/);

        if (reelMatch && reelMatch[1]) {
          resolvedUrl = `https://www.facebook.com/reel/${reelMatch[1]}`;
          isVertical = true;
        } else if (videoPermMatch && videoPermMatch[0]) {
          resolvedUrl = normalizeFacebookCanonicalUrl(videoPermMatch[0].replace(/\\\//g, '/'));
        } else if (videoIdJsonMatch && videoIdJsonMatch[1]) {
          resolvedUrl = `https://www.facebook.com/watch/?v=${videoIdJsonMatch[1]}`;
        }
      }

      const rawTitle =
        extractMetaTag(html, 'og:title') || extractMetaTag(html, 'twitter:title');
      if (rawTitle) {
        const cleanTitle = decodeHtmlEntities(rawTitle).replace(/^\(\d+\)\s*/, '').trim();
        if (
          cleanTitle &&
          !/^(facebook|iniciar sesi[oó]n|log in|entrar en facebook)$/i.test(cleanTitle)
        ) {
          title = cleanTitle;
        }
      }

      const rawDesc = extractMetaTag(html, 'og:description');
      if (rawDesc) {
        const cleanDesc = decodeHtmlEntities(rawDesc).trim();
        if (!title && cleanDesc) {
          title = cleanDesc;
        } else if (title && cleanDesc && cleanDesc !== title) {
          authorName = title;
          title = cleanDesc;
        }
      }

      const rawImg =
        extractMetaTag(html, 'og:image') || extractMetaTag(html, 'twitter:image');
      if (rawImg) {
        const cleanImg = decodeHtmlEntities(rawImg);
        if (!cleanImg.includes('fb_icon_') && !cleanImg.includes('rsrc.php')) {
          thumbnailUrl = cleanImg;
        }
      }

      const w = Number(extractMetaTag(html, 'og:video:width') || 0);
      const h = Number(extractMetaTag(html, 'og:video:height') || 0);
      if (w > 0 && h > 0) {
        isVertical = h > w;
      }
    }
  } catch {
    // Continuar
  }

  if (/\/reel(s)?\//i.test(resolvedUrl) || /\/share\/r\//i.test(resolvedUrl)) {
    isVertical = true;
  }

  // Fallback público vía Microlink cuando Facebook devuelve muro de login o sin miniatura
  const isGenericFbTitle =
    !title ||
    /^(facebook|iniciar sesi[oó]n|log in|entrar en facebook|ve publicaciones, fotos)/i.test(
      title.trim()
    );
  const isGenericFbAuthor =
    authorName &&
    /^(facebook|iniciar sesi[oó]n|log in|ve publicaciones, fotos)/i.test(
      authorName.trim()
    );
  if (isGenericFbAuthor) {
    authorName = null;
  }

  if (!thumbnailUrl || isGenericFbTitle || !isResolvedFacebookMediaPath(resolvedUrl)) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5500);
      const mlRes = await fetch(
        `https://api.microlink.io/?url=${encodeURIComponent(targetUrl)}`,
        {
          method: 'GET',
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        }
      );
      clearTimeout(timeoutId);
      if (mlRes.ok) {
        const mlJson = await mlRes.json();
        const data = mlJson?.data || null;
        if (data) {
          if (!thumbnailUrl && data.image?.url && /^https?:\/\//i.test(data.image.url)) {
            thumbnailUrl = data.image.url;
          }
          if (data.url && isResolvedFacebookMediaPath(data.url)) {
            resolvedUrl = normalizeFacebookCanonicalUrl(data.url);
          }
          if (isGenericFbTitle) {
            const rawMlTitle = String(data.title || '').trim();
            const rawMlDesc = String(data.description || '').trim();
            if (rawMlDesc && !/inicia sesi[oó]n|log in/i.test(rawMlDesc)) {
              title = rawMlDesc;
            } else if (rawMlTitle && !/inicia sesi[oó]n|log in|ve publicaciones/i.test(rawMlTitle)) {
              title = rawMlTitle;
            }
            if (!authorName && rawMlTitle.includes('|')) {
              const parts = rawMlTitle.split('|');
              const lastPart = parts[parts.length - 1].trim();
              if (lastPart && !/^facebook$/i.test(lastPart)) {
                authorName = lastPart;
              }
            }
          }
        }
      }
    } catch {
      // Continuar con lo obtenido
    }
  }

  return {
    resolvedUrl,
    isResolvedCanonical: isResolvedFacebookMediaPath(resolvedUrl),
    title,
    authorName,
    thumbnailUrl,
    isVertical,
    canEmbed: true,
  };
}
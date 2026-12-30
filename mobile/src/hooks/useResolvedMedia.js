import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  discoverOEmbedMetadata,
  extractInstagramShortcodeFromUrlString,
  extractTikTokIdFromUrlString,
  fetchFacebookMetadata,
  fetchInstagramMetadata,
  fetchRedditMetadata,
  fetchTikTokMetadata,
  fetchXMetadata,
  fetchYouTubeOEmbed,
  isResolvedFacebookMediaPath,
  normalizeFacebookCanonicalUrl,
  parseSharedInput,
} from '../utils/linkParser';

const PLAYER_ORIGIN = 'https://miraesto.app';

export const PLATFORM_THEME = {
  youtube: { label: 'YouTube', color: '#DC2626' },
  facebook: { label: 'Facebook', color: '#1877F2' },
  x: { label: 'X', color: '#0F172A' },
  tiktok: { label: 'TikTok', color: '#111827' },
  instagram: { label: 'Instagram', color: '#E1306C' },
  reddit: { label: 'Reddit', color: '#FF4500' },
  other: { label: 'Web', color: '#0D9488' },
};

function isAutoplayingOEmbedProvider(urlStr = '') {
  return /dailymotion\.com|dai\.ly/i.test(urlStr);
}

function getDailymotionFallbackThumb(urlStr = '') {
  const m =
    urlStr.match(/[?&]video=([a-zA-Z0-9]+)/i) ||
    urlStr.match(/\/(?:embed\/)?video\/([a-zA-Z0-9]+)/i);
  return m && m[1] ? `https://www.dailymotion.com/thumbnail/video/${m[1]}` : null;
}

function unwrapAndroidIntentFallbackUrl(navUrl = '') {
  if (!navUrl.startsWith('intent://') && !navUrl.startsWith('fb://')) {
    return navUrl;
  }

  // 1. Extraer ID directo de Reel o Video en deep links nativos `intent://reel/123` o `fb://reel/123`
  const directReelMatch = navUrl.match(
    /^(?:intent|fb):\/\/reels?\/([0-9a-zA-Z_-]{6,30})/i
  );
  if (directReelMatch && directReelMatch[1]) {
    return `https://www.facebook.com/reel/${directReelMatch[1]}`;
  }

  const directVideoMatch = navUrl.match(
    /^(?:intent|fb):\/\/(?:video|watch)\/?(?:\?v=)?([0-9]{8,24})/i
  );
  if (directVideoMatch && directVideoMatch[1]) {
    return `https://www.facebook.com/watch/?v=${directVideoMatch[1]}`;
  }

  // 2. Extraer parámetro `href=` usado en `fb://facewebmodal/f?href=...`
  const hrefMatch = navUrl.match(/[?&]href=([^;&#]+)/i);
  if (hrefMatch && hrefMatch[1]) {
    try {
      const decodedHref = decodeURIComponent(hrefMatch[1]);
      if (/^https?:\/\//i.test(decodedHref)) {
        return decodedHref;
      }
    } catch {}
  }

  // 3. Respaldo S.browser_fallback_url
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
      const nextParam = u.searchParams.get('next');
      const fullNext = nextParam.startsWith('http')
        ? nextParam
        : `https://www.facebook.com${nextParam}`;
      return extractResolvedFacebookUrlFromNav(fullNext);
    }

    const reelInQuery =
      u.searchParams.get('reel_id') || u.searchParams.get('video_id');
    if (reelInQuery && /^\d{8,24}$/.test(reelInQuery)) {
      return `https://www.facebook.com/reel/${reelInQuery}`;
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

export default function useResolvedMedia(rawUrl, fallbackTitle = null) {
  const item = useMemo(() => {
    const parsed = parseSharedInput(rawUrl);
    return {
      ...parsed,
      fallbackTitle,
    };
  }, [rawUrl, fallbackTitle]);

  const isExternal = item.platform === 'other';
  const isFacebook = item.platform === 'facebook';
  const isTikTok = item.platform === 'tiktok';
  const isInstagram = item.platform === 'instagram';
  const isReddit = item.platform === 'reddit';

  const [isVertical, setIsVertical] = useState(Boolean(item.isVertical));
  const [resolvedUrl, setResolvedUrl] = useState(item.cleanUrl);
  const [resolvedMediaId, setResolvedMediaId] = useState(item.videoId || null);
  const [igMediaType, setIgMediaType] = useState(item.igMediaType || 'reel');
  const [loadingMeta, setLoadingMeta] = useState(false);

  // En Facebook con redirección (/share/r/, /share/v/, /stories/, fb.watch) arrancamos la resolución WebView en paralelo desde t=0ms
  const [resolveStage, setResolveStage] = useState(
    isFacebook && item.needsRedirectResolution
      ? 'webview_redirect'
      : (isTikTok || isInstagram) && item.needsRedirectResolution
      ? 'fetching'
      : 'ready'
  );
  const redirectTimerRef = useRef(null);

  const [oembedState, setOembedState] = useState({
    searching: (isExternal || isReddit) && !item.directIframeSrc,
    found: Boolean(item.directIframeSrc),
    resolvedPath: item.directIframeSrc ? (isReddit ? 'A' : 'B') : 'SEARCHING',
    requiresFacadeBeforePlay: Boolean(
      !isReddit &&
        item.directIframeSrc &&
        isAutoplayingOEmbedProvider(item.directIframeSrc)
    ),
    providerName: isReddit ? 'Reddit' : null,
    providerOrigin: PLAYER_ORIGIN,
    iframeSrc: item.directIframeSrc || null,
    oembedHtml: null,
    compactHeight: null,
  });

  const [metadata, setMetadata] = useState({
    title: fallbackTitle || null,
    description: null,
    authorName: item.authorHandle ? `@${item.authorHandle}` : null,
    thumbnailUrl: item.thumbnailUrl || null,
    canEmbed:
      item.platform === 'youtube' ||
      item.platform === 'facebook' ||
      item.platform === 'x' ||
      (item.platform === 'tiktok' && !item.isPhotoPost) ||
      item.platform === 'instagram' ||
      item.platform === 'reddit' ||
      isExternal,
  });

  const baseTheme = PLATFORM_THEME[item.platform] || PLATFORM_THEME.other;
  const theme = useMemo(() => {
    if (!isExternal) return baseTheme;
    const badgeColor =
      oembedState.resolvedPath === 'C'
        ? '#4F46E5'
        : oembedState.resolvedPath === 'FALLBACK'
        ? '#64748B'
        : '#0D9488';
    const displayName = oembedState.providerName || item.domainName || 'Enlace';
    return {
      label: displayName,
      color: badgeColor,
    };
  }, [isExternal, baseTheme, oembedState.resolvedPath, oembedState.providerName, item.domainName]);

  useEffect(() => {
    if (!item.isValid) return undefined;

    let isMounted = true;
    setIsVertical(Boolean(item.isVertical));
    setResolvedUrl(item.cleanUrl);
    setResolvedMediaId(item.videoId || null);
    setIgMediaType(item.igMediaType || 'reel');
    setResolveStage(
      item.platform === 'facebook' && item.needsRedirectResolution
        ? 'webview_redirect'
        : (item.platform === 'tiktok' || item.platform === 'instagram') &&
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
        setMetadata({
          title: res.title || fallbackTitle || 'Video de YouTube',
          description: res.authorName || null,
          authorName: res.authorName || null,
          thumbnailUrl: res.thumbnailUrl || item.thumbnailUrl,
          canEmbed: res.canEmbed,
        });
        setLoadingMeta(false);
      });
    } else if (item.platform === 'facebook') {
      setLoadingMeta(true);
      fetchFacebookMetadata(item.originalUrl || item.cleanUrl, item.isVertical).then(
        (res) => {
          if (!isMounted) return;
          if (res.isResolvedCanonical && res.resolvedUrl) {
            if (redirectTimerRef.current) {
              clearTimeout(redirectTimerRef.current);
              redirectTimerRef.current = null;
            }
            setResolvedUrl(res.resolvedUrl);
            setResolveStage('ready');
          } else if (!item.needsRedirectResolution) {
            setResolvedUrl(res.resolvedUrl || item.cleanUrl);
            setResolveStage('ready');
          }
          if (res.isVertical) {
            setIsVertical(true);
          }
          setMetadata((prev) => ({
            title:
              res.title ||
              prev.title ||
              fallbackTitle ||
              (res.isVertical ? 'Reel de Facebook' : 'Video de Facebook'),
            description: res.authorName || prev.description || 'Compartido desde Facebook',
            authorName: res.authorName || prev.authorName || null,
            thumbnailUrl: res.thumbnailUrl || prev.thumbnailUrl || null,
            canEmbed: true,
          }));
          setLoadingMeta(false);
        }
      );
    } else if (item.platform === 'x') {
      setLoadingMeta(true);
      fetchXMetadata(item.originalUrl || item.cleanUrl, item.videoId).then((res) => {
        if (!isMounted) return;
        if (res.tweetId) setResolvedMediaId(res.tweetId);
        if (res.resolvedUrl) setResolvedUrl(res.resolvedUrl);
        if (typeof res.isVertical === 'boolean') setIsVertical(res.isVertical);
        const author =
          res.authorName || (item.authorHandle ? `@${item.authorHandle}` : null);
        setMetadata({
          title: res.title || fallbackTitle || 'Publicación en X',
          description: author ? `Publicado por ${author}` : 'Compartido desde X',
          authorName: author,
          thumbnailUrl: res.thumbnailUrl || null,
          directVideoUrl: res.directVideoUrl || null,
          canEmbed: res.canEmbed,
        });
        setLoadingMeta(false);
      });
    } else if (item.platform === 'tiktok') {
      setLoadingMeta(true);
      fetchTikTokMetadata(
        item.originalUrl || item.cleanUrl,
        item.videoId,
        item.isPhotoPost
      ).then((res) => {
        if (!isMounted) return;
        if (res.videoId) setResolvedMediaId(res.videoId);
        if (res.resolvedUrl) setResolvedUrl(res.resolvedUrl);
        const author =
          res.authorName || (item.authorHandle ? `@${item.authorHandle}` : null);
        setMetadata({
          title: res.title || fallbackTitle || 'Video de TikTok',
          description: author || 'Compartido desde TikTok',
          authorName: author,
          thumbnailUrl: res.thumbnailUrl || null,
          canEmbed: res.videoId ? res.canEmbed : !item.isPhotoPost,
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
      fetchInstagramMetadata(
        item.originalUrl || item.cleanUrl,
        item.videoId,
        item.igMediaType
      ).then((res) => {
        if (!isMounted) return;
        if (res.shortcode) setResolvedMediaId(res.shortcode);
        if (res.mediaType) setIgMediaType(res.mediaType);
        if (res.resolvedUrl) setResolvedUrl(res.resolvedUrl);
        setMetadata({
          title: res.title || fallbackTitle || 'Reel de Instagram',
          description: res.authorName || 'Compartido desde Instagram',
          authorName: res.authorName || null,
          thumbnailUrl: res.thumbnailUrl || null,
          canEmbed: true,
        });
        setLoadingMeta(false);

        if (!res.shortcode && item.needsRedirectResolution) {
          setResolveStage('webview_redirect');
        } else {
          setResolveStage('ready');
        }
      });
    } else if (item.platform === 'reddit') {
      if (item.directIframeSrc) {
        setOembedState({
          searching: false,
          found: true,
          resolvedPath: 'A',
          requiresFacadeBeforePlay: false,
          providerName: 'Reddit',
          providerOrigin: PLAYER_ORIGIN,
          iframeSrc: item.directIframeSrc,
          oembedHtml: null,
          compactHeight: null,
        });
        setMetadata({
          title: fallbackTitle || 'Video de Reddit',
          description: item.subreddit || 'Compartido desde Reddit',
          authorName: null,
          thumbnailUrl: null,
          canEmbed: true,
        });
        setLoadingMeta(false);
      } else {
        setLoadingMeta(true);
        setOembedState((prev) => ({
          ...prev,
          searching: true,
          found: false,
          resolvedPath: 'SEARCHING',
        }));
        fetchRedditMetadata(
          item.originalUrl || item.cleanUrl,
          item.videoId,
          item.subreddit
        ).then((res) => {
          if (!isMounted) return;
          if (res.resolvedUrl) setResolvedUrl(res.resolvedUrl);
          if (res.postId) setResolvedMediaId(res.postId);
          setIsVertical(Boolean(res.isVertical));
          setOembedState({
            searching: false,
            found: Boolean(res.oembedHtml || res.iframeSrc),
            resolvedPath: 'A',
            requiresFacadeBeforePlay: false,
            providerName: 'Reddit',
            providerOrigin: PLAYER_ORIGIN,
            iframeSrc: res.iframeSrc || null,
            oembedHtml: res.oembedHtml || null,
            compactHeight: null,
          });
          setMetadata({
            title: res.title || fallbackTitle || 'Publicación en Reddit',
            description: res.description || 'Compartido desde Reddit',
            authorName: res.authorName || null,
            thumbnailUrl: res.thumbnailUrl || null,
            directVideoUrl: res.directVideoUrl || null,
            canEmbed: res.canEmbed,
          });
          setLoadingMeta(false);
        });
      }
    } else if (item.directIframeSrc) {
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
        providerName: item.domainName || 'Video',
        providerOrigin: directOrigin,
        iframeSrc: item.directIframeSrc,
        oembedHtml: null,
        compactHeight: null,
      });
      setMetadata({
        title: fallbackTitle || `Video de ${item.domainName}`,
        description: item.domainName || null,
        authorName: null,
        thumbnailUrl: needsFacade
          ? getDailymotionFallbackThumb(item.directIframeSrc)
          : null,
        canEmbed: true,
      });
      setLoadingMeta(false);
    } else {
      setLoadingMeta(true);
      setOembedState((prev) => ({
        ...prev,
        searching: true,
        found: false,
        resolvedPath: 'SEARCHING',
      }));

      discoverOEmbedMetadata(item.originalUrl || item.cleanUrl).then((res) => {
        if (!isMounted) return;
        if (res.resolvedUrl) setResolvedUrl(res.resolvedUrl);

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
            iframeSrc: res.iframeSrc,
            oembedHtml: res.oembedHtml,
            compactHeight: res.compactHeight,
          });
          setMetadata({
            title: res.title || fallbackTitle || item.domainName,
            description: res.authorName || res.providerName || item.domainName,
            authorName: res.authorName || null,
            thumbnailUrl:
              res.thumbnailUrl ||
              (needsFacade
                ? getDailymotionFallbackThumb(res.iframeSrc || res.resolvedUrl)
                : null),
            canEmbed: true,
          });
        } else if (res.resolvedPath === 'C') {
          setOembedState({
            searching: false,
            found: false,
            resolvedPath: 'C',
            requiresFacadeBeforePlay: false,
            providerName: res.providerName || item.domainName,
            providerOrigin: PLAYER_ORIGIN,
            iframeSrc: null,
            oembedHtml: null,
            compactHeight: null,
          });
          setMetadata({
            title: res.title || fallbackTitle || item.domainName,
            description: res.description || res.authorName || item.domainName,
            authorName: res.authorName || null,
            thumbnailUrl: res.thumbnailUrl || null,
            canEmbed: false,
          });
        } else {
          setOembedState({
            searching: false,
            found: false,
            resolvedPath: 'FALLBACK',
            requiresFacadeBeforePlay: false,
            providerName: null,
            providerOrigin: PLAYER_ORIGIN,
            iframeSrc: null,
            oembedHtml: null,
            compactHeight: null,
          });
          setMetadata({
            title: fallbackTitle || res.title || item.domainName,
            description: item.domainName
              ? `Abrir directamente en ${item.domainName}`
              : 'Abrir en aplicación de origen',
            authorName: null,
            thumbnailUrl: null,
            canEmbed: false,
          });
        }
        setLoadingMeta(false);
      });
    }

    return () => {
      isMounted = false;
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
  }, [item, fallbackTitle]);

  useEffect(() => {
    if (resolveStage === 'webview_redirect') {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
      redirectTimerRef.current = setTimeout(() => {
        if ((isTikTok || isInstagram) && !resolvedMediaId) {
          setMetadata((prev) => ({ ...prev, canEmbed: false }));
        }
        setResolveStage('ready');
      }, 3000);
    }
    return () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
  }, [resolveStage, isTikTok, isInstagram, resolvedMediaId]);

  const markEmbedRestricted = useCallback(() => {
    setMetadata((prev) => ({ ...prev, canEmbed: false }));
  }, []);

  const handleWebViewRedirectCheck = useCallback(
    (navUrl = '') => {
      if (!navUrl) return false;

      if (isFacebook) {
        const fbCandidate = extractResolvedFacebookUrlFromNav(navUrl);
        if (fbCandidate) {
          if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
          setResolvedUrl(fbCandidate);
          if (/\/reel(s)?\//i.test(fbCandidate)) {
            setIsVertical(true);
          }
          setResolveStage('ready');
          return true;
        }
      } else if (isTikTok) {
        const ttCandidate = extractResolvedTikTokFromNav(navUrl);
        if (ttCandidate && ttCandidate.videoId) {
          if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
          setResolvedMediaId(ttCandidate.videoId);
          setResolvedUrl(
            `https://www.tiktok.com/@tiktok/video/${ttCandidate.videoId}`
          );
          if (ttCandidate.isPhoto) {
            setMetadata((prev) => ({ ...prev, canEmbed: false }));
          }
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
          setResolveStage('ready');
          return true;
        }
      }

      return false;
    },
    [isFacebook, isTikTok, isInstagram]
  );

  const usesClickToMountFacade =
    item.platform === 'youtube' ||
    (isExternal && oembedState.found && oembedState.requiresFacadeBeforePlay);

  const isPreloadedEmbedPlatform =
    (isFacebook && !metadata.thumbnailUrl) ||
    (item.platform === 'x' && !metadata.directVideoUrl && !metadata.thumbnailUrl && !loadingMeta) ||
    isTikTok ||
    isInstagram ||
    (isExternal &&
      (oembedState.searching ||
        (oembedState.found && !oembedState.requiresFacadeBeforePlay)));

  return {
    item,
    theme,
    metadata,
    oembedState,
    resolvedUrl,
    resolvedMediaId,
    igMediaType,
    resolveStage,
    isVertical,
    setIsVertical,
    loadingMeta,
    usesClickToMountFacade,
    isPreloadedEmbedPlatform,
    markEmbedRestricted,
    handleWebViewRedirectCheck,
  };
}

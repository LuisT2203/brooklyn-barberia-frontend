/* ==========================================================================
   Utilidades de YouTube compartidas (validación de tipo/id, URL de embed
   nativo de la TV, vista previa del panel y URL pública).
   El id se valida siempre con [A-Za-z0-9_-] antes de construir cualquier URL;
   nunca se inyecta una URL arbitraria del backend en un iframe.
   ========================================================================== */

export type TipoYoutube = 'VIDEO' | 'PLAYLIST';

const ID_YOUTUBE = /^[A-Za-z0-9_-]{1,64}$/;

export function esTipoYoutube(valor: unknown): valor is TipoYoutube {
  return valor === 'VIDEO' || valor === 'PLAYLIST';
}

export function esIdYoutubeValido(id: unknown): id is string {
  return typeof id === 'string' && ID_YOUTUBE.test(id);
}

/**
 * URL de embed nativo para la TV: iframe de `youtube-nocookie` con los controles
 * oficiales de YouTube (`controls=1`), autoplay silenciado, reproducción en línea y
 * sin sugerencias de otros videos. El video individual se repite en loop; la playlist
 * usa `videoseries?list=...` y sus controles nativos permiten avanzar/retroceder.
 */
export function urlEmbedTv(tipo: unknown, id: unknown): string | null {
  if (!esTipoYoutube(tipo) || !esIdYoutubeValido(id)) {
    return null;
  }
  const comunes = 'autoplay=1&mute=1&controls=1&playsinline=1&rel=0';
  if (tipo === 'PLAYLIST') {
    return `https://www.youtube-nocookie.com/embed/videoseries?list=${id}&${comunes}`;
  }
  return `https://www.youtube-nocookie.com/embed/${id}?${comunes}&loop=1&playlist=${id}`;
}

/**
 * URL de embed simple para la vista previa del panel (sin autoplay ni loop).
 * La TV usa `urlEmbedTv`; esta URL es solo para `/admin/pantallas`.
 */
export function urlEmbedPanel(tipo: unknown, id: unknown): string | null {
  if (!esTipoYoutube(tipo) || !esIdYoutubeValido(id)) {
    return null;
  }
  if (tipo === 'PLAYLIST') {
    return `https://www.youtube-nocookie.com/embed/videoseries?list=${id}&rel=0&mute=1`;
  }
  return `https://www.youtube-nocookie.com/embed/${id}?rel=0&mute=1`;
}

/** URL pública original del video o playlist (para abrir en una pestaña nueva). */
export function urlPublicaYoutube(tipo: unknown, id: unknown): string | null {
  if (!esTipoYoutube(tipo) || !esIdYoutubeValido(id)) {
    return null;
  }
  if (tipo === 'PLAYLIST') {
    return `https://www.youtube.com/playlist?list=${id}`;
  }
  return `https://www.youtube.com/watch?v=${id}`;
}

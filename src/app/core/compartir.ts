const MENSAJE_PERSONAL = 'Es personal: quien tenga este enlace puede gestionar la cita.';

function copiarConTextoInvisible(texto: string): boolean {
  try {
    const area = document.createElement('textarea');
    area.value = texto;
    area.setAttribute('readonly', 'true');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    area.style.pointerEvents = 'none';
    document.body.appendChild(area);
    area.focus();
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

export async function copiarAlPortapapeles(texto: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    // Sin permiso o contexto no seguro: se intenta el fallback clásico.
  }
  return copiarConTextoInvisible(texto);
}

export type ResultadoCompartir = 'compartido' | 'copiado' | 'cancelado' | 'error';

export async function compartirEnlace(datos: {
  title: string;
  text: string;
  url: string;
}): Promise<ResultadoCompartir> {
  const nav = typeof navigator !== 'undefined'
    ? (navigator as Navigator & { share?: (data: ShareData) => Promise<void> })
    : null;
  if (nav?.share) {
    try {
      await nav.share(datos);
      return 'compartido';
    } catch (error) {
      if ((error as DOMException | null)?.name === 'AbortError') {
        return 'cancelado';
      }
      // Si el sistema no pudo compartir, se intenta copiar el enlace.
    }
  }
  return (await copiarAlPortapapeles(datos.url)) ? 'copiado' : 'error';
}

export { MENSAJE_PERSONAL };

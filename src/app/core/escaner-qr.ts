import { BrowserQRCodeReader, IScannerControls } from '@zxing/browser';
import { DecodeHintType } from '@zxing/library';

/* ==========================================================================
   Escáner QR real con la cámara del dispositivo (@zxing/browser). La cámara
   requiere contexto seguro: funciona en localhost / 127.0.0.1 y HTTPS.
   Siempre debe existir el campo de código corto como alternativa.
   ========================================================================== */

export interface EscanerQrSesion {
  /** Detiene el loop de escaneo y libera la cámara. Idempotente. */
  detener(): void;
}

function liberarVideo(video: HTMLVideoElement | null): void {
  try {
    const stream = video?.srcObject as MediaStream | null;
    stream?.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // Ignorar: el track ya estaba detenido.
      }
    });
    if (video) {
      video.srcObject = null;
    }
  } catch {
    // Sin stream que liberar.
  }
}

/**
 * Inicia la cámara trasera (facingMode environment) y llama a `alDetectar` una sola vez
 * con el texto del primer QR leído. Al detectar, detiene la cámara automáticamente.
 */
export async function iniciarEscanerQr(
  video: HTMLVideoElement,
  alDetectar: (texto: string) => void,
): Promise<EscanerQrSesion> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices?.getUserMedia ||
    (typeof window !== 'undefined' && !window.isSecureContext)
  ) {
    throw new Error('CAMARA_NO_DISPONIBLE');
  }

  let controls: IScannerControls | null = null;
  let detenido = false;
  const detener = (): void => {
    if (detenido) return;
    detenido = true;
    try {
      controls?.stop();
    } catch {
      // El loop ya estaba detenido.
    }
    liberarVideo(video);
  };

  const hints = new Map<DecodeHintType, any>();
  hints.set(DecodeHintType.TRY_HARDER, true);
  const reader = new BrowserQRCodeReader(hints, {
    delayBetweenScanAttempts: 160,
    delayBetweenScanSuccess: 700,
  });

  try {
    controls = await reader.decodeFromConstraints(
      { audio: false, video: { facingMode: { ideal: 'environment' } } },
      video,
      (resultado, error) => {
        if (detenido) return;
        if (resultado) {
          const texto = resultado.getText();
          detener();
          alDetectar(texto);
          return;
        }
        // NotFoundException / ChecksumException / FormatException son normales mientras
        // no hay un QR legible en el cuadro; no se muestran al usuario.
        void error;
      },
    );
  } catch (error) {
    detener();
    throw error;
  }

  if (detenido) {
    // Se detuvo mientras se resolvía la promesa (p. ej. componente destruido).
    try {
      controls.stop();
    } catch {
      // Ignorar.
    }
    liberarVideo(video);
  }
  return { detener };
}

/** Mensaje claro y accionable cuando la cámara no puede iniciarse. */
export function mensajeErrorCamara(error: unknown): string {
  if (error instanceof Error && error.message === 'CAMARA_NO_DISPONIBLE') {
    return 'La cámara necesita un contexto seguro (HTTPS o localhost) y un dispositivo con cámara. Usa el código corto de la tarjeta.';
  }
  const nombre =
    typeof error === 'object' && error !== null && 'name' in error
      ? String((error as { name?: unknown }).name ?? '')
      : '';
  if (nombre === 'NotAllowedError' || nombre === 'SecurityError' || nombre === 'PermissionDeniedError') {
    return 'No tenemos permiso para usar la cámara. Habilita el permiso en el navegador o usa el código corto de la tarjeta.';
  }
  if (nombre === 'NotFoundError' || nombre === 'DevicesNotFoundError' || nombre === 'OverconstrainedError') {
    return 'No encontramos una cámara disponible en este dispositivo. Usa el código corto de la tarjeta.';
  }
  if (nombre === 'NotReadableError' || nombre === 'TrackStartError') {
    return 'La cámara está siendo usada por otra aplicación. Ciérrala e inténtalo de nuevo, o usa el código corto.';
  }
  return 'No se pudo iniciar la cámara. Revisa los permisos o usa el código corto de la tarjeta.';
}

import { origenActual } from './formatos';

/* ==========================================================================
   Utilidades de la tarjeta de fidelidad: token recordado por slug en
   localStorage, lectura del token desde el QR, URLs y paleta de marca con
   contraste AA. Sin dependencias de Angular y sin registrar tokens en consola.
   ========================================================================== */

const PREFIJO_LOCAL = 'barberia.tarjeta.';
const PATRON_TOKEN = /^[A-Za-z0-9_-]{43}$/;

export function tokenTieneFormatoValido(token: string | null | undefined): boolean {
  return typeof token === 'string' && PATRON_TOKEN.test(token);
}

function claveStorage(slug: string): string {
  return `${PREFIJO_LOCAL}${slug}`;
}

/** Token recordado de la tarjeta para este negocio (null si no hay o está corrupto). */
export function leerTokenTarjeta(slug: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const valor = localStorage.getItem(claveStorage(slug));
    return tokenTieneFormatoValido(valor) ? valor : null;
  } catch {
    return null;
  }
}

/** Guarda el token solo si tiene formato válido; los errores de almacenamiento se ignoran. */
export function guardarTokenTarjeta(slug: string, token: string): void {
  if (!tokenTieneFormatoValido(token)) return;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(claveStorage(slug), token);
    }
  } catch {
    // Modo privado o almacenamiento lleno: la tarjeta sigue funcionando por URL.
  }
}

/** Olvida este dispositivo para el negocio (no afecta el token en el servidor). */
export function olvidarTokenTarjeta(slug: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(claveStorage(slug));
    }
  } catch {
    // Sin almacenamiento disponible: nada que limpiar.
  }
}

/** URL pública de la tarjeta personal: /b/{slug}/tarjeta/{token}. */
export function urlTarjeta(slug: string, token: string): string {
  return `${origenActual()}/b/${encodeURIComponent(slug)}/tarjeta/${encodeURIComponent(token)}`;
}

/** URL de "Quiero mi tarjeta" del negocio: /b/{slug}/tarjeta. */
export function urlQuieroMiTarjeta(slug: string): string {
  return `${origenActual()}/b/${encodeURIComponent(slug)}/tarjeta`;
}

/**
 * Clave de idempotencia para registrar visitas: UUID v4 si el navegador lo soporta o 32
 * caracteres hex aleatorios (longitud y alfabeto válidos para el backend: 8–64, [A-Za-z0-9._:-]).
 * Se genera una por intento, se conserva si el envío falla y se renueva tras éxito.
 */
export function nuevaClaveIdempotencia(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    // Continúa con el respaldo.
  }
  let clave = 'visita-';
  for (let i = 0; i < 24; i++) {
    clave += Math.floor(Math.random() * 36).toString(36);
  }
  return clave;
}

/**
 * Extrae el token del contenido de un QR: acepta la URL personal
 * .../b/{slug}/tarjeta/{token} (con o sin origen) o un token crudo de 43 chars.
 * Devuelve null si el QR no corresponde a una tarjeta válida.
 */
export function extraerTokenDeQr(texto: string | null | undefined): string | null {
  if (!texto) return null;
  const limpio = texto.trim();
  if (tokenTieneFormatoValido(limpio)) {
    return limpio;
  }
  const coincidencia = limpio.match(/(?:^|\/)b\/[^/?#]+\/tarjeta\/([A-Za-z0-9_-]{43})(?:[/?#]|$)/);
  if (coincidencia && tokenTieneFormatoValido(coincidencia[1])) {
    return coincidencia[1];
  }
  return null;
}

/* --------------------------------------------------------------------------
   Paleta de marca con contraste AA
   -------------------------------------------------------------------------- */

export interface PaletaMarca {
  /** Color base normalizado (#RRGGBB). */
  base: string;
  /** Paradas del gradiente diagonal de la tarjeta. */
  parada1: string;
  parada2: string;
  parada3: string;
  /** Color de texto/íconos con contraste AA sobre todas las paradas. */
  texto: string;
  /** Texto secundario (mantiene contraste AA). */
  textoSuave: string;
  /** Fondo de página muy claro derivado de la marca. */
  fondoPagina: string;
  /** Color de trazo del patrón sutil (rgba). */
  patron: string;
  /** Sombra/borde translúcido derivado del texto. */
  borde: string;
}

const INK = '#0B0C0A';
const PAPEL = '#F3EFE3';
const HUESO = '#FAF7EE';
const BLANCO = '#FFFFFF';
const NEGRO = '#000000';
const MARCA_POR_DEFECTO = '#C8FF3D';

function normalizarHex(hex: string | null | undefined): string | null {
  if (!hex) return null;
  const limpio = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(limpio)) {
    return limpio.toUpperCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(limpio)) {
    const [r, g, b] = limpio.slice(1).split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return null;
}

function aRgb(hex: string): [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

function aHex(r: number, g: number, b: number): string {
  const canal = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${canal(r)}${canal(g)}${canal(b)}`.toUpperCase();
}

/** Mezcla dos colores: proporcionA = peso de colorA (0..1). */
export function mezclarColores(colorA: string, colorB: string, proporcionA: number): string {
  const p = Math.max(0, Math.min(1, proporcionA));
  const [ra, ga, ba] = aRgb(colorA);
  const [rb, gb, bb] = aRgb(colorB);
  return aHex(ra * p + rb * (1 - p), ga * p + gb * (1 - p), ba * p + bb * (1 - p));
}

function luminancia(hex: string): number {
  const [r, g, b] = aRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Relación de contraste WCAG 2.x entre dos colores (1..21). */
export function contraste(hexA: string, hexB: string): number {
  const la = luminancia(hexA);
  const lb = luminancia(hexB);
  const claro = Math.max(la, lb);
  const oscuro = Math.min(la, lb);
  return (claro + 0.05) / (oscuro + 0.05);
}

function rgba(hex: string, alfa: number): string {
  const [r, g, b] = aRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alfa})`;
}

/**
 * Deriva la paleta de la tarjeta desde el color de marca del negocio. El texto se elige
 * entre tinta y hueso buscando el mayor contraste y se verifica AA (>= 4.5) contra todas
 * las paradas del gradiente; si una variación de gradiente no alcanza, se reduce hasta
 * lograrlo. Cualquier color de marca produce texto legible.
 */
export function paletaMarca(colorMarca: string | null | undefined): PaletaMarca {
  const base = normalizarHex(colorMarca) ?? MARCA_POR_DEFECTO;
  const texto = contraste(INK, base) >= contraste(HUESO, base) ? INK : HUESO;

  // Algunos tonos medios no llegan a 4.5:1 ni con tinta ni con hueso. En ese caso se
  // aproxima el fondo de la tarjeta hacia blanco (texto oscuro) o negro (texto claro)
  // lo mínimo necesario hasta garantizar AA.
  let baseTarjeta = base;
  if (contraste(texto, baseTarjeta) < 4.5) {
    const destino = texto === INK ? BLANCO : NEGRO;
    for (let paso = 1; paso <= 20 && contraste(texto, baseTarjeta) < 4.5; paso++) {
      baseTarjeta = mezclarColores(base, destino, Math.max(0, 1 - paso * 0.05));
    }
  }

  const haciaClaro = texto === INK ? BLANCO : NEGRO;
  const haciaOscuro = texto === INK ? NEGRO : BLANCO;

  let variacion = 0.1;
  let parada1 = mezclarColores(baseTarjeta, haciaClaro, 1 - variacion);
  const parada2 = baseTarjeta;
  let parada3 = mezclarColores(baseTarjeta, haciaOscuro, 1 - variacion);
  while (
    variacion > 0 &&
    (contraste(texto, parada1) < 4.5 || contraste(texto, parada3) < 4.5)
  ) {
    variacion = Math.max(0, variacion - 0.025);
    parada1 = mezclarColores(baseTarjeta, haciaClaro, 1 - variacion);
    parada3 = mezclarColores(baseTarjeta, haciaOscuro, 1 - variacion);
  }

  const candidatoSuave = mezclarColores(texto, baseTarjeta, 0.8);
  const textoSuave =
    contraste(candidatoSuave, baseTarjeta) >= 4.5 &&
    contraste(candidatoSuave, parada1) >= 4.5 &&
    contraste(candidatoSuave, parada3) >= 4.5
      ? candidatoSuave
      : texto;

  // Página: tono muy claro derivado de la marca; el texto de página es siempre tinta.
  const fondoPagina = mezclarColores(base, PAPEL, 0.1);

  return {
    base: baseTarjeta,
    parada1,
    parada2,
    parada3,
    texto,
    textoSuave,
    fondoPagina,
    patron: rgba(texto, 0.08),
    borde: rgba(texto, 0.22),
  };
}

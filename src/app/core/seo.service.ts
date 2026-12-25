import { DOCUMENT, isPlatformServer } from '@angular/common';
import {
  Injectable,
  PLATFORM_ID,
  TransferState,
  inject,
  makeStateKey,
} from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import type { CatalogoPublico } from './publico-api.service';
import {
  DEFAULT_PUBLIC_BASE_URL,
  DEFAULT_PUBLIC_SLUG,
  PUBLIC_BASE_URL,
  normalizarUrlBase,
} from './runtime-config';
import { construirJsonLdHairSalon, descripcionLanding, tituloLanding } from './seo-util';

const BASE_URL_STATE_KEY = makeStateKey<string>('bk-public-base-url');
const JSON_LD_ID = 'bk-jsonld-hairsalon';

const PATRON_RUTA_PRIVADA =
  /^\/(?:admin|barbero|tv)(?:\/|$)|^\/api(?:\/|$)|^\/b\/[^/]+\/(?:cita|tarjeta)(?:\/|$)/;
const PATRON_LANDING = /^\/b\/[^/]+\/?$/;

/**
 * Metadatos SEO de la landing y limpieza de etiquetas al navegar a rutas privadas.
 * La URL base se toma de PUBLIC_BASE_URL en SSR y se transfiere al cliente para que
 * canonical/Open Graph no cambien durante la hidratación.
 */
@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly transferState = inject(TransferState);
  private readonly baseUrlConfig = inject(PUBLIC_BASE_URL);
  private readonly publicBaseUrl: string;

  constructor() {
    if (isPlatformServer(this.platformId)) {
      this.publicBaseUrl =
        normalizarUrlBase(this.baseUrlConfig) || DEFAULT_PUBLIC_BASE_URL;
      this.transferState.set(BASE_URL_STATE_KEY, this.publicBaseUrl);
    } else {
      const transferida = this.transferState.get(BASE_URL_STATE_KEY, '');
      this.publicBaseUrl =
        normalizarUrlBase(transferida) ||
        normalizarUrlBase(this.document.location?.origin) ||
        DEFAULT_PUBLIC_BASE_URL;
    }
  }

  /** Aplica título, descripción, canonical, Open Graph, robots y JSON-LD de la landing. */
  aplicarLanding(catalogo: CatalogoPublico, slug: string): void {
    const slugLimpio = slug.trim() || DEFAULT_PUBLIC_SLUG;
    const urlLanding = `${this.publicBaseUrl}/b/${encodeURIComponent(slugLimpio)}`;
    const titulo = tituloLanding(catalogo);
    const descripcion = descripcionLanding(catalogo);
    const imagen = `${this.publicBaseUrl}/og-brooklyn-v1.jpg`;
    const host = this.publicBaseUrl.replace(/^https?:\/\//i, '');

    this.title.setTitle(titulo);
    this.meta.updateTag({ name: 'description', content: descripcion });
    this.meta.updateTag({ name: 'robots', content: 'index, follow' });
    this.actualizarCanonical(urlLanding);
    this.actualizarOpenGraph({
      titulo,
      descripcion,
      url: urlLanding,
      imagen,
      altImagen: `${catalogo.negocio.nombre}: tu corte, tu barbero, tu hora. Reserva en ${host}/b/${slugLimpio}`,
    });
    this.actualizarJsonLd(construirJsonLdHairSalon(catalogo, urlLanding));
  }

  /**
   * Al salir de la landing quita canonical/JSON-LD y marca noindex en rutas privadas
   * (paneles, API y páginas con token). La landing vuelve a aplicar sus etiquetas al cargar.
   */
  limpiarParaRuta(url: string): void {
    const path = (url.split('?')[0] ?? '').split('#')[0] ?? '';
    if (PATRON_LANDING.test(path)) {
      return;
    }

    this.quitarCanonical();
    this.quitarJsonLd();

    if (PATRON_RUTA_PRIVADA.test(path)) {
      this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    } else {
      this.meta.removeTag('name="robots"');
    }
  }

  private actualizarCanonical(href: string): void {
    let link = this.document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      this.document.head.appendChild(link);
    }
    link.setAttribute('href', href);
  }

  private actualizarOpenGraph(datos: {
    titulo: string;
    descripcion: string;
    url: string;
    imagen: string;
    altImagen: string;
  }): void {
    this.meta.updateTag({ property: 'og:title', content: datos.titulo });
    this.meta.updateTag({ property: 'og:description', content: datos.descripcion });
    this.meta.updateTag({ property: 'og:url', content: datos.url });
    this.meta.updateTag({ property: 'og:image', content: datos.imagen });
    this.meta.updateTag({ property: 'og:image:secure_url', content: datos.imagen });
    this.meta.updateTag({ property: 'og:image:alt', content: datos.altImagen });
    this.meta.updateTag({ name: 'twitter:title', content: datos.titulo });
    this.meta.updateTag({ name: 'twitter:description', content: datos.descripcion });
    this.meta.updateTag({ name: 'twitter:image', content: datos.imagen });
  }

  private actualizarJsonLd(datos: Record<string, unknown>): void {
    let script = this.document.getElementById(JSON_LD_ID);
    if (!script) {
      script = this.document.createElement('script');
      script.id = JSON_LD_ID;
      this.document.head.appendChild(script);
    }
    script.setAttribute('type', 'application/ld+json');
    // Evita cerrar el <script> si algún texto contiene "</script>".
    script.textContent = JSON.stringify(datos).replace(/</g, '\\u003c');
  }

  private quitarCanonical(): void {
    this.document.head.querySelector('link[rel="canonical"]')?.remove();
  }

  private quitarJsonLd(): void {
    this.document.getElementById(JSON_LD_ID)?.remove();
  }
}

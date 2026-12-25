import type { CatalogoPublico, TramoHorarioPublico } from './publico-api.service';
import { localidadDeDireccion, partirDireccion, urlMapa } from './publico-util';

const DIAS_SCHEMA: Record<number, string> = {
  1: 'https://schema.org/Monday',
  2: 'https://schema.org/Tuesday',
  3: 'https://schema.org/Wednesday',
  4: 'https://schema.org/Thursday',
  5: 'https://schema.org/Friday',
  6: 'https://schema.org/Saturday',
  7: 'https://schema.org/Sunday',
};

/** Título de la landing con la localidad real del negocio, sin inventar datos. */
export function tituloLanding(catalogo: CatalogoPublico): string {
  const { negocio } = catalogo;
  const localidad = localidadDeDireccion(negocio.direccion);
  return localidad
    ? `${negocio.nombre} · Reserva tu cita en ${localidad}`
    : `${negocio.nombre} · Reserva tu cita`;
}

/** Descripción corta para meta description, Open Graph y JSON-LD. */
export function descripcionLanding(catalogo: CatalogoPublico): string {
  const { negocio, fidelidad } = catalogo;
  const direccion = negocio.direccion?.trim();
  const cierre = direccion ? ` ${direccion}.` : '';
  if (fidelidad?.activa) {
    return `${negocio.nombre}: reserva tu cita, elige a tu barbero y suma sellos en tu tarjeta de fidelidad.${cierre}`;
  }
  return `${negocio.nombre}: reserva tu cita en línea, elige a tu barbero y mira servicios, precios y horarios.${cierre}`;
}

/**
 * JSON-LD schema.org `HairSalon` armado solo con datos públicos reales del catálogo.
 * No se incluyen `logo`, `image`, `geo`, `priceRange` ni `aggregateRating` mientras no
 * existan datos reales confirmados.
 */
export function construirJsonLdHairSalon(
  catalogo: CatalogoPublico,
  urlLanding: string,
): Record<string, unknown> {
  const { negocio, servicios } = catalogo;
  const direccion = negocio.direccion?.trim() ?? '';
  const { corta, resto } = partirDireccion(direccion);
  const partesResto = resto
    .split(',')
    .map((parte) => parte.trim())
    .filter((parte) => parte.length > 0);

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'HairSalon',
    name: negocio.nombre,
    url: urlLanding,
    description: descripcionLanding(catalogo),
  };

  if (negocio.telefono?.trim()) {
    jsonLd['telephone'] = negocio.telefono.trim();
  }
  if (negocio.emailContacto?.trim()) {
    jsonLd['email'] = negocio.emailContacto.trim();
  }

  if (direccion) {
    const direccionSchema: Record<string, unknown> = {
      '@type': 'PostalAddress',
      addressCountry: 'PE',
    };
    if (corta) {
      direccionSchema['streetAddress'] = corta;
    }
    if (partesResto[0]) {
      direccionSchema['addressLocality'] = partesResto[0];
    }
    if (partesResto[1]) {
      direccionSchema['addressRegion'] = partesResto[1];
    }
    jsonLd['address'] = direccionSchema;
  }

  const tramosPorDia = new Map<number, TramoHorarioPublico[]>();
  for (const tramo of negocio.horario ?? []) {
    if (tramo.diaSemana < 1 || tramo.diaSemana > 7) {
      continue;
    }
    const lista = tramosPorDia.get(tramo.diaSemana) ?? [];
    lista.push(tramo);
    tramosPorDia.set(tramo.diaSemana, lista);
  }
  const horariosSchema: Record<string, unknown>[] = [];
  for (let dia = 1; dia <= 7; dia++) {
    const tramos = tramosPorDia.get(dia) ?? [];
    for (const tramo of tramos) {
      horariosSchema.push({
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: DIAS_SCHEMA[dia],
        opens: tramo.horaInicio.slice(0, 5),
        closes: tramo.horaFin.slice(0, 5),
      });
    }
  }
  if (horariosSchema.length > 0) {
    jsonLd['openingHoursSpecification'] = horariosSchema;
  }

  if (direccion) {
    const mapa = urlMapa(direccion);
    jsonLd['hasMap'] = mapa;
    const perfiles = [negocio.instagramUrl?.trim(), mapa].filter(
      (url): url is string => !!url && url.length > 0,
    );
    if (perfiles.length > 0) {
      jsonLd['sameAs'] = perfiles;
    }
  } else if (negocio.instagramUrl?.trim()) {
    jsonLd['sameAs'] = [negocio.instagramUrl.trim()];
  }

  if (servicios.length > 0) {
    const moneda = /^[a-z]{3}$/i.test(negocio.moneda ?? '')
      ? negocio.moneda.toUpperCase()
      : 'PEN';
    jsonLd['hasOfferCatalog'] = {
      '@type': 'OfferCatalog',
      name: 'Servicios',
      itemListElement: servicios.map((servicio) => {
        const itemOfrecido: Record<string, unknown> = {
          '@type': 'Service',
          name: servicio.nombre,
        };
        if (servicio.descripcion?.trim()) {
          itemOfrecido['description'] = servicio.descripcion.trim();
        }
        if (servicio.categoria?.trim()) {
          itemOfrecido['serviceType'] = servicio.categoria.trim();
        }
        return {
          '@type': 'Offer',
          itemOffered: itemOfrecido,
          price: Number(servicio.precio).toFixed(2),
          priceCurrency: moneda,
        };
      }),
    };
  }

  return jsonLd;
}

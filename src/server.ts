import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import compression from 'compression';
import express, {
  type NextFunction,
  type Request,
  type Response as ExpressResponse,
} from 'express';
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { hostname } from 'node:os';
import { basename, join } from 'node:path';

import {
  DEFAULT_API_INTERNAL_URL,
  DEFAULT_PUBLIC_BASE_URL,
  DEFAULT_PUBLIC_SLUG,
  normalizarSlug,
  normalizarUrlBase,
} from './app/core/runtime-config';

const URL_BASE_PUBLICA =
  normalizarUrlBase(process.env['PUBLIC_BASE_URL']) || DEFAULT_PUBLIC_BASE_URL;
const SLUG_PUBLICO = normalizarSlug(process.env['PUBLIC_SLUG'] || DEFAULT_PUBLIC_SLUG);
const URL_API_INTERNA =
  normalizarUrlBase(process.env['API_INTERNAL_URL']) || DEFAULT_API_INTERNAL_URL;

function hostDeUrl(url: string): string | null {
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

/**
 * Hosts que puede atender el motor SSR (protección contra Host header/SSRF).
 * Al cambiar PUBLIC_BASE_URL se habilita automáticamente el host nuevo.
 */
function hostsPermitidos(): string[] {
  const hosts = new Set<string>(['localhost', '127.0.0.1', 'bk-web', hostname()]);
  const hostPublico = hostDeUrl(URL_BASE_PUBLICA);
  if (hostPublico) {
    hosts.add(hostPublico);
  }
  for (const extra of (process.env['NG_ALLOWED_HOSTS'] ?? '').split(',')) {
    const limpio = extra.trim();
    if (limpio) {
      hosts.add(limpio);
    }
  }
  return [...hosts];
}

const browserDistFolder = join(import.meta.dirname, '../browser');
const ARCHIVO_CON_HASH = /-[A-Za-z0-9_-]{8}\.[a-z0-9]+$/;

const app = express();
const angularApp = new AngularNodeAppEngine({ allowedHosts: hostsPermitidos() });

app.disable('x-powered-by');
app.use(compression());

const PATRONES_PRIVADOS = [
  /^\/(?:admin|barbero|tv)(?:\/|$)/,
  /^\/api(?:\/|$)/,
  /^\/b\/[^/]+\/(?:cita|tarjeta)(?:\/|$)/,
];

function esRutaPrivada(path: string): boolean {
  return PATRONES_PRIVADOS.some((patron) => patron.test(path));
}

// Los paneles, la API y las páginas con token no deben indexarse en buscadores.
app.use((req: Request, res: ExpressResponse, next: NextFunction) => {
  if (esRutaPrivada(req.path)) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }
  next();
});

function proxyApi(req: Request, res: ExpressResponse): void {
  let destino: URL;
  try {
    destino = new URL(URL_API_INTERNA);
  } catch {
    res.status(500).json({ mensaje: 'Configuración de API inválida.' });
    return;
  }

  const esHttps = destino.protocol === 'https:';
  const puerto = destino.port ? Number(destino.port) : esHttps ? 443 : 80;
  const basePath = destino.pathname.replace(/\/+$/, '');
  const headersDestino: Record<string, string | string[] | undefined> = {
    ...req.headers,
  };
  delete headersDestino['connection'];
  delete headersDestino['keep-alive'];
  delete headersDestino['transfer-encoding'];

  const remoteAddress = req.socket.remoteAddress;
  if (remoteAddress) {
    const previo = req.headers['x-forwarded-for'];
    const textoPrevio = Array.isArray(previo) ? previo.join(', ') : previo;
    headersDestino['x-forwarded-for'] = textoPrevio
      ? `${textoPrevio}, ${remoteAddress}`
      : remoteAddress;
  }
  headersDestino['x-forwarded-proto'] = headersDestino['x-forwarded-proto'] ?? 'http';
  if (req.headers.host && !headersDestino['x-forwarded-host']) {
    headersDestino['x-forwarded-host'] = req.headers.host;
  }

  const opciones = {
    protocol: destino.protocol,
    hostname: destino.hostname,
    port: puerto,
    method: req.method,
    path: `${basePath}${req.originalUrl}`,
    headers: headersDestino,
  };

  const alRecibirRespuesta = (respuesta: IncomingMessage): void => {
    res.status(respuesta.statusCode ?? 502);
    for (const [clave, valor] of Object.entries(respuesta.headers)) {
      if (
        valor === undefined ||
        clave === 'connection' ||
        clave === 'keep-alive' ||
        clave === 'transfer-encoding'
      ) {
        continue;
      }
      res.setHeader(clave, valor);
    }
    if (esRutaPrivada(req.path)) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    }
    respuesta.pipe(res);
  };

  const peticion = esHttps
    ? httpsRequest(opciones, alRecibirRespuesta)
    : httpRequest(opciones, alRecibirRespuesta);

  peticion.on('error', (error) => {
    console.error('[bk-web] Error en proxy /api:', error.message);
    if (!res.headersSent) {
      res.status(502).json({
        mensaje: 'No se pudo conectar con el servicio. Inténtalo de nuevo.',
      });
    } else {
      res.end();
    }
  });

  req.pipe(peticion);
}

// Redirección permanente en servidor: la landing canónica no depende de JavaScript.
app.get('/', (req: Request, res: ExpressResponse) => {
  const indiceQuery = req.originalUrl.indexOf('?');
  const query = indiceQuery >= 0 ? req.originalUrl.slice(indiceQuery) : '';
  res.redirect(301, `/b/${SLUG_PUBLICO}${query}`);
});

app.get('/robots.txt', (_req: Request, res: ExpressResponse) => {
  const contenido = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /barbero',
    'Disallow: /tv',
    'Disallow: /api',
    'Disallow: /b/*/cita/',
    'Disallow: /b/*/tarjeta/',
    '',
    `Sitemap: ${URL_BASE_PUBLICA}/sitemap.xml`,
    '',
  ].join('\n');
  res
    .type('text/plain')
    .setHeader('Cache-Control', 'public, max-age=3600')
    .send(contenido);
});

function escaparXml(valor: string): string {
  return valor
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

app.get('/sitemap.xml', (_req: Request, res: ExpressResponse) => {
  const urlLanding = `${URL_BASE_PUBLICA}/b/${SLUG_PUBLICO}`;
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    '  <url>',
    `    <loc>${escaparXml(urlLanding)}</loc>`,
    '  </url>',
    '</urlset>',
    '',
  ].join('\n');
  res
    .type('application/xml')
    .setHeader('Cache-Control', 'public, max-age=3600')
    .send(xml);
});

app.use('/api', proxyApi);

// Estáticos con hash (JS, CSS, fuentes): cache largo; archivos raíz sin hash: cache corto.
app.use(
  express.static(browserDistFolder, {
    index: false,
    redirect: false,
    setHeaders: (res, filePath) => {
      const nombre = basename(filePath);
      if (nombre === 'index.html' || nombre === 'index.csr.html') {
        res.setHeader('Cache-Control', 'no-store');
      } else if (ARCHIVO_CON_HASH.test(nombre)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else {
        res.setHeader('Cache-Control', 'public, max-age=3600');
      }
    },
  }),
);

function conCacheControl(
  response: globalThis.Response,
  cacheControl: string,
): globalThis.Response {
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', cacheControl);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

// Render Angular (SSR para la landing; shell CSR para el resto de rutas).
app.use((req: Request, res: ExpressResponse, next: NextFunction) => {
  angularApp
    .handle(req)
    .then((response) => {
      if (!response) {
        next();
        return;
      }
      const cacheControl = esRutaPrivada(req.path)
        ? 'private, no-store'
        : 'public, max-age=0, must-revalidate';
      writeResponseToNodeResponse(conCacheControl(response, cacheControl), res);
    })
    .catch(next);
});

app.use(
  (error: unknown, _req: Request, res: ExpressResponse, next: NextFunction) => {
    console.error(
      '[bk-web] Error al renderizar:',
      error instanceof Error ? (error.stack ?? error.message) : error,
    );
    if (res.headersSent) {
      next(error);
      return;
    }
    res.status(500).type('text/plain').send('Error interno del servidor.');
  },
);

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const puerto = Number(process.env['PORT'] || 80);
  const servidor = app.listen(puerto, () => {
    console.log(`bk-web SSR escuchando en http://localhost:${puerto}`);
  });
  servidor.on('error', (error) => {
    console.error('[bk-web] Error al iniciar el servidor:', error.message);
    process.exitCode = 1;
  });
}

/**
 * Handler que usa Angular CLI para el dev-server y el build.
 */
export const reqHandler = createNodeRequestHandler(app);

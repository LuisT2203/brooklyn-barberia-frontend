import { ApplicationConfig, mergeApplicationConfig } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';
import {
  API_INTERNAL_URL,
  DEFAULT_API_INTERNAL_URL,
  DEFAULT_PUBLIC_BASE_URL,
  DEFAULT_PUBLIC_SLUG,
  PUBLIC_BASE_URL,
  PUBLIC_SLUG,
  normalizarSlug,
  normalizarUrlBase,
} from './core/runtime-config';

const serverConfig: ApplicationConfig = {
  providers: [
    provideServerRendering(withRoutes(serverRoutes)),
    {
      provide: PUBLIC_BASE_URL,
      useValue:
        normalizarUrlBase(process.env['PUBLIC_BASE_URL']) || DEFAULT_PUBLIC_BASE_URL,
    },
    {
      provide: PUBLIC_SLUG,
      useValue: normalizarSlug(process.env['PUBLIC_SLUG'] || DEFAULT_PUBLIC_SLUG),
    },
    {
      provide: API_INTERNAL_URL,
      useValue:
        normalizarUrlBase(process.env['API_INTERNAL_URL']) || DEFAULT_API_INTERNAL_URL,
    },
  ],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);

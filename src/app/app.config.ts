import { ApplicationConfig, provideBrowserGlobalErrorListeners, provideZonelessChangeDetection } from '@angular/core';
import {
  PreloadAllModules,
  provideRouter,
  withComponentInputBinding,
  withHashLocation,
  withPreloading,
} from '@angular/router';
import { provideHttpClient, withFetch } from '@angular/common/http';

import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    // Lazy pages are fetched in the background after start-up, so tab switches don't wait for code.
    provideRouter(routes, withComponentInputBinding(), withHashLocation(), withPreloading(PreloadAllModules)),
    provideHttpClient(withFetch()),
  ],
};

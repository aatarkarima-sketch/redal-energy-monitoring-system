import { ApplicationConfig } from '@angular/core';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { withHashLocation,provideRouter } from '@angular/router';
import { appRoutes } from './app.routes';

import { provideAnimationsAsync } from '@angular/platform-browser/animations/async'; // Importer le fournisseur d'animation
export const appConfig: ApplicationConfig = {
  providers: [
    provideHttpClient(withFetch()),
    provideRouter(appRoutes,withHashLocation()),
    provideAnimationsAsync()
    
    
    
  ]
};
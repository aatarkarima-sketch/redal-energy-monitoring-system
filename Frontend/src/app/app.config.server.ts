import { provideServerRendering, withRoutes } from '@angular/ssr';
import { mergeApplicationConfig, ApplicationConfig } from '@angular/core';
import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { provideRouter } from '@angular/router';

const serverConfig: ApplicationConfig = {
  providers: [provideHttpClient(withFetch()), provideRouter(serverRoutes)]
};

export const config = mergeApplicationConfig();

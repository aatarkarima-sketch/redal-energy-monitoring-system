import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  // Pré-rend automatiquement ta page d'accueil (login)
  { path: '', renderMode: RenderMode.Prerender },
  { path: 'login',   renderMode: RenderMode.Prerender },  // login
  // Pré-rend aussi le dashboard (si ton AuthGuard SSR le permet)
  { path: 'dashboard', renderMode: RenderMode.Prerender }
];

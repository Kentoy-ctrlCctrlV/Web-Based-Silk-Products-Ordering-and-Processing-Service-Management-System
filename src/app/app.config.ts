import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(withInterceptors([
      (req,next) => {
        const saved=localStorage.getItem('silkmart_session');
        let token='';
        try { token=JSON.parse(saved??'{}').token ?? ''; } catch {}
        return next(token ? req.clone({setHeaders:{Authorization:`Bearer ${token}`}}) : req);
      },
    ])),
  ],
};

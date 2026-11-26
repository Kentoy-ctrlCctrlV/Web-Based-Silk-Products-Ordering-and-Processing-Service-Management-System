import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { Router } from '@angular/router';
import { CustomerRegistrationInput, UserProfile } from '../models';

@Injectable({ providedIn: 'root' })
export class DemoAuthService {
  private readonly apiUrl = 'http://127.0.0.1:4000';
  private readonly currentUserSubject = new BehaviorSubject<UserProfile | null>(null);
  readonly currentUser$ = this.currentUserSubject.asObservable();

  constructor(private readonly http: HttpClient, private readonly router: Router) {
    const saved = localStorage.getItem('silkmart_session');
    if (saved) {
      try {
        const session = JSON.parse(saved);
        this.currentUserSubject.next(session.user);
      } catch {
        localStorage.removeItem('silkmart_session');
      }
    }
  }

  get currentUser(): UserProfile | null { return this.currentUserSubject.value; }
  get isAuthenticated(): boolean { return !!this.currentUserSubject.value; }
  get token(): string | null {
    try { return JSON.parse(localStorage.getItem('silkmart_session') ?? '{}').token ?? null; }
    catch { return null; }
  }

  async signIn(email:string,password:string): Promise<UserProfile> {
    const result = await firstValueFrom(this.http.post<{token:string;user:UserProfile}>(`${this.apiUrl}/api/auth/login`, {email,password}));
    this.saveSession(result.token,result.user);
    return result.user;
  }

  async signUp(input:CustomerRegistrationInput): Promise<UserProfile> {
    const result = await firstValueFrom(this.http.post<{token:string;user:UserProfile}>(`${this.apiUrl}/api/auth/register`, input));
    this.saveSession(result.token,result.user);
    return result.user;
  }

  async signInWithGoogle(credential:string): Promise<UserProfile> {
    const result = await firstValueFrom(this.http.post<{token:string;user:UserProfile}>(`${this.apiUrl}/api/auth/google`, {credential}));
    this.saveSession(result.token,result.user);
    return result.user;
  }

  private saveSession(token:string,user:UserProfile): void {
    localStorage.setItem('silkmart_session',JSON.stringify({token,user}));
    this.currentUserSubject.next(user);
  }

  signOut(): void {
    localStorage.removeItem('silkmart_session');
    this.currentUserSubject.next(null);
    this.router.navigateByUrl('/');
  }
}

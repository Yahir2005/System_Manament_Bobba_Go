import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  AuthResponse,
  ClientProfileSummary,
  ClientRegisterPayload,
  ClientRegisterResponse,
  LoginCredentials,
  User
} from '../models/auth.model';

/**
 * ============================================================================
 * SERVICIO DE AUTENTICACIÓN (service-auth.ts) — BOBBA GO TL
 * ============================================================================
 * Gestiona autenticación separada de personal (/api/auth) y clientes (/api/client-auth),
 * estado reactivo con Angular Signals para modo Zoneless.
 */
@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private staffApiUrl = `${environment.apiUrl}/auth`;
  private clientApiUrl = `${environment.apiUrl}/client-auth`;

  // Señal reactiva para el usuario conectado actualmente
  readonly currentUser = signal<User | null>(this.getStoredUser());

  readonly isLoggedIn = computed(() => this.currentUser() !== null && this.estaAutenticado());
  readonly isAdminSignal = computed(() => {
    const u = this.currentUser();
    return Boolean(u && (u.role?.name === 'administrator' || Number(u.id_role) === 1));
  });
  readonly isEmployeeSignal = computed(() => {
    const u = this.currentUser();
    return Boolean(u && (u.role?.name === 'employee' || Number(u.id_role) === 2));
  });
  readonly isStaffSignal = computed(() => this.isAdminSignal() || this.isEmployeeSignal());
  readonly isClientSignal = computed(() => {
    const u = this.currentUser();
    return Boolean(u && (u.role?.name === 'client' || Number(u.id_role) === 3));
  });

  /** Login exclusivo para personal (administrator / employee) */
  login(credentials: LoginCredentials): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.staffApiUrl}/login`, credentials).pipe(
      tap((res) => this.persistSession(res))
    );
  }

  /** Login exclusivo para clientes */
  clientLogin(credentials: LoginCredentials): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.clientApiUrl}/login`, credentials).pipe(
      tap((res) => this.persistSession(res))
    );
  }

  /** Registro de nuevo cliente con verificación de correo */
  clientRegister(payload: ClientRegisterPayload): Observable<ClientRegisterResponse> {
    return this.http.post<ClientRegisterResponse>(`${this.clientApiUrl}/register`, payload);
  }

  /** Verifica el correo electrónico del cliente mediante POST con token en el body */
  verifyClientEmail(token: string): Observable<{ message: string; email?: string }> {
    return this.http.post<{ message: string; email?: string }>(
      `${this.clientApiUrl}/verify-email`,
      { token }
    );
  }

  /** Reenvía correo de verificación para un cliente */
  resendVerificationEmail(email: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.clientApiUrl}/resend-verification`, { email });
  }

  private persistSession(res: AuthResponse): void {
    if (res && res.token) {
      const user = this.normalizeUser(res.user);
      localStorage.setItem('token', res.token);
      localStorage.setItem('user', JSON.stringify(user));
      this.currentUser.set(user);
    }
  }

  /** Actualiza el resumen de puntos/nivel del cliente en el estado local */
  updateClientProfileSummary(profile: ClientProfileSummary): void {
    const current = this.currentUser();
    if (!current) return;
    const updated: User = { ...current, profile };
    localStorage.setItem('user', JSON.stringify(updated));
    this.currentUser.set(updated);
  }

  /** Comprueba si existe un token JWT válido y no expirado en localStorage */
  estaAutenticado(): boolean {
    const token = localStorage.getItem('token');
    if (!token) return false;

    try {
      const parts = token.split('.');
      if (parts.length !== 3) {
        this.cerrarSesionLocal();
        return false;
      }
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(atob(base64));
      if (payload.exp && payload.exp * 1000 <= Date.now()) {
        this.cerrarSesionLocal();
        return false;
      }
      return true;
    } catch {
      this.cerrarSesionLocal();
      return false;
    }
  }

  isAuthenticated(): boolean {
    return this.estaAutenticado();
  }

  /** Cierra la sesión activa y redirige según tipo de usuario */
  logout(redirectTo?: string): void {
    const wasClient = this.isClient();
    this.cerrarSesionLocal();
    this.router.navigate([redirectTo || (wasClient ? '/menu' : '/auth/login')]);
  }

  private cerrarSesionLocal(): void {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    this.currentUser.set(null);
  }

  getStoredUser(): User | null {
    const raw = localStorage.getItem('user');
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return this.normalizeUser(parsed);
    } catch {
      return null;
    }
  }

  getCurrentUser(): User | null {
    const u = this.currentUser() || this.getStoredUser();
    return u ? this.normalizeUser(u) : null;
  }

  private normalizeUser(user: any): User {
    if (!user) return user;
    if (typeof user.role === 'string') {
      return {
        ...user,
        role: {
          id_role: Number(user.id_role),
          name: user.role
        }
      };
    }
    return user as User;
  }

  isAdmin(): boolean {
    const u = this.getCurrentUser();
    if (!u) return false;
    return u.role?.name === 'administrator' || Number(u.id_role) === 1;
  }

  isEmployee(): boolean {
    const u = this.getCurrentUser();
    if (!u) return false;
    return u.role?.name === 'employee' || Number(u.id_role) === 2;
  }

  isStaff(): boolean {
    return this.isAdmin() || this.isEmployee();
  }

  isClient(): boolean {
    const u = this.getCurrentUser();
    if (!u) return false;
    return u.role?.name === 'client' || Number(u.id_role) === 3;
  }
}

export { AuthService as ServiceAuth };

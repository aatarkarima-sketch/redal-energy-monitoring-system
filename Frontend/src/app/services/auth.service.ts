import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Router } from '@angular/router';
import { tap, catchError } from 'rxjs/operators';
import { throwError } from 'rxjs';

interface LoginResponse {
  access: string;
  refresh: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private apiUrl = 'http://localhost:8000/login/';
  private userApiUrl = 'http://localhost:8000/utilisateurs/';

  constructor(private http: HttpClient, private router: Router) {}

  login(email: string, password: string) {
    const body = { email, password };
    const headers = new HttpHeaders().set('Content-Type', 'application/json');
    return this.http
      .post<LoginResponse>(this.apiUrl, body, { headers })
      .pipe(
        tap(res => {
          localStorage.setItem('access_token', res.access);
          localStorage.setItem('refresh_token', res.refresh);

          // Récupérer le rôle et rediriger ensuite
          this.fetchUserRole().subscribe({
            next: () => {
              const role = this.getUserRole();
              if (role === 'admin') {
                this.router.navigate(['/dashboard']); 
              } else if (role === 'technicien') {
                this.router.navigate(['/resptechn-page']);
              } else if (role === 'agent') {
                this.router.navigate(['/agent-page']);
              } else {
                console.warn(`Rôle inconnu : ${role}, redirection vers login`);
                this.router.navigate(['/login']);
              }
            },
            error: (err) => {
              console.error('Erreur lors de la récupération du rôle', err);
            }
          });
        }),
        catchError(err => {
          console.error('Erreur de connexion', err);
          return throwError(() => err);
        })
      );
  }

  fetchUserRole() {
  const token = this.token;
  if (!token) {
    return throwError(() => new Error('Token manquant'));
  }
  const userId = this.getUserIdFromToken();
  if (!userId) {
    return throwError(() => new Error('ID utilisateur manquant dans le token'));
  }

  const headers = new HttpHeaders().set('Authorization', `Bearer ${token}`);
  return this.http.get<{ role: string }>(`${this.userApiUrl}${userId}/`, { headers })
    .pipe(
      tap(res => {
        localStorage.setItem('userRole', res.role); // Changé de 'user_role' à 'userRole'
        console.log('Rôle utilisateur stocké :', res.role);
      }),
      catchError(err => {
        console.error('Erreur lors de la récupération du rôle', err);
        return throwError(() => err);
      })
    );
}

getUserRole(): string | null {
  return localStorage.getItem('userRole'); // Changé de 'user_role' à 'userRole'
}

  

  logout() {
    localStorage.clear();
    this.router.navigate(['/login']);
  }

  get token(): string | null {
    return localStorage.getItem('access_token');
  }

  isLoggedIn(): boolean {
    return !!this.token;
  }

  getUserEmail(): string | null {
    return localStorage.getItem('user_email');
  }

  // Méthode utilitaire pour extraire l'ID utilisateur (à adapter selon votre token)
  public getUserIdFromToken(): string {
    const token = this.token;
    if (token) {
      const payload = JSON.parse(atob(token.split('.')[1]));
      return payload.user_id;
    }
    return '';
  }

  getRoleById(id: number) {
  const token = localStorage.getItem('token');
  return this.http.get(`${this.apiUrl}/utilisateurs/${id}/`, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });
}


}

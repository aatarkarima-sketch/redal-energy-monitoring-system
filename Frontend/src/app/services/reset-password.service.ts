// src/app/services/reset-password.service.ts
import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class ResetPasswordService {
  private sendUrl   = 'http://localhost:8000/api/send-reset-code/';
  private verifyUrl = 'http://localhost:8000/api/verify-reset-code/';

  constructor(private http: HttpClient) {}

  sendResetLink(email: string): Observable<{ message: string }> {
    const headers = new HttpHeaders().set('Content-Type', 'application/json');
    return this.http.post<{ message: string }>(this.sendUrl, { email }, { headers });
  }

  resetPassword(email: string, code: string, newPassword: string): Observable<{ message: string }> {
    const headers = new HttpHeaders().set('Content-Type', 'application/json');
    return this.http.post<{ message: string }>(
      this.verifyUrl,
      { email, code, newPassword },
      { headers }
    );
  }
}
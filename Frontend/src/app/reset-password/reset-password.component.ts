// src/app/reset-password/reset-password.component.ts
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { HttpClientModule } from '@angular/common/http';  // Ajouté pour HttpClient
import { ResetPasswordService } from '../services/reset-password.service';
import { Router } from '@angular/router';

@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [CommonModule, FormsModule, HttpClientModule],  // Ajouté HttpClientModule ici
  templateUrl: './reset-password.component.html',
  styleUrls: ['./reset-password.component.css']
})
export class ResetPasswordComponent {
  email = '';
  code = '';
  newPassword = '';
  confirmPassword = '';
  step: 'send' | 'reset' = 'send';
  loading = false;

  constructor(private svc: ResetPasswordService,private router: Router)  {}

  sendResetLink() {
    if (!this.email) {
      alert('Veuillez entrer votre email.');
      return;
    }
    this.loading = true;
    this.svc.sendResetLink(this.email).subscribe({
      next: (res: { message: string }) => {
        alert(res.message);
        this.step = 'reset';
        this.loading = false;
      },
      error: (err: any) => {
        alert(err.error?.error || 'Erreur lors de l’envoi du code.');
        this.loading = false;
      }
    });
  }

  submitNewPassword() {
    if (!this.code || !this.newPassword) {
      alert('Merci de remplir tous les champs.');
      return;
    }
    if (this.newPassword !== this.confirmPassword) {
      alert('Les mots de passe ne correspondent pas.');
      return;
    }
    this.loading = true;
    this.svc.resetPassword(this.email, this.code, this.newPassword).subscribe({
      next: (res: { message: string }) => {
        alert(res.message);
        // tu peux rediriger vers login ici
        this.loading = false;
      },
      error: (err: any) => {
        alert(err.error?.error || 'Erreur lors de la réinitialisation.');
        this.loading = false;
      }
    });
  }


  goToLogin() {
    this.router.navigate(['/login']);
  }
}

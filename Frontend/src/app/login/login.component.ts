import { Component } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { ReactiveFormsModule } from '@angular/forms';
import { AuthService } from '../services/auth.service';
import { Router, RouterLink, RouterModule } from '@angular/router';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, RouterModule],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css']
})
export class LoginComponent {
  form = new FormGroup({
    email: new FormControl<string>('', [Validators.required, Validators.email]),
    password: new FormControl<string>('', [
      Validators.required,
      Validators.minLength(8),
      this.passwordComplexityValidator()
    ])
  });
  showPassword: boolean = false;
  errorMessage: string | null = null;

  constructor(
    private auth: AuthService,
    private router: Router
  ) {}

  passwordComplexityValidator() {
    return (control: FormControl): { [key: string]: any } | null => {
      const password = control.value;
      if (!password) return null;
      const hasLetters = /[a-zA-Z]/.test(password);
      const hasNumbers = /[0-9]/.test(password);
      return hasLetters && hasNumbers ? null : { passwordComplexity: true };
    };
  }

  togglePasswordVisibility() {
    this.showPassword = !this.showPassword;
  }

  submit() {
    console.log('Form submitted', this.form.value); // Log pour débogage
    this.errorMessage = null;
    if (this.form.invalid) {
      console.log('Form is invalid', this.form.errors); // Log pour débogage
      if (this.email?.errors) {
        this.errorMessage = this.email.hasError('required')
          ? 'Le nom d\'utilisateur est requis.'
          : 'Veuillez entrer un nom d\'utilisateur valide.';
      } else if (this.password?.errors) {
        if (this.password.hasError('required')) {
          this.errorMessage = 'Le mot de passe est requis.';
        } else if (this.password.hasError('minlength')) {
          this.errorMessage = 'Le mot de passe doit contenir au moins 8 caractères.';
        } else if (this.password.hasError('passwordComplexity')) {
          this.errorMessage = 'Le mot de passe doit contenir des lettres et des chiffres.';
        }
      }
      return;
    }

    const { email, password } = this.form.value;
    this.auth.login(email!, password!).subscribe({
      next: () => {
        console.log('Login successful'); // Log pour débogage
        this.auth.fetchUserRole().subscribe({
          next: () => {
            const role = this.auth.getUserRole();
            console.log('User role:', role); // Log pour débogage
            switch (role) {
              case 'admin':
                this.router.navigate(['/dashboard']);
                break;
              case 'tech':
                this.router.navigate(['/resptechn-page']);
                break;
              case 'agent':
                this.router.navigate(['/agent-page']);
                break;
              default:
                this.errorMessage = 'Rôle utilisateur inconnu. Veuillez contacter l\'administrateur.';
                this.router.navigate(['/login']);
                break;
            }
          },
          error: (err) => {
            console.error('Erreur récupération du rôle:', err);
            this.errorMessage = 'Erreur lors de la récupération du rôle utilisateur.';
          }
        });
      },
      error: (err) => {
        console.error('Erreur lors du login:', err);
        this.errorMessage = err.status === 401
          ? 'Nom d\'utilisateur ou mot de passe incorrect.'
          : `Échec de la connexion (${err.status})`;
      }
    });
  }

  get email() { return this.form.get('email'); }
  get password() { return this.form.get('password'); }
}
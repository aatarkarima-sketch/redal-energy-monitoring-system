import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { HttpClient, HttpHeaders, HttpErrorResponse } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, Router, RouterLink } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { AlerteWsService } from '../services/alerte-ws.service';
import { Subscription } from 'rxjs';

interface Alerte {
  id: number;
  datetime: string;
  message: string;
  installation: string;
  est_validee: boolean;
}

interface Utilisateur {
  id: number;
  nom: string;
  email: string;
  role: string;
}

@Component({
  selector: 'app-utilisateur-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, RouterLink],
  templateUrl: './utilisateur-list.component.html',
  styleUrls: ['./utilisateur-list.component.css']
})
export class UtilisateurListComponent implements OnInit, OnDestroy {
  utilisateurs: Utilisateur[] = [];
  alertes: Alerte[] = [];
  showAddForm = false;
  newUser = { nom: '', email: '', role: 'admin' };
  editUser: Utilisateur | null = null;
  successMessage: string | null = null;
  errorMessage: string | null = null;
  errorDetails: string | null = null;
  sidebarHidden: boolean = false;
  searchText: string = '';
  private wsSub!: Subscription;
   showSeuilSection: boolean = false;
  

  constructor(
    private http: HttpClient,
    private router: Router,
    private auth: AuthService,
    private wsSvc: AlerteWsService, 
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadUsers();
    this.loadAlertes();
    // WebSocket subscription
    this.wsSub = this.wsSvc.connect().subscribe({
      next: (evt: any) => {
        if (evt.type === 'nouvelle_alerte') {
          this.alertes.unshift(evt.alerte);
        } else if (evt.type === 'alerte_updated') {
          const index = this.alertes.findIndex(a => a.id === evt.alerte.id);
          if (index !== -1) {
            this.alertes[index] = evt.alerte;
          }
        }
      },
      error: (err) => {
        console.error('Erreur WebSocket:', err);
      },
    });
  }

  ngOnDestroy(): void {
    if (this.wsSub) {
      this.wsSub.unsubscribe();
    }
  }

  // Propriété calculée pour compter les alertes non traitées
  get nonTraiteesCount(): number {
    return this.alertes.filter(alerte => !alerte.est_validee).length;
  }

  // Propriété calculée pour les utilisateurs filtrés
  get filteredUsers(): Utilisateur[] {
    return this.utilisateurs.filter(user =>
      user.nom.toLowerCase().includes(this.searchText.toLowerCase()) ||
      user.email.toLowerCase().includes(this.searchText.toLowerCase()) ||
      user.role.toLowerCase().includes(this.searchText.toLowerCase())
    );
  }

  getHeaders(): HttpHeaders {
    const accessToken = this.auth.token || localStorage.getItem('access_token');
    return new HttpHeaders({
      'Authorization': accessToken ? `Bearer ${accessToken}` : '',
      'Content-Type': 'application/json'
    });
  }

  loadUsers(): void {
    this.http.get<Utilisateur[]>('http://localhost:8000/utilisateurs/', { headers: this.getHeaders() }).subscribe(
      (data) => {
        this.utilisateurs = data;
        this.successMessage = null;
        this.errorMessage = null;
        this.errorDetails = null;
      },
      (error: HttpErrorResponse) => {
        if (error.status === 401) {
          this.errorMessage = 'Erreur : Vous n\'êtes pas authentifié. Veuillez vous reconnecter.';
          this.router.navigate(['/login']);
        } else if (error.status === 403) {
          this.errorMessage = 'Accès refusé : Vous devez être administrateur pour voir les utilisateurs.';
        } else if (error.status === 404) {
          this.errorMessage = 'API introuvable. Vérifiez l\'URL de l\'API.';
        } else {
          this.errorMessage = 'Erreur lors du chargement des utilisateurs : ' + (error.statusText || error.message);
          this.errorDetails = JSON.stringify(error.error, null, 2);
        }
        console.error('Erreur lors du chargement des utilisateurs :', error);
      }
    );
  }

  loadAlertes(): void {
    const token = this.auth.token || localStorage.getItem('access_token');
    if (!token) {
      this.errorMessage = "Aucun token d'authentification trouvé";
      console.error(this.errorMessage);
      this.auth.logout();
      this.router.navigate(['/login']);
      return;
    }
    this.http.get<Alerte[]>('http://localhost:8000/alertes/', { headers: this.getHeaders() }).subscribe({
      next: (data) => {
        this.alertes = data || [];
      },
      error: (err: HttpErrorResponse) => {
        this.errorMessage = 'Erreur lors du chargement des alertes';
        console.error('Erreur loadAlertes:', err);
        if (err.status === 401 || err.status === 403) {
          this.auth.logout();
          this.router.navigate(['/login']);
        }
      },
    });
  }

  onSubmit(): void {
    if (this.editUser) {
      const updateData = { nom: this.newUser.nom, email: this.newUser.email, role: this.newUser.role };
      this.http.put(`http://localhost:8000/utilisateurs/${this.editUser.id}/`, updateData, { headers: this.getHeaders() }).subscribe(
        () => {
          this.successMessage = 'Utilisateur mis à jour avec succès !';
          this.loadUsers();
          this.cancelForm();
        },
        (error: HttpErrorResponse) => {
          this.errorMessage = 'Erreur lors de la mise à jour de l\'utilisateur : ' + (error.statusText || error.message);
          this.errorDetails = JSON.stringify(error.error, null, 2);
          console.error('Erreur lors de la mise à jour :', error);
        }
      );
    } else {
      this.http.post('http://localhost:8000/utilisateurs/', this.newUser, { headers: this.getHeaders() }).subscribe(
        () => {
          this.successMessage = 'Utilisateur ajouté avec succès !';
          this.loadUsers();
          this.cancelForm();
        },
        (error: HttpErrorResponse) => {
          this.errorMessage = 'Erreur lors de l\'ajout de l\'utilisateur : ' + (error.statusText || error.message);
          this.errorDetails = JSON.stringify(error.error, null, 2);
          console.error('Erreur lors de l\'ajout :', error);
        }
      );
    }
  }

  editUserItem(user: Utilisateur): void {
    this.editUser = { ...user };
    this.newUser = { nom: user.nom, email: user.email, role: user.role };
    this.showAddForm = true;
    this.successMessage = null;
    this.errorMessage = null;
    this.errorDetails = null;
  }

  deleteUser(id: number): void {
    if (confirm('Êtes-vous sûr de vouloir supprimer cet utilisateur ?')) {
      this.http.delete(`http://localhost:8000/utilisateurs/${id}/`, { headers: this.getHeaders() }).subscribe(
        () => {
          this.successMessage = 'Utilisateur supprimé avec succès !';
          this.loadUsers();
        },
        (error: HttpErrorResponse) => {
          this.errorMessage = 'Erreur lors de la suppression de l\'utilisateur : ' + (error.statusText || error.message);
          this.errorDetails = JSON.stringify(error.error, null, 2);
          console.error('Erreur lors de la suppression :', error);
        }
      );
    }
  }

  cancelForm(): void {
    this.showAddForm = false;
    this.editUser = null;
    this.newUser = { nom: '', email: '', role: 'admin' };
    this.successMessage = null;
    this.errorMessage = null;
    this.errorDetails = null;
  }

  toggleSidebar(): void {
    this.sidebarHidden = !this.sidebarHidden;
  }

  logout(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
  toggleSeuilSection(): void {
    this.showSeuilSection = !this.showSeuilSection;
    this.cdr.detectChanges();
  }
}
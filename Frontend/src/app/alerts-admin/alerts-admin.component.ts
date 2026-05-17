import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '../services/auth.service';
import { Subscription } from 'rxjs';
import { AlerteWsService } from '../services/alerte-ws.service';
import { RouterLink } from '@angular/router';

interface Alerte {
  id: number;
  datetime: string;
  message: string;
  installation: string;
  est_validee: boolean;
}

@Component({
  selector: 'app-alerts-admin',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './alerts-admin.component.html',
  styleUrls: ['./alerts-admin.component.css'],
})
export class AlertsAdminComponent implements OnInit, OnDestroy {
  alertes: Alerte[] = [];
  error: string | null = null;
  sidebarHidden = false;
  isAdmin = false;
  private wsSub!: Subscription;
   showSeuilSection: boolean = false;

  constructor(
    private http: HttpClient,
    private auth: AuthService,
    private wsSvc: AlerteWsService,
    private cdr: ChangeDetectorRef
  ) {}

  // Propriété calculée pour compter les alertes non traitées
  get nonTraiteesCount(): number {
    return this.alertes.filter(alerte => !alerte.est_validee).length;
  }

  
  ngOnInit(): void {
    this.isAdmin = this.auth.getUserRole() === 'admin';
    this.loadAlertes();
    // WebSocket subscription
    this.wsSub = this.wsSvc.connect().subscribe({
      next: (evt: any) => {
        if (evt.type === 'nouvelle_alerte') {
          this.alertes.unshift(evt.alerte); // Ajoute une nouvelle alerte
        } else if (evt.type === 'alerte_updated') {
          // Met à jour une alerte existante
          const index = this.alertes.findIndex(a => a.id === evt.alerte.id);
          if (index !== -1) {
            this.alertes[index] = evt.alerte; // Remplace avec les données mises à jour
          }
        }
      },
      error: (err) => {
        console.error('Erreur WebSocket:', err);
      },
    });
  }

  ngOnDestroy(): void {
    // Évite les fuites de mémoire
    if (this.wsSub) {
      this.wsSub.unsubscribe();
    }
  }

  loadAlertes(): void {
    const token = this.auth.token;
    if (!token) {
      this.error = "Aucun token d'authentification trouvé";
      console.error(this.error);
      this.auth.logout();
      return;
    }
    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`,
    });

    this.http.get<Alerte[]>('http://localhost:8000/alertes/', { headers }).subscribe({
      next: (data) => {
        this.alertes = data || [];
      },
      error: (err) => {
        this.error = 'Erreur lors du chargement des alertes';
        console.error('Erreur loadAlertes:', err);
        if (err.status === 401 || err.status === 403) {
          this.auth.logout();
        }
      },
    });
  }

  // Méthode pour basculer la barre latérale
  toggleSidebar(): void {
    this.sidebarHidden = !this.sidebarHidden;
  }

  // Méthode pour déconnexion
  logout(): void {
    this.auth.logout();
  }
  
  toggleSeuilSection(): void {
    this.showSeuilSection = !this.showSeuilSection;
    this.cdr.detectChanges();
  }

}
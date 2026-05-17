import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '../services/auth.service';
import { AlerteWsService } from '../services/alerte-ws.service';
import { Subscription } from 'rxjs';
import { RouterLink, Router } from '@angular/router';

interface Alerte {
  id: number;
  datetime: string;
  message: string;
  installation: string;
  est_validee: boolean;
}

@Component({
  selector: 'app-alerts',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './alerts.component.html',
  styleUrls: ['./alerts.component.css']
})
export class AlertsComponent implements OnInit, OnDestroy {
  alertes: Alerte[] = [];
  nouvellesAlertes: Alerte[] = [];
  traiteesAlertes: Alerte[] = [];
  error: string | null = null;
  sidebarHidden = false;
  displayedAlerts = 2;
  private alerteSubscription!: Subscription;

  constructor(
    private http: HttpClient,
    private auth: AuthService,
    private alerteWsService: AlerteWsService,
    private router: Router
  ) {}

  ngOnInit() {
    this.loadAlertes();
    this.connectWebSocket();
  }

  ngOnDestroy(): void {
    if (this.alerteSubscription) {
      this.alerteSubscription.unsubscribe();
    }
  }

  loadAlertes() {
    const token = this.auth.token;
    if (!token) {
      this.error = 'Aucun token d\'authentification trouvé';
      this.auth.logout();
      return;
    }
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });

    this.http.get<Alerte[]>('http://localhost:8000/alertes/', { headers }).subscribe({
      next: data => {
        this.alertes = data || [];
        this.repartirAlertes();
      },
      error: err => {
        this.error = 'Erreur lors du chargement des alertes';
        if (err.status === 401 || err.status === 403) {
          this.auth.logout();
        }
      }
    });
  }

  repartirAlertes() {
    this.nouvellesAlertes = this.alertes.filter(a => !a.est_validee);
    this.traiteesAlertes = this.alertes.filter(a => a.est_validee);
  }

  marquerCommeTraitee(alerte: Alerte) {
    if (!alerte.id) {
      this.error = 'ID de l\'alerte manquant';
      return;
    }
    const headers = new HttpHeaders({ Authorization: `Bearer ${this.auth.token}` });
    this.http.post(`http://localhost:8000/api/alertes/${alerte.id}/valider/`, {}, { headers }).subscribe({
      next: () => {
        alerte.est_validee = true;
        this.repartirAlertes();
      },
      error: () => this.error = 'Erreur lors de la mise à jour de l\'alerte'
    });
  }

  loadMoreAlerts() {
    this.displayedAlerts += 5;
  }

  toggleSidebar() {
    this.sidebarHidden = !this.sidebarHidden;
  }

  logout() {
    this.auth.logout();
  }

  isActive(route: string): boolean {
    return this.router.url === route;
  }

  private connectWebSocket() {
    this.alerteSubscription = this.alerteWsService.connect().subscribe({
      next: (alerte: Alerte) => {
        console.log('Alerte reçue en temps réel :', alerte);
        if (alerte.id) {
          this.alertes.unshift(alerte);
          this.repartirAlertes();
        }
      },
      error: (err) => {
        console.error('Erreur WebSocket :', err);
        this.error = 'Erreur de connexion WebSocket';
      },
      complete: () => {
        console.log('Connexion WebSocket terminée');
      }
    });
  }
}
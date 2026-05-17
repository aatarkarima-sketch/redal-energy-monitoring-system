import { Component, OnInit, OnDestroy } from '@angular/core';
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
  installation: string; // Toujours le nom après transformation
  type_installation: string; // Type d'installation
  est_validee: boolean;
  responsable_id?: number;
}

interface Installation {
  id: number;
  nom: string;
  type: string;
  responsable: { id: number; nom: string; email: string; role: string };
}

@Component({
  selector: 'app-alerts-agent',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './alerts-agent.component.html',
  styleUrls: ['./alerts-agent.component.css'],
})
export class AlertsAgentComponent implements OnInit, OnDestroy {
  alertes: Alerte[] = [];
  error: string | null = null;
  sidebarHidden = false;
  isAdmin = false;
  private wsSub!: Subscription;
  private agentInstallations: Installation[] = [];

  constructor(
    private http: HttpClient,
    private auth: AuthService,
    private wsSvc: AlerteWsService
  ) {}

  ngOnInit(): void {
    this.isAdmin = this.auth.getUserRole() === 'agent';
    this.loadData(); // Charger les données de manière synchronisée
    this.wsSub = this.wsSvc.connect().subscribe({
      next: (evt: any) => {
        if (evt.type === 'nouvelle_alerte') {
          this.checkAndAddAlerte(evt.alerte);
        } else if (evt.type === 'alerte_updated') {
          const index = this.alertes.findIndex((a) => a.id === evt.alerte.id);
          if (index !== -1) {
            this.checkAndUpdateAlerte(index, evt.alerte);
          }
        }
      },
      error: (err) => {
        console.error('WebSocket error:', err);
      },
    });
  }

  ngOnDestroy(): void {
    if (this.wsSub) {
      this.wsSub.unsubscribe();
    }
  }

  // Charger les installations et les alertes de manière synchronisée
  private loadData(): void {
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

    // Charger les installations de l'agent
    this.http
      .get<{ installations: Installation[] }>('http://localhost:8000/api/tableau-bord/', { headers })
      .subscribe({
        next: (data) => {
          const userId = Number(this.auth.getUserIdFromToken());
          this.agentInstallations = data.installations.filter(
            (inst) => inst.responsable.id === userId
          );
          console.log('Installations de l\'agent:', this.agentInstallations);
          // Charger les alertes après avoir chargé les installations
          this.loadAlertes();
        },
        error: (err) => console.error('Erreur chargement installations:', err),
      });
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

  // Interface temporaire pour les données brutes de l'API
  interface RawAlerte {
    id: number;
    datetime: string;
    message: string;
    installation: string | number; // Peut être un ID ou un nom dans les données brutes
    est_validee: boolean;
    responsable_id?: number;
  }

  this.http.get<RawAlerte[]>('http://localhost:8000/alertes/', { headers }).subscribe({
    next: (data) => {
      const userId = Number(this.auth.getUserIdFromToken());
      console.log('ID de l\'utilisateur connecté:', userId);
      console.log('Toutes les alertes brutes:', data);

      // Filtrer et transformer les alertes
      this.alertes = data
        .filter((alerte) => {
          if (typeof alerte.installation === 'number') {
            return this.agentInstallations.some((inst) => inst.id === alerte.installation);
          }
          return this.agentInstallations.some((inst) => inst.nom === alerte.installation);
        })
        .map((alerte) => {
          let type_installation = 'Type inconnu';
          let installation_nom = 'Installation inconnue';

          // Transformer l'ID ou le nom
          if (typeof alerte.installation === 'number') {
            const installation = this.agentInstallations.find((inst) => inst.id === alerte.installation);
            installation_nom = installation ? installation.nom : 'Installation inconnue';
            type_installation = installation ? installation.type : 'Type inconnu';
          } else {
            const installation = this.agentInstallations.find((inst) => inst.nom === alerte.installation);
            installation_nom = alerte.installation; // C'est déjà un nom
            type_installation = installation ? installation.type : 'Type inconnu';
          }

          return {
            id: alerte.id,
            datetime: alerte.datetime,
            message: alerte.message,
            installation: installation_nom,
            type_installation,
            est_validee: alerte.est_validee,
            responsable_id: alerte.responsable_id,
          };
        });

      console.log('Alertes filtrées et transformées pour l\'agent:', this.alertes);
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
  // Vérifie si une alerte appartient à l'agent
  private isAlerteForAgent(alerte: Alerte, userId: number): boolean {
  if (!this.agentInstallations.length) {
    console.warn('Installations de l\'agent non chargées');
    return false;
  }
  // Vérifier si le nom de l'installation existe dans agentInstallations
  return this.agentInstallations.some((inst) => inst.nom === alerte.installation);
}

  // Vérifie et ajoute une nouvelle alerte
private checkAndAddAlerte(alerte: { id: number; datetime: string; message: string; installation: string | number; est_validee: boolean; responsable_id?: number }): void {
  const userId = Number(this.auth.getUserIdFromToken());

  let type_installation = 'Type inconnu';
  let installation_nom = 'Installation inconnue';

  // Vérifier si l'alerte appartient à l'agent
  const isForAgent = typeof alerte.installation === 'number'
    ? this.agentInstallations.some((inst) => inst.id === alerte.installation)
    : this.agentInstallations.some((inst) => inst.nom === alerte.installation);

  if (isForAgent) {
    // Transformer l'ID ou le nom
    if (typeof alerte.installation === 'number') {
      const installation = this.agentInstallations.find((inst) => inst.id === alerte.installation);
      installation_nom = installation ? installation.nom : 'Installation inconnue';
      type_installation = installation ? installation.type : 'Type inconnu';
    } else {
      const installation = this.agentInstallations.find((inst) => inst.nom === alerte.installation);
      installation_nom = alerte.installation;
      type_installation = installation ? installation.type : 'Type inconnu'; // Correction ici
    }

    const transformedAlerte: Alerte = {
      id: alerte.id,
      datetime: alerte.datetime,
      message: alerte.message,
      installation: installation_nom,
      type_installation,
      est_validee: alerte.est_validee,
      responsable_id: alerte.responsable_id,
    };
    this.alertes.unshift(transformedAlerte);
  }
}
  // Vérifie et met à jour une alerte
  private checkAndUpdateAlerte(index: number, alerte: { id: number; datetime: string; message: string; installation: string | number; est_validee: boolean; responsable_id?: number }): void {
  const userId = Number(this.auth.getUserIdFromToken());

  let type_installation = 'Type inconnu';
  let installation_nom = 'Installation inconnue';

  // Vérifier si l'alerte appartient à l'agent
  const isForAgent = typeof alerte.installation === 'number'
    ? this.agentInstallations.some((inst) => inst.id === alerte.installation)
    : this.agentInstallations.some((inst) => inst.nom === alerte.installation);

  if (isForAgent) {
    // Transformer l'ID ou le nom
    if (typeof alerte.installation === 'number') {
      const installation = this.agentInstallations.find((inst) => inst.id === alerte.installation);
      installation_nom = installation ? installation.nom : 'Installation inconnue';
      type_installation = installation ? installation.type : 'Type inconnu';
    } else {
      const installation = this.agentInstallations.find((inst) => inst.nom === alerte.installation);
      installation_nom = alerte.installation;
      type_installation = installation ? installation.type : 'Type inconnu';
    }

    const transformedAlerte: Alerte = {
      id: alerte.id,
      datetime: alerte.datetime,
      message: alerte.message,
      installation: installation_nom,
      type_installation,
      est_validee: alerte.est_validee,
      responsable_id: alerte.responsable_id,
    };
    this.alertes[index] = transformedAlerte;
  }
}
  toggleSidebar(): void {
    this.sidebarHidden = !this.sidebarHidden;
  }

  logout(): void {
    this.auth.logout();
  }
}
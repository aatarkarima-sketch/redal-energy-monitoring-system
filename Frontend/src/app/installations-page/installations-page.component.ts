import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterModule } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '../services/auth.service';

interface Consommation {
  date: string;
  valeur: number;
}

interface Responsable {
  id: number;
  nom: string;
  email: string;
  role: string;
}

interface Installation {
  id: number;
  type: string;
  localisation: string;
  nom: string;
  seuil_critique: number;
  status: 'vert' | 'orange' | 'rouge';
  responsable: Responsable;
  consommations: Consommation[];
}

interface InstallationFusionnee {
  nom: string;
  localisation: string;
  seuil_critique: number;
  status: 'vert' | 'orange' | 'rouge';
  responsable: Responsable;
  types: { id: number; type: string }[];
}

interface TableauBordResponse {
  installations: Installation[];
}

@Component({
  selector: 'app-installations-page',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterModule],
  templateUrl: './installations-page.component.html',
  styleUrls: ['./installations-page.component.css'],
})
export class InstallationsPageComponent implements OnInit {
  installations: InstallationFusionnee[] = [];
  error: string | null = null;
  sidebarHidden = false;
  showMenu: { [key: string]: boolean } = {};

  constructor(
    private auth: AuthService,
    private http: HttpClient,
    private router: Router
  ) {}

  ngOnInit(): void {
    if (!this.auth.isLoggedIn()) {
      this.auth.logout();
      this.router.navigate(['/login']);
      return;
    }
    this.loadInstallations();
  }

  loadInstallations(): void {
  const token = this.auth.token;
  if (!token) {
    this.error = "Aucun token d'authentification trouvé";
    this.auth.logout();
    this.router.navigate(['/login']);
    return;
  }
  const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });

  this.http.get<TableauBordResponse>('http://localhost:8000/api/tableau-bord/', { headers }).subscribe({
    next: (data) => {
      console.log('Données des installations brutes:', data.installations);
      const userId = Number(this.auth.getUserIdFromToken());
      console.log('ID de l\'utilisateur connecté:', userId); // Ajout du log
      const map: { [nom: string]: InstallationFusionnee } = {};
      data.installations
        .filter((inst) => inst.responsable.id === userId)
        .forEach((inst) => {
          if (!map[inst.nom]) {
            map[inst.nom] = {
              nom: inst.nom,
              localisation: inst.localisation,
              seuil_critique: inst.seuil_critique,
              status: inst.status,
              responsable: inst.responsable,
              types: [{ id: inst.id, type: inst.type }],
            };
          } else {
            map[inst.nom].types.push({ id: inst.id, type: inst.type });
          }
        });
      this.installations = Object.values(map);
      console.log('Installations après fusion:', this.installations);
    },
    error: (err) => {
      this.error = 'Erreur lors du chargement des installations';
      if (err.status === 401 || err.status === 403) {
        this.auth.logout();
        this.router.navigate(['/login']);
      }
    },
  });
}

  toggleMenu(nom: string): void {
    this.showMenu[nom] = !this.showMenu[nom];
    Object.keys(this.showMenu).forEach((key) => {
      if (key !== nom) this.showMenu[key] = false;
    });
  }

  toggleSidebar(): void {
    this.sidebarHidden = !this.sidebarHidden;
  }

  logout(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }

  debugNavigation(id: number, type: string): void {
    console.log(`Navigation vers /consommation-details avec ID: ${id}, Type: ${type}`);
  }
}
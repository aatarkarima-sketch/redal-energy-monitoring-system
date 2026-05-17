import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterModule, ActivatedRoute } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '../services/auth.service';

interface Consommation {
  date: string;
  valeur: number;
}
interface Utilisateur {
  id: number;
  nom: string;
  email: string;
  role: string;
}

interface Installation {
  id: number;
  nom: string;
  type: string;
  localisation: string;
  seuil_critique: number;
  status: 'vert' | 'orange' | 'rouge';
  responsable: Utilisateur;
  consommations: Consommation[];
}

@Component({
  selector: 'app-installation-details',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterModule],
  templateUrl: './installation-details.component.html',
  styleUrls: ['./installation-details.component.css']
})
export class InstallationDetailsComponent implements OnInit {
  installation: Installation | null = null;
  error: string | null = null;
  sidebarHidden = false;

  constructor(
    private auth: AuthService,
    private http: HttpClient,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  ngOnInit() {
    if (!this.auth.isLoggedIn()) {
      this.auth.logout();
      this.router.navigate(['/login']);
      return;
    }
    const installationId = this.route.snapshot.paramMap.get('id');
    if (installationId) {
      this.loadInstallationDetails(Number(installationId));
    } else {
      this.error = 'ID d\'installation invalide';
    }
  }

  loadInstallationDetails(id: number) {
    const token = this.auth.token;
    if (!token) {
      this.error = 'Aucun token d\'authentification trouvé';
      this.auth.logout();
      this.router.navigate(['/login']);
      return;
    }
    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`
    });

    this.http.get<{ installations: Installation[] }>('http://localhost:8000/api/tableau-bord/', { headers }).subscribe({
      next: data => {
        const installation = data.installations.find(inst => inst.id === id && inst.responsable.id === Number(this.auth.getUserIdFromToken()));
        if (installation) {
          this.installation = installation;
          console.log('Installation:', this.installation);
        } else {
          this.error = 'Installation non trouvée ou non autorisée';
        }
      },
      error: err => {
        this.error = 'Erreur lors du chargement des détails de l\'installation';
        console.error('Erreur loadInstallationDetails:', err);
        if (err.status === 401 || err.status === 403) {
          this.auth.logout();
          this.router.navigate(['/login']);
        }
      }
    });
  }

  toggleSidebar() {
    this.sidebarHidden = !this.sidebarHidden;
  }

  logout() {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
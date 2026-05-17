import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { InstallationService, TableauBordData } from '../services/installation.service';
import { AuthService } from '../services/auth.service';
import { HttpClient, HttpHeaders, HttpErrorResponse } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';

// Interface pour les alertes
interface Alerte {
  id?: number;
  message: string;
  datetime: string;
  installation: number;
  est_validee: boolean;
}

@Component({
  selector: 'app-seuil-critique',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  providers: [], // Add HttpClient provider
  templateUrl: './seuil-critique.component.html',
  styleUrls: ['./seuil-critique.component.css']
})
export class SeuilCritiqueComponent implements OnInit {
  tableauBord: TableauBordData[] = [];
  filteredInstallations: TableauBordData[] = [];
  error: string | null = null;
  isAdmin: boolean = false;
  sidebarHidden: boolean = false;
  alertes: Alerte[] = [];
  searchQuery: string = '';

  constructor(
    private instSvc: InstallationService,
    private auth: AuthService,
    private cdr: ChangeDetectorRef,
    private http: HttpClient
  ) {}

  ngOnInit(): void {
    this.isAdmin = this.auth.getUserRole() === 'admin';
    if (!this.isAdmin) {
      this.error = 'Accès non autorisé. Seuls les administrateurs peuvent gérer les seuils.';
      return;
    }
    this.loadAlertes();
    this.fetchTableauBord();
    
  }

  private loadAlertes(): void {
    const token = this.auth.token!;
    this.http
      .get<Alerte[]>('http://localhost:8000/alertes/', {
        headers: new HttpHeaders({ Authorization: `Bearer ${token}` })
      })
      .subscribe({
        next: (data: Alerte[]) => {
          this.alertes = data;
          this.cdr.detectChanges();
        },
        error: (err: HttpErrorResponse) => {
          console.error('Error loading alerts:', err);
          this.error = 'Impossible de charger les alertes.';
        }
      });
  }

  private fetchTableauBord(): void {
    this.instSvc.getTableauBord().subscribe({
      next: (resp) => {
        this.tableauBord = resp.installations ?? [];
        this.filteredInstallations = this.tableauBord;
        this.cdr.detectChanges();
      },
      error: (err: HttpErrorResponse) => {
        this.error = 'Erreur lors du chargement des données.';
      }
    });
  }

  filterInstallations(): void {
    if (!this.searchQuery.trim()) {
      this.filteredInstallations = this.tableauBord;
    } else {
      const query = this.searchQuery.toLowerCase().trim();
      this.filteredInstallations = this.tableauBord.filter((installation) =>
        installation.nom.toLowerCase().includes(query)
      );
    }
    this.cdr.detectChanges();
  }

  updateSeuil(installationId: number | undefined, nouveauSeuil: number | undefined): void {
    if (!installationId || !nouveauSeuil || nouveauSeuil <= 0) {
      alert('ID ou seuil invalide, ou seuil doit être positif');
      return;
    }
    this.instSvc.updateSeuil(installationId, nouveauSeuil).subscribe({
      next: () => {
        this.tableauBord = this.tableauBord.map((item) =>
          item.id === installationId ? { ...item, seuil_critique: nouveauSeuil } : item
        );
        this.filterInstallations();
        alert('Seuil mis à jour avec succès');
        this.cdr.detectChanges();
      },
      error: (err: HttpErrorResponse) => {
        alert('Erreur lors de la mise à jour du seuil');
      }
    });
  }

  toggleSidebar(): void {
    this.sidebarHidden = !this.sidebarHidden;
    this.cdr.detectChanges();
  }

  logout(): void {
    this.auth.logout();
  }

  get nonTraiteesCount(): number {
    return this.alertes.filter((alerte) => !alerte.est_validee).length;
  }
}
import { Component, OnInit, ChangeDetectorRef, ViewChild, OnDestroy } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '../services/auth.service';
import { FormsModule, NgForm } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { AlerteWsService } from '../services/alerte-ws.service';
import { Subscription } from 'rxjs';

interface ExportForm {
  startDate: string;
  endDate: string;
  format: string;
  reportType: string;
}

interface Alerte {
  id: number;
  datetime: string;
  message: string;
  installation: string;
  est_validee: boolean;
}

@Component({
  selector: 'app-export-report',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './export-report.component.html',
  styleUrls: ['./export-report.component.css']
})
export class ExportReportComponent implements OnInit, OnDestroy {
  sidebarHidden = false;
  isExporting = false;
  exportForm: ExportForm = {
    startDate: '',
    endDate: '',
    format: 'pdf',
    reportType: 'alertes'
  };
  exportError: string | null = null;
  formErrors: { [key: string]: string } = {};
  nouvellesAlertes: Alerte[] = [];
  private wsSub!: Subscription;

  @ViewChild('exportFormRef') exportFormRef!: NgForm;

  constructor(
    private http: HttpClient,
    public auth: AuthService,
    private wsSvc: AlerteWsService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    if (!this.auth.isLoggedIn()) {
      this.auth.logout();
      return;
    }
    // Initialisation du formulaire
    const today = new Date();
    const oneMonthAgo = new Date(today.getFullYear(), today.getMonth() - 1, today.getDate());
    this.exportForm = {
      startDate: oneMonthAgo.toISOString().split('T')[0],
      endDate: today.toISOString().split('T')[0],
      format: 'pdf',
      reportType: 'alertes'
    };
    this.loadAlertes();
    // Abonnement WebSocket pour les nouvelles alertes
    this.wsSub = this.wsSvc.connect().subscribe({
      next: evt => {
        if (evt.type === 'nouvelle_alerte') {
          this.nouvellesAlertes.unshift(evt.alerte);
          this.cdr.detectChanges();
        }
      },
      error: err => console.error('WS error:', err)
    });
  }

  ngOnDestroy() {
    if (this.wsSub) {
      this.wsSub.unsubscribe();
    }
  }

  toggleSidebar() {
    this.sidebarHidden = !this.sidebarHidden;
    this.cdr.detectChanges();
  }

  logout() {
    this.auth.logout();
  }

  loadAlertes() {
    const token = this.auth.token;
    if (!token) {
      this.exportError = 'Aucun token d\'authentification trouvé';
      this.auth.logout();
      return;
    }
    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`
    });

    this.http.get<Alerte[]>('http://localhost:8000/alertes/', { headers }).subscribe({
      next: data => {
        this.nouvellesAlertes = (data || []).filter(a => !a.est_validee);
        this.cdr.detectChanges();
      },
      error: err => {
        this.exportError = 'Erreur lors du chargement des alertes';
        console.error('Erreur loadAlertes:', err);
        if (err.status === 401 || err.status === 403) {
          this.auth.logout();
        }
      }
    });
  }

  clearFieldError(field: string): void {
    delete this.formErrors[field];
    this.exportError = null;
    this.cdr.detectChanges();
  }

  exportReport(): void {
    if (this.isExporting || this.exportFormRef.invalid) return;
    this.isExporting = true;
    this.formErrors = {};

    // Valider le format des dates
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(this.exportForm.startDate)) {
      this.formErrors['startDate'] = 'Format de date invalide (YYYY-MM-DD)';
      this.isExporting = false;
      this.cdr.detectChanges();
      return;
    }
    if (!dateRegex.test(this.exportForm.endDate)) {
      this.formErrors['endDate'] = 'Format de date invalide (YYYY-MM-DD)';
      this.isExporting = false;
      this.cdr.detectChanges();
      return;
    }

    // Vérifier l'ordre des dates
    const start = new Date(this.exportForm.startDate);
    const end = new Date(this.exportForm.endDate);
    if (start >= end) {
      this.formErrors['dateOrder'] = 'La date de fin doit être postérieure à la date de début';
      this.isExporting = false;
      this.cdr.detectChanges();
      return;
    }

    // Vérifier le token
    const token = this.auth.token;
    if (!token) {
      this.exportError = 'Aucun token d\'authentification trouvé';
      this.auth.logout();
      this.isExporting = false;
      this.cdr.detectChanges();
      return;
    }

    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`
    });

    const payload = {
      start_date: this.exportForm.startDate,
      end_date: this.exportForm.endDate,
      format: this.exportForm.format,
      report_type: this.exportForm.reportType
    };

    this.http.post('http://localhost:8000/api/reports/export/', payload, {
      headers,
      responseType: 'blob'
    }).subscribe({
      next: (response: Blob) => {
        const url = window.URL.createObjectURL(response);
        const a = document.createElement('a');
        a.href = url;
        a.download = `rapport_${this.exportForm.reportType}.${this.exportForm.format}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        this.isExporting = false;
        this.cdr.detectChanges();
      },
      error: err => {
        console.error('Erreur lors de l\'exportation du rapport:', err);
        if (err.status === 400) {
          this.exportError = 'Erreur : Vérifiez les paramètres (dates invalides, format ou type incorrect)';
        } else if (err.status === 401) {
          this.exportError = 'Erreur d\'authentification';
          this.auth.logout();
        } else if (err.status === 403) {
          this.exportError = 'Permission refusée';
        } else {
          this.exportError = 'Erreur inattendue lors de la génération du rapport';
        }
        this.isExporting = false;
        this.cdr.detectChanges();
      }
    });
  }
}
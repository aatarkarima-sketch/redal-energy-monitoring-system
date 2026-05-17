import { Component, OnInit, AfterViewInit, OnDestroy, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '../services/auth.service';
import { BaseChartDirective } from 'ng2-charts';
import { FormsModule } from '@angular/forms'; // Added for ngModel
import {
  Chart,
  TimeScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  ChartConfiguration,
  ChartData,
  ChartDataset,
  ScriptableContext,
  ChartArea,
  TimeScaleOptions
} from 'chart.js';
import 'chartjs-adapter-date-fns';
import { WsService } from '../services/ws.service';
import { Subscription } from 'rxjs';

interface Consommation {
  date: string;
  valeur: number;
}

interface Installation {
  nom: string;
  type: string;
  seuil_critique: number;
  status: string;
  consommations: Consommation[];
  localisation: string;
}

interface TableauBordResponse {
  installations: Installation[];
}

interface Alerte {
  id: number;
  datetime: string;
  message: string;
  installation: string;
  est_validee: boolean;
}

interface ChartPoint {
  x: number;
  y: number;
}

@Component({
  selector: 'app-resptechn-page',
  standalone: true,
  imports: [CommonModule, RouterModule, BaseChartDirective, FormsModule], // Added FormsModule
  templateUrl: './resptechn-page.component.html',
  styleUrls: ['./resptechn-page.component.css']
})
export class ResptechnPageComponent implements OnInit, AfterViewInit, OnDestroy {
  sidebarHidden = false;
  error: string | null = null;
  selectedPeriod: 'month' | 'day' | 'week' = 'month';
  tableauBord: Installation[] = [];
  filteredTableauBord: Installation[] = [];
  alertes: Alerte[] = [];
  nouvellesAlertes: Alerte[] = [];
  searchTerm: string = ''; // Added for search functionality

  combinedChartDataPompage: ChartData<'line', ChartPoint[], string> = { datasets: [] };
  combinedChartDataElectricite: ChartData<'line', ChartPoint[], string> = { datasets: [] };

  chartOptions: ChartConfiguration<'line'>['options'] = {
    scales: {
      x: {
        type: 'time' as const,
        time: {
          unit: 'month',
          displayFormats: {
            month: 'MMM yyyy',
            day: 'dd/MM',
            week: 'dd/MM'
          }
        },
        title: { display: true, text: 'Date' }
      },
      y: {
        beginAtZero: true,
        title: { display: true, text: 'Consommation (kWh)' },
        ticks: { stepSize: 200 }
      }
    },
    plugins: {
      legend: { display: true, position: 'top', labels: { boxWidth: 12, font: { size: 14, weight: 'bold' } } },
      tooltip: {
        mode: 'nearest',
        intersect: false,
        callbacks: {
          label: (context) => `${context.dataset.label}: ${context.parsed.y} kWh` // Correction de la syntaxe
        }
      }
    },
    elements: {
      line: { tension: 0.3, borderWidth: 2, borderJoinStyle: 'round' },
      point: { radius: 4, hoverRadius: 6, backgroundColor: 'white', borderWidth: 2 }
    },
    maintainAspectRatio: false,
    animation: { duration: 1000, easing: 'easeInOutQuad' }
  };

  @ViewChild('pompageChart') pompageChart?: BaseChartDirective;
  @ViewChild('electriciteChart') electriciteChart?: BaseChartDirective;

  private wsAlertsSub!: Subscription;
  private wsConsomSub!: Subscription;

  constructor(
    public auth: AuthService,
    private http: HttpClient,
    private wsSvc: WsService
  ) {
    Chart.register(TimeScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend);
  }

  ngOnInit(): void {
    if (!this.auth.isLoggedIn()) {
      this.auth.logout();
      return;
    }

    this.loadDashboardData();
    this.loadAlertes();

    const token = this.auth.token!;
    this.wsAlertsSub = this.wsSvc.connect('alertes', token).subscribe({
      next: evt => {
        this.handleAlertEvent(evt);
        console.log('New alert event received:', evt); // Débogage
      },
      error: err => {
        console.error('WS erreur alertes:', err);
        this.error = 'Erreur de connexion WebSocket (alertes)';
      }
    });

    this.wsConsomSub = this.wsSvc.connect('consommations', token).subscribe({
      next: evt => this.handleConsommationEvent(evt),
      error: err => {
        console.error('WS erreur consommations:', err);
        this.error = 'Erreur de connexion WebSocket (consommations)';
      }
    });
  }

  ngAfterViewInit(): void {
    setTimeout(() => {
      const sideMenu = document.querySelector('.side-menu');
      if (!sideMenu) return;
      sideMenu.querySelectorAll(
        'li.divider[data-text="gestion"],' +
        'li a[href*="#"]:has(i.bx-table),' +
        'li a[routerLink="/utilisateurs"]'
      ).forEach(elem => elem.remove());
    }, 0);
  }

  ngOnDestroy(): void {
    this.wsAlertsSub.unsubscribe();
    this.wsConsomSub.unsubscribe();
  }

  private loadDashboardData(): void {
    const token = this.auth.token!;
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` }); // Correction de la syntaxe

    this.http.get<TableauBordResponse>('http://localhost:8000/api/tableau-bord/', { headers })
      .subscribe({
        next: res => {
          this.tableauBord = res.installations;
          this.updateFilteredTableauBord();
          this.updateCombinedChartData();
        },
        error: err => {
          console.error('Erreur loadDashboardData:', err);
          this.error = 'Impossible de charger le tableau de bord';
          if ([401, 403].includes(err.status)) this.auth.logout();
        }
      });
  }

  private updateFilteredTableauBord(): void {
    let filtered = this.tableauBord.filter(installation =>
      installation.consommations.some(c => c.valeur > installation.seuil_critique)
    );

    if (this.searchTerm.trim()) {
      const searchLower = this.searchTerm.trim().toLowerCase();
      filtered = filtered.filter(installation =>
        installation.nom.toLowerCase().includes(searchLower)
      );
    }

    this.filteredTableauBord = filtered;
  }

  private loadAlertes(): void {
    const token = this.auth.token!;
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` }); // Correction de la syntaxe

    this.http.get<Alerte[]>('http://localhost:8000/alertes/', { headers })
      .subscribe({
        next: data => {
          this.alertes = data;
          this.updateNouvellesAlertes();
          this.updateCombinedChartData();
        },
        error: err => {
          console.error('Erreur loadAlertes:', err);
          this.error = 'Impossible de charger les alertes';
          if ([401, 403].includes(err.status)) this.auth.logout();
        }
      });
  }

  private handleAlertEvent(evt: any) {
    if (evt.type === 'nouvelle_alerte') {
      const a: Alerte = evt.alerte;
      this.alertes.unshift(a);
      this.updateNouvellesAlertes();
    } else if (evt.type === 'alerte_updated') {
      const idx = this.alertes.findIndex(x => x.id === evt.alerte.id);
      if (idx > -1) {
        this.alertes[idx] = evt.alerte;
        this.updateNouvellesAlertes();
      }
    }
  }

  private updateNouvellesAlertes(): void {
    this.nouvellesAlertes = this.alertes.filter(a => !a.est_validee);
  }

  private handleConsommationEvent(evt: any) {
    const inst = this.tableauBord.find(i => i.nom === evt.installation || (i as any).id === evt.installation);
    if (!inst) return;

    inst.consommations.push({ date: evt.date, valeur: evt.valeur });
    this.updateFilteredTableauBord();
    this.updateCombinedChartData();
  }

  private updateCombinedChartData(): void {
    const colors = ['#36A2EB', '#4BC0C0', '#FFCE56', '#FF6384', '#9966FF', '#FF9F40', '#C9CBCF', '#FF6347', '#6A5ACD', '#20B2AA'];
    const getGradient = (context: ScriptableContext<'line'>): CanvasGradient => {
      const chart = context.chart;
      const { ctx, chartArea } = chart;
      if (!chartArea) return 'rgba(54, 162, 235, 0.2)' as any;
      const gradient = ctx.createLinearGradient(0, chartArea.bottom, 0, chartArea.top);
      gradient.addColorStop(0, 'rgba(45, 11, 122, 0.2)');
      gradient.addColorStop(1, 'rgba(202, 54, 235, 0.8)');
      return gradient;
    };

    if (this.chartOptions && this.chartOptions.scales && this.chartOptions.scales['x']) {
      (this.chartOptions.scales['x'] as any).time.unit = this.selectedPeriod;
    }

    const aggregateData = (consommations: Consommation[], period: 'month' | 'day' | 'week'): ChartPoint[] => {
      const aggregated: { [key: string]: number } = {};
      consommations.forEach(c => {
        const dt = new Date(c.date);
        if (isNaN(dt.getTime())) return;
        const key = this.getTimeKey(dt, period);
        aggregated[key] = (aggregated[key] || 0) + c.valeur;
      });
      return Object.entries(aggregated).map(([key, y]) => ({
        x: new Date(key).getTime(),
        y: y
      })).sort((a, b) => a['x'] - b['x']);
    };

    const pointsPompage: { [key: string]: ChartPoint[] } = {};
    const pointsElectricite: { [key: string]: ChartPoint[] } = {};

    this.tableauBord.forEach((inst, index) => {
      const normalizedType = inst.type.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const aggregatedData = aggregateData(inst.consommations, this.selectedPeriod);
      if (normalizedType === 'pompage') {
        pointsPompage[inst.nom] = aggregatedData;
      } else if (normalizedType.startsWith('electricit')) {
        pointsElectricite[inst.nom] = aggregatedData;
      }
    });

    this.combinedChartDataPompage = {
      datasets: Object.entries(pointsPompage).map(([name], idx) => ({
        label: name,
        data: pointsPompage[name],
        type: 'line' as const,
        fill: true,
        borderColor: colors[idx % colors.length],
        backgroundColor: (context) => getGradient(context),
        pointBackgroundColor: colors[idx % colors.length],
        pointBorderColor: '#fff',
        pointRadius: 4,
        pointHoverRadius: 6,
        borderWidth: 2,
        tension: 0.3
      }))
    };

    this.combinedChartDataElectricite = {
      datasets: Object.entries(pointsElectricite).map(([name], idx) => ({
        label: name,
        data: pointsElectricite[name],
        type: 'line' as const,
        fill: true,
        borderColor: colors[idx % colors.length],
        backgroundColor: (context) => getGradient(context),
        pointBackgroundColor: colors[idx % colors.length],
        pointBorderColor: '#fff',
        pointRadius: 4,
        pointHoverRadius: 6,
        borderWidth: 2,
        tension: 0.3
      }))
    };

    setTimeout(() => {
      if (this.pompageChart && this.pompageChart.chart) {
        this.pompageChart.update();
      }
      if (this.electriciteChart && this.electriciteChart.chart) {
        this.electriciteChart.update();
      }
    }, 0);
  }

  private getTimeKey(date: Date, period: 'month' | 'day' | 'week'): string {
    switch (period) {
      case 'month':
        return date.toISOString().slice(0, 7); // Agrégation par mois (format: YYYY-MM)
      case 'day':
        return date.toISOString().slice(0, 10); // Agrégation par jour (format: YYYY-MM-DD)
      case 'week':
        const startOfWeek = new Date(date.setDate(date.getDate() - date.getDay()));
        return startOfWeek.toISOString().slice(0, 10); // Agrégation par semaine
      default:
        return date.toISOString();
    }
  }

  onPeriodChange(event: Event): void {
    const selectElement = event.target as HTMLSelectElement;
    this.selectedPeriod = selectElement.value as 'month' | 'day' | 'week';
    this.updateCombinedChartData();
  }

  toggleSidebar(): void {
    this.sidebarHidden = !this.sidebarHidden;
  }

  logout(): void {
    this.auth.logout();
  }

  marquerAlerteCommeTraitee(alerte: Alerte): void {
    const headers = new HttpHeaders({ Authorization: `Bearer ${this.auth.token}` });
    this.http.post(`http://localhost:8000/api/alertes/${alerte.id}/valider/`, {}, { headers })
      .subscribe({
        next: () => {
          alerte.est_validee = true;
          this.updateNouvellesAlertes();
        },
        error: err => {
          console.error('Erreur validation alerte:', err);
          if (err.status === 403) this.error = 'Permission refusée';
          else if (err.status === 401) {
            this.error = 'Authentification requise';
            this.auth.logout();
          } else {
            this.error = 'Erreur inattendue';
          }
        }
      });
  }

  // Added for search functionality
  onSearch(): void {
    this.updateFilteredTableauBord();
  }
}
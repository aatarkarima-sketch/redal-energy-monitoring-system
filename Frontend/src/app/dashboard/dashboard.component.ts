import { Component, OnInit, AfterViewInit, ChangeDetectorRef } from '@angular/core';
import { InstallationService, TableauBordData } from '../services/installation.service';
import { AuthService } from '../services/auth.service';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Chart, PieController, ArcElement, LineController, LineElement, PointElement, CategoryScale, LinearScale, Title, Tooltip, Legend, Filler } from 'chart.js';
import 'chartjs-adapter-date-fns';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { WsService } from '../services/ws.service';

// Register Chart.js components
Chart.register(PieController, ArcElement, LineController, LineElement, PointElement, CategoryScale, LinearScale, Title, Tooltip, Legend, Filler);

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.css']
})
export class EnergyDashboardComponent implements OnInit, AfterViewInit {
  tableauBord: TableauBordData[] = [];
  alertes: any[] = [];
  error: string | null = null;
  isAdmin: boolean = false;
  sidebarHidden: boolean = false;
  displayedAlertLimit: number = 50;

  private pieChartPompage: Chart | undefined;
  private lineChartPompage: Chart | undefined;
  private pieChartElectricite: Chart | undefined;
  private lineChartElectricite: Chart | undefined;

  constructor(
    private instSvc: InstallationService,
    private auth: AuthService,
    private http: HttpClient,
    private wsSvc: WsService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.isAdmin = this.auth.getUserRole() === 'admin';
    const token = this.auth.token;
    if (!token) {
      this.error = 'Erreur: utilisateur non authentifié. Veuillez vous reconnecter.';
      console.error('Token is undefined');
      this.auth.logout();
      return;
    }

    this.loadAlertes();
    this.fetchTableauBord();
    this.setupWebSockets(token);
  }

  ngAfterViewInit(): void {
    this.initializeCharts();
    const allDropdown = document.querySelectorAll('#sidebar .side-dropdown');
    allDropdown.forEach(item => {
      const a = item.parentElement?.querySelector('a:first-child');
      if (a) a.addEventListener('click', (e) => {
        e.preventDefault();
        a.classList.toggle('active');
        item.classList.toggle('show');
      });
    });

    const profile = document.querySelector('nav .profile');
    const imgProfile = profile?.querySelector('img');
    const dropdownProfile = profile?.querySelector('.profile-link');
    if (imgProfile && dropdownProfile) {
      imgProfile.addEventListener('click', () => dropdownProfile.classList.toggle('show'));
      window.addEventListener('click', (e) => {
        if (e.target !== imgProfile && !dropdownProfile.contains(e.target as Node)) {
          dropdownProfile.classList.remove('show');
        }
      });
    }
  }

  ngOnDestroy(): void {
    // WebSocket cleanup handled by WsService
  }

  private setupWebSockets(token: string): void {
    // WebSocket for alerts
    this.wsSvc.connect('alertes', token).subscribe({
      next: (evt: any) => {
        if (evt.type === 'initial_alertes') {
          this.alertes = evt.alertes.map((alerte: any) => ({
            ...alerte,
            installation: this.tableauBord.find(inst => inst.id === alerte.installation)?.nom ?? `Installation ${alerte.installation}`
          }));
          this.cdr.detectChanges();
        } else if (evt.type === 'nouvelle_alerte') {
          this.alertes.unshift({
            ...evt.alerte,
            installation: this.tableauBord.find(inst => inst.id === evt.alerte.installation)?.nom ?? `Installation ${evt.alerte.installation}`
          });
          this.cdr.detectChanges();
        }
      },
      error: err => {
        console.error('WebSocket error (alertes):', err);
        this.error = 'Erreur de connexion WebSocket (alertes)';
      }
    });

    // WebSocket for consumptions
    this.wsSvc.connect('consommations', token).subscribe({
      next: (evt: any) => {
        let data: any;
        try {
          data = typeof evt === 'string' ? JSON.parse(evt) : evt;
        } catch (e) {
          console.error('WebSocket parsing error:', e);
          return;
        }
        const installation = this.tableauBord.find(inst => inst.id === data.installation);
        if (installation && data.date && data.valeur != null) {
          installation.consommations = installation.consommations || [];
          const existingConso = installation.consommations.find(c => c.date === data.date);
          if (existingConso) {
            existingConso.valeur = data.valeur;
          } else {
            installation.consommations.push({ date: data.date, valeur: data.valeur });
          }
          this.updateCharts();
          this.cdr.detectChanges();
        } else {
          console.warn('Installation not found or invalid data:', data);
        }
      },
      error: err => {
        console.error('WebSocket error (consommations):', err);
        this.error = 'Erreur de connexion WebSocket (consommations)';
      }
    });

    // WebSocket for installations
    this.wsSvc.connect('installations', token).subscribe({
      next: () => {
        this.fetchTableauBord();
      },
      error: err => {
        console.error('WebSocket error (installations):', err);
        this.error = 'Erreur de connexion WebSocket (installations)';
      }
    });
  }

  private loadAlertes(): void {
    const token = this.auth.token!;
    this.http.get<any[]>('http://localhost:8000/alertes/', {
      headers: new HttpHeaders({ Authorization: `Bearer ${token}` })
    }).subscribe({
      next: data => {
        this.alertes = data.map(alerte => ({
          ...alerte,
          installation: this.tableauBord.find(inst => inst.id === alerte.installation)?.nom ?? `Installation ${alerte.installation}`
        }));
        console.log('Alerts loaded via HTTP:', this.alertes);
        this.cdr.detectChanges();
      },
      error: err => {
        console.error('Error loading alerts:', err);
        this.error = 'Impossible de charger les alertes. Veuillez vous reconnecter.';
        if ([401, 403].includes(err.status)) {
          this.auth.logout();
        }
      }
    });
  }

  private fetchTableauBord(): void {
    this.instSvc.getTableauBord().subscribe({
      next: resp => {
        this.tableauBord = resp.installations ?? [];
        this.tableauBord.forEach(installation => {
          installation.consommations = installation.consommations || [];
        });
        console.log('TableauBord data:', this.tableauBord);
        this.updateCharts();
        this.cdr.detectChanges();
      },
      error: err => {
        console.error('REST error:', err);
        this.error = 'Erreur lors du chargement des données du tableau de bord. Veuillez vous reconnecter.';
        if ([401, 403].includes(err.status)) {
          this.auth.logout();
        }
      }
    });
  }

  private initializeCharts(): void {
    const colors = [
      '#4A90E2', '#50E3C2', '#F5A623', '#9B59B6', '#FF6384',
      '#36A2EB', '#FFCE56', '#E91E63', '#00C4B4', '#9C27B0'
    ];

    const ctxPiePompage = document.getElementById('pieChartPompage') as HTMLCanvasElement;
    this.pieChartPompage = new Chart(ctxPiePompage, {
      type: 'pie',
      data: {
        labels: [],
        datasets: [{
          data: [],
          backgroundColor: colors
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'top' },
          tooltip: { mode: 'index', intersect: false }
        }
      }
    });

    const ctxLinePompage = document.getElementById('lineChartPompage') as HTMLCanvasElement;
    this.lineChartPompage = new Chart(ctxLinePompage, {
      type: 'line',
      data: {
        labels: [],
        datasets: []
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: {
            beginAtZero: true,
            title: { display: true, text: 'Consommation (kWh)' }
          },
          x: {
            type: 'category',
            title: { display: true, text: 'Date' }
          }
        },
        plugins: {
          legend: { position: 'top' },
          tooltip: {
            mode: 'index',
            intersect: false,
            callbacks: {
              title: (tooltipItems) => tooltipItems[0].label
            }
          }
        }
      }
    });

    const ctxPieElectricite = document.getElementById('pieChartElectricite') as HTMLCanvasElement;
    this.pieChartElectricite = new Chart(ctxPieElectricite, {
      type: 'pie',
      data: {
        labels: [],
        datasets: [{
          data: [],
          backgroundColor: colors
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'top' },
          tooltip: { mode: 'index', intersect: false }
        }
      }
    });

    const ctxLineElectricite = document.getElementById('lineChartElectricite') as HTMLCanvasElement;
    this.lineChartElectricite = new Chart(ctxLineElectricite, {
      type: 'line',
      data: {
        labels: [],
        datasets: []
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: {
            beginAtZero: true,
            title: { display: true, text: 'Consommation (kWh)' }
          },
          x: {
            type: 'category',
            title: { display: true, text: 'Date' }
          }
        },
        plugins: {
          legend: { position: 'top' },
          tooltip: {
            mode: 'index',
            intersect: false,
            callbacks: {
              title: (tooltipItems) => tooltipItems[0].label
            }
          }
        }
      }
    });
  }

  private normalizeString(str: string | undefined): string {
    if (!str) return '';
    return str
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  private updateCharts(): void {
    if (this.pieChartPompage && this.lineChartPompage && this.pieChartElectricite && this.lineChartElectricite) {
      const pompageData = this.tableauBord.filter(inst => this.normalizeString(inst.type) === 'pompage');
      const electriciteData = this.tableauBord.filter(inst => this.normalizeString(inst.type) === 'electricite');

      console.log('Pompage Data:', pompageData);
      console.log('Electricite Data:', electriciteData);

      if (electriciteData.length === 0) {
        console.warn('Aucune donnée pour electricite. Vérifiez les valeurs de "type" dans tableauBord:', this.tableauBord);
      }

      const colors = [
        '#4A90E2', '#50E3C2', '#F5A623', '#9B59B6', '#FF6384',
        '#36A2EB', '#FFCE56', '#E91E63', '#00C4B4', '#9C27B0'
      ];

      const formatDate = (dateStr: string): string => {
        const date = new Date(dateStr);
        if (isNaN(date.getTime())) return dateStr;
        return date.toISOString().split('T')[0];
      };

      const pompageConsumptions = pompageData.flatMap(inst => inst.consommations || []);
      const pompageDates = pompageConsumptions.map(c => formatDate(c.date));
      const uniquePompageDates = [...new Set(pompageDates)].sort().slice(0, 7);
      if (uniquePompageDates.length > 0) {
        this.pieChartPompage.data.labels = uniquePompageDates;
        this.pieChartPompage.data.datasets[0].data = uniquePompageDates.map(date =>
          pompageConsumptions
            .filter(c => formatDate(c.date) === date)
            .reduce((sum, c) => sum + (c.valeur || 0), 0)
        );
        this.pieChartPompage.data.datasets[0].backgroundColor = colors.slice(0, uniquePompageDates.length);
        this.pieChartPompage.update();
      } else {
        this.pieChartPompage.data.labels = ['Aucune donnée'];
        this.pieChartPompage.data.datasets[0].data = [1];
        this.pieChartPompage.data.datasets[0].backgroundColor = ['#D1D5DB'];
        this.pieChartPompage.update();
      }

      const allPompageDates = [...new Set(pompageData.flatMap(inst => inst.consommations || []).map(c => formatDate(c.date)))].sort().slice(0, 10);
      const pompageDatasets = pompageData.map((inst, index) => ({
        label: inst.nom || `Installation ${inst.id}`,
        data: allPompageDates.map(date => {
          const conso = inst.consommations?.find(c => formatDate(c.date) === date);
          return conso ? conso.valeur : 0;
        }),
        borderColor: colors[index % colors.length],
        backgroundColor: colors[index % colors.length] + '33',
        fill: true,
        tension: 0.4
      }));
      if (allPompageDates.length > 0) {
        this.lineChartPompage.data.labels = allPompageDates;
        this.lineChartPompage.data.datasets = pompageDatasets;
        this.lineChartPompage.update();
      }

      const electriciteConsumptions = electriciteData.flatMap(inst => inst.consommations || []);
      const electriciteDates = electriciteConsumptions.map(c => formatDate(c.date));
      const uniqueElectriciteDates = [...new Set(electriciteDates)].sort().slice(0, 5);
      if (uniqueElectriciteDates.length > 0) {
        this.pieChartElectricite.data.labels = uniqueElectriciteDates;
        this.pieChartElectricite.data.datasets[0].data = uniqueElectriciteDates.map(date =>
          electriciteConsumptions
            .filter(c => formatDate(c.date) === date)
            .reduce((sum, c) => sum + (c.valeur || 0), 0)
        );
        this.pieChartElectricite.data.datasets[0].backgroundColor = colors.slice(0, uniqueElectriciteDates.length);
        this.pieChartElectricite.update();
      } else {
        this.pieChartElectricite.data.labels = ['Aucune donnée'];
        this.pieChartElectricite.data.datasets[0].data = [1];
        this.pieChartElectricite.data.datasets[0].backgroundColor = ['#D1D5DB'];
        this.pieChartElectricite.update();
      }

      const allElectriciteDates = [...new Set(electriciteData.flatMap(inst => inst.consommations || []).map(c => formatDate(c.date)))].sort().slice(0, 10);
      const electriciteDatasets = electriciteData.map((inst, index) => ({
        label: inst.nom || `Installation ${inst.id}`,
        data: allElectriciteDates.map(date => {
          const conso = inst.consommations?.find(c => formatDate(c.date) === date);
          return conso ? conso.valeur : 0;
        }),
        borderColor: colors[index % colors.length],
        backgroundColor: colors[index % colors.length] + '33',
        fill: true,
        tension: 0.4
      }));
      if (allElectriciteDates.length > 0) {
        this.lineChartElectricite.data.labels = allElectriciteDates;
        this.lineChartElectricite.data.datasets = electriciteDatasets;
        this.lineChartElectricite.update();
      }
    }
  }

  toggleSidebar(): void {
    this.sidebarHidden = !this.sidebarHidden;
    this.cdr.detectChanges();
  }

  logout(): void {
    this.auth.logout();
  }

  loadMoreAlerts(): void {
    this.displayedAlertLimit += 50;
    this.cdr.detectChanges();
  }

  get nonTraiteesCount(): number {
    return this.alertes.filter(alerte => !alerte.est_validee).length;
  }
}
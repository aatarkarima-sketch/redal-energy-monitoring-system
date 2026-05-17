import { Component, OnInit, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterModule, ActivatedRoute } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '../services/auth.service';
import { BaseChartDirective } from 'ng2-charts';
import { Chart, LinearScale, CategoryScale, BarController, BarElement, Title, Tooltip, Legend, ChartConfiguration, ChartData } from 'chart.js';
import { FormsModule } from '@angular/forms';
import { saveAs } from 'file-saver';
import html2canvas from 'html2canvas';
import { startOfWeek, startOfMonth, format, parseISO, isValid } from 'date-fns';

interface Consommation {
  date: string;
  valeur: number;
}

interface Installation {
  id: number;
  nom: string;
  type: string;
  localisation: string;
  seuil_critique: number;
  responsable: number | null;
  status: 'vert' | 'orange' | 'rouge';
  consommations: Consommation[];
}

@Component({
  selector: 'app-consommation',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterModule, BaseChartDirective, FormsModule],
  templateUrl: './consommation.component.html',
  styleUrls: ['./consommation.component.css']
})
export class ConsommationComponent implements OnInit {
  installation: Installation | null = null;
  error: string | null = null;
  sidebarHidden = false;
  type: string | null = null;
  timeFrame: 'daily' | 'weekly' | 'monthly' = 'daily';
  downloadFormat: 'png' | 'svg' | 'csv' = 'png';
  chartData: ChartData<'bar'> = { labels: [], datasets: [] };
  chartOptions: ChartConfiguration['options'] = {
    scales: {
      y: { beginAtZero: true, title: { display: true, text: 'Consommation (kWh)' } },
      x: { title: { display: true, text: 'Période' } }
    },
    plugins: { legend: { display: true }, tooltip: { mode: 'index', intersect: false } }
  };
  currentPage = 1;
  itemsPerPage = 5;

  @ViewChild('chartCanvas') chartCanvas!: ElementRef<HTMLCanvasElement>;
  @ViewChild(BaseChartDirective) chart!: BaseChartDirective;

  constructor(
    private auth: AuthService,
    private http: HttpClient,
    private router: Router,
    private route: ActivatedRoute
  ) {
    Chart.register(LinearScale, CategoryScale, BarController, BarElement, Title, Tooltip, Legend);
  }

  ngOnInit() {
    if (!this.auth.isLoggedIn()) {
      this.auth.logout();
      this.router.navigate(['/login']);
      return;
    }
    const installationId = this.route.snapshot.paramMap.get('id');
    this.type = this.route.snapshot.paramMap.get('type');
    if (installationId && this.type) {
      this.loadConsommationDetails(Number(installationId), this.type);
    } else {
      this.error = 'Paramètres invalides';
    }
  }

  loadConsommationDetails(id: number, type: string) {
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
      next: (data) => {
        const installation = data.installations.find(inst => inst.id === id && this.isValidType(inst, type));
        if (installation) {
          this.installation = installation;
          this.updateChartData();
        } else {
          this.error = 'Installation non trouvée ou type invalide';
        }
      },
      error: (err) => {
        this.error = 'Erreur lors du chargement des consommations';
        if (err.status === 401 || err.status === 403) {
          this.auth.logout();
          this.router.navigate(['/login']);
        }
      }
    });
  }

  isValidType(installation: Installation, type: string): boolean {
    const normalizedType = installation.type.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    return (type === 'pompage' && normalizedType === 'pompage') ||
           (type === 'electricite' && normalizedType === 'electricite');
  }

  updateChartData() {
    if (!this.installation || !this.type) return;

    const allDates = new Set<string>();
    const aggregatedData: { [key: string]: number } = {};

    this.installation.consommations.forEach(c => {
      const dateObj = parseISO(c.date);
      if (!isValid(dateObj)) return;
      let formattedDate: string;
      if (this.timeFrame === 'weekly') {
        formattedDate = format(startOfWeek(dateObj, { weekStartsOn: 1 }), 'dd/MM/yyyy');
      } else if (this.timeFrame === 'monthly') {
        formattedDate = format(startOfMonth(dateObj), 'MMM yyyy');
      } else {
        formattedDate = format(dateObj, 'dd/MM/yyyy');
      }
      allDates.add(formattedDate);
      aggregatedData[formattedDate] = (aggregatedData[formattedDate] || 0) + c.valeur;
    });

    const sortedDates = Array.from(allDates).sort((a, b) => {
      const dateA = new Date(a.includes('/') ? a.split('/').reverse().join('-') : a);
      const dateB = new Date(b.includes('/') ? b.split('/').reverse().join('-') : b);
      return dateA.getTime() - dateB.getTime();
    }).slice(-10);

    this.chartData.labels = sortedDates;
    this.chartData.datasets = [{
      label: `${this.type === 'pompage' ? 'Pompage' : 'Électricité'} - ${this.installation.nom}`,
      data: sortedDates.map(date => aggregatedData[date] || 0),
      backgroundColor: 'rgba(20, 92, 81, 0.6)',
      borderColor: 'rgb(7, 7, 7)',
      borderWidth: 1
    }];

    if (this.chart) {
      this.chart.update();
    }
  }

  onTimeFrameChange() {
    this.currentPage = 1;
    this.updateChartData();
  }

  downloadChart() {
    if (!this.installation) return;

    const filename = `consommation-${this.installation.nom}-${this.timeFrame}-${new Date().toISOString().split('T')[0]}`;

    if (this.downloadFormat === 'png' && this.chart && this.chart.chart) {
      const link = document.createElement('a');
      link.href = this.chart.chart.toBase64Image();
      link.download = `${filename}.png`;
      link.click();
    } else if (this.downloadFormat === 'svg' && this.chart && this.chart.chart) {
      html2canvas(this.chart.chart.canvas).then(canvas => {
        const imgData = canvas.toDataURL('image/png');
        const svg = `
          <svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}">
            <image width="${canvas.width}" height="${canvas.height}" href="${imgData}"/>
          </svg>`;
        const link = document.createElement('a');
        link.href = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
        link.download = `${filename}.svg`;
        link.click();
      });
    } else if (this.downloadFormat === 'csv') {
      const consumptions = this.getFullConsommations();
      const csvContent = [
        'Date,Valeur (kWh)',
        ...consumptions.map((c: Consommation) => `"${c.date}",${c.valeur}`)
      ].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `${filename}.csv`;
      link.click();
    }
  }

  formatDate(dateString: string): string {
    const dateObj = parseISO(dateString);
    return isValid(dateObj) ? format(dateObj, 'dd/MM/yyyy') : 'Date invalide';
  }

  toggleSidebar() {
    this.sidebarHidden = !this.sidebarHidden;
  }

  logout() {
    this.auth.logout();
    this.router.navigate(['/login']);
  }

  get pagedConsommations(): Consommation[] {
    if (!this.installation) return [];
    let consumptions: Consommation[];

    if (this.timeFrame === 'weekly') {
      const weeklyData: { [key: string]: number } = {};
      this.installation.consommations.forEach(c => {
        const dateObj = parseISO(c.date);
        if (!isValid(dateObj)) return;
        const weekKey = format(startOfWeek(dateObj, { weekStartsOn: 1 }), 'dd/MM/yyyy');
        weeklyData[weekKey] = (weeklyData[weekKey] || 0) + c.valeur;
      });
      consumptions = Object.entries(weeklyData).map(([date, valeur]) => ({ date, valeur }));
    } else if (this.timeFrame === 'monthly') {
      const monthlyData: { [key: string]: number } = {};
      this.installation.consommations.forEach(c => {
        const dateObj = parseISO(c.date);
        if (!isValid(dateObj)) return;
        const monthKey = format(startOfMonth(dateObj), 'MMM yyyy');
        monthlyData[monthKey] = (monthlyData[monthKey] || 0) + c.valeur;
      });
      consumptions = Object.entries(monthlyData).map(([date, valeur]) => ({ date, valeur }));
    } else {
      consumptions = this.installation.consommations;
    }

    const start = (this.currentPage - 1) * this.itemsPerPage;
    return consumptions.slice(start, start + this.itemsPerPage);
  }

  getFullConsommations(): Consommation[] {
    return this.pagedConsommations;
  }
  get totalPages(): number {
  if (!this.installation) return 0;
  return Math.ceil(this.installation.consommations.length / this.itemsPerPage);
}

nextPage() {
  if (this.currentPage < this.totalPages) this.currentPage++;
}

prevPage() {
  if (this.currentPage > 1) this.currentPage--;
}
}


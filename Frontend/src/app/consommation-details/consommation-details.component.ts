import { Component, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterModule, ActivatedRoute } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '../services/auth.service';
import { BaseChartDirective } from 'ng2-charts';
import { Chart, LinearScale, CategoryScale, BarController, BarElement, Title, Tooltip, Legend, ChartConfiguration, ChartData } from 'chart.js';
import { FormsModule } from '@angular/forms';
import html2canvas from 'html2canvas';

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
  selector: 'app-consommation-details',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterModule, BaseChartDirective, FormsModule],
  templateUrl: './consommation-details.component.html',
  styleUrls: ['./consommation-details.component.css']
})
export class ConsommationDetailsComponent implements OnInit {
  currentPage = 1;
  pageSize = 10;
  installation: Installation | null = null;
  error: string | null = null;
  sidebarHidden = false;
  type: string | null = null;
  timeFrame: 'hourly' | 'daily' | 'weekly' = 'daily';
  downloadFormat: 'png' | 'svg' | 'csv' = 'png';
  chartData: ChartData<'bar'> = { labels: [], datasets: [] };
  chartOptions: ChartConfiguration['options'] = {
    scales: {
      y: { beginAtZero: true, title: { display: true, text: 'Consommation (kWh)' } },
      x: { title: { display: true, text: 'Période' } }
    },
    plugins: { legend: { display: true }, tooltip: { mode: 'index', intersect: false } }
  };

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

  loadConsommationDetails(id: number, type: string): void {
    const token = this.auth.token;
    if (!token) {
      this.error = "Aucun token d'authentification trouvé";
      this.auth.logout();
      this.router.navigate(['/login']);
      return;
    }
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });

    this.http.get<{ installations: Installation[] }>('http://localhost:8000/api/tableau-bord/', { headers }).subscribe({
      next: (data) => {
        const userId = Number(this.auth.getUserIdFromToken());
        const installation = data.installations.find(
          (inst) => inst.id === id && inst.responsable.id === userId
        );
        if (installation && this.isValidType(installation, type)) {
          this.installation = installation;
          this.updateChartData();
        } else {
          this.error = 'Installation non trouvée, non autorisée ou type invalide';
        }
      },
      error: (err) => {
        this.error = 'Erreur lors du chargement des consommations';
        console.error('Erreur loadConsommationDetails:', err);
        if (err.status === 401 || err.status === 403) {
          this.auth.logout();
          this.router.navigate(['/login']);
        }
      }
    });
  }

  isValidType(installation: Installation, type: string): boolean {
    const normalizedType = installation.type.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const normalizedUrlType = type.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return (
      (normalizedUrlType === 'pompage' && normalizedType === 'pompage') ||
      (normalizedUrlType === 'electricite' && normalizedType.startsWith('electricit'))
    );
  }

  updateChartData() {
    if (!this.installation || !this.type) return;

    const allDates = new Set<string>();
    const aggregatedData: { [key: string]: number } = {};

    this.installation.consommations.forEach(c => {
      const dateObj = new Date(c.date);
      if (isNaN(dateObj.getTime())) {
        console.error('Date invalide:', c.date);
        return;
      }
      let formattedDate: string;
      if (this.timeFrame === 'hourly') {
        formattedDate = dateObj.toLocaleString('fr-FR', { 
          day: '2-digit', 
          month: '2-digit', 
          year: 'numeric', 
          hour: '2-digit', 
          minute: '2-digit' 
        });
      } else if (this.timeFrame === 'weekly') {
        const startOfWeek = new Date(dateObj);
        startOfWeek.setDate(dateObj.getDate() - dateObj.getDay() + (dateObj.getDay() === 0 ? -6 : 1));
        formattedDate = startOfWeek.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
      } else {
        formattedDate = dateObj.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
      }
      allDates.add(formattedDate);
      aggregatedData[formattedDate] = (aggregatedData[formattedDate] || 0) + c.valeur;
    });

    const sortedDates = Array.from(allDates).sort((a, b) => new Date(a).getTime() - new Date(b).getTime()).slice(-10);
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
    if (this.timeFrame === 'hourly') {
      consumptions = this.installation.consommations;
    } else if (this.timeFrame === 'weekly') {
      const weeklyData: { [key: string]: number } = {};
      this.installation.consommations.forEach(c => {
        const dateObj = new Date(c.date);
        const startOfWeek = new Date(dateObj);
        startOfWeek.setDate(dateObj.getDate() - dateObj.getDay() + (dateObj.getDay() === 0 ? -6 : 1));
        const weekKey = startOfWeek.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
        weeklyData[weekKey] = (weeklyData[weekKey] || 0) + c.valeur;
      });
      consumptions = Object.entries(weeklyData).map(([date, valeur]) => ({ date, valeur }));
    } else {
      const dailyData: { [key: string]: number } = {};
      this.installation.consommations.forEach(c => {
        const dateKey = new Date(c.date).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
        dailyData[dateKey] = (dailyData[dateKey] || 0) + c.valeur;
      });
      consumptions = Object.entries(dailyData).map(([date, valeur]) => ({ date, valeur }));
    }
    const start = (this.currentPage - 1) * this.pageSize;
    return consumptions.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(start, start + this.pageSize);
  }

  getFullConsommations(): Consommation[] {
    if (!this.installation) return [];
    let consumptions: Consommation[];
    if (this.timeFrame === 'hourly') {
      consumptions = this.installation.consommations;
    } else if (this.timeFrame === 'weekly') {
      const weeklyData: { [key: string]: number } = {};
      this.installation.consommations.forEach(c => {
        const dateObj = new Date(c.date);
        const startOfWeek = new Date(dateObj);
        startOfWeek.setDate(dateObj.getDate() - dateObj.getDay() + (dateObj.getDay() === 0 ? -6 : 1));
        const weekKey = startOfWeek.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
        weeklyData[weekKey] = (weeklyData[weekKey] || 0) + c.valeur;
      });
      consumptions = Object.entries(weeklyData).map(([date, valeur]) => ({ date, valeur }));
    } else {
      const dailyData: { [key: string]: number } = {};
      this.installation.consommations.forEach(c => {
        const dateKey = new Date(c.date).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
        dailyData[dateKey] = (dailyData[dateKey] || 0) + c.valeur;
      });
      consumptions = Object.entries(dailyData).map(([date, valeur]) => ({ date, valeur }));
    }
    return consumptions.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }

  get totalPages(): number {
    if (!this.installation) return 1;
    let count = this.installation.consommations.length;
    if (this.timeFrame === 'daily') {
      const uniqueDays = new Set(this.installation.consommations.map(c => new Date(c.date).toLocaleDateString('fr-FR')));
      count = uniqueDays.size;
    } else if (this.timeFrame === 'weekly') {
      const uniqueWeeks = new Set(this.installation.consommations.map(c => {
        const d = new Date(c.date);
        d.setDate(d.getDate() - d.getDay() + (d.getDay() === 0 ? -6 : 1));
        return d.toLocaleDateString('fr-FR');
      }));
      count = uniqueWeeks.size;
    }
    return Math.ceil(count / this.pageSize) || 1;
  }

  prevPage() {
    if (this.currentPage > 1) this.currentPage--;
  }

  nextPage() {
    if (this.currentPage < this.totalPages) this.currentPage++;
  }
}
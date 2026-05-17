import { Component, OnInit, AfterViewInit, OnDestroy, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterModule } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '../services/auth.service';
import { WsService } from '../services/ws.service';
import { BaseChartDirective } from 'ng2-charts';
import { FormsModule } from '@angular/forms';
import { Chart, LinearScale, LineController, LineElement, PointElement, CategoryScale, BarController, BarElement, Title, Tooltip, Legend, ChartConfiguration, ChartData, ChartDataset } from 'chart.js';
import { Subscription } from 'rxjs';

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
  seuil_critique: number;
  status: 'vert' | 'orange' | 'rouge';
  responsable: Utilisateur;
  consommations: Consommation[];
}

interface Alerte {
  id: number;
  installation: number | string; // Peut être un ID ou un nom
  datetime: string;
  message: string;
  est_validee?: boolean; // Ajouté pour compatibilité avec alerts-agent
}

interface TableauBordResponse {
  installations: Installation[];
}

@Component({
  selector: 'app-agent-page',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterModule, FormsModule, BaseChartDirective],
  providers: [],
  templateUrl: './agent-page.component.html',
  styleUrls: ['./agent-page.component.css']
})
export class AgentPageComponent implements OnInit, AfterViewInit, OnDestroy {
  sidebarHidden = false;
  error: string | null = null;
  tableauBord: Installation[] = [];
  alertes: Alerte[] = [];
  filteredTableauBord: Installation[] = [];
  filteredAlertes: Alerte[] = [];
  unhandledAlertCount: number = 0; // Added property for unhandled alerts
  private agentInstallations: Installation[] = []; // Stocke les installations de l'agent
  private wsSub!: Subscription; // Abonnement WebSocket

  combinedChartDataPompage: ChartData<'bar' | 'line'> = { labels: [], datasets: [] };
  combinedChartDataElectricite: ChartData<'bar' | 'line'> = { labels: [], datasets: [] };

  @ViewChild('pompageChart') pompageChart!: BaseChartDirective;
  @ViewChild('electriciteChart') electriciteChart!: BaseChartDirective;

  chartOptions: ChartConfiguration['options'] = {
    scales: {
      y: { beginAtZero: true, title: { display: true, text: 'Consommation (kWh)' } },
      x: { title: { display: true, text: 'Date' } }
    },
    plugins: { legend: { display: true }, tooltip: { mode: 'index', intersect: false } }
  };

  constructor(
    private auth: AuthService,
    private http: HttpClient,
    private router: Router,
    private wsSvc: WsService
  ) {
    Chart.register(LinearScale, CategoryScale, BarController, BarElement, LineController, LineElement, PointElement, Title, Tooltip, Legend);
  }

  ngOnInit(): void {
    if (!this.auth.isLoggedIn()) {
      this.auth.logout();
      this.router.navigate(['/login']);
      return;
    }
    this.loadData();

    // 2) Connexion WebSocket sur "alertes"
    const token = this.auth.token!;
    this.wsSub = this.wsSvc.connect('alertes', token).subscribe({
      next: (evt: any) => this.handleWsEvent(evt),
      error: err => {
        console.error('Erreur WebSocket:', err);
        this.error = 'Erreur de connexion WebSocket';
      }
    });
    this.wsSvc.connect('consommations', token).subscribe({
      next: evt => this.handleConsommationEvent(evt),
      error: err => console.error('Erreur WS consommations:', err)
    });
  }

  handleConsommationEvent(evt: { installation: number, date: string, valeur: number }) {
    const inst = this.tableauBord.find(i => i.id === evt.installation);
    if (!inst) return;

    inst.consommations.push({ date: evt.date, valeur: evt.valeur });

    // Mettre à jour le graphique associé
    this.updateCombinedChartData();
  }

  ngOnDestroy(): void {
    this.wsSub.unsubscribe();
  }

  // Calculate the number of unhandled alerts
  private updateUnhandledAlertCount(): void {
    this.unhandledAlertCount = this.filteredAlertes.filter(alerte => !alerte.est_validee).length;
  }

  // Charger les installations et les alertes de manière synchrone
  private loadData(): void {
    const token = this.auth.token!;
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });

    // Charger installations
    this.http.get<TableauBordResponse>('http://localhost:8000/api/tableau-bord/', { headers })
      .subscribe({
        next: res => {
          const userId = Number(this.auth.getUserIdFromToken());
          this.tableauBord = res.installations;
          this.agentInstallations = this.tableauBord.filter(i => i.responsable.id === userId);
          this.filterDataByRole();
          this.loadAlertes();
        },
        error: err => {
          console.error('Erreur chargement installations:', err);
          if ([401, 403].includes(err.status)) {
            this.auth.logout();
            this.router.navigate(['/login']);
          }
        }
      });
  }

  private loadAlertes(): void {
    const token = this.auth.token!;
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });

    this.http.get<Alerte[]>('http://localhost:8000/alertes/', { headers })
      .subscribe({
        next: data => {
          this.alertes = data.filter(a => this.isAlerteForAgent(a));
          this.filterDataByRole();
        },
        error: err => {
          console.error('Erreur chargement alertes:', err);
        }
      });
  }

  private handleWsEvent(evt: any) {
    if (evt.type === 'nouvelle_alerte') {
      const a: Alerte = evt.alerte;
      if (this.isAlerteForAgent(a)) {
        this.alertes.unshift(a);
        this.filterDataByRole();
      }
    } else if (evt.type === 'alerte_updated') {
      const idx = this.alertes.findIndex(x => x.id === evt.alerte.id);
      if (idx > -1 && this.isAlerteForAgent(evt.alerte)) {
        this.alertes[idx] = evt.alerte;
        this.filterDataByRole();
      }
    }
  }

  private isAlerteForAgent(a: Alerte): boolean {
    return this.agentInstallations.some(i =>
      typeof a.installation === 'number'
        ? i.id === a.installation
        : i.nom === a.installation
    );
  }

  filterDataByRole() {
    const role = this.auth.getUserRole();
    const userId = this.auth.getUserIdFromToken();
    console.log('Filtrage des données pour rôle:', role, 'userId:', userId);
    if (role === 'agent') {
      this.filteredTableauBord = this.tableauBord.filter(installation => {
        if (installation && installation.responsable) {
          const isMatch = installation.responsable.id === Number(userId);
          console.log(`Installation ${installation.nom}: responsable.id=${installation.responsable.id}, match=${isMatch}`);
          return isMatch;
        } else {
          console.log(`Installation ${installation.nom} has no responsable`);
          return false;
        }
      });
      console.log('filteredTableauBord:', this.filteredTableauBord);
      this.filteredAlertes = this.alertes.filter(alerte => {
        const isMatch = this.filteredTableauBord.some(inst => inst.id === alerte.installation || inst.nom === alerte.installation);
        console.log(`Alerte ${alerte.id}: installation=${alerte.installation}, match=${isMatch}`);
        return isMatch;
      });
      console.log('filteredAlertes:', this.filteredAlertes);
      this.updateCombinedChartData();
      this.updateUnhandledAlertCount();
    } else {
      console.warn('Rôle inattendu:', role);
      this.filteredTableauBord = [];
      this.filteredAlertes = [];
      this.unhandledAlertCount = 0;
      this.combinedChartDataPompage = { labels: [], datasets: [] };
      this.combinedChartDataElectricite = { labels: [], datasets: [] };
    }
  }

  getInstallationName(installationId: number | string): string {
    const installation = this.tableauBord.find(inst => inst.id === installationId || inst.nom === installationId);
    return installation ? installation.nom : `Installation ${installationId}`;
  }

  getRandomColor(opacity: number = 1): string {
    const r = Math.floor(Math.random() * 256);
    const g = Math.floor(Math.random() * 256);
    const b = Math.floor(Math.random() * 256);
    return `rgba(${r}, ${g}, ${b}, ${opacity})`;
  }

  updateCombinedChartData(): void {
    console.log('Mise à jour des données des graphiques');
    const allDates = new Set<string>();
    this.filteredTableauBord.forEach(installation => {
      console.log(`Traitement de l'installation: ${installation.nom}, type: ${installation.type}, consommations:`, installation.consommations);
      installation.consommations.forEach((c: Consommation) => {
        const dateObj = new Date(c.date);
        if (isNaN(dateObj.getTime())) {
          console.error('Date invalide:', c.date);
          return;
        }
        const formattedDate = dateObj.toLocaleDateString('fr-FR', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric'
        });
        allDates.add(formattedDate);
      });
    });
    const sortedDates = Array.from(allDates).sort();
    console.log('Dates extraites:', sortedDates);
    this.combinedChartDataPompage.labels = sortedDates;
    this.combinedChartDataElectricite.labels = sortedDates;

    const pompageInstallations = this.filteredTableauBord.filter(installation =>
      installation.type.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') === 'pompage' && installation.consommations.length > 0
    );
    const electriciteInstallations = this.filteredTableauBord.filter(installation =>
      installation.type.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').startsWith('electricit') && installation.consommations.length > 0
    );
    console.log('Installations Pompage:', pompageInstallations);
    console.log('Installations Électricité:', electriciteInstallations);

    this.combinedChartDataPompage.datasets = pompageInstallations.map(installation => {
      const data = sortedDates.map(date => {
        const consumption = installation.consommations.find((c: Consommation) =>
          new Date(c.date).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }) === date
        );
        console.log(`Date: ${date}, Consommation pour ${installation.nom}: ${consumption ? consumption.valeur : 'null'}`);
        return consumption ? consumption.valeur : null;
      });
      return {
        label: `Pompage - ${installation.nom}`,
        data: data,
        type: 'bar' as const,
        backgroundColor: this.getRandomColor(0.6),
        borderColor: this.getRandomColor(1),
        borderWidth: 1
      } as ChartDataset<'bar'>;
    });

    const avgPompageData = sortedDates.map(date => {
      const values = pompageInstallations
        .map(i => i.consommations.find((c: Consommation) =>
          new Date(c.date).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }) === date)?.valeur)
        .filter((v): v is number => v !== null && v !== undefined);
      console.log(`Moyenne Pompage pour ${date}: ${values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 'null'}`);
      return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : null;
    });
    if (avgPompageData.some(val => val !== null)) {
      this.combinedChartDataPompage.datasets.push({
        label: 'Moyenne Pompage',
        data: avgPompageData,
        type: 'line' as const,
        borderColor: '#FF6384',
        backgroundColor: 'rgba(255, 99, 132, 0.2)',
        fill: false,
        tension: 0.4
      } as ChartDataset<'line'>);
    }

    this.combinedChartDataElectricite.datasets = electriciteInstallations.map(installation => {
      const data = sortedDates.map(date => {
        const consumption = installation.consommations.find((c: Consommation) =>
          new Date(c.date).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }) === date
        );
        console.log(`Date: ${date}, Consommation pour ${installation.nom}: ${consumption ? consumption.valeur : 'null'}`);
        return consumption ? consumption.valeur : null;
      });
      return {
        label: `Électricité - ${installation.nom}`,
        data: data,
        type: 'bar' as const,
        backgroundColor: this.getRandomColor(0.6),
        borderColor: this.getRandomColor(1),
        borderWidth: 1
      } as ChartDataset<'bar'>;
    });

    const avgElectriciteData = sortedDates.map(date => {
      const values = electriciteInstallations
        .map(i => i.consommations.find((c: Consommation) =>
          new Date(c.date).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }) === date)?.valeur)
        .filter((v): v is number => v !== null && v !== undefined);
      console.log(`Moyenne Électricité pour ${date}: ${values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 'null'}`);
      return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : null;
    });
    if (avgElectriciteData.some(val => val !== null)) {
      this.combinedChartDataElectricite.datasets.push({
        label: 'Moyenne Électricité',
        data: avgElectriciteData,
        type: 'line' as const,
        borderColor: '#36A2EB',
        backgroundColor: 'rgba(54, 162, 235, 0.2)',
        fill: false,
        tension: 0.4
      } as ChartDataset<'line'>);
    }

    console.log('Données Pompage:', this.combinedChartDataPompage);
    console.log('Données Électricité:', this.combinedChartDataElectricite);
  }

  toggleSidebar() {
    this.sidebarHidden = !this.sidebarHidden;
  }

  logout() {
    this.auth.logout();
    this.router.navigate(['/login']);
  }

  ngAfterViewInit() {
    setTimeout(() => {
      const sideMenu = document.querySelector('.side-menu');
      if (sideMenu) {
        const itemsToRemove = sideMenu.querySelectorAll('li.divider[data-text="gestion"], li a[href*="#"]:has(i.bx-table), li a[routerLink="/utilisateurs"]');
        itemsToRemove.forEach(item => {
          console.log('Suppression de l\'élément:', item);
          item.remove();
        });
        console.log('Éléments indésirables supprimés dynamiquement de la sidebar');
      } else {
        console.error('Aucun élément .side-menu trouvé dans le DOM');
      }
    }, 0);

    const profile = document.querySelector('nav .profile');
    const imgProfile = profile?.querySelector('img');
    const dropdownProfile = profile?.querySelector('.profile-link');
    imgProfile?.addEventListener('click', () => {
      dropdownProfile?.classList.toggle('show');
      console.log('Profil dropdown toggled');
    });

    window.addEventListener('click', (e) => {
      if (e.target !== imgProfile && e.target !== dropdownProfile) {
        dropdownProfile?.classList.remove('show');
        console.log('Profil dropdown closed');
      }
    });
  }
}
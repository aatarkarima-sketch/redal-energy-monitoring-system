import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { InstallationService } from '../services/installation.service'; // Importer le service

@Component({
  selector: 'app-installations',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './installations.component.html',
  styleUrls: ['./installations.component.css']
})
export class InstallationsComponent implements OnInit {
  sidebarHidden = false;
  installations: any[] = [];
  filteredInstallations: any[] = [];
  searchTerm: string = '';
  showContextMenu: boolean = false;
  contextMenuX: number = 0;
  contextMenuY: number = 0;
  selectedInstallation: any = null;
  selectedSeuilPompage: number | null = null;
  selectedSeuilElectricite: number | null = null;
  showModal: boolean = false;
  showDetailsModal: boolean = false;
  isEditMode: boolean = false;
   showSeuilSection: boolean = false;
  newInstallation: any = {
    nom: '',
    localisation: '',
    seuil_critique_pompage: 0,
    seuil_critique_electricite: 0,
    responsable: null
  };
  agents: any[] = [];
  userRole: string = '';
  
  alertes: any[] = [];

  constructor(
    private http: HttpClient,
    private router: Router,
    private cdr: ChangeDetectorRef,
    private installationService: InstallationService // Injecter le service
  ) {}

  ngOnInit() {
    this.loadInstallations();
    this.loadAgents();
    this.loadUserRole();
    this.loadAlertes();
  }

  loadInstallations() {
  this.installationService.getTableauBord().subscribe({
    next: (data: any) => {
      console.log('Données TableauBord :', JSON.stringify(data, null, 2));
      this.installations = this.groupByName(data.installations || []);
      this.filteredInstallations = [...this.installations];
      console.log('Installations groupées :', JSON.stringify(this.installations, null, 2));
    },
    error: (error) => {
      console.error('Erreur lors du chargement des installations', error);
      this.installations = [];
      this.filteredInstallations = [];
    }
  });
}

groupByName(data: any[]): any[] {
  const grouped = new Map<string, any>();
  data.forEach(item => {
    console.log('Item:', item);
    console.log('Item responsable:', item.responsable);
    if (!grouped.has(item.nom)) {
      grouped.set(item.nom, {
        nom: item.nom,
        status: item.status,
        installations: []
      });
    }
    grouped.get(item.nom).installations.push({
      id: item.id,
      localisation: item.localisation,
      type: item.type,
      seuil_critique: item.seuil_critique,
      responsable: item.responsable ? {
        id: item.responsable.id,
        nom: item.responsable.nom || item.responsable.email || 'Inconnu',
        email: item.responsable.email || null
      } : null,
      status: item.status
    });
    const currentStatus = grouped.get(item.nom).status;
    grouped.get(item.nom).status = this.determineGroupStatus(currentStatus, item.status);
  });
  console.log('Grouped installations:', Array.from(grouped.values()));
  return Array.from(grouped.values());
}

determineGroupStatus(currentStatus: string, newStatus: string): string {
  // Priorité : rouge > orange > vert
  if (newStatus === 'rouge' || currentStatus === 'rouge') return 'rouge';
  if (newStatus === 'orange' || currentStatus === 'orange') return 'orange';
  return 'vert';
}


  loadAgents() {
    this.http.get('http://localhost:8000/utilisateurs/', { headers: this.installationService.getAuthHeaders() }).subscribe({
      next: (data: any) => {
        console.log('Agents reçus :', data);
        this.agents = data.filter((user: any) => user.role === 'agent');
      },
      error: (error) => {
        console.error('Erreur lors du chargement des agents', error);
        this.agents = [];
      }
    });
  }

  loadAlertes() {
    this.http.get('http://localhost:8000/alertes/', { headers: this.installationService.getAuthHeaders() }).subscribe({
      next: (data: any) => {
        console.log('Alertes reçues :', data);
        this.alertes = data;
      },
      error: (error) => console.error('Erreur lors du chargement des alertes', error)
    });
  }

  loadUserRole() {
    this.userRole = localStorage.getItem('userRole') || 'agent';
    console.log('Rôle utilisateur :', this.userRole);
  }

  searchInstallations() {
    this.filteredInstallations = this.installations.filter(installation =>
      installation.nom.toLowerCase().includes(this.searchTerm.toLowerCase())
    );
  }
  closeContextMenu() {
  this.showContextMenu = false;
}

 openContextMenu(e: MouseEvent, inst: any) {
    e.preventDefault();
    this.selectedInstallation = inst;
    this.showContextMenu = true;
    this.contextMenuX = e.clientX;
    this.contextMenuY = e.clientY;
  }

  viewDetails(installation: any) {
    this.selectedInstallation = installation;
    this.selectedSeuilPompage = installation.installations.find((inst: any) => inst.type === 'Pompage')?.seuil_critique || null;
    this.selectedSeuilElectricite = installation.installations.find((inst: any) => inst.type === 'Eléctricité')?.seuil_critique || null;
    this.showDetailsModal = true;
    this.showContextMenu = false;
  }

  viewConsommationElectricite(installation: any) {
  const electriciteId = installation.installations.find((inst: any) => {
    const normalizedType = inst.type.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return normalizedType === 'electricite';
  })?.id;
  if (electriciteId) {
    this.router.navigate([`/consommation/${electriciteId}/electricite`]);
  } else {
    console.warn('Aucun ID trouvé pour la consommation d\'électricité.');
  }
  this.showContextMenu = false;
}

viewConsommationPompage(installation: any) {
  const pompageId = installation.installations.find((inst: any) => inst.type.toLowerCase() === 'pompage')?.id;
  if (pompageId) {
    this.router.navigate([`/consommation/${pompageId}/pompage`]);
  } else {
    console.warn('Aucun ID trouvé pour la consommation de pompage.');
  }
  this.showContextMenu = false;
}

  openAddModal() {
    this.isEditMode = false;
    this.newInstallation = {
      nom: '',
      localisation: '',
      seuil_critique_pompage: 0,
      seuil_critique_electricite: 0,
      responsable: null
    };
    this.showModal = true;
  }

  openEditModal(installation: any) {
  this.isEditMode = true;
  this.selectedInstallation = installation;
  const pompage = installation.installations.find((inst: any) => inst.type === 'Pompage');
  const electricite = installation.installations.find((inst: any) => inst.type === 'Eléctricité');
  this.newInstallation = {
    nom: installation.nom,
    localisation: installation.installations[0]?.localisation || '',
    seuil_critique_pompage: pompage?.seuil_critique || 0,
    seuil_critique_electricite: electricite?.seuil_critique || 0,
    responsable: installation.installations[0]?.responsable?.id || null
  };
  console.log('newInstallation:', this.newInstallation); // Débogage
  this.showModal = true;
  this.showDetailsModal = false;
}

  closeModal() {
    this.showModal = false;
  }

  closeDetailsModal() {
    this.showDetailsModal = false;
  }

  saveInstallation() {
  const data = {
    nom: this.newInstallation.nom,
    localisation: this.newInstallation.localisation,
    seuil_critique_pompage: Number(this.newInstallation.seuil_critique_pompage),
    seuil_critique_electricite: Number(this.newInstallation.seuil_critique_electricite),
    responsable: this.newInstallation.responsable ? Number(this.newInstallation.responsable) : null
  };

  if (this.isEditMode) {
    const firstInstallationId = this.selectedInstallation.installations[0]?.id;
    if (!firstInstallationId) {
      alert('Erreur : ID d’installation introuvable.');
      return;
    }

    this.http.put(`http://localhost:8000/installations/${firstInstallationId}/`, data, { headers: this.installationService.getAuthHeaders() }).subscribe({
      next: () => {
        this.loadInstallations();
        this.closeModal();
        alert('Installation modifiée avec succès !');
      },
      error: (error) => {
        alert('Erreur lors de la modification : ' + (error.error.detail || JSON.stringify(error.error)));
        console.error('Erreur lors de la modification de l’installation', error);
      }
    });
  } else {
    this.http.post('http://localhost:8000/installations/', data, { headers: this.installationService.getAuthHeaders() }).subscribe({
      next: (response) => {
        this.loadInstallations();
        this.closeModal();
        alert('Installation ajoutée avec succès !');
      },
      error: (error) => {
        alert('Erreur lors de l’ajout : ' + (error.error.detail || JSON.stringify(error.error)));
        console.error('Erreur lors de l’ajout de l’installation', error);
      }
    });
  }
}
  deleteInstallation(installation: any) {
  if (confirm('Voulez-vous vraiment supprimer cette installation ?')) {
    // Get the id of the first installation in the group
    const firstInstallationId = installation.installations[0]?.id;
    if (!firstInstallationId) {
      alert('Erreur : ID d’installation introuvable.');
      return;
    }

    // Send a single DELETE request
    this.http.delete(`http://localhost:8000/installations/${firstInstallationId}/`, { headers: this.installationService.getAuthHeaders() }).subscribe({
      next: () => {
        this.loadInstallations();
        this.closeDetailsModal();
      },
      error: (error) => {
        console.error('Erreur lors de la suppression', error);
        alert('Erreur lors de la suppression de l\'installation : ' + (error.error.detail || 'Une erreur s’est produite.'));
      }
    });
  }
}

  logout() {
    localStorage.removeItem('userRole');
    this.router.navigate(['/login']);
  }

  toggleSidebar() {
    this.sidebarHidden = !this.sidebarHidden;
  }
   // Propriété calculée pour compter les alertes non traitées
  get nonTraiteesCount(): number {
    return this.alertes.filter(alerte => !alerte.est_validee).length;
  }
  toggleSeuilSection(): void {
    this.showSeuilSection = !this.showSeuilSection;
    this.cdr.detectChanges();
  }
}
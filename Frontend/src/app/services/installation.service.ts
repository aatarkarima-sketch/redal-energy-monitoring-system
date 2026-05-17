import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AuthService } from './auth.service';

export interface Installation {
  id: number;
  nom: string;
  localisation: string;
  type: string;
  seuil_critique: number;
  responsable: number;
}

export interface TableauBordData {
  id: number;
  nom: string;
  localisation?: string; // Optionnel si pas toujours présent
  type: 'Pompage' | 'Eléctricité'; // Aligner avec la base de données (l minuscule dans Eléctricité)
  responsible_id?: number; // Optionnel si pas toujours présent
  seuil_critique: number;
  status: 'vert' | 'orange' | 'rouge';
  consommations: { date: string; valeur: number }[];
}

@Injectable({ providedIn: 'root' })
export class InstallationService {
  private apiUrl = 'http://localhost:8000/';

  constructor(private http: HttpClient, private auth: AuthService) {}

  public getAuthHeaders(): HttpHeaders {
    const token = this.auth.token;
    return new HttpHeaders().set('Authorization', `Bearer ${token}`);
  }

  // Liste des installations
  list(): Observable<Installation[]> {
    const headers = this.getAuthHeaders();
    return this.http.get<Installation[]>(`${this.apiUrl}installations/`, { headers });
  }

  // Détail d’une installation
  get(id: number): Observable<Installation> {
    const headers = this.getAuthHeaders();
    return this.http.get<Installation>(`${this.apiUrl}installations/${id}/`, { headers });
  }

  // Modifier le seuil critique
  updateSeuil(id: number, seuil: number): Observable<any> {
    const headers = this.getAuthHeaders();
    return this.http.put(`${this.apiUrl}installations/${id}/modifier-seuil/`, { seuil_critique: seuil }, { headers });
  }

  // Tableau de bord
  getTableauBord(): Observable<TableauBordResponse> {
    const headers = this.getAuthHeaders();
    return this.http.get<TableauBordResponse>(`${this.apiUrl}api/tableau-bord/`, { headers });
  }

  // In installation.service.ts
getInstallations() {
  return this.http.get('http://localhost:8000/api/installations/unique/', { headers: this.getAuthHeaders() });
}

}
export interface TableauBordResponse {
  installations: TableauBordData[];
}

import { Routes } from '@angular/router';
import { LoginComponent } from './login/login.component';
import { EnergyDashboardComponent } from './dashboard/dashboard.component';
import { AuthGuard } from './guards/auth.guard';
import { ResetPasswordComponent } from './reset-password/reset-password.component';
import { UtilisateurListComponent } from './utilisateur-list/utilisateur-list.component';
import { AgentPageComponent } from './agent-page/agent-page.component';
import { ResptechnPageComponent } from './resptechn-page/resptechn-page.component';
import { InstallationsPageComponent } from './installations-page/installations-page.component';

import { InstallationsComponent } from './installations/installations.component';
import { ConsommationComponent } from './consommation/consommation.component';
import { AlertsComponent } from './alerts/alerts.component';
import { ExportReportComponent } from './export-report/export-report.component';
import { AlertsAdminComponent } from './alerts-admin/alerts-admin.component';
import { ConsommationDetailsComponent } from './consommation-details/consommation-details.component';
import { AlertsAgentComponent } from './alerts-agent/alerts-agent.component';
import { WelcomeComponent } from './welcome/welcome.component';
import { SeuilCritiqueComponent } from './seuil-critique/seuil-critique.component';


export const appRoutes: Routes = [
  { path: 'login', component: LoginComponent },
  {
    path: 'dashboard',
    component: EnergyDashboardComponent,
    canActivate: [AuthGuard]
  },
  { path: 'reset-password', component: ResetPasswordComponent },
  { path: 'export-report', component: ExportReportComponent },
  { path: 'alerts-admin', component: AlertsAdminComponent },
  
  { path: 'utilisateurs', component: UtilisateurListComponent, canActivate: [AuthGuard] }, // Ajout de canActivate pour plus de cohérence
  { path: 'agent-page', component: AgentPageComponent, canActivate: [AuthGuard] }, // Ajout de canActivate
  { path: 'resptechn-page', component: ResptechnPageComponent, canActivate: [AuthGuard] }, // Ajout de canActivate

  { path: 'Installation-page', component: InstallationsPageComponent },
  { path: 'consommation/:id/:type', component: ConsommationComponent },
  { path: 'insta',component: InstallationsComponent},
  { path: 'consommation-details/:id/:type',component:ConsommationDetailsComponent},
  { path: 'alerts-agent',component:AlertsAgentComponent},
   { path: 'seuil-critique',component:SeuilCritiqueComponent},
  

  { path: 'alerts', component: AlertsComponent },
 { path: '', component: WelcomeComponent }
];
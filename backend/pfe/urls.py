from django.urls import path
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from .views import (
    InstallationUniqueListView, ModifierSeuilCritiqueView, UtilisateurListCreateView, UtilisateurDetailView,
    InstallationListCreateView, InstallationDetailView,
    ConsommationListCreateView, ConsommationParInstallation,
    AlerteListCreateView, AlertesParInstallation, valider_alerte, 
)
from .views import tableaubord
from . import views
urlpatterns = [

    # Authentification JWT
    path('login/', TokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('refresh/', TokenRefreshView.as_view(), name='token_refresh'),

    
    

     #tableau de bord 
    path('api/tableau-bord/', tableaubord, name='tableau_bord_api'),
    path('api/alertes/<int:alerte_id>/valider/', valider_alerte, name='valider_alerte'),

    # Utilisateurs (Admin)
    path('utilisateurs/', UtilisateurListCreateView.as_view(), name='utilisateur-list-create'),
    path('utilisateurs/<int:pk>/', UtilisateurDetailView.as_view(), name='utilisateur-detail'),

    # Installations
    path('installations/', InstallationListCreateView.as_view(), name='installation-list-create'),
    path('installations/<int:pk>/', InstallationDetailView.as_view(), name='installation-detail'),
    path('api/installations/unique/', InstallationUniqueListView.as_view(), name='installation-unique-list'),

    # Consommation
    path('consommations/', ConsommationListCreateView.as_view(), name='consommation-list-create'),
    path('consommations/installation/<int:installation_id>/', ConsommationParInstallation.as_view(), name='consommation-par-installation'),

    # Alertes
    path('alertes/', AlerteListCreateView.as_view(), name='alerte-list-create'),
    path('alertes/installation/<int:installation_id>/', AlertesParInstallation.as_view(), name='alertes-par-installation'),

    path('installations/<int:installation_id>/modifier-seuil/', ModifierSeuilCritiqueView.as_view(), name='modifier_seuil_critique'),

    path('api/send-reset-code/', views.send_reset_code),
    path('api/verify-reset-code/', views.verify_code_and_reset_password),

    path('api/reports/export/', views.ExportReportView.as_view(), name='export_report'),

    # Dans urls.py
    path('api/test-email/', views.test_email, name='test_email'),
]

from django.conf import settings
from rest_framework import status, permissions
from rest_framework.decorators import api_view, permission_classes
from rest_framework.generics import ListCreateAPIView, RetrieveUpdateDestroyAPIView
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated

from pfe.permissions import IsAdmin, IsAdminOrSelf, IsAgentOwnInstallationReadOnly
from .models import Utilisateur, Installation, Alerte, Consommation
from .serializers import (
    UtilisateurSerializer,
    InstallationSerializer,
    AlerteSerializer,
    ConsommationSerializer
)

import random
from django.core.mail import send_mail
from rest_framework.decorators import api_view
from rest_framework import status
from .models import PasswordResetCode
from django.utils import timezone
from datetime import timedelta

from django.contrib.auth import get_user_model
from .models import PasswordResetCode  # importer ton modèle PasswordResetCode

from rest_framework.permissions import AllowAny


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def tableaubord(request):
    user = request.user
    if user.role == 'agent':
        installations = Installation.objects.filter(responsable=user)
    else:
        installations = Installation.objects.all()

    installations_data = []
    for installation in installations:
        consommations = Consommation.objects.filter(installation=installation).order_by('date')
        status = 'vert'
        consommations_list = []

        for conso in consommations:
            if conso.valeur >= installation.seuil_critique:
                status = 'rouge'
            elif conso.valeur >= installation.seuil_critique * 0.9:
                status = 'orange'

            consommations_list.append({
                'date': conso.date,
                'valeur': conso.valeur
            })

        # Utiliser le serializer pour obtenir tous les champs de l'installation
        serializer = InstallationSerializer(installation)
        installation_data = serializer.data

        # Ajouter les champs calculés (status et consommations)
        installation_data['status'] = status
        installation_data['consommations'] = consommations_list

        installations_data.append(installation_data)

    return Response({'installations': installations_data})

# ========== UTILISATEURS ==========

class UtilisateurListCreateView(ListCreateAPIView):
    queryset = Utilisateur.objects.all()
    serializer_class = UtilisateurSerializer
    permission_classes = [IsAdmin]

    def perform_create(self, serializer):
        # Créer l'utilisateur
        user = serializer.save()

        # Générer un code de réinitialisation de mot de passe
        code = str(random.randint(100000, 999999))
        PasswordResetCode.objects.create(user=user, code=code)

        # Créer un lien de réinitialisation avec le code
        reset_link = f"http://localhost:4200/#/reset-password"

        # Envoyer un email à l'utilisateur
        try:
            send_mail(
                subject='Votre compte REDAL a été créé avec succès',
                message=(
                    f"Votre compte a été créé avec succès.\n"
                    f"Veuillez cliquer sur ce lien pour réinitialiser votre mot de passe : {reset_link}\n"
                    f"Si vous n'avez pas initié cette action, veuillez ignorer cet email."
                ),
                from_email='hananaytlhaj1@gmail.com',
                recipient_list=[user.email],
                fail_silently=False,
            )
        except Exception as e:
            # Loguer l'erreur mais ne pas échouer la création de l'utilisateur
            print(f"Erreur lors de l'envoi de l'email : {e}")
            # Vous pourriez éventuellement enregistrer l'erreur dans un journal ou une table pour suivi
    #faire GET /utilisateurs/ → liste des utilisateurs.
    #faire POST /utilisateurs/ → ajouter un utilisateur.

class UtilisateurDetailView(RetrieveUpdateDestroyAPIView):
    queryset = Utilisateur.objects.all()
    serializer_class = UtilisateurSerializer
    permission_classes = [IsAdminOrSelf]

#GET /utilisateurs/<id>/ → voir les détails d’un utilisateur.

#PUT / PATCH → modifier.

#DELETE → supprimer.

# ========== INSTALLATIONS ==========



class InstallationListCreateView(ListCreateAPIView):
    serializer_class = InstallationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.role in ('admin', 'tech'):
            return Installation.objects.all()
        if user.role == 'agent':
            return Installation.objects.filter(responsable=user)
        return Installation.objects.none()

    def post(self, request, *args, **kwargs):
        if request.user.role != 'admin':
            return Response({'detail': 'Ajout interdit.'}, status=status.HTTP_403_FORBIDDEN)

        responsable_id = request.data.get('responsable')
        try:
            responsable = Utilisateur.objects.get(id=responsable_id)
        except Utilisateur.DoesNotExist:
            return Response({'detail': 'Responsable introuvable.'}, status=status.HTTP_400_BAD_REQUEST)

        if responsable.role != 'agent':
            return Response({'detail': 'Le responsable doit être un agent.'}, status=status.HTTP_400_BAD_REQUEST)

        # Récupérer les données de la requête
        nom = request.data.get('nom')
        localisation = request.data.get('localisation')
        seuil_critique_pompage = request.data.get('seuil_critique_pompage', 0.0)
        seuil_critique_electricite = request.data.get('seuil_critique_electricite', 0.0)
        responsable_id = request.data.get('responsable')
        # Valider les données
        if not nom or not localisation:
            return Response({'detail': 'Nom et localisation sont requis.'}, status=status.HTTP_400_BAD_REQUEST)

        # Créer l'installation pour Pompage
        pompage_data = {
            'nom': nom,
            'localisation': localisation,
            'type': 'Pompage',
            'seuil_critique': seuil_critique_pompage,
            'responsable_id': responsable_id
        }
        pompage_serializer = InstallationSerializer(data=pompage_data)
        if pompage_serializer.is_valid():
            pompage_serializer.save()
        else:
            return Response(pompage_serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        # Créer l'installation pour Électricité
        electricite_data = {
            'nom': nom,
            'localisation': localisation,
            'type': 'Eléctricité',
            'seuil_critique': seuil_critique_electricite,
            'responsable_id': responsable_id
        }
        electricite_serializer = InstallationSerializer(data=electricite_data)
        if electricite_serializer.is_valid():
            electricite_serializer.save()
        else:
            return Response(electricite_serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        return Response({
            'pompage': pompage_serializer.data,
            'electricite': electricite_serializer.data
        }, status=status.HTTP_201_CREATED)


class InstallationDetailView(RetrieveUpdateDestroyAPIView):
    queryset = Installation.objects.all()
    serializer_class = InstallationSerializer

    def get_permissions(self):
        user = self.request.user
        if user.role == 'admin':
            return [permissions.IsAuthenticated()]
        elif user.role == 'tech':
            return [permissions.IsAuthenticated(), permissions.ReadOnly()]
        elif user.role == 'agent':
            return [IsAgentOwnInstallationReadOnly()]
        return [permissions.IsAuthenticated()]

    def put(self, request, *args, **kwargs):
        if self.request.user.role != 'admin':
            return Response({'detail': 'Modification interdite.'}, status=status.HTTP_403_FORBIDDEN)

        # Récupérer les installations avec le même nom
        nom = request.data.get('nom')
        installations = Installation.objects.filter(nom=nom)

        if not installations.exists():
            return Response({'detail': 'Installation non trouvée.'}, status=status.HTTP_404_NOT_FOUND)

        # Mettre à jour chaque installation
        for installation in installations:
            data = {
                'nom': nom,
                'localisation': request.data.get('localisation', installation.localisation),
                'responsable_id': request.data.get('responsable', None),
            }
            if installation.type == 'Pompage':
                data['seuil_critique'] = request.data.get('seuil_critique_pompage', installation.seuil_critique)
            else:  # Électricité
                data['seuil_critique'] = request.data.get('seuil_critique_electricite', installation.seuil_critique)
            data['type'] = installation.type

            serializer = InstallationSerializer(installation, data=data, partial=True)
            if serializer.is_valid():
                serializer.save()
            else:
                return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        return Response({'message': 'Installations mises à jour avec succès.'}, status=status.HTTP_200_OK)

    def delete(self, request, *args, **kwargs):
        if self.request.user.role != 'admin':
            return Response({'detail': 'Suppression interdite.'}, status=status.HTTP_403_FORBIDDEN)

        # Supprimer toutes les installations avec le même nom
        nom = self.get_object().nom
        Installation.objects.filter(nom=nom).delete()
        return Response({'message': 'Installations supprimées avec succès.'}, status=status.HTTP_204_NO_CONTENT)
    

    #renvoie seuil critique pour chaque type
class InstallationUniqueListView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        unique_names = Installation.objects.values('nom').distinct()
        installations_data = []

        for name_dict in unique_names:
            nom = name_dict['nom']
            installations = Installation.objects.filter(nom=nom).select_related('responsable')
            installations_data.append({
                'nom': nom,
                'installations': [
                    {
                        **InstallationSerializer(inst).data,
                        'responsable': {
                            'id': inst.responsable.id if inst.responsable else None,
                            'nom': inst.responsable.nom if inst.responsable else None
                        } if inst.responsable else None
                    } for inst in installations
                ]
            })

        return Response({'installations': installations_data})

        

# ========== CONSOMMATION ==========

# Dans la vue ConsommationListCreateView :
class ConsommationListCreateView(ListCreateAPIView):
    queryset = Consommation.objects.all()
    serializer_class = ConsommationSerializer
    permission_classes = [permissions.IsAuthenticated]

    

    #lister toutes les consommations (GET)

    #ajouter une consommation (POST)

class ConsommationParInstallation(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, installation_id):
        consommations = Consommation.objects.filter(installation_id=installation_id)
        serializer = ConsommationSerializer(consommations, many=True)
        return Response(serializer.data)

 # GET /installations/<id>/consommations/

  #Affiche uniquement les consommations associées à une installation donnée.
# ========== ALERTES ==========

class AlerteListCreateView(ListCreateAPIView):
    queryset = Alerte.objects.all()
    serializer_class = AlerteSerializer
    permission_classes = [permissions.IsAuthenticated]

class AlertesParInstallation(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, installation_id):
        alertes = Alerte.objects.filter(installation_id=installation_id)
        serializer = AlerteSerializer(alertes, many=True)
        return Response(serializer.data)
#GET /installations/<id>/alertes/ → Liste des alertes associées à une installation.




class ModifierSeuilCritiqueView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsAdmin]

    def put(self, request, installation_id):
        try:
            # Récupérer l'installation
            installation = Installation.objects.get(id=installation_id)
            
            # Récupérer la nouvelle valeur du seuil depuis la requête
            nouveau_seuil = request.data.get('seuil_critique')
            
            if nouveau_seuil is None:
                return Response({"error": "Le seuil critique est requis."}, status=status.HTTP_400_BAD_REQUEST)
            
            # Mettre à jour le seuil critique
            installation.seuil_critique = nouveau_seuil
            installation.save()
            
            # Retourner une réponse de succès
            return Response({"message": "Seuil critique mis à jour avec succès."}, status=status.HTTP_200_OK)
        
        except Installation.DoesNotExist:
            return Response({"error": "Installation non trouvée."}, status=status.HTTP_404_NOT_FOUND)
        




# Oblier le mot de passe
from django.contrib.auth import get_user_model
User = get_user_model() 
@api_view(['POST'])
@permission_classes([AllowAny])
def send_reset_code(request):
    email = request.data.get('email')
    try:
        user = User.objects.get(email=email)
        code = str(random.randint(100000, 999999))
        PasswordResetCode.objects.create(user=user, code=code)

        send_mail(
            'Code de réinitialisation',
            f'Votre code est : {code}',
            'noreply@redal.com',
            [email],
            fail_silently=False,
        )

        return Response({'message': 'Code envoyé avec succès.'})
    except User.DoesNotExist:
        return Response({'error': 'Email introuvable.'}, status=status.HTTP_404_NOT_FOUND)
    
    


@api_view(['POST'])
@permission_classes([AllowAny])
def verify_code_and_reset_password(request):
    email = request.data.get('email')
    code = request.data.get('code')
    new_password = request.data.get('newPassword')

    try:
        user = User.objects.get(email=email)
        reset_code = PasswordResetCode.objects.filter(user=user, code=code).order_by('-created_at').first()

        if reset_code and timezone.now() - reset_code.created_at < timedelta(minutes=10):
            user.set_password(new_password)
            user.save()
            reset_code.delete()
            return Response({'message': 'Mot de passe réinitialisé avec succès.'})
        else:
            return Response({'error': 'Code invalide ou expiré.'}, status=status.HTTP_400_BAD_REQUEST)

    except User.DoesNotExist:
        return Response({'error': 'Utilisateur non trouvé.'}, status=status.HTTP_404_NOT_FOUND)
    

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def valider_alerte(request, alerte_id):
    user = request.user

    if user.role not in ['tech', 'admin']:  # Allow admins too
        return Response(
            {"detail": "Permission refusée. Seuls les techniciens ou admins peuvent valider une alerte."},
            status=status.HTTP_403_FORBIDDEN
        )

    try:
        alerte = Alerte.objects.get(pk=alerte_id)
        alerte.est_validee = True
        alerte.save()
        serializer = AlerteSerializer(alerte)
        return Response({
            "detail": "Alerte validée avec succès.",
            "alerte": serializer.data
        }, status=status.HTTP_200_OK)
    except Alerte.DoesNotExist:
        return Response({"detail": "Alerte non trouvée."}, status=status.HTTP_404_NOT_FOUND)
    


from django.http import HttpResponse
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework import status
from .models import Alerte, Consommation
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph
from reportlab.lib.styles import getSampleStyleSheet
from io import BytesIO
import csv
from datetime import datetime

class ExportReportView(APIView):

    
    permission_classes = [IsAuthenticated]

    def post(self, request):
        start_date = request.data.get('start_date')
        end_date = request.data.get('end_date')
        format = request.data.get('format')
        report_type = request.data.get('report_type')

        try:
            start_date = datetime.strptime(start_date, '%Y-%m-%d')
            end_date = datetime.strptime(end_date, '%Y-%m-%d')
        except ValueError:
            return HttpResponse('Format de date invalide', status=status.HTTP_400_BAD_REQUEST)

        if report_type not in ['alertes', 'consommations']:
            return HttpResponse('Type de rapport invalide', status=status.HTTP_400_BAD_REQUEST)

        if format not in ['pdf', 'csv']:
            return HttpResponse('Format invalide', status=status.HTTP_400_BAD_REQUEST)

        if report_type == 'alertes':
            data = Alerte.objects.filter(
                datetime__range=[start_date, end_date]
            ).select_related('installation')
        else:
            data = Consommation.objects.filter(
                date__range=[start_date, end_date]
            ).select_related('installation')

        if format == 'pdf':
            return self.generate_pdf_report(data, report_type, start_date, end_date)
        else:
            return self.generate_csv_report(data, report_type, start_date, end_date)

    def generate_pdf_report(self, data, report_type, start_date, end_date):
        buffer = BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=A4)
        elements = []
        styles = getSampleStyleSheet()

        # Titre
        title = Paragraph(
            f"Rapport des {report_type.capitalize()} ({start_date.strftime('%Y-%m-%d')} - {end_date.strftime('%Y-%m-%d')})",
            styles['Title']
        )
        elements.append(title)

        # Données
        if report_type == 'alertes':
            table_data = [['ID', 'Date', 'Message', 'Installation', 'Validée']]
            for item in data:
                table_data.append([
                    str(item.id),
                    item.datetime.strftime('%Y-%m-%d %H:%M'),
                    item.message,
                    item.installation.nom,
                    'Oui' if item.est_validee else 'Non'
                ])
        else:
            table_data = [['Date', 'Valeur (kWh)', 'Type', 'Installation']]
            for item in data:
                table_data.append([
                    item.date.strftime('%Y-%m-%d'),
                    str(item.valeur),
                    item.installation.type.capitalize(),  # ✅ Corrigé : utiliser installation.type
                    item.installation.nom
                ])

        table = Table(table_data)
        table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.grey),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, 0), 14),
            ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
            ('BACKGROUND', (0, 1), (-1, -1), colors.beige),
            ('GRID', (0, 0), (-1, -1), 1, colors.black)
        ]))
        elements.append(table)

        doc.build(elements)
        pdf = buffer.getvalue()
        buffer.close()

        response = HttpResponse(content_type='application/pdf')
        response['Content-Disposition'] = f'attachment; filename="rapport_{report_type}.pdf"'
        response.write(pdf)
        return response

    def generate_csv_report(self, data, report_type, start_date, end_date):
        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = f'attachment; filename="rapport_{report_type}.csv"'

        writer = csv.writer(response)
        if report_type == 'alertes':
            writer.writerow(['ID', 'Date', 'Message', 'Installation', 'Validée'])
            for item in data:
                writer.writerow([
                    item.id,
                    item.datetime.strftime('%Y-%m-%d %H:%M'),
                    item.message,
                    item.installation.nom,
                    'Oui' if item.est_validee else 'Non'
                ])
        else:
            writer.writerow(['Date', 'Valeur (kWh)', 'Type', 'Installation'])
            for item in data:
                writer.writerow([
                    item.date.strftime('%Y-%m-%d'),
                    item.valeur,
                    item.installation.type.capitalize(),  # ✅ Corrigé : utiliser installation.type
                    item.installation.nom
                ])

        return response
    
# Dans views.py
@api_view(['POST'])
@permission_classes([IsAdmin])
def test_email(request):
    try:
        send_mail(
            subject='Test Email',
            message='Ceci est un e-mail de test.',
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[request.data.get('email', 'test@example.com')],
            fail_silently=False,
        )
        return Response({'message': 'E-mail de test envoyé avec succès.'}, status=status.HTTP_200_OK)
    except Exception as e:
        return Response({'error': f"Échec de l'envoi: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
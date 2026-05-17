from django.db import models
from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.utils import timezone
from django.contrib.auth.models import Group, Permission

from channels.layers import get_channel_layer
from asgiref.sync import async_to_sync
from django.core.mail import send_mail

from celery import shared_task

from django.conf import settings

# ========== GESTIONNAIRE PERSONNALISÉ POUR UTILISATEUR ==========
class UtilisateurManager(BaseUserManager):
    def create_user(self, email, password=None, **extra_fields):
        if not email:
            raise ValueError('L\'adresse email doit être renseignée')
        email = self.normalize_email(email)
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        return self.create_user(email, password, **extra_fields)

# ========== UTILISATEURS ==========

class Utilisateur(AbstractUser):
    ROLE_CHOICES = [
        ('admin', 'Administrateur'),
        ('agent', 'Agent REDAL'),
        ('tech', 'Responsable Technique'),
    ]
    
    username = None
    nom = models.CharField(max_length=100, default='NomTemporaire')
    email = models.EmailField(unique=True)
    role = models.CharField(max_length=10, choices=ROLE_CHOICES)

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = ['nom', 'role']

    objects = UtilisateurManager()

    groups = models.ManyToManyField(
        Group,
        related_name='utilisateurs',
        blank=True,
    )
    user_permissions = models.ManyToManyField(
        Permission,
        related_name='utilisateurs',
        blank=True,
    )

    def __str__(self):
        return f"{self.nom} ({self.role})"

# ========== INSTALLATIONS ==========

class Installation(models.Model):
    TYPE_CHOICES = [
        ('Pompage', 'Pompage'),
        ('Eléctricité', 'Eléctricité'),  # Utiliser "Eléctricité" avec un "l" minuscule
    ]

    nom = models.CharField(max_length=100)
    localisation = models.CharField(max_length=255)
    type = models.CharField(max_length=100, choices=TYPE_CHOICES)
    seuil_critique = models.FloatField(default=0.0) 
    responsable = models.ForeignKey(Utilisateur, on_delete=models.SET_NULL, null=True)

    def __str__(self):
        return self.nom

# ========== CONSOMMATION ==========

# Dans models.py
class Consommation(models.Model):
    installation = models.ForeignKey(Installation, on_delete=models.CASCADE)
    date = models.DateTimeField()
    valeur = models.FloatField(default=0.0)

    def check_and_create_alerte(self):
        if self.valeur > self.installation.seuil_critique:
            message = f"Consommation anormale détectée : {self.valeur} kWh "
            # Créer une alerte
            alerte = Alerte.objects.create(
                installation=self.installation,
                message=message,
                datetime=self.date,
                est_validee=False  # L'alerte est créée non validée
            )

    def save(self, *args, **kwargs):
        is_new = self.pk is None
        super().save(*args, **kwargs)
        if is_new:
            self.check_and_create_alerte()

# ========== ALERTES ==========


# Dans models.py
def send_alert_email(subject, message, from_email, recipient_list):
    try:
        send_mail(subject, message, from_email, recipient_list, fail_silently=False)
    except Exception as e:
        print(f"Échec de l'envoi de l'email: {e}")
    
class Alerte(models.Model):
    installation = models.ForeignKey(Installation, on_delete=models.CASCADE, related_name='alertes')
    datetime = models.DateTimeField(default=timezone.now)
    message = models.TextField()
    est_validee = models.BooleanField(default=False)  # ✅ Ajout du champ

    def declencher_alerte(self):
        channel_layer = get_channel_layer()
        alerte_data = {
            'id': self.id,
            'installation': self.installation_id,
            'datetime': self.datetime.isoformat(),
            'message': self.message,
            'est_validee': self.est_validee
        }
        techs = Utilisateur.objects.filter(role='tech').exclude(email__isnull=True)
        recipient_list = [tech.email for tech in techs]
        # WebSocket push
        for tech in techs:
            group = f"alertes_{tech.role}_{tech.id}"
            async_to_sync(channel_layer.group_send)(
                group,
                {'type': 'nouvelle_alerte', 'alerte': alerte_data}
            )
        # Email push
        subject = "🔔 Nouvelle alerte REDAL"
        body = f"Installation: {self.installation.nom}\nMessage: {self.message}\nDate: {self.datetime}"
        send_alert_email(subject, body, settings.DEFAULT_FROM_EMAIL, recipient_list) 
        print(f"Tâche d’envoi d’email déclenchée ")

    def save(self, *args, **kwargs):
        is_new = self.pk is None
        super().save(*args, **kwargs)
        if is_new and self.est_validee:
            self.declencher_alerte()

    def __str__(self):
        return f"Alerte [{self.installation.nom}] à {self.datetime}"

class PasswordResetCode(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    code = models.CharField(max_length=6)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.user.email} - {self.code}"
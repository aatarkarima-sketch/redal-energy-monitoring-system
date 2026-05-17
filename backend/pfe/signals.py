from django.db.models.signals import post_save, post_delete
from django.dispatch import receiver
from .models import Alerte, Installation, Utilisateur, Consommation
from channels.layers import get_channel_layer
from asgiref.sync import async_to_sync
import json
from django.core.serializers.json import DjangoJSONEncoder
from django.core import serializers

@receiver(post_save, sender=Alerte)
def send_alerte_notification(sender, instance, created, **kwargs):
    if created:  # S'exécute uniquement pour les nouvelles alertes
        channel_layer = get_channel_layer()
        alerte_data = {
            "id": instance.id,
            "installation": instance.installation_id,  # ID de l'installation
            "datetime": instance.datetime.isoformat() if instance.datetime else "",
            "message": instance.message,
            "est_validee": instance.est_validee
        }
        async_to_sync(channel_layer.group_send)(
            "alertes_tech",  # Groupe pour techniciens et admins
            {
                "type": "nouvelle_alerte",
                "alerte": alerte_data
            }
        )
        # Si l'alerte est liée à un agent spécifique
        if instance.installation.responsable:
            async_to_sync(channel_layer.group_send)(
                f"alertes_agent_{instance.installation.responsable.id}",
                {
                    "type": "nouvelle_alerte",
                    "alerte": alerte_data
                }
            )

@receiver([post_save, post_delete], sender=Installation)
def broadcast_installation(sender, instance, created=None, **kwargs):
    layer = get_channel_layer()
    # Vérifie si le signal est post_delete pour déterminer l'action
    signal = kwargs.get('signal')
    action = "deleted" if signal is post_delete else ("created" if created else "updated")
    payload = {
        "action": action,
        "installation": json.loads(
            serializers.serialize("json", [instance], ensure_ascii=False)
        ) if action != "deleted" else {"id": instance.id}
    }

    async_to_sync(layer.group_send)(
        "installations",
        {"type": "installation_updated", "data": json.dumps(payload, cls=DjangoJSONEncoder)}
    )

@receiver([post_save, post_delete], sender=Utilisateur)
def broadcast_utilisateur(sender, instance, created=None, **kwargs):
    layer = get_channel_layer()
    # Vérifie si le signal est post_delete pour déterminer l'action
    signal = kwargs.get('signal')
    action = "deleted" if signal is post_delete else ("created" if created else "updated")
    payload = {
        "action": action,
        "utilisateur": {
            "id": instance.id,
            "nom": instance.nom,
            "email": instance.email,
            "role": instance.role
        } if action != "deleted" else {"id": instance.id}
    }
    async_to_sync(layer.group_send)(
        "utilisateurs",
        {"type": "utilisateur_updated", "data": json.dumps(payload, cls=DjangoJSONEncoder)}
    )

@receiver(post_save, sender=Consommation)
def broadcast_consommation(sender, instance, created, **kwargs):
    """
    Envoie à tous les clients connectés sur ws/consommations/
    chaque fois qu'une consommation est créée ou mise à jour.
    """
    layer = get_channel_layer()
    payload = {
        "installation": instance.installation_id,
        "date": instance.date.isoformat(),
        "valeur": instance.valeur,
    }
    async_to_sync(layer.group_send)(
        "consommations",
        {
            "type": "consommation_updated",
            # Sérialisation pour renvoyer un text_data valide
            "data": json.dumps(payload, cls=DjangoJSONEncoder)
        }
    )
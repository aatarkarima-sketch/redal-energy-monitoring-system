#consumers
import json
from channels.generic.websocket import AsyncWebsocketConsumer
from .models import Alerte, Utilisateur
from asgiref.sync import sync_to_async
from .models import Consommation
from django.core.serializers.json import DjangoJSONEncoder

class AlerteConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        user = self.scope["user"]
        if not user.is_authenticated:
            await self.close()
            return

        self.group_name = f"alertes_{user.role}_{user.id}"
        # Tous les techs et admins écoutent le même canal
        if user.role in ('tech', 'admin'):
            self.group_name = "alertes_tech"
        else:
            # Optionnel : groupe spécifique pour chaque agent
            self.group_name = f"alertes_agent_{user.id}"
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()
        
        try:
            await self.send_initial_alertes()
        except Exception as e:
            await self.send(text_data=json.dumps({
                "type": "error",
                "message": f"Erreur lors de la récupération des alertes initiales: {e}"
            }))
            await self.close()

    async def disconnect(self, close_code):
        await self.channel_layer.group_discard(self.group_name, self.channel_name)

    @sync_to_async
    def get_alertes_for_user(self, user):
        if user.role == 'tech' or user.role == 'admin':
            return list(Alerte.objects.all().order_by('-datetime')[:])
        elif user.role == 'agent':
            return list(Alerte.objects.filter(installation__responsable=user).order_by('-datetime')[:])
        

    async def send_initial_alertes(self):
        user = self.scope["user"]

        try:
            alertes = await self.get_alertes_for_user(user)

            alertes_data = [
                {
                    "id": alerte.id,
                    "installation": alerte.installation_id,
                    "datetime": alerte.datetime.isoformat() if alerte.datetime else "",
                    "message": alerte.message
                } for alerte in alertes
            ]

            await self.send(text_data=json.dumps({
                "type": "initial_alertes",
                "alertes": alertes_data
            }))
        except Exception as e:
            raise Exception(f"Erreur lors de la récupération des alertes: {e}")

    async def nouvelle_alerte(self, event):
        alerte_data = event["alerte"]
        print("[Consumer] nouvelle_alerte reçu:", event["alerte"])
        await self.send(text_data=json.dumps({
            "type": "nouvelle_alerte",
            "alerte": alerte_data
        }))



class ConsommationConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        # tout le monde écoute le même canal
        await self.channel_layer.group_add("consommations", self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        await self.channel_layer.group_discard("consommations", self.channel_name)

    async def consommation_updated(self, event):
        # envoie brute du JSON pré-serialisé
        await self.send(text_data=event["data"])

class InstallationConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        await self.channel_layer.group_add("installations", self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        await self.channel_layer.group_discard("installations", self.channel_name)

    async def installation_updated(self, event):
        # event contient action et données
        await self.send(text_data=event["data"])

class UtilisateurConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        await self.channel_layer.group_add("utilisateurs", self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        await self.channel_layer.group_discard("utilisateurs", self.channel_name)

    async def utilisateur_updated(self, event):
        await self.send(text_data=event["data"])
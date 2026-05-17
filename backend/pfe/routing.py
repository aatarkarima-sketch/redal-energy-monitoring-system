from django.urls import re_path
from .consumers import (
    AlerteConsumer,
    InstallationConsumer,
    ConsommationConsumer,
    UtilisateurConsumer
)
websocket_urlpatterns = [
    re_path(r'^ws/alertes/$', AlerteConsumer.as_asgi()),
    re_path(r"^ws/consommations/$",  ConsommationConsumer.as_asgi()),
    re_path(r"^ws/utilisateurs/$",   UtilisateurConsumer.as_asgi()),
    re_path(r"^ws/installations/$",  InstallationConsumer.as_asgi()),
]
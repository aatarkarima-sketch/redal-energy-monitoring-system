# pfe/apps.py
from django.apps import AppConfig

class PfeConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'pfe'

    def ready(self):
        import pfe.signals  # Importer les signaux
from django.core.management.commands import createsuperuser
from django.utils.translation import gettext_lazy as _

class Command(createsuperuser.Command):
    help = _('Create a superuser without requiring a username.')

    def add_arguments(self, parser):
        # Supprimer l'argument 'username' de la commande par défaut
        super().add_arguments(parser)
        parser.remove_argument('username')

    def handle(self, *args, **options):
        # Utilisez l'email comme identifiant principal
        email = options.get('email')
        if not email:
            email = input("Email (required): ")
        
        # Demander les autres informations requises
        options['username'] = email  # Utilisez l'email comme nom d'utilisateur
        super().handle(*args, **options)

from rest_framework import serializers
from .models import Utilisateur, Installation, Alerte, Consommation

class UtilisateurSerializer(serializers.ModelSerializer):
    class Meta:
        model = Utilisateur
        fields = ['id', 'nom', 'email', 'password', 'role']
        extra_kwargs = {
            'password': {'write_only': True, 'required': False},  # Rendre password optionnel
            'email': {'required': True},
            'nom': {'required': True},
            'role': {'required': True},
        }

    def create(self, validated_data):
        user = Utilisateur.objects.create_user(**validated_data)
        return user


class InstallationSerializer(serializers.ModelSerializer):
    responsable = UtilisateurSerializer(read_only=True)
    responsable_id = serializers.PrimaryKeyRelatedField(
        queryset=Utilisateur.objects.filter(role='agent'),
        source='responsable',
        write_only=True,
        allow_null=True
    )

    class Meta:
        model = Installation
        fields = ['id', 'nom', 'localisation', 'type', 'seuil_critique', 'responsable', 'responsable_id']

class AlerteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Alerte
        fields = ['id', 'installation', 'datetime', 'message','est_validee']

class ConsommationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Consommation
        fields = ['id', 'installation', 'date', 'valeur']

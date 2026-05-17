from rest_framework import permissions

class IsAdmin(permissions.BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role == 'admin'

class IsTechnicienReadOnly(permissions.BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role == 'tech' and request.method in permissions.SAFE_METHODS

class IsAgentOwnInstallationReadOnly(permissions.BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role == 'agent' and request.method in permissions.SAFE_METHODS

    def has_object_permission(self, request, view, obj):
        # L'agent ne voit que ses propres installations
        return obj.responsable == request.user


class IsAdminOrSelf(permissions.BasePermission):
    def has_permission(self, request, view):
        # Autoriser l'accès à la vue si l'utilisateur est authentifié
        return request.user and request.user.is_authenticated

    def has_object_permission(self, request, view, obj):
        # Autoriser GET pour l'utilisateur lui-même ou pour un admin
        if request.method in permissions.SAFE_METHODS:  # GET est une méthode sûre
            return request.user.role == 'admin' or obj == request.user
        # Autoriser POST, PUT, PATCH, DELETE uniquement pour les admins
        return request.user.role == 'admin'
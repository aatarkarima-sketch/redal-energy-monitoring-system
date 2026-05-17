import jwt
from urllib.parse import parse_qs
from django.conf import settings
from django.contrib.auth import get_user_model
from channels.db import database_sync_to_async
from channels.middleware import BaseMiddleware
from jwt.exceptions import InvalidTokenError


class JwtAuthMiddleware(BaseMiddleware):
    async def __call__(self, scope, receive, send):  # <-- ici deux underscores
        User = get_user_model()

        raw_qs = scope.get("query_string", b"").decode()
        token = parse_qs(raw_qs).get("token", [None])[0]
        if token:
            try:
                payload = jwt.decode(token, settings.SECRET_KEY, algorithms=["HS256"])
                user = await database_sync_to_async(User.objects.get)(id=payload["user_id"])
                scope["user"] = user
            except Exception as e:
                print("JWT middleware error:", e, "token:", repr(token))
        return await super().__call__(scope, receive, send)

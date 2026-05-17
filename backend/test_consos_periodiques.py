# test_consos_periodiques.py

import asyncio
import json
import random
import time
import requests
import websockets

# === CONFIGURATION ===
API_BASE = "http://localhost:8000"
WS_CONSO = "ws://localhost:8000/ws/consommations/?token={token}"
USER_EMAIL = "hananaytlhaj1@gmail.com"
USER_PASS = "hanane2004"
# IDs des installations que vous voulez "surdoser"
INSTALLATION_IDS = [7 , 8 , 9 , 13 , 14 , 15,  16 , 17 , 25 , 26 , 27 , 28 ]
INTERVAL = 5  # secondes entre chaque envoi

# === UTILS ===
def get_jwt_token():
    """Récupère un token JWT depuis l'endpoint login/"""
    resp = requests.post(f"{API_BASE}/login/", json={
        "email": USER_EMAIL,
        "password": USER_PASS
    })
    resp.raise_for_status()
    return resp.json().get("access")  # simplejwt utilise "access" pour le token

async def listen_consos(token):
    """Écoute en temps réel les consommations via WebSocket"""
    uri = WS_CONSO.format(token=token)
    async with websockets.connect(uri) as ws:
        print(f"[WS] connecté à /ws/consommations/")
        try:
            while True:
                msg = await ws.recv()
                data = json.loads(msg)
                print(f"[WS] reçu : {data}")
        except websockets.ConnectionClosed:
            print("[WS] connexion fermée")

async def send_consumptions_periodically(token):
    """Toutes les INTERVAL secondes, envoie une conso aléatoire par installation"""
    headers = {"Authorization": f"Bearer {token}"}
    while True:
        for inst_id in INSTALLATION_IDS:
            valeur = round(random.uniform(0, 3000), 2)  # ex. 0–200 kWh aléatoire
            payload = {
                "installation": inst_id,
                "date": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                "valeur": valeur
            }
            try:
                resp = requests.post(f"{API_BASE}/consommations/",
                                    headers=headers,
                                    json=payload)
                resp.raise_for_status()
                print(f"[POST] conso {valeur} kWh pour installation {inst_id}")
            except Exception as e:
                print(f"[ERROR] impossible de poster conso pour {inst_id} : {e}")
        await asyncio.sleep(INTERVAL)

async def main():
    token = get_jwt_token()
    # Lance en parallèle l'écoute WS et l'envoi périodique
    await asyncio.gather(
        listen_consos(token),
        send_consumptions_periodically(token)
    )

if __name__ == "__main__":
    asyncio.run(main())
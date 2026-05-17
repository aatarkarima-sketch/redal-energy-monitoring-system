import { Injectable, NgZone } from '@angular/core';
import { Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class WsService {
  constructor(private zone: NgZone) {}

  /**
   * Ouvre une connexion WebSocket sur /ws/{channel}/?token=...
   * @param channel Exemple: 'alertes', 'consommations', 'installations', 'utilisateurs'
   */
  connect(channel: string, token: string): Observable<any> {
    const url = `ws://localhost:8000/ws/${channel}/?token=${token}`; // Correction: utilisation de template literals avec backticks
    const socket = new WebSocket(url);

    return new Observable(observer => {
      socket.onmessage = ({ data }) => {
        this.zone.run(() => observer.next(JSON.parse(data)));
      };
      socket.onerror = (err) => { // Correction: ajout des parenthèses pour le paramètre
        this.zone.run(() => observer.error(err));
      };
      socket.onclose = () => {
        this.zone.run(() => observer.complete());
      };

      // À l'unsubscribe, ferme la socket
      return () => socket.close();
    }); // Correction: suppression des espaces insécables
  }
}
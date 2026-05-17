import { Injectable, NgZone } from '@angular/core';
import { Observable, Observer } from 'rxjs';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class AlerteWsService {
  private socket!: WebSocket;

  constructor(private auth: AuthService, private zone: NgZone) {}

  connect(): Observable<any> {
    return new Observable((obs: Observer<any>) => {
      const token = this.auth.token;
      this.socket = new WebSocket(`ws://localhost:8000/ws/alertes/?token=${token}`);
      this.socket.onopen = () => {
             console.log('✅ WebSocket connecté !');
         };
      this.socket.onmessage = msg => this.zone.run(() => obs.next(JSON.parse(msg.data)));
      
      this.socket.onerror   = err => obs.error(err);
      this.socket.onclose   = ()  => obs.complete();
      return () => this.socket.close();
    });
  }
}
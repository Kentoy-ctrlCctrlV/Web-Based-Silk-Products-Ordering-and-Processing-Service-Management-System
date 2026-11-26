import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { OrderRecord, OrderStatus } from '../models';

@Injectable({ providedIn: 'root' })
export class OrdersService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = 'http://127.0.0.1:4000/api/orders';

  list(): Observable<OrderRecord[]> {
    return this.http.get<OrderRecord[]>(this.apiUrl);
  }

  get(orderId: string): Observable<OrderRecord> {
    return this.http.get<OrderRecord>(`${this.apiUrl}/${encodeURIComponent(orderId)}`);
  }

  updateStatus(orderId: string, nextStatus: OrderStatus, note: string): Observable<OrderRecord> {
    return this.http.post<OrderRecord>(`${this.apiUrl}/${encodeURIComponent(orderId)}/status`, {
      nextStatus,
      note,
    });
  }
}

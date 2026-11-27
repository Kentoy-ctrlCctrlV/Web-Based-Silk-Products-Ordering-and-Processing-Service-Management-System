import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, timeout } from 'rxjs';

const requestTimeout = { first: 10_000 };

export interface MessageSummary {
  id: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  subject: string;
  createdAt: string;
  updatedAt: string;
  lastMessage: string;
}

export interface ConversationMessage {
  id: number;
  conversationId: string;
  senderId: string;
  senderRole: 'customer' | 'admin';
  senderName: string;
  body: string;
  createdAt: string;
}

export interface MessageThread extends MessageSummary {
  messages: ConversationMessage[];
}

@Injectable({ providedIn: 'root' })
export class MessagesService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = 'http://127.0.0.1:4000/api/messages';

  list(): Observable<MessageSummary[]> {
    return this.http.get<MessageSummary[]>(this.apiUrl).pipe(timeout(requestTimeout));
  }

  get(conversationId: string): Observable<MessageThread> {
    return this.http
      .get<MessageThread>(`${this.apiUrl}/${encodeURIComponent(conversationId)}`)
      .pipe(timeout(requestTimeout));
  }

  create(subject: string, message: string): Observable<MessageThread> {
    return this.http.post<MessageThread>(this.apiUrl, { subject, message }).pipe(timeout(requestTimeout));
  }

  reply(conversationId: string, message: string): Observable<MessageThread> {
    return this.http.post<MessageThread>(
      `${this.apiUrl}/${encodeURIComponent(conversationId)}/replies`,
      { message },
    ).pipe(timeout(requestTimeout));
  }
}

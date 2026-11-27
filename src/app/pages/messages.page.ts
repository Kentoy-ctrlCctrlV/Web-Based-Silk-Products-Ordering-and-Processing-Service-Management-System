import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TimeoutError, interval } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { DemoAuthService } from '../services/auth.service';
import { MessageSummary, MessageThread, MessagesService } from '../services/messages.service';

@Component({
  selector: 'app-messages-page',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="page-header">
      <div>
        <span class="eyebrow">{{ isAdmin ? 'Administrator inbox' : 'Customer support' }}</span>
        <h1>{{ isAdmin ? 'Customer inquiries' : 'Messages' }}</h1>
        <p class="intro">
          {{ isAdmin
            ? 'Respond to customer questions and follow up on their inquiries.'
            : 'Ask the administrator about products, orders, or other inquiries.' }}
        </p>
      </div>
      @if (!isAdmin) {
        <button class="btn btn-primary" type="button" (click)="startInquiry()">
          New inquiry
        </button>
      } @else {
        <button class="btn btn-secondary" type="button" (click)="loadConversations()">
          Refresh inbox
        </button>
      }
    </section>

    @if (errorMessage) {
      <div class="notice error-box" role="alert">{{ errorMessage }}</div>
    }
    @if (successMessage) {
      <div class="notice success-box" role="status">{{ successMessage }}</div>
    }

    <section class="messaging-layout" aria-label="Messaging">
      <aside class="conversation-panel" aria-label="Conversations">
        <h2>{{ isAdmin ? 'Inbox' : 'Your inquiries' }}</h2>
        @if (loading && conversations.length === 0) {
          <p class="muted" role="status">Loading conversations…</p>
        } @else if (conversations.length === 0) {
          <p class="muted">
            {{ isAdmin ? 'No customer inquiries yet.' : 'You have not started a conversation yet.' }}
          </p>
        } @else {
          <div class="conversation-list">
            @for (conversation of conversations; track conversation.id) {
              <button
                type="button"
                class="conversation-item"
                [class.selected]="selectedId === conversation.id && !isComposing"
                [attr.aria-current]="selectedId === conversation.id && !isComposing ? 'true' : null"
                (click)="selectConversation(conversation.id)">
                <span class="conversation-top">
                  <strong>{{ isAdmin ? conversation.customerName : conversation.subject }}</strong>
                  <time [attr.datetime]="conversation.updatedAt">
                    {{ conversation.updatedAt | date: 'MMM d' }}
                  </time>
                </span>
                @if (isAdmin) {
                  <span class="subject">{{ conversation.subject }}</span>
                }
                <span class="preview">{{ conversation.lastMessage }}</span>
              </button>
            }
          </div>
        }
      </aside>

      <div class="thread-panel">
        @if (isComposing) {
          <div class="thread-heading">
            <div>
              <span class="eyebrow">New conversation</span>
              <h2>Send an inquiry</h2>
            </div>
          </div>
          <form class="composer new-inquiry" (ngSubmit)="createInquiry()">
            <label for="inquiry-subject">Subject</label>
            <input
              id="inquiry-subject"
              name="subject"
              type="text"
              maxlength="120"
              required
              [(ngModel)]="subject"
              placeholder="What would you like to ask about?" />
            <label for="inquiry-message">Message</label>
            <textarea
              id="inquiry-message"
              name="message"
              rows="6"
              maxlength="5000"
              required
              [(ngModel)]="draftMessage"
              placeholder="Write your inquiry here…"></textarea>
            <div class="composer-footer">
              <span class="muted">Please do not include sensitive personal information.</span>
              <button class="btn btn-primary" type="submit" [disabled]="sending || !canCreate">
                {{ sending ? 'Sending…' : 'Send inquiry' }}
              </button>
            </div>
          </form>
        } @else if (currentThread) {
          <header class="thread-heading">
            <div>
              <span class="eyebrow">{{ isAdmin ? currentThread.customerName : 'Conversation' }}</span>
              <h2>{{ currentThread.subject }}</h2>
              @if (isAdmin) {
                <a class="customer-email" [href]="'mailto:' + currentThread.customerEmail">
                  {{ currentThread.customerEmail }}
                </a>
              }
            </div>
          </header>

          <div class="message-history" aria-live="polite" aria-label="Conversation messages">
            @for (message of currentThread.messages; track message.id) {
              <article class="message-row" [class.own-message]="message.senderId === currentUserId">
                <div class="message-bubble">
                  <div class="message-meta">
                    <strong>{{ message.senderId === currentUserId ? 'You' : message.senderName }}</strong>
                    <time [attr.datetime]="message.createdAt">
                      {{ message.createdAt | date: 'MMM d, y, h:mm a' }}
                    </time>
                  </div>
                  <p>{{ message.body }}</p>
                </div>
              </article>
            }
          </div>

          <form class="composer reply-composer" (ngSubmit)="sendReply()">
            <label for="reply-message">Reply</label>
            <textarea
              id="reply-message"
              name="reply"
              rows="3"
              maxlength="5000"
              required
              [(ngModel)]="replyMessage"
              [placeholder]="isAdmin ? 'Write a reply to the customer…' : 'Write a message to the administrator…'"></textarea>
            <div class="composer-footer">
              <span class="muted">Messages are visible to the customer and administrators.</span>
              <button class="btn btn-primary" type="submit" [disabled]="sending || !replyMessage.trim()">
                {{ sending ? 'Sending…' : 'Send reply' }}
              </button>
            </div>
          </form>
        } @else {
          <div class="empty-thread">
            <span class="empty-icon" aria-hidden="true">✉</span>
            <h2>{{ isAdmin ? 'Choose an inquiry' : 'Contact the administrator' }}</h2>
            <p>
              {{ isAdmin
                ? 'Select a conversation from the inbox to read and reply.'
                : 'Start a new inquiry to ask a question. Your conversation will appear here.' }}
            </p>
            @if (!isAdmin) {
              <button class="btn btn-primary" type="button" (click)="startInquiry()">Start an inquiry</button>
            }
          </div>
        }
      </div>
    </section>
  `,
  styles: [`
    :host { display: block; }
    .intro { margin: 0.65rem 0 0; color: var(--silk-muted); }
    .notice { margin-bottom: 1rem; padding: 0.8rem 1rem; border: 1px solid; border-radius: 0.75rem; }
    .messaging-layout {
      display: grid;
      grid-template-columns: minmax(250px, 0.34fr) minmax(0, 1fr);
      min-height: 610px;
      overflow: hidden;
      border: 1px solid var(--silk-border);
      border-radius: 1.15rem;
      background: var(--silk-surface);
      box-shadow: 0 12px 30px rgb(34 54 43 / 5%);
    }
    .conversation-panel {
      min-width: 0;
      padding: 1.2rem 0.8rem;
      border-right: 1px solid var(--silk-border);
      background: #fbfcfa;
    }
    .conversation-panel h2 { padding: 0 0.55rem 0.8rem; font-size: 1.1rem; }
    .muted { color: var(--silk-muted); font-size: 0.84rem; }
    .conversation-panel > .muted { padding: 0 0.55rem; }
    .conversation-list { display: grid; gap: 0.35rem; }
    .conversation-item {
      display: grid;
      width: 100%;
      gap: 0.32rem;
      padding: 0.8rem;
      border: 1px solid transparent;
      border-radius: 0.75rem;
      background: transparent;
      color: var(--silk-ink);
      text-align: left;
      cursor: pointer;
    }
    .conversation-item:hover { background: var(--silk-surface-soft); }
    .conversation-item.selected { border-color: #d3e2d7; background: var(--silk-forest-soft); }
    .conversation-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 0.5rem; }
    .conversation-top strong { overflow: hidden; color: var(--silk-forest-deep); text-overflow: ellipsis; white-space: nowrap; }
    .conversation-top time { flex: 0 0 auto; color: var(--silk-muted); font-size: 0.73rem; }
    .subject, .preview {
      overflow: hidden;
      color: var(--silk-muted);
      font-size: 0.8rem;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .thread-panel { display: flex; min-width: 0; flex-direction: column; }
    .thread-heading { padding: 1.25rem 1.5rem; border-bottom: 1px solid var(--silk-border); }
    .thread-heading h2 { font-size: 1.25rem; }
    .customer-email { display: inline-block; margin-top: 0.4rem; font-size: 0.83rem; }
    .message-history {
      display: flex;
      min-height: 300px;
      flex: 1 1 auto;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.9rem;
      overflow-y: auto;
      padding: 1.25rem 1.5rem;
      background: linear-gradient(180deg, #fff, #fcfdfb);
    }
    .message-row { display: flex; width: 100%; justify-content: flex-start; }
    .message-row.own-message { justify-content: flex-end; }
    .message-bubble {
      max-width: min(80%, 620px);
      padding: 0.75rem 0.9rem;
      border: 1px solid var(--silk-border);
      border-radius: 0.9rem 0.9rem 0.9rem 0.2rem;
      background: #f7f9f6;
      overflow-wrap: anywhere;
    }
    .own-message .message-bubble { border-color: #d3e2d7; border-radius: 0.9rem 0.9rem 0.2rem 0.9rem; background: var(--silk-forest-soft); }
    .message-meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.5rem; color: var(--silk-muted); font-size: 0.75rem; }
    .message-meta strong { color: var(--silk-forest-deep); }
    .message-bubble p { margin: 0.35rem 0 0; white-space: pre-wrap; }
    .composer { display: grid; gap: 0.55rem; padding: 1rem 1.5rem 1.25rem; border-top: 1px solid var(--silk-border); }
    .new-inquiry { padding-top: 1.5rem; border-top: 0; }
    .composer label { color: var(--silk-ink); font-size: 0.88rem; font-weight: 700; }
    .composer input, .composer textarea { width: 100%; padding: 0.75rem 0.85rem; border: 1px solid var(--silk-border-strong); border-radius: 0.7rem; }
    .composer textarea { resize: vertical; }
    .composer-footer { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
    .empty-thread { display: grid; flex: 1; align-content: center; justify-items: center; padding: 2rem; text-align: center; }
    .empty-thread h2 { margin: 0.6rem 0; font-size: 1.3rem; }
    .empty-thread p { max-width: 420px; color: var(--silk-muted); }
    .empty-icon { display: grid; width: 3.2rem; height: 3.2rem; place-items: center; border-radius: 50%; background: var(--silk-forest-soft); color: var(--silk-forest); font-size: 1.4rem; }
    @media (max-width: 760px) {
      .messaging-layout { grid-template-columns: 1fr; min-height: 0; }
      .conversation-panel { border-right: 0; border-bottom: 1px solid var(--silk-border); }
      .conversation-list { max-height: 220px; overflow-y: auto; }
      .thread-panel { min-height: 430px; }
      .message-history { min-height: 230px; padding: 1rem; }
      .thread-heading, .composer { padding-right: 1rem; padding-left: 1rem; }
    }
    @media (max-width: 480px) {
      .composer-footer { align-items: stretch; flex-direction: column; }
      .composer-footer .btn { width: 100%; }
      .message-bubble { max-width: 92%; }
    }
  `],
})
export class MessagesPage implements OnInit {
  private readonly messagesService = inject(MessagesService);
  private readonly authService = inject(DemoAuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private listRequestInFlight = false;
  private threadRequestSequence = 0;

  conversations: MessageSummary[] = [];
  currentThread: MessageThread | null = null;
  selectedId: string | null = null;
  subject = '';
  draftMessage = '';
  replyMessage = '';
  isComposing = false;
  loading = true;
  sending = false;
  errorMessage = '';
  successMessage = '';

  get isAdmin(): boolean {
    return this.authService.currentUser?.role === 'admin';
  }

  get currentUserId(): string | null {
    return this.authService.currentUser?.id ?? null;
  }

  get canCreate(): boolean {
    return this.subject.trim().length >= 3 && this.draftMessage.trim().length > 0;
  }

  ngOnInit(): void {
    this.loadConversations();
    interval(3000)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (!this.sending) this.loadConversations(true);
      });
  }

  loadConversations(silent = false): void {
    if (this.listRequestInFlight) return;
    this.listRequestInFlight = true;
    if (!silent) {
      this.loading = true;
      this.errorMessage = '';
    }
    this.messagesService.list().subscribe({
      next: (conversations) => {
        this.listRequestInFlight = false;
        this.conversations = conversations;
        this.loading = false;
        if (silent) this.errorMessage = '';
        if (!this.isComposing) {
          if (this.selectedId && conversations.some((item) => item.id === this.selectedId)) {
            this.loadThread(this.selectedId, silent);
          } else if (conversations.length > 0) {
            this.selectConversation(conversations[0].id, silent);
          } else {
            this.selectedId = null;
            this.currentThread = null;
          }
        }
        this.changeDetector.markForCheck();
      },
      error: (error: HttpErrorResponse) => {
        this.listRequestInFlight = false;
        this.loading = false;
        this.errorMessage = this.errorText(error, 'Could not load messages.');
        this.changeDetector.markForCheck();
      },
    });
  }

  startInquiry(): void {
    this.isComposing = true;
    this.currentThread = null;
    this.errorMessage = '';
    this.successMessage = '';
    this.subject = '';
    this.draftMessage = '';
  }

  selectConversation(conversationId: string, silent = false): void {
    this.selectedId = conversationId;
    this.isComposing = false;
    this.successMessage = '';
    this.loadThread(conversationId, silent);
  }

  createInquiry(): void {
    if (!this.canCreate || this.sending) return;
    this.sending = true;
    this.errorMessage = '';
    this.messagesService.create(this.subject.trim(), this.draftMessage.trim()).subscribe({
      next: (thread) => {
        this.sending = false;
        this.currentThread = thread;
        this.selectedId = thread.id;
        this.isComposing = false;
        this.draftMessage = '';
        this.subject = '';
        this.successMessage = 'Your inquiry has been sent.';
        this.changeDetector.markForCheck();
        this.loadConversations(true);
      },
      error: (error: HttpErrorResponse) => {
        this.sending = false;
        this.errorMessage = this.errorText(error, 'Could not send your inquiry.');
        this.changeDetector.markForCheck();
      },
    });
  }

  sendReply(): void {
    if (!this.selectedId || !this.replyMessage.trim() || this.sending) return;
    this.sending = true;
    this.errorMessage = '';
    this.messagesService.reply(this.selectedId, this.replyMessage.trim()).subscribe({
      next: (thread) => {
        this.sending = false;
        this.currentThread = thread;
        this.replyMessage = '';
        this.successMessage = 'Your message has been sent.';
        this.changeDetector.markForCheck();
        this.loadConversations(true);
      },
      error: (error: HttpErrorResponse) => {
        this.sending = false;
        this.errorMessage = this.errorText(error, 'Could not send your message.');
        this.changeDetector.markForCheck();
      },
    });
  }

  private loadThread(conversationId: string, silent: boolean): void {
    const requestSequence = ++this.threadRequestSequence;
    this.messagesService.get(conversationId).subscribe({
      next: (thread) => {
        if (requestSequence === this.threadRequestSequence && this.selectedId === conversationId) {
          this.currentThread = thread;
          this.changeDetector.markForCheck();
        }
      },
      error: (error: HttpErrorResponse) => {
        if (requestSequence === this.threadRequestSequence && !silent) {
          this.errorMessage = this.errorText(error, 'Could not load this conversation.');
          this.changeDetector.markForCheck();
        }
      },
    });
  }

  private errorText(error: unknown, fallback: string): string {
    if (error instanceof TimeoutError) return 'The server took too long to respond. Please try again.';
    if (error instanceof HttpErrorResponse && typeof error.error?.error === 'string') {
      return error.error.error;
    }
    return fallback;
  }
}

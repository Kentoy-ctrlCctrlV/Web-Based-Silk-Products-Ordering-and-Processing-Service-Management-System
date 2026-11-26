import { CommonModule } from '@angular/common';
import { AfterViewInit, ChangeDetectorRef, Component, ElementRef, inject, NgZone, OnInit, ViewChild } from '@angular/core';
import { FormBuilder, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

import { DemoAuthService } from '../services/auth.service';
import { SilkMartDemoService } from '../services/demo-store.service';
import { CartItem, CustomerRegistrationInput, OrderRecord, OrderStatus, Product } from '../models';
import { OrdersService } from '../services/orders.service';

@Component({
  selector: 'app-landing-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <section class="hero">
      <div class="hero-copy">
        <span class="eyebrow">Textile marketplace</span>
        <h1>SilkMart helps teams manage orders, stock, and delivery planning.</h1>
        <p>
          A streamlined platform for monitoring customer orders, preferred delivery windows,
          silk product inventory, and cocoon records in a trustworthy operations workflow.
        </p>
        <div class="cta-row">
          <a class="btn btn-primary" routerLink="/catalog">Browse catalog</a>
          <a class="btn btn-secondary" routerLink="/login">Customer sign in</a>
        </div>
      </div>
      <div class="hero-card">
        <div class="card-surface">
          <div class="status-pill">Operations</div>
          <h3>Operational snapshot</h3>
          <div class="metric-columns">
            <div>
              <strong>{{ summary.pending }}</strong>
              <span>Pending orders</span>
            </div>
            <div>
              <strong>{{ summary.lowStock }}</strong>
              <span>Low stock</span>
            </div>
            <div>
              <strong>{{ summary.upcomingDeliveries }}</strong>
              <span>Upcoming</span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="feature-block">
      <div class="section-header">
        <span class="eyebrow">Catalog status</span>
        <h2>Featured silk products</h2>
      </div>
      @if (catalogLoading) {
        <div class="empty-state">Loading published products...</div>
      } @else if (catalogError) {
        <div class="empty-state">{{ catalogError }}</div>
      } @else if (featuredProducts.length === 0) {
        <div class="empty-state">
          No products are currently published in the catalog.
        </div>
      } @else {
        <div class="product-grid">
          @for (product of featuredProducts; track product.id) {
            <article class="product-card">
              <img [src]="product.image || '/favicon.ico.png'" [alt]="product.name" />
              <div class="product-body">
                <div class="tag-row">
                  <span>{{ product.category }}</span>
                  <span>{{ product.status }}</span>
                </div>
                <h3>{{ product.name }}</h3>
                <p>{{ product.description }}</p>
                <div class="product-meta">
                  <strong>{{ product.price !== null ? '₱' + (product.price | number: '1.2-2') : 'Price not published' }}</strong>
                  <a [routerLink]="['/catalog', product.id]">Details</a>
                </div>
              </div>
            </article>
          }
        </div>
      }
    </section>

    <section class="info-grid">
      <article class="info-panel">
        <span class="eyebrow">How ordering works</span>
        <h3>Simple, transparent customer flow</h3>
        <ol>
          <li>Browse products and confirm availability.</li>
          <li>Submit a request with a preferred delivery window.</li>
          <li>Staff confirm, reject, or reschedule with a reason.</li>
          <li>Track the latest status updates and schedule.</li>
        </ol>
      </article>
      <article class="info-panel">
        <span class="eyebrow">Operational focus</span>
        <h3>Built around silk supply workflows</h3>
        <ul>
          <li>Product inventory and low-stock monitoring</li>
          <li>Silkworm batch record tracking</li>
          <li>Cocoon records and quality notes</li>
          <li>Delivery scheduling and customer updates</li>
        </ul>
      </article>
    </section>
  `,
  styles: [`
    .hero {
      display: grid;
      grid-template-columns: minmax(0, 1.2fr) minmax(320px, 0.8fr);
      gap: clamp(2rem, 6vw, 5rem);
      align-items: center;
      padding: clamp(2rem, 5vw, 4rem) 0 1.5rem;
    }
    .hero-copy h1 {
      max-width: 13ch;
      margin: 0.55rem 0 1rem;
      color: var(--silk-forest-deep);
      font-size: clamp(2.5rem, 5vw, 4.1rem);
      letter-spacing: -0.05em;
      line-height: 1.04;
    }
    .hero-copy > p {
      max-width: 58ch;
      color: var(--silk-muted);
      font-size: 1.05rem;
      line-height: 1.75;
    }
    .cta-row {
      display: flex;
      gap: 0.7rem;
      margin-top: 1.5rem;
      flex-wrap: wrap;
    }
    .hero-card .card-surface {
      padding: clamp(1.3rem, 3vw, 2rem);
      border: 1px solid rgb(255 255 255 / 12%);
      border-radius: 1.4rem;
      background: linear-gradient(145deg, #315f47, #1d4332);
      box-shadow: 0 22px 50px rgb(34 66 47 / 18%);
      color: white;
    }
    .hero-card h3 {
      margin: 1rem 0 0;
      color: white;
      font-size: 1.3rem;
    }
    .status-pill {
      display: inline-flex;
      padding: 0.35rem 0.65rem;
      border: 1px solid rgb(255 255 255 / 22%);
      border-radius: 999px;
      background: rgb(255 255 255 / 10%);
      color: #e8d7a8;
      font-size: 0.72rem;
      font-weight: 750;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .metric-columns {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 0.65rem;
      margin-top: 1rem;
    }
    .metric-columns div {
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
      padding: 0.85rem 0.7rem;
      border: 1px solid rgb(255 255 255 / 13%);
      border-radius: 0.8rem;
      background: rgb(255 255 255 / 9%);
    }
    .metric-columns strong {
      color: white;
      font-size: 1.75rem;
      line-height: 1;
    }
    .metric-columns span {
      color: rgb(255 255 255 / 78%);
      font-size: 0.75rem;
    }
    .feature-block, .info-grid {
      margin-top: clamp(2.5rem, 5vw, 4rem);
    }
    .feature-block .section-header {
      align-items: end;
      margin-bottom: 1.2rem;
    }
    @media (max-width: 720px) {
      .feature-block .section-header {
        align-items: flex-start;
        flex-direction: column;
        gap: 0.3rem;
      }
    }
    .product-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
      gap: 1rem;
    }
    .product-card {
      border: 1px solid var(--silk-border);
      border-radius: 1rem;
      background: var(--silk-surface);
      box-shadow: 0 5px 18px rgb(36 57 43 / 5%);
      overflow: hidden;
      transition: transform 160ms ease, box-shadow 160ms ease;
    }
    .product-card:hover {
      transform: translateY(-3px);
      box-shadow: 0 12px 28px rgb(36 57 43 / 10%);
    }
    .product-card img {
      width: 100%;
      height: 210px;
      object-fit: cover;
      display: block;
      background: var(--silk-surface-soft);
    }
    .product-body {
      padding: 1.15rem;
    }
    .tag-row, .product-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.7rem;
    }
    .tag-row {
      margin-bottom: 0.75rem;
      color: var(--silk-muted);
      font-size: 0.74rem;
    }
    .product-body h3 {
      margin-bottom: 0.45rem;
      font-size: 1.12rem;
    }
    .product-body p {
      color: var(--silk-muted);
      font-size: 0.9rem;
      line-height: 1.6;
    }
    .product-meta strong {
      color: var(--silk-forest);
    }
    .product-meta a {
      font-size: 0.88rem;
      font-weight: 750;
    }
    .info-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1rem;
    }
    .info-panel {
      padding: 1.35rem;
      border: 1px solid var(--silk-border);
      border-radius: 1rem;
      background: var(--silk-surface);
      box-shadow: 0 5px 18px rgb(36 57 43 / 4%);
    }
    .info-panel h3 {
      margin-bottom: 0.4rem;
      font-size: 1.15rem;
    }
    .info-panel ol, .info-panel ul {
      margin: 1rem 0 0;
      padding-left: 1.2rem;
      color: var(--silk-muted);
      line-height: 1.9;
    }
    @media (max-width: 800px) {
      .hero, .info-grid {
        grid-template-columns: 1fr;
      }
      .hero-card { max-width: 520px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .product-card { transition: none; }
      .product-card:hover { transform: none; }
    }
  `],
})
export class LandingPage implements OnInit {
  private readonly store = inject(SilkMartDemoService);
  private readonly http = inject(HttpClient);
  private readonly changeDetector = inject(ChangeDetectorRef);
  readonly summary = this.store.getDashboardSummary();
  featuredProducts: Product[] = [];
  catalogLoading = true;
  catalogError = '';

  ngOnInit(): void {
    this.http.get<Product[]>('http://127.0.0.1:4000/api/catalog').subscribe({
      next: (products) => {
        this.featuredProducts = products.slice(0, 3);
        this.catalogLoading = false;
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.catalogError = 'Unable to load products right now.';
        this.catalogLoading = false;
        this.changeDetector.markForCheck();
      },
    });
  }
}

@Component({
  selector: 'app-catalog-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <section class="page-header">
      <div>
        <span class="eyebrow">Catalog</span>
        <h1>Available silk products</h1>
      </div>
      <a class="btn btn-primary" routerLink="/checkout">Create order</a>
    </section>

    <div class="filter-row">
      <label class="search-control">
        <span>Search products</span>
        <input [(ngModel)]="searchTerm" placeholder="Name, category, or description" />
      </label>
      <span class="product-count">{{ filteredProducts.length }} {{ filteredProducts.length === 1 ? 'product' : 'products' }}</span>
    </div>

    @if (isLoading) {
      <div class="empty-state">Loading published products...</div>
    } @else if (loadError) {
      <div class="empty-state">{{ loadError }}</div>
    } @else if (filteredProducts.length === 0) {
      <div class="empty-state">No products match your search.</div>
    } @else {
      <div class="product-grid large">
        @for (product of filteredProducts; track product.id) {
          <article class="product-card">
            <div class="product-image-frame">
              <img [src]="product.image || '/favicon.ico.png'" [alt]="product.name" loading="lazy" />
            </div>
            <div class="product-body">
              <span class="product-category">{{ product.category }}</span>
              <h3>{{ product.name }}</h3>
              <p class="product-description">{{ product.description }}</p>
              <div class="product-meta">
                <div class="product-price">
                  <strong>{{ product.price !== null ? ('₱' + (product.price | number: '1.2-2')) : 'Price on request' }}</strong>
                  @if (product.price !== null) { <small>per {{ product.unit }}</small> }
                </div>
                <span class="product-stock">
                  {{ product.availability !== null ? (product.availability + ' available') : 'Availability on request' }}
                </span>
              </div>
              <a class="product-action" [routerLink]="['/catalog', product.id]">View product details</a>
            </div>
          </article>
        }
      </div>
    }
  `,
  styles: [`
    .filter-row {
      display: flex;
      align-items: end;
      justify-content: space-between;
      gap: 1rem;
      margin: 1rem 0 1.2rem;
    }
    .search-control {
      display: grid;
      gap: 0.4rem;
      width: min(100%, 520px);
      color: #594728;
      font-size: 0.88rem;
      font-weight: 650;
    }
    .search-control input {
      width: 100%;
      border: 1px solid #d6c69d;
      border-radius: 8px;
      padding: 0.75rem 0.9rem;
      font: inherit;
      background: #fffef7;
      color: #302719;
    }
    .search-control input:focus-visible {
      outline: 3px solid rgba(155, 117, 53, 0.25);
      border-color: #9b7535;
    }
    .product-count {
      color: #746342;
      font-size: 0.9rem;
    }
    .product-card {
      display: flex;
      flex-direction: column;
      min-width: 0;
      height: 100%;
      overflow: hidden;
      border: 1px solid #ded2b4;
      border-radius: 10px;
      background: #fffef8;
      box-shadow: 0 2px 8px rgba(72, 53, 25, 0.07);
      transition: border-color 160ms ease, box-shadow 160ms ease, transform 160ms ease;
    }
    .product-card:hover,
    .product-card:focus-within {
      border-color: #9b7535;
      box-shadow: 0 8px 18px rgba(72, 53, 25, 0.12);
      transform: translateY(-1px);
    }
    .product-image-frame {
      width: 100%;
      aspect-ratio: 16 / 9;
      overflow: hidden;
      border-bottom: 1px solid #ebe2ce;
      background: #f7f3e7;
    }
    .product-image-frame img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
      transition: transform 200ms ease;
    }
    .product-card:hover .product-image-frame img {
      transform: scale(1.025);
    }
    .product-body {
      display: flex;
      flex: 1;
      flex-direction: column;
      padding: 1rem;
    }
    .product-category {
      align-self: flex-start;
      margin-bottom: 0.55rem;
      padding: 0.22rem 0.5rem;
      border-radius: 4px;
      background: #f5efd9;
      color: #725a2d;
      font-size: 0.74rem;
      font-weight: 650;
    }
    .product-body h3 {
      margin-bottom: 0.4rem;
      color: #302719;
      font-size: 1.08rem;
      line-height: 1.35;
    }
    .product-description {
      flex: 1;
      min-height: calc(1.5em * 3);
      margin-bottom: 0.85rem;
      overflow: hidden;
      color: #5e513a;
      line-height: 1.5;
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 3;
      line-clamp: 3;
    }
    .product-meta {
      display: flex;
      align-items: end;
      justify-content: space-between;
      gap: 0.5rem;
      padding-top: 0.75rem;
      border-top: 1px solid #eee7d7;
    }
    .product-price {
      display: grid;
      gap: 0.15rem;
    }
    .product-price strong {
      color: #563d1e;
      font-size: 1.12rem;
    }
    .product-price small,
    .product-stock {
      color: #766849;
      font-size: 0.78rem;
    }
    .product-stock {
      text-align: right;
    }
    .product-action {
      display: flex;
      justify-content: center;
      margin-top: 0.85rem;
      padding: 0.65rem 0.8rem;
      border: 1px solid #765923;
      border-radius: 6px;
      background: #765923;
      color: #fffef8;
      font-weight: 700;
      font-size: 0.9rem;
      transition: background-color 160ms ease;
    }
    .product-action:hover {
      background: #5e461d;
    }
    .product-grid.large {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      align-items: stretch;
      gap: 1.25rem;
    }
    @media (prefers-reduced-motion: reduce) {
      .product-card,
      .product-image-frame img,
      .product-action { transition: none; }
      .product-card:hover,
      .product-card:focus-within {
        transform: none;
      }
      .product-card:hover .product-image-frame img { transform: none; }
    }
    @media (max-width: 760px) {
      .product-grid.large { grid-template-columns: 1fr; }
      .filter-row { align-items: stretch; flex-direction: column; }
    }
  `],
})
export class CatalogPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly changeDetector = inject(ChangeDetectorRef);
  products: Product[] = [];
  isLoading = true;
  loadError = '';
  searchTerm = '';

  ngOnInit(): void {
    this.http.get<Product[]>('http://127.0.0.1:4000/api/catalog').subscribe({
      next: (products) => {
        this.products = products;
        this.isLoading = false;
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.loadError = 'Unable to load products right now.';
        this.isLoading = false;
        this.changeDetector.markForCheck();
      },
    });
  }

  get filteredProducts(): Product[] {
    const term = this.searchTerm.trim().toLowerCase();
    const items = this.products;
    if (!term) {
      return items;
    }
    return items.filter((product) =>
      product.name.toLowerCase().includes(term) ||
      product.category.toLowerCase().includes(term) ||
      product.description.toLowerCase().includes(term),
    );
  }
}

@Component({
  selector: 'app-catalog-management-page',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  template: `
    <section class="page-header">
      <div>
        <span class="eyebrow">Catalog administration</span>
        <h1>Review and publish approved product records</h1>
      </div>
    </section>

    <div class="catalog-admin-layout">
      <section class="panel">
        <h3>New draft record</h3>
        <form [formGroup]="catalogForm" (ngSubmit)="saveDraft()">
          <div class="field-grid">
            <label>Product name <input formControlName="name" /></label>
            <label>Category <input formControlName="category" /></label>
            <label>Unit <input formControlName="unit" /></label>
            <label>Price <input type="number" formControlName="price" min="0" step="0.01" /></label>
            <label>Availability <input type="number" formControlName="availability" min="0" /></label>
            <label>Low stock threshold <input type="number" formControlName="lowStockThreshold" min="0" /></label>
          </div>

          <label>Description <textarea formControlName="description"></textarea></label>
          <label>
            Product photo
            <input type="file" accept="image/jpeg,image/png,image/webp" (change)="onImageSelected($event)" />
          </label>
          @if (imagePreview) {
            <img class="image-preview" [src]="imagePreview" alt="Selected product preview" />
          }
          <label>Official source URL <input formControlName="sourceUrl" placeholder="https://ptri.dost.gov.ph/..." /></label>
          <label>Price evidence or status <textarea formControlName="priceEvidence"></textarea></label>
          <label>Photo source URL or staff note <input formControlName="photoSourceUrl" /></label>
          <label>Verification notes <textarea formControlName="sourceNotes"></textarea></label>
          <label>Verified by <input formControlName="verifiedBy" /></label>

          @if (errorMessage) { <div class="error-box" role="alert">{{ errorMessage }}</div> }
          @if (successMessage) { <div class="success-box" role="status">{{ successMessage }}</div> }
          <div class="action-row">
            <button class="btn btn-primary" type="submit" [disabled]="isSaving || isUploadingImage || catalogForm.invalid">
              {{ isSaving ? 'Saving...' : 'Save draft' }}
            </button>
            @if (isUploadingImage) { <span>Uploading photo...</span> }
          </div>
        </form>
      </section>

      <section class="panel">
        <h3>Staff review queue</h3>
        @if (isLoadingDrafts) {
          <div class="empty-state">Loading catalog records...</div>
        } @else if (drafts.length === 0) {
          <div class="empty-state">No draft or unverified catalog records are pending review.</div>
        } @else {
          @for (item of drafts; track item.id) {
            <article class="draft-card">
              <div class="draft-header">
                <strong>{{ item.name }}</strong>
                <span [class]="'status-badge status-' + item.status.toLowerCase()">{{ item.status }}</span>
              </div>
              <p>{{ item.description }}</p>
              <ul>
                <li>Price: {{ item.price !== null ? '₱' + item.price.toFixed(2) : 'Price not published' }}</li>
                <li>Source: {{ item.sourceUrl || 'Not yet recorded' }}</li>
                <li>Photo: {{ item.photoStatus }}</li>
                <li>Verified by: {{ item.verifiedBy || 'Awaiting review' }}</li>
              </ul>
              <div class="action-row">
                <button class="btn btn-primary" type="button" (click)="publish(item.id)">Publish</button>
                <button class="btn btn-secondary" type="button" (click)="archive(item.id)">Archive</button>
              </div>
            </article>
          }
        }
      </section>
    </div>
  `,
  styles: [`
    .catalog-admin-layout {
      display: grid;
      grid-template-columns: 1.2fr 0.8fr;
      gap: 1rem;
    }
    .panel {
      background: rgba(255,255,255,0.82);
      border: 1px solid rgba(49,88,62,0.12);
      border-radius: 18px;
      padding: 1rem 1.1rem;
    }
    .field-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.8rem;
    }
    form {
      display: flex;
      flex-direction: column;
      gap: 0.9rem;
    }
    label {
      display: flex;
      flex-direction: column;
      gap: 0.45rem;
      font-weight: 600;
    }
    input, textarea {
      background: white;
      border: 1px solid rgba(48,83,66,0.2);
      border-radius: 12px;
      padding: 0.8rem 0.9rem;
      font: inherit;
    }
    textarea {
      min-height: 110px;
      resize: vertical;
    }
    .image-preview {
      width: 100%;
      max-height: 240px;
      object-fit: contain;
      border: 1px solid rgba(48,83,66,0.16);
      border-radius: 12px;
      background: #f4f8fb;
    }
    .error-box, .success-box {
      padding: 0.8rem 0.9rem;
      border-radius: 10px;
    }
    .error-box {
      color: #8a261b;
      border: 1px solid #e8b8b2;
      background: #fff3f1;
    }
    .success-box {
      color: #285d38;
      border: 1px solid #b6d2b8;
      background: #f0f8ef;
    }
    .draft-card {
      border: 1px solid rgba(49,88,62,0.12);
      border-radius: 14px;
      padding: 0.9rem;
      margin-top: 0.8rem;
      background: #f9f7f3;
    }
    .draft-header {
      display: flex;
      justify-content: space-between;
      gap: 0.8rem;
      align-items: center;
    }
    .action-row {
      display: flex;
      gap: 0.8rem;
      margin-top: 1rem;
      flex-wrap: wrap;
    }
    @media (max-width: 860px) {
      .catalog-admin-layout, .field-grid {
        grid-template-columns: 1fr;
      }
    }
  `],
})
export class CatalogManagementPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly changeDetector = inject(ChangeDetectorRef);
  drafts: Product[] = [];
  isLoadingDrafts = true;
  isSaving = false;
  isUploadingImage = false;
  errorMessage = '';
  successMessage = '';
  imagePreview = '';
  uploadedImageUrl = '';

  readonly catalogForm = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    category: new FormControl('Raw materials', { nonNullable: true, validators: [Validators.required] }),
    description: new FormControl('Awaiting verification notes.', { nonNullable: true, validators: [Validators.required] }),
    unit: new FormControl('kg', { nonNullable: true, validators: [Validators.required] }),
    price: new FormControl<number | null>(null),
    availability: new FormControl<number | null>(null),
    lowStockThreshold: new FormControl<number | null>(null),
    sourceUrl: new FormControl('', { nonNullable: true }),
    priceEvidence: new FormControl('Price pending PTRI confirmation.', { nonNullable: true }),
    photoSourceUrl: new FormControl('', { nonNullable: true }),
    sourceNotes: new FormControl('Awaiting authorized verification record.', { nonNullable: true }),
    verifiedBy: new FormControl('', { nonNullable: true }),
  });

  ngOnInit(): void {
    this.loadDrafts();
  }

  private loadDrafts(): void {
    this.http.get<Product[]>('http://127.0.0.1:4000/api/catalog').subscribe({
      next: (items) => {
        this.drafts = items.filter((item) => item.status !== 'published' && !item.isArchived);
        this.isLoadingDrafts = false;
        this.changeDetector.markForCheck();
      },
      error: (error) => {
        this.errorMessage = error.error?.error ?? 'Unable to load catalog records.';
        this.isLoadingDrafts = false;
        this.changeDetector.markForCheck();
      },
    });
  }

  onImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    if (!['image/jpeg','image/png','image/webp'].includes(file.type)) {
      this.errorMessage = 'Only JPG, PNG, and WebP images are allowed.';
      input.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      this.errorMessage = 'Image must be 5 MB or smaller.';
      input.value = '';
      return;
    }

    this.errorMessage = '';
    this.successMessage = '';
    this.isUploadingImage = true;
    const reader = new FileReader();
    reader.onload = () => this.imagePreview = String(reader.result);
    reader.readAsDataURL(file);

    const formData = new FormData();
    formData.append('image',file);
    this.http.post<{url:string}>('http://127.0.0.1:4000/api/catalog/upload-image',formData)
      .subscribe({
        next:(result)=>{
          this.uploadedImageUrl=result.url;
          this.isUploadingImage=false;
          this.changeDetector.markForCheck();
        },
        error:(error)=>{
          this.errorMessage=error.error?.error??'Image upload failed.';
          this.isUploadingImage=false;
          this.changeDetector.markForCheck();
        },
      });
  }

  async saveDraft(): Promise<void> {
    if (this.catalogForm.invalid || this.isSaving || this.isUploadingImage) {
      this.catalogForm.markAllAsTouched();
      return;
    }
    const value = this.catalogForm.getRawValue();
    this.isSaving = true;
    this.errorMessage = '';
    this.successMessage = '';
    try {
      const saved = await firstValueFrom(this.http.post<Product>('http://127.0.0.1:4000/api/catalog',{
        name:value.name.trim(),
        category:value.category.trim(),
        description:value.description.trim(),
        unit:value.unit.trim(),
        price:value.price,
        availability:value.availability,
        lowStockThreshold:value.lowStockThreshold,
        image:this.uploadedImageUrl||null,
        sourceUrl:value.sourceUrl.trim(),
        priceEvidence:value.priceEvidence,
        photoSourceUrl:value.photoSourceUrl.trim()||this.uploadedImageUrl,
        sourceNotes:value.sourceNotes,
        verifiedBy:value.verifiedBy.trim(),
      }));
      this.drafts = [saved,...this.drafts];
      this.successMessage = 'Draft saved successfully.';
      this.catalogForm.reset({
        name:'',category:'Raw materials',description:'Awaiting verification notes.',unit:'kg',
        price:null,availability:null,lowStockThreshold:null,sourceUrl:'',
        priceEvidence:'Price pending PTRI confirmation.',photoSourceUrl:'',
        sourceNotes:'Awaiting authorized verification record.',verifiedBy:'',
      });
      this.imagePreview = '';
      this.uploadedImageUrl = '';
      this.changeDetector.markForCheck();
    } catch (error: any) {
      this.errorMessage = error?.error?.error ?? 'Unable to save draft. Check your connection and try again.';
    } finally {
      this.isSaving = false;
      this.changeDetector.markForCheck();
    }
  }

  publish(itemId: string): void {
    this.http.post<Product>(`http://127.0.0.1:4000/api/catalog/${encodeURIComponent(itemId)}/publish`,{}).subscribe({
      next:()=>{
        this.drafts=this.drafts.filter((item)=>item.id!==itemId);
        this.changeDetector.markForCheck();
      },
      error:(error)=>{
        this.errorMessage=error.error?.error??'Unable to publish catalog item.';
        this.changeDetector.markForCheck();
      },
    });
  }

  archive(itemId: string): void {
    this.http.post<Product>(`http://127.0.0.1:4000/api/catalog/${encodeURIComponent(itemId)}/archive`,{}).subscribe({
      next:()=>{
        this.drafts=this.drafts.filter((item)=>item.id!==itemId);
        this.changeDetector.markForCheck();
      },
      error:(error)=>{
        this.errorMessage=error.error?.error??'Unable to archive catalog item.';
        this.changeDetector.markForCheck();
      },
    });
  }
}

@Component({
  selector: 'app-catalog-detail-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    @if (isLoading) {
      <div class="empty-state">Loading product...</div>
    } @else if (loadError) {
      <div class="empty-state">{{ loadError }}</div>
    } @else if (product) {
      <section class="detail-layout">
        <img [src]="product.image || '/favicon.ico.png'" [alt]="product.name" />
        <div class="detail-copy">
          <span class="eyebrow">{{ product.category }}</span>
          <h1>{{ product.name }}</h1>
          <p>{{ product.description }}</p>
          <div class="detail-metrics">
            <div><strong>{{ product.availability ?? 'On request' }}</strong><span>Available</span></div>
            <div><strong>{{ product.price !== null ? ('₱' + (product.price | number: '1.2-2')) : 'Price on request' }}</strong><span>Unit price</span></div>
            <div><strong>{{ product.unit }}</strong><span>Unit</span></div>
          </div>
          @if (loginPrompt) {
            <div class="login-prompt" role="status">
              Sign in with a customer account to add products to your cart.
              <a routerLink="/login">Sign in</a>
            </div>
          }
          @if (cartMessage) { <div class="cart-message" role="status">{{ cartMessage }}</div> }
          @if (cartError) { <div class="error-box" role="alert">{{ cartError }}</div> }
          <div class="cta-row">
            <button class="btn btn-primary" type="button" (click)="addToCart()" [disabled]="isAddingToCart || product.price === null">
              {{ isAddingToCart ? 'Adding...' : 'Add to cart' }}
            </button>
            <a class="btn btn-secondary" routerLink="/checkout">Go to cart</a>
            <a class="btn btn-secondary" routerLink="/catalog">Back to catalog</a>
          </div>
        </div>
      </section>
    } @else {
      <div class="empty-state">Product not found.</div>
    }
  `,
  styles: [`
    .detail-layout {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 2rem;
      align-items: center;
    }
    .detail-layout img {
      width: 100%;
      height: 440px;
      object-fit: cover;
      border-radius: 24px;
      box-shadow: 0 18px 28px rgba(58,83,65,0.15);
    }
    .detail-metrics {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 1rem;
      margin: 1.3rem 0;
    }
    .detail-metrics div {
      background: #f5f2ea;
      border-radius: 12px;
      padding: 0.8rem 0.75rem;
      display: flex;
      flex-direction: column;
      gap: 0.2rem;
    }
    .login-prompt, .cart-message, .error-box {
      margin: 0.8rem 0;
      padding: 0.8rem 0.9rem;
      border-radius: 8px;
    }
    .login-prompt {
      background: #f7f0dc;
      border: 1px solid #d6c69d;
    }
    .login-prompt a { font-weight: 700; text-decoration: underline; }
    .cart-message { background: #eef6e9; color: #315d31; }
    .error-box { background: #fff2f0; color: #a33819; }
    @media (max-width: 760px) {
      .detail-layout { grid-template-columns: 1fr; }
    }
  `],
})
export class CatalogDetailPage implements OnInit {
  private readonly authService = inject(DemoAuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly http = inject(HttpClient);
  private readonly changeDetector = inject(ChangeDetectorRef);
  product: Product | null = null;
  isLoading = true;
  loadError = '';
  loginPrompt = false;
  isAddingToCart = false;
  cartMessage = '';
  cartError = '';

  ngOnInit(): void {
    const id = this.route.snapshot.params['id'];
    this.http.get<Product>(`http://127.0.0.1:4000/api/catalog/${encodeURIComponent(id)}`).subscribe({
      next: (product) => {
        this.product = product;
        this.isLoading = false;
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.loadError = 'This product is not available in the published catalog.';
        this.isLoading = false;
        this.changeDetector.markForCheck();
      },
    });
  }

  async addToCart(): Promise<void> {
    const user = this.authService.currentUser;
    if (!user) {
      this.loginPrompt = true;
      return;
    }
    if (user.role !== 'customer') {
      this.cartError = 'A customer account is required to purchase products.';
      return;
    }
    if (!this.product || this.product.price === null) {
      this.cartError = 'This product is not available to order at the moment.';
      return;
    }

    this.isAddingToCart = true;
    this.cartError = '';
    this.cartMessage = '';
    try {
      const currentCart = await firstValueFrom(this.http.get<CartItem[]>('http://127.0.0.1:4000/api/cart'));
      const existingQuantity = currentCart.find((item) => item.product_id === this.product!.id)?.quantity ?? 0;
      await firstValueFrom(this.http.put<CartItem[]>(`http://127.0.0.1:4000/api/cart/${encodeURIComponent(this.product.id)}`, {
        quantity: existingQuantity + 1,
      }));
      this.cartMessage = `${this.product.name} was added to your cart.`;
      this.loginPrompt = false;
    } catch (error: any) {
      this.cartError = error?.error?.error ?? 'Unable to add this product to your cart.';
    } finally {
      this.isAddingToCart = false;
      this.changeDetector.markForCheck();
    }
  }
}

@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  template: `
    <section class="auth-layout">
      <div class="auth-panel">
        <span class="eyebrow">Secure institutional access</span>
        <h1>Sign in to SilkMart</h1>
        <div #googleButton class="google-button"></div>
        @if (googleSetupMessage) {
          <p class="google-status" role="status">{{ googleSetupMessage }}</p>
        }
        <div class="auth-divider"><span>or continue with password</span></div>
        <form [formGroup]="loginForm" (ngSubmit)="signIn()">
          <label>
            Email
            <input formControlName="email" type="email" placeholder="customer@demo.com" />
          </label>
          <label>
            Password
            <input formControlName="password" type="password" placeholder="customer123 or staff123" />
          </label>
          @if (errorMessage) {<div class="error-box">{{ errorMessage }}</div>}
          <button class="btn btn-primary full" type="submit" [disabled]="loginForm.invalid">Sign in</button>
        </form>
        <p class="auth-switch">New to SilkMart? <a routerLink="/signup">Create a customer account</a></p>
      </div>
      <div class="auth-panel alt-panel">
        <span class="eyebrow">Account access</span>
        <h2>Institutional marketplace</h2>
        <p>
          Use an approved Google account or an account provisioned by the system administrator.
          Access to purchasing and account records is verified by the server.
        </p>
      </div>
    </section>
  `,
  styles: [`
    .auth-layout {
      display: grid;
      grid-template-columns: 1.1fr 0.9fr;
      gap: 1.2rem;
      margin-top: 1rem;
    }
    .auth-panel {
      background: rgba(255,255,255,0.84);
      border-radius: 22px;
      border: 1px solid rgba(60,85,66,0.1);
      padding: 1.5rem;
    }
    .alt-panel { background: linear-gradient(180deg, #f5f0e7, #edf4ef); }
    form {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      margin-top: 1rem;
    }
    label {
      display: flex;
      flex-direction: column;
      gap: 0.45rem;
      font-weight: 600;
    }
    input {
      border: 1px solid rgba(58,86,66,0.2);
      border-radius: 12px;
      padding: 0.8rem 0.9rem;
      font: inherit;
      background: white;
    }
    .error-box {
      background: #fff2f0;
      color: #a33819;
      border: 1px solid rgba(163, 56, 25, 0.12);
      border-radius: 10px;
      padding: 0.8rem 0.9rem;
    }
    .google-button {
      display: flex;
      justify-content: center;
      min-height: 44px;
      margin: 1.2rem 0 0.8rem;
    }
    .google-status {
      color: #526b5d;
      font-size: 0.88rem;
      margin: 0.5rem 0 1rem;
    }
    .demo-actions {
      display: flex;
      gap: 0.8rem;
      flex-wrap: wrap;
      margin-top: 1rem;
    }
    @media (max-width: 780px) { .auth-layout { grid-template-columns: 1fr; } }
  `],
})
export class LoginPage implements AfterViewInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(DemoAuthService);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  private readonly zone = inject(NgZone);
  @ViewChild('googleButton', { static: true }) private readonly googleButton!: ElementRef<HTMLDivElement>;

  readonly loginForm: FormGroup = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  errorMessage = '';
  googleSetupMessage = 'Checking Google sign-in configuration…';

  ngAfterViewInit(): void {
    void this.configureGoogleSignIn();
  }

  async signIn(): Promise<void> {
    if (this.loginForm.invalid) {
      return;
    }

    try {
      const user = await this.authService.signIn(this.loginForm.value.email, this.loginForm.value.password);
      this.router.navigateByUrl(user.role === 'customer' ? '/customer' : '/staff');
    } catch {
      this.errorMessage = 'Incorrect email or password.';
    }
  }

  private async configureGoogleSignIn(): Promise<void> {
    try {
      const config = await firstValueFrom(this.http.get<{clientId:string;enabled:boolean}>('http://127.0.0.1:4000/api/auth/google/config'));
      if (!config.enabled || !config.clientId) {
        this.googleSetupMessage = 'Google sign-in is not configured. Set GOOGLE_CLIENT_ID and AUTHORIZED_GOOGLE_DOMAINS on the server.';
        return;
      }
      await this.waitForGoogleIdentity();
      const googleIdentity = (globalThis as any).google?.accounts?.id;
      if (!googleIdentity) throw new Error('Google Identity Services did not load.');
      googleIdentity.initialize({
        client_id: config.clientId,
        callback: (response: { credential: string }) => void this.completeGoogleSignIn(response.credential),
      });
      googleIdentity.renderButton(this.googleButton.nativeElement, {
        theme: 'outline', size: 'large', text: 'continue_with', shape: 'rectangular', width: 320,
      });
      this.googleSetupMessage = '';
    } catch {
      this.googleSetupMessage = 'Google sign-in could not be initialized. Check the API server and Google configuration.';
    }
  }

  private async waitForGoogleIdentity(): Promise<void> {
    if ((globalThis as any).google?.accounts?.id) return;
    const script = document.querySelector<HTMLScriptElement>('script[src="https://accounts.google.com/gsi/client"]');
    if (!script) throw new Error('Google Identity Services script is missing.');
    await new Promise<void>((resolve, reject) => {
      script.addEventListener('load', () => resolve(), { once: true });
      script.addEventListener('error', () => reject(new Error('Google Identity Services failed to load.')), { once: true });
    });
  }

  private async completeGoogleSignIn(credential: string): Promise<void> {
    try {
      const user = await this.authService.signInWithGoogle(credential);
      await this.zone.run(() => this.router.navigateByUrl(user.role === 'customer' ? '/customer' : '/staff'));
    } catch (error: any) {
      this.zone.run(() => this.errorMessage = error?.error?.error ?? 'Google sign-in was not authorized.');
    }
  }
}

@Component({
  selector: 'app-sign-up-page',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  template: `
    <section class="signup-shell">
      <header class="signup-heading">
        <span class="eyebrow">Customer registration</span>
        <h1>Create your account</h1>
        <p>Save your company details once, then review them at checkout whenever you order.</p>
      </header>

      <form class="signup-form" [formGroup]="registrationForm" (ngSubmit)="register()">
        <fieldset>
          <legend>Your account</legend>
          <div class="field-grid">
            <label>
              Full name
              <input formControlName="name" autocomplete="name" required />
            </label>
            <label>
              Email address
              <input formControlName="email" type="email" autocomplete="email" required />
            </label>
          </div>
          <label>
            Password
            <input formControlName="password" type="password" autocomplete="new-password" minlength="8" required />
            <small>Use at least 8 characters.</small>
          </label>
        </fieldset>

        <fieldset>
          <legend>Company details</legend>
          <label>
            Company name
            <input formControlName="companyName" autocomplete="organization" required />
          </label>
          <label>
            Company address
            <textarea formControlName="companyAddress" autocomplete="street-address" rows="3" required></textarea>
          </label>
          <div class="field-grid">
            <label>
              Company email
              <input formControlName="companyEmail" type="email" autocomplete="email" required />
            </label>
            <label>
              Company phone
              <input formControlName="companyPhone" type="tel" autocomplete="tel" required />
            </label>
          </div>
        </fieldset>

        @if (errorMessage) { <div class="error-box" role="alert">{{ errorMessage }}</div> }
        <button class="btn btn-primary full" type="submit" [disabled]="registrationForm.invalid || isSubmitting">
          {{ isSubmitting ? 'Creating account...' : 'Create customer account' }}
        </button>
        <p class="auth-switch">Already registered? <a routerLink="/login">Sign in</a></p>
        <p class="account-note">Customer registration does not grant staff or administrator access.</p>
      </form>
    </section>
  `,
  styles: [`
    .signup-shell {
      width: min(100%, 760px);
      margin: 0 auto;
      padding: clamp(1.25rem, 4vw, 2.5rem);
      border: 1px solid var(--silk-border);
      border-radius: 1.25rem;
      background: var(--silk-surface);
      box-shadow: 0 12px 36px rgb(36 57 43 / 7%);
    }
    .signup-heading { margin-bottom: 1.5rem; }
    .signup-heading p { max-width: 58ch; margin: 0.75rem 0 0; color: var(--silk-muted); }
    .signup-form, fieldset { display: grid; gap: 1rem; }
    fieldset {
      min-width: 0;
      margin: 0;
      padding: 1.15rem;
      border: 1px solid var(--silk-border);
      border-radius: 0.9rem;
    }
    legend { padding: 0 0.45rem; color: var(--silk-forest); font-weight: 750; }
    .field-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.9rem; }
    label { display: grid; gap: 0.4rem; color: var(--silk-ink); font-size: 0.9rem; font-weight: 650; }
    input, textarea {
      width: 100%;
      padding: 0.75rem 0.85rem;
      border: 1px solid var(--silk-border-strong);
      border-radius: 0.65rem;
      background: var(--silk-surface);
      color: var(--silk-ink);
    }
    textarea { resize: vertical; }
    label small, .account-note { color: var(--silk-muted); font-size: 0.8rem; font-weight: 400; }
    .auth-switch, .account-note { margin: 0; text-align: center; }
    .auth-switch a { color: var(--silk-forest); font-weight: 750; text-decoration: underline; text-underline-offset: 0.15em; }
    @media (max-width: 600px) {
      .field-grid { grid-template-columns: 1fr; }
      fieldset { padding: 1rem; }
    }
  `],
})
export class SignUpPage {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(DemoAuthService);
  private readonly router = inject(Router);

  readonly registrationForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(128)]],
    companyName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(160)]],
    companyAddress: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(500)]],
    companyEmail: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    companyPhone: ['', [Validators.required, Validators.minLength(7), Validators.maxLength(32)]],
  });
  isSubmitting = false;
  errorMessage = '';

  async register(): Promise<void> {
    if (this.registrationForm.invalid || this.isSubmitting) {
      this.registrationForm.markAllAsTouched();
      return;
    }
    this.isSubmitting = true;
    this.errorMessage = '';
    try {
      const input: CustomerRegistrationInput = this.registrationForm.getRawValue();
      await this.authService.signUp(input);
      await this.router.navigateByUrl('/customer');
    } catch (error: unknown) {
      this.errorMessage = error instanceof HttpErrorResponse
        ? error.error?.error ?? 'Unable to create your account. Please try again.'
        : 'Unable to create your account. Please try again.';
    } finally {
      this.isSubmitting = false;
    }
  }
}

@Component({
  selector: 'app-checkout-page',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  template: `
    <section class="checkout-header">
      <div>
        <span class="eyebrow">Customer checkout</span>
        <h1>Your cart and company details</h1>
      </div>
      <a class="btn btn-secondary" routerLink="/catalog">Continue shopping</a>
    </section>

    @if (successOrderId) {
      <div class="order-success" role="status">
        <h2>Order request submitted</h2>
        <p>Reference: <strong>{{ successOrderId }}</strong>. Staff will review the order and confirm availability and delivery.</p>
        <a class="btn btn-primary" [routerLink]="['/customer/order', successOrderId]">Track this order</a>
        <a class="btn btn-primary" routerLink="/catalog">Browse more products</a>
      </div>
    }

    @if (isLoadingCart) {
      <div class="empty-state">Loading your cart...</div>
    } @else if (cartItems.length === 0) {
      <div class="empty-state">
        <h2>Your cart is empty</h2>
        <p>Browse the catalog and add products to start an order.</p>
        <a class="btn btn-primary" routerLink="/catalog">Browse catalog</a>
      </div>
    } @else {
      <section class="checkout-layout">
        <div class="checkout-card">
          <h2>Items in your cart</h2>
          <div class="cart-items">
            @for (item of cartItems; track item.product_id) {
              <article class="cart-item">
                <img [src]="item.image || '/favicon.ico.png'" [alt]="item.name" />
                <div class="cart-item-info">
                  <span class="cart-category">{{ item.category }}</span>
                  <h3>{{ item.name }}</h3>
                  <p>{{ item.description }}</p>
                  <strong>{{ item.price !== null ? ('₱' + (item.price | number: '1.2-2')) : 'Price on request' }} / {{ item.unit }}</strong>
                </div>
                <div class="cart-item-controls">
                  <div class="qty-controls" [attr.aria-label]="'Quantity for ' + item.name">
                    <button type="button" [disabled]="item.quantity <= 1 || updatingProductId === item.product_id" (click)="updateQuantity(item, item.quantity - 1)" aria-label="Decrease quantity">−</button>
                    <span>{{ item.quantity }}</span>
                    <button type="button" [disabled]="updatingProductId === item.product_id" (click)="updateQuantity(item, item.quantity + 1)" aria-label="Increase quantity">+</button>
                  </div>
                  <button type="button" class="remove-item" [disabled]="updatingProductId === item.product_id" (click)="updateQuantity(item, 0)">Remove</button>
                  <strong>{{ item.price !== null ? ('₱' + (item.price * item.quantity | number: '1.2-2')) : 'Price on request' }}</strong>
                </div>
              </article>
            }
          </div>
          <div class="order-summary">
            <span>Products</span><strong>{{ totalItems }}</strong>
            <span>Estimated total</span><strong>₱{{ totalAmount | number: '1.2-2' }}</strong>
          </div>
        </div>

        <div class="checkout-card">
          <form [formGroup]="orderForm" (ngSubmit)="submitOrder()">
            <section class="company-fields">
              <h2>Company information</h2>
              <label>Company name <input formControlName="companyName" autocomplete="organization" required /></label>
              <label>Company address <textarea formControlName="companyAddress" autocomplete="street-address" required></textarea></label>
              <div class="field-grid">
                <label>Contact person <input formControlName="companyContactName" autocomplete="name" required /></label>
                <label>Company email <input formControlName="companyEmail" type="email" autocomplete="email" required /></label>
                <label>Company phone <input formControlName="companyPhone" type="tel" autocomplete="tel" required /></label>
                <label>Delivery location <input formControlName="deliveryLocation" required /></label>
              </div>
            </section>
            <label>
              Preferred delivery date and time
              <input formControlName="requestedDeliveryDate" type="datetime-local" required />
            </label>
            <label>Order notes <textarea formControlName="notes" placeholder="Product specifications or delivery instructions"></textarea></label>
            @if (hasUnpricedItems) {
              <p class="small-note">An item in your cart has no published price. Please contact the seller before placing this order.</p>
            }
            <p class="small-note">The requested delivery time is subject to staff confirmation. This checkout submits an order request; it does not process a payment.</p>
            @if (errorMessage) { <div class="error-box" role="alert">{{ errorMessage }}</div> }
            <button class="btn btn-primary full" type="submit"
              [disabled]="orderForm.invalid || totalItems === 0 || isSubmitting || hasUnpricedItems">
              {{ isSubmitting ? 'Submitting...' : 'Submit order request' }}
            </button>
          </form>
        </div>
      </section>
    }
  `,
  styles: [`
    .checkout-header {
      display: flex;
      align-items: end;
      justify-content: space-between;
      gap: 1rem;
      margin-bottom: 1.2rem;
    }
    .checkout-layout {
      display: grid;
      grid-template-columns: 1.15fr 0.85fr;
      gap: 1.2rem;
      align-items: start;
    }
    .checkout-card {
      background: #fffef8;
      border-radius: 10px;
      border: 1px solid #ded2b4;
      padding: 1.25rem;
    }
    .cart-items {
      display: flex;
      flex-direction: column;
      gap: 0.9rem;
      margin-top: 1rem;
    }
    .cart-item {
      display: grid;
      grid-template-columns: 92px minmax(0, 1fr) auto;
      gap: 0.9rem;
      align-items: center;
      padding: 0.85rem 0;
      border-bottom: 1px solid #eee7d7;
    }
    .cart-item > img {
      width: 92px;
      height: 82px;
      object-fit: cover;
      border-radius: 6px;
      background: #f7f3e7;
    }
    .cart-category { color: #78633d; font-size: 0.76rem; }
    .cart-item-info h3 { margin: 0.2rem 0; font-size: 1rem; }
    .cart-item-info p {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      line-clamp: 2;
      overflow: hidden;
      margin: 0.3rem 0;
      color: #61553e;
      font-size: 0.86rem;
      line-height: 1.45;
    }
    .cart-item-info > strong, .cart-item-controls > strong { color: #563d1e; font-size: 0.88rem; }
    .cart-item-controls { display: grid; justify-items: end; gap: 0.4rem; }
    .qty-controls {
      display: flex;
      align-items: center;
      gap: 0.65rem;
    }
    .qty-controls button {
      width: 30px;
      height: 30px;
      border-radius: 4px;
      border: 1px solid #d6c69d;
      background: #fffef8;
      cursor: pointer;
    }
    .qty-controls button:disabled, .remove-item:disabled { opacity: 0.5; cursor: not-allowed; }
    .remove-item {
      padding: 0;
      border: 0;
      background: transparent;
      color: #8a3528;
      text-decoration: underline;
      cursor: pointer;
    }
    form {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .company-fields { display: grid; gap: 0.85rem; }
    .company-fields h2 { font-size: 1.3rem; }
    .field-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.8rem;
    }
    label { display: grid; gap: 0.4rem; font-weight: 600; color: #594728; }
    input, textarea {
      width: 100%;
      border: 1px solid #d6c69d;
      border-radius: 6px;
      padding: 0.75rem 0.8rem;
      font: inherit;
      background: #fffefb;
      color: #302719;
    }
    textarea { min-height: 100px; resize: vertical; }
    .order-summary {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 0.4rem 1rem;
      margin-top: 1rem;
      background: #f7f0dc;
      border: 1px solid #e6d8b5;
      border-radius: 6px;
      padding: 0.8rem 0.9rem;
    }
    .small-note {
      color: #68583a;
      font-size: 0.88rem;
      margin: 0;
    }
    .error-box {
      background: #fff2f0;
      color: #a33819;
      border: 1px solid #e8b8b2;
      padding: 0.8rem 0.9rem;
      border-radius: 6px;
    }
    .order-success {
      margin: 0 0 1.2rem;
      padding: 1.2rem;
      border: 1px solid #a9c5a0;
      border-radius: 8px;
      background: #f0f7e9;
      color: #2f5130;
    }
    @media (max-width: 780px) {
      .checkout-layout { grid-template-columns: 1fr; }
      .cart-item { grid-template-columns: 76px minmax(0, 1fr); align-items: start; }
      .cart-item > img { width: 76px; height: 72px; }
      .cart-item-controls { grid-column: 2; justify-items: start; grid-template-columns: auto auto; align-items: center; }
      .field-grid { grid-template-columns: 1fr; }
      .checkout-header { align-items: start; flex-direction: column; }
    }
  `],
})
export class CheckoutPage implements OnInit {
  private readonly authService = inject(DemoAuthService);
  private readonly http = inject(HttpClient);
  private readonly fb = inject(FormBuilder);
  private readonly changeDetector = inject(ChangeDetectorRef);
  cartItems: CartItem[] = [];
  isLoadingCart = true;
  isSubmitting = false;
  updatingProductId: string | null = null;
  errorMessage = '';
  successOrderId = '';

  readonly orderForm: FormGroup = this.fb.group({
    companyName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(160)]],
    companyAddress: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(500)]],
    companyContactName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    companyEmail: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    companyPhone: ['', [Validators.required, Validators.minLength(7), Validators.maxLength(32)]],
    deliveryLocation: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(500)]],
    requestedDeliveryDate: ['', Validators.required],
    notes: [''],
  });

  ngOnInit(): void {
    const user = this.authService.currentUser;
    if (user) {
      this.orderForm.patchValue({
        companyName: user.companyName ?? '',
        companyAddress: user.companyAddress ?? '',
        companyContactName: user.companyContactName || user.name,
        companyEmail: user.companyEmail || user.email,
        companyPhone: user.companyPhone || user.phone,
        deliveryLocation: user.companyAddress || user.address,
      });
    }
    this.loadCart();
  }

  private loadCart(): void {
    this.http.get<CartItem[]>('http://127.0.0.1:4000/api/cart').subscribe({
      next: (items) => {
        this.cartItems = items;
        this.isLoadingCart = false;
        this.changeDetector.markForCheck();
      },
      error: (error) => {
        this.errorMessage = error.error?.error ?? 'Unable to load your cart.';
        this.isLoadingCart = false;
        this.changeDetector.markForCheck();
      },
    });
  }

  get totalItems(): number {
    return this.cartItems.reduce((sum, item) => sum + item.quantity, 0);
  }

  get totalAmount(): number {
    return this.cartItems.reduce((sum, item) => sum + (item.price ?? 0) * item.quantity, 0);
  }

  get hasUnpricedItems(): boolean {
    return this.cartItems.some((item) => item.price === null);
  }

  updateQuantity(item: CartItem, quantity: number): void {
    if (this.updatingProductId) return;
    this.updatingProductId = item.product_id;
    this.errorMessage = '';
    this.http.put<CartItem[]>(`http://127.0.0.1:4000/api/cart/${encodeURIComponent(item.product_id)}`, { quantity })
      .subscribe({
        next: (items) => {
          this.cartItems = items;
          this.updatingProductId = null;
          this.changeDetector.markForCheck();
        },
        error: (error) => {
          this.errorMessage = error.error?.error ?? 'Unable to update cart quantity.';
          this.updatingProductId = null;
          this.changeDetector.markForCheck();
        },
      });
  }

  async submitOrder(): Promise<void> {
    if (this.orderForm.invalid || this.totalItems === 0 || this.hasUnpricedItems || this.isSubmitting) {
      this.orderForm.markAllAsTouched();
      return;
    }
    const form = this.orderForm.getRawValue();
    this.isSubmitting = true;
    this.errorMessage = '';
    try {
      const response = await firstValueFrom(this.http.post<{ id: string }>('http://127.0.0.1:4000/api/orders', {
        companyName: form.companyName.trim(),
        companyAddress: form.companyAddress.trim(),
        companyContactName: form.companyContactName.trim(),
        companyEmail: form.companyEmail.trim(),
        companyPhone: form.companyPhone.trim(),
        deliveryLocation: form.deliveryLocation.trim(),
        requestedDeliveryDate: new Date(form.requestedDeliveryDate).toISOString(),
        notes: form.notes.trim(),
      }));
      this.successOrderId = response.id;
      this.cartItems = [];
    } catch (error: any) {
      this.errorMessage = error?.error?.error ?? 'Unable to submit the order. Please try again.';
    } finally {
      this.isSubmitting = false;
      this.changeDetector.markForCheck();
    }
  }
}

@Component({
  selector: 'app-customer-dashboard-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <section class="page-header">
      <div>
        <span class="eyebrow">Customer</span>
        <h1>Welcome {{ currentUser?.name }}</h1>
      </div>
      <a class="btn btn-primary" routerLink="/checkout">Submit order</a>
    </section>

    <div class="stats-grid">
      <div class="stats-card"><span>Open requests</span><strong>{{ openOrders }}</strong></div>
      <div class="stats-card"><span>Confirmed</span><strong>{{ confirmedOrders }}</strong></div>
      <div class="stats-card"><span>Next requested date</span><strong>{{ nextDeliveryLabel }}</strong></div>
    </div>

    <div class="boxed-section">
      <div class="section-header compact">
        <h2>Recent orders</h2>
      </div>
      @if (isLoading) {
        <div class="empty-state">Loading your orders...</div>
      } @else if (errorMessage) {
        <div class="empty-state" role="alert">{{ errorMessage }}</div>
      } @else if (orders.length === 0) {
        <div class="empty-state">You have not submitted any orders yet.</div>
      } @else {
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Status</th>
                <th>Preferred date</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              @for (order of orders; track order.id) {
                <tr>
                  <td>{{ order.id }}</td>
                  <td><span [class]="'status-badge status-' + order.status.toLowerCase()">{{ order.status }}</span></td>
                  <td>{{ order.requestedDeliveryDate | date: 'MMM d, y, h:mm a' }}</td>
                  <td><a [routerLink]="['/customer/order', order.id]">Track order</a></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>
  `,
  styles: [`
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 1rem;
      margin-bottom: 1.2rem;
    }
    .stats-card {
      background: rgba(255,255,255,0.8);
      border: 1px solid rgba(48,90,62,0.12);
      border-radius: 16px;
      padding: 1rem;
    }
    .stats-card span { display: block; color: #687a6d; }
    .stats-card strong {
      display: block;
      font-size: 1.7rem;
      margin-top: 0.4rem;
    }
    .boxed-section {
      background: rgba(255,255,255,0.82);
      border-radius: 18px;
      padding: 1rem 1.2rem;
      border: 1px solid rgba(49,88,62,0.12);
    }
    @media (max-width: 760px) { .stats-grid { grid-template-columns: 1fr; } }
  `],
})
export class CustomerDashboardPage implements OnInit {
  private readonly authService = inject(DemoAuthService);
  private readonly ordersService = inject(OrdersService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  readonly currentUser = this.authService.currentUser;
  orders: OrderRecord[] = [];
  isLoading = true;
  errorMessage = '';

  ngOnInit(): void {
    this.ordersService.list().subscribe({
      next: (orders) => {
        this.orders = orders;
        this.isLoading = false;
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.errorMessage = 'Unable to load your orders. Please try again.';
        this.isLoading = false;
        this.changeDetector.markForCheck();
      },
    });
  }

  get openOrders(): number {
    return this.orders.filter((order) => order.status !== 'Completed' && order.status !== 'Rejected' && order.status !== 'Cancelled').length;
  }

  get confirmedOrders(): number {
    return this.orders.filter((order) => ['Confirmed', 'Processing', 'Ready', 'Scheduled'].includes(order.status)).length;
  }

  get nextDeliveryLabel(): string {
    const next = this.orders
      .filter((order) => !['Completed', 'Rejected', 'Cancelled'].includes(order.status))
      .sort((a, b) => new Date(a.requestedDeliveryDate).getTime() - new Date(b.requestedDeliveryDate).getTime())[0];

    return next ? new Date(next.requestedDeliveryDate).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : 'TBD';
  }
}

@Component({
  selector: 'app-customer-order-detail-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    @if (isLoading) {
      <div class="empty-state">Loading order details...</div>
    } @else if (errorMessage) {
      <div class="empty-state" role="alert">{{ errorMessage }}</div>
    } @else if (order) {
      <section class="detail-shell">
        <div class="header-row">
          <div>
            <span class="eyebrow">Order detail</span>
            <h1>{{ order.id }}</h1>
          </div>
          <span [class]="'status-badge status-' + order.status.toLowerCase()">{{ order.status }}</span>
        </div>
        <a class="back-link" routerLink="/customer">Back to my orders</a>

        <div class="detail-grid">
          <div class="panel">
            <h3>Order summary</h3>
            <ul class="info-list">
              <li><span>Company</span><strong>{{ order.companyName || 'Not provided' }}</strong></li>
              <li><span>Contact person</span><strong>{{ order.companyContactName || currentCustomerName }}</strong></li>
              <li><span>Company email</span><strong>{{ order.companyEmail || 'Not provided' }}</strong></li>
              <li><span>Company phone</span><strong>{{ order.companyPhone || 'Not provided' }}</strong></li>
              <li><span>Requested date</span><strong>{{ order.requestedDeliveryDate | date: 'MMM d, y, h:mm a' }}</strong></li>
              <li><span>Confirmed date</span><strong>{{ order.confirmedDeliveryDate ? (order.confirmedDeliveryDate | date: 'MMM d, y, h:mm a') : 'Not confirmed yet' }}</strong></li>
              <li><span>Delivery location</span><strong>{{ order.deliveryLocation }}</strong></li>
              <li><span>Notes</span><strong>{{ order.notes || 'No specific notes' }}</strong></li>
            </ul>
          </div>
          <div class="panel">
            <h3>Order items</h3>
            @for (item of order.items; track item.productId) {
              <div class="line-item">
                <span>{{ item.productName }}</span>
                <strong>{{ item.quantity }} x ₱{{ item.unitPrice | number: '1.2-2' }}</strong>
              </div>
            }
          </div>
        </div>

        <div class="panel">
          <h3>Status timeline</h3>
          @if (order.statusHistory.length > 0) {
            <div class="timeline">
              @for (entry of order.statusHistory; track entry.timestamp) {
                <div class="timeline-item">
                  <div class="dot"></div>
                  <div>
                    <strong>{{ entry.label }}</strong>
                    <small>{{ entry.timestamp | date: 'MMM d, y, h:mm a' }}</small>
                    @if (entry.note) {
                      <p>{{ entry.note }}</p>
                    }
                  </div>
                </div>
              }
            </div>
          } @else {
            <p>No tracking updates were recorded for this order.</p>
          }
        </div>
      </section>
    } @else {
      <div class="empty-state">Order not found.</div>
    }
  `,
  styles: [`
    .detail-shell { display: flex; flex-direction: column; gap: 1.2rem; }
    .header-row { display: flex; justify-content: space-between; align-items: center; }
    .back-link { color: #1b5f3a; font-weight: 700; }
    .detail-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
    .panel {
      background: rgba(255,255,255,0.84);
      border: 1px solid rgba(53,90,68,0.12);
      border-radius: 18px;
      padding: 1.1rem;
    }
    .info-list {
      list-style: none;
      padding: 0;
      margin: 0;
      display: flex;
      flex-direction: column;
      gap: 0.8rem;
    }
    .info-list li { display: flex; justify-content: space-between; gap: 1rem; }
    .line-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0.6rem 0;
      border-bottom: 1px solid rgba(58,87,69,0.1);
    }
    .timeline { display: flex; flex-direction: column; gap: 0.9rem; margin-top: 0.8rem; }
    .timeline-item { display: grid; grid-template-columns: 18px 1fr; gap: 0.8rem; }
    .dot { width: 12px; height: 12px; background: #2a7356; border-radius: 50%; margin-top: 0.25rem; }
    @media (max-width: 760px) { .detail-grid { grid-template-columns: 1fr; } }
  `],
})
export class CustomerOrderDetailPage implements OnInit {
  private readonly authService = inject(DemoAuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly ordersService = inject(OrdersService);
  order: OrderRecord | null = null;
  isLoading = true;
  errorMessage = '';

  get currentCustomerName(): string {
    return this.authService.currentUser?.name ?? 'Not provided';
  }

  ngOnInit(): void {
    this.ordersService.get(this.route.snapshot.params['id']).subscribe({
      next: (order) => {
        this.order = order;
        this.isLoading = false;
      },
      error: (error) => {
        this.errorMessage = error.status === 404
          ? 'Order not found.'
          : 'Unable to load this order. Please try again.';
        this.isLoading = false;
      },
    });
  }
}

@Component({
  selector: 'app-staff-dashboard-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <section class="page-header staff-head">
      <div>
        <span class="eyebrow">Staff operations</span>
        <h1>Operations dashboard</h1>
      </div>
      <div class="quick-links">
        <a class="btn btn-primary" routerLink="/staff/inventory">Inventory</a>
        <a class="btn btn-secondary" routerLink="/staff/deliveries">Deliveries</a>
      </div>
    </section>

    <div class="stats-grid">
      <div class="stats-card"><span>Pending orders</span><strong>{{ pendingOrderCount }}</strong></div>
      <div class="stats-card"><span>Stock alerts</span><strong>{{ summary.lowStock }}</strong></div>
      <div class="stats-card"><span>Upcoming deliveries</span><strong>{{ summary.upcomingDeliveries }}</strong></div>
    </div>

    <div class="focus-row">
      <div class="panel">
        <h3>Recent activity</h3>
        <ul class="activity-list">
          @for (entry of summary.recent; track entry.id) {
            <li><strong>{{ entry.action }}</strong><span>{{ entry.occurredAt | date: 'MMM d, y' }}</span></li>
          }
        </ul>
      </div>
    </div>

    <div class="boxed-section">
      <div class="section-header compact">
        <h2>Order queue</h2>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Order</th>
              <th>Customer</th>
              <th>Status</th>
              <th>Requested</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            @if (isLoading) {
              <tr><td colspan="5">Loading orders...</td></tr>
            } @else if (errorMessage) {
              <tr><td colspan="5" role="alert">{{ errorMessage }}</td></tr>
            } @else if (orders.length === 0) {
              <tr><td colspan="5">There are no orders to review.</td></tr>
            } @else {
              @for (order of orders; track order.id) {
                <tr>
                  <td>{{ order.id }}</td>
                  <td>{{ order.customerName }}</td>
                  <td>{{ order.status }}</td>
                  <td>{{ order.requestedDeliveryDate | date: 'MMM d, y' }}</td>
                  <td><a [routerLink]="['/staff/order', order.id]">Open</a></td>
                </tr>
              }
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
  styles: [`
    .staff-head { display: flex; justify-content: space-between; align-items: center; }
    .quick-links { display: flex; gap: 0.7rem; flex-wrap: wrap; }
    .focus-row {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1rem;
      margin: 1.2rem 0;
    }
    .panel {
      background: rgba(255,255,255,0.82);
      border: 1px solid rgba(53,89,67,0.12);
      border-radius: 18px;
      padding: 1rem 1.1rem;
    }
    .muted { color: #5d7062; }
    .ai-box {
      background: #f5f2ea;
      border-radius: 12px;
      padding: 0.9rem;
      margin-top: 0.8rem;
    }
    .activity-list { list-style: none; padding: 0; margin: 0.75rem 0 0; }
    .activity-list li { display: flex; justify-content: space-between; gap: 1rem; padding: 0.25rem 0; }
    @media (max-width: 760px) {
      .staff-head { display: grid; grid-template-columns: 1fr; }
      .focus-row { grid-template-columns: 1fr; }
    }
  `],
})
export class StaffDashboardPage {
  private readonly store = inject(SilkMartDemoService);
  private readonly ordersService = inject(OrdersService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  readonly summary = this.store.getDashboardSummary();
  orders: OrderRecord[] = [];
  isLoading = true;
  errorMessage = '';

  constructor() {
    this.ordersService.list().subscribe({
      next: (orders) => {
        this.orders = orders;
        this.isLoading = false;
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.errorMessage = 'Unable to load the order queue. Please try again.';
        this.isLoading = false;
        this.changeDetector.markForCheck();
      },
    });
  }

  get pendingOrderCount(): number {
    return this.orders.filter((order) => order.status === 'Pending').length;
  }
}

@Component({
  selector: 'app-staff-order-detail-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    @if (isLoading) {
      <div class="empty-state">Loading order details...</div>
    } @else if (errorMessage && !order) {
      <div class="empty-state" role="alert">{{ errorMessage }}</div>
    } @else if (order) {
      <section class="detail-shell">
        <div class="header-row">
          <div>
            <span class="eyebrow">Staff review</span>
            <h1>{{ order.id }}</h1>
          </div>
          <span [class]="'status-badge status-' + order.status.toLowerCase()">{{ order.status }}</span>
        </div>
        <a class="back-link" routerLink="/staff">Back to order queue</a>

        <div class="detail-grid">
          <div class="panel">
            <h3>Customer request</h3>
            <ul class="info-list">
              <li><span>Customer</span><strong>{{ order.customerName }}</strong></li>
              <li><span>Company</span><strong>{{ order.companyName || 'Not provided' }}</strong></li>
              <li><span>Contact person</span><strong>{{ order.companyContactName || order.customerName }}</strong></li>
              <li><span>Company address</span><strong>{{ order.companyAddress || 'Not provided' }}</strong></li>
              <li><span>Company email</span><strong>{{ order.companyEmail || 'Not provided' }}</strong></li>
              <li><span>Company phone</span><strong>{{ order.companyPhone || 'Not provided' }}</strong></li>
              <li><span>Requested delivery</span><strong>{{ order.requestedDeliveryDate | date: 'MMM d, y, h:mm a' }}</strong></li>
              <li><span>Location</span><strong>{{ order.deliveryLocation }}</strong></li>
              <li><span>Notes</span><strong>{{ order.notes || 'No notes' }}</strong></li>
            </ul>
          </div>
          <div class="panel">
            <h3>Review action</h3>
            <label>
              Decision note
              <textarea [value]="decisionNote" (input)="decisionNote = $any($event.target).value"></textarea>
            </label>
            <div class="action-row">
              @for (action of availableActions; track action.status) {
                <button class="btn btn-primary" type="button" [disabled]="isUpdating"
                  (click)="applyStatus(action.status)">{{ isUpdating ? 'Saving...' : action.label }}</button>
              }
            </div>
            @if (errorMessage) { <p class="error-box" role="alert">{{ errorMessage }}</p> }
          </div>
        </div>

        <div class="panel">
          <h3>Order items</h3>
          @for (item of order.items; track item.productId) {
            <div class="line-item">
              <span>{{ item.productName }}</span>
              <strong>{{ item.quantity }}</strong>
            </div>
          }
        </div>
      </section>
    } @else {
      <div class="empty-state">Order not found.</div>
    }
  `,
  styles: [`
    .detail-shell { display: flex; flex-direction: column; gap: 1rem; }
    .back-link { color: #1b5f3a; font-weight: 700; }
    .detail-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
    .panel {
      background: rgba(255,255,255,0.85);
      border: 1px solid rgba(58,88,66,0.1);
      border-radius: 18px;
      padding: 1rem;
    }
    .info-list {
      list-style: none;
      padding: 0;
      margin: 0;
      display: flex;
      flex-direction: column;
      gap: 0.8rem;
    }
    .info-list li { display: flex; justify-content: space-between; gap: 1rem; }
    textarea {
      width: 100%;
      min-height: 100px;
      border: 1px solid rgba(57,84,63,0.2);
      border-radius: 12px;
      resize: vertical;
      padding: 0.8rem;
      font: inherit;
      background: white;
    }
    .action-row { display: flex; gap: 0.75rem; margin-top: 1rem; flex-wrap: wrap; }
    .line-item { display: flex; justify-content: space-between; padding: 0.5rem 0; border-bottom: 1px solid rgba(57,84,63,0.1); }
    @media (max-width: 760px) { .detail-grid { grid-template-columns: 1fr; } }
  `],
})
export class StaffOrderDetailPage {
  private readonly route = inject(ActivatedRoute);
  private readonly ordersService = inject(OrdersService);

  order: OrderRecord | null = null;
  isLoading = true;
  isUpdating = false;
  errorMessage = '';
  decisionNote = '';

  constructor() {
    this.ordersService.get(this.route.snapshot.params['id']).subscribe({
      next: (order) => {
        this.order = order;
        this.isLoading = false;
      },
      error: (error) => {
        this.errorMessage = error.status === 404
          ? 'Order not found.'
          : 'Unable to load this order. Please try again.';
        this.isLoading = false;
      },
    });
  }

  get availableActions(): Array<{ status: OrderStatus; label: string }> {
    if (!this.order) return [];
    const transitions: Record<OrderStatus, OrderStatus[]> = {
      Pending: ['Confirmed', 'Rejected', 'Cancelled'],
      Confirmed: ['Processing', 'Rejected', 'Cancelled'],
      Processing: ['Ready', 'Cancelled'],
      Ready: ['Scheduled', 'Cancelled'],
      Scheduled: ['Completed', 'Cancelled'],
      Completed: [],
      Rejected: [],
      Cancelled: [],
    };
    return transitions[this.order.status].map((status) => ({
      status,
      label: status === 'Confirmed' ? 'Confirm' : status === 'Rejected' ? 'Reject' : `Mark ${status}`,
    }));
  }

  applyStatus(status: OrderStatus): void {
    if (!this.order || this.isUpdating) return;
    this.isUpdating = true;
    this.errorMessage = '';
    this.ordersService.updateStatus(this.order.id, status, this.decisionNote.trim()).subscribe({
      next: (order) => {
        this.order = order;
        this.decisionNote = '';
        this.isUpdating = false;
      },
      error: (error) => {
        this.errorMessage = error.error?.error ?? 'Unable to update the order status. Please try again.';
        this.isUpdating = false;
      },
    });
  }
}

@Component({
  selector: 'app-inventory-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <section class="page-header">
      <div>
        <span class="eyebrow">Inventory</span>
        <h1>Product stock overview</h1>
      </div>
      <a class="btn btn-primary" routerLink="/staff">Back to dashboard</a>
    </section>
    @if (inventoryLoading) {
      <div class="empty-state">Loading published catalog inventory...</div>
    } @else if (inventoryError) {
      <div class="error-box">{{ inventoryError }}</div>
    } @else if (publishedProducts.length === 0) {
      <div class="empty-state">No published catalog items are currently available for inventory monitoring.</div>
    } @else {
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Item code</th>
              <th>Category</th>
              <th>Quantity</th>
              <th>Low threshold</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            @for (item of publishedProducts; track item.id) {
              @let status = getInventoryStatus(item);
              <tr>
                <td><code>{{ item.id }}</code></td>
                <td>{{ item.category }}</td>
                <td>{{ item.availability === null ? 'Not set' : item.availability + ' ' + item.unit }}</td>
                <td>{{ item.lowStockThreshold === null ? 'Not set' : item.lowStockThreshold + ' ' + item.unit }}</td>
                <td>
                  <span class="status-badge {{ status.className }}">{{ status.label }}</span>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
  styles: [`
    .status-badge.warn { background: #fff1d9; color: #8a5a1b; }
    .status-badge.ok { background: #ebf7ee; color: #215f3d; }
    .status-badge.unknown { background: #edf0ed; color: #5c665e; }
    code { color: var(--silk-forest-deep); font-size: 0.9em; }
  `],
})
export class InventoryPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly changeDetector = inject(ChangeDetectorRef);
  publishedProducts: Product[] = [];
  inventoryLoading = true;
  inventoryError = '';

  ngOnInit(): void {
    this.http.get<Product[]>('http://127.0.0.1:4000/api/catalog').subscribe({
      next: (products) => {
        this.publishedProducts = products.filter(
          (product) => product.isPublished && product.status === 'published' && !product.isArchived,
        );
        this.inventoryLoading = false;
        this.changeDetector.markForCheck();
      },
      error: (error) => {
        this.inventoryError = error.error?.error ?? 'Unable to load published catalog inventory.';
        this.inventoryLoading = false;
        this.changeDetector.markForCheck();
      },
    });
  }

  getInventoryStatus(product: Product): { label: string; className: 'warn' | 'ok' | 'unknown' } {
    if (product.availability === null) return { label: 'Quantity not set', className: 'unknown' };
    if (product.lowStockThreshold === null) return { label: 'Threshold not set', className: 'unknown' };
    return product.availability <= product.lowStockThreshold
      ? { label: 'Low stock', className: 'warn' }
      : { label: 'Healthy', className: 'ok' };
  }
}

@Component({
  selector: 'app-silkworm-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="page-header">
      <div>
        <span class="eyebrow">Silkworm batch records</span>
        <h1>Batch monitoring</h1>
      </div>
    </section>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Batch</th>
            <th>Life stage</th>
            <th>Quantity</th>
            <th>Location</th>
            <th>Condition</th>
          </tr>
        </thead>
        <tbody>
          @for (batch of batches; track batch.id) {
            <tr>
              <td>{{ batch.batchReference }}</td>
              <td>{{ batch.lifeStage }}</td>
              <td>{{ batch.quantity }}</td>
              <td>{{ batch.location }}</td>
              <td>{{ batch.condition }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class SilkwormPage {
  private readonly store = inject(SilkMartDemoService);
  readonly batches = this.store.getSilkwormBatches();
}

@Component({
  selector: 'app-delivery-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="page-header">
      <div>
        <span class="eyebrow">Delivery schedule</span>
        <h1>Manual scheduling board</h1>
      </div>
    </section>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Order</th>
            <th>Customer</th>
            <th>Scheduled</th>
            <th>Location</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          @for (delivery of deliveries; track delivery.id) {
            <tr>
              <td>{{ delivery.orderId }}</td>
              <td>{{ delivery.customerName }}</td>
              <td>{{ delivery.scheduledAt | date: 'MMM d, y, h:mm a' }}</td>
              <td>{{ delivery.location }}</td>
              <td>{{ delivery.status }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class DeliveryPage {
  private readonly store = inject(SilkMartDemoService);
  readonly deliveries = this.store.getDeliverySchedules();
}

import Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import type { ProductRecord, UserRecord, UserRole } from './domain';

const databasePath = process.env.DATABASE_PATH ?? path.join(process.cwd(), 'server', 'data', 'silkmart.db');
export const db = new Database(databasePath);
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
    password_hash TEXT, role TEXT NOT NULL CHECK(role IN ('customer','staff','admin')),
    google_subject TEXT UNIQUE, phone TEXT DEFAULT '', address TEXT DEFAULT '',
    company_name TEXT NOT NULL DEFAULT '', company_address TEXT NOT NULL DEFAULT '',
    company_contact_name TEXT NOT NULL DEFAULT '', company_email TEXT NOT NULL DEFAULT '',
    company_phone TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS catalog (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL,
    description TEXT NOT NULL, unit TEXT NOT NULL, price REAL, availability INTEGER,
    image TEXT, low_stock_threshold INTEGER, status TEXT NOT NULL,
    source_url TEXT DEFAULT '', source_notes TEXT DEFAULT '',
    price_visibility TEXT NOT NULL, price_evidence TEXT DEFAULT '',
    photo_status TEXT NOT NULL, photo_source_url TEXT DEFAULT '',
    photo_rights_status TEXT NOT NULL, verified_by TEXT DEFAULT '',
    verified_at TEXT DEFAULT '', last_updated_by TEXT NOT NULL,
    last_updated_at TEXT NOT NULL, is_published INTEGER NOT NULL DEFAULT 0,
    is_archived INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS cart_items (
    user_id TEXT NOT NULL, product_id TEXT NOT NULL, quantity INTEGER NOT NULL CHECK(quantity > 0),
    PRIMARY KEY(user_id, product_id),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(product_id) REFERENCES catalog(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY, customer_id TEXT NOT NULL, customer_name TEXT NOT NULL,
    status TEXT NOT NULL, submitted_at TEXT NOT NULL, requested_delivery_date TEXT NOT NULL,
    delivery_location TEXT NOT NULL, notes TEXT DEFAULT '', staff_reason TEXT DEFAULT '',
    company_name TEXT NOT NULL DEFAULT '', company_address TEXT NOT NULL DEFAULT '',
    company_contact_name TEXT NOT NULL DEFAULT '', company_email TEXT NOT NULL DEFAULT '',
    company_phone TEXT NOT NULL DEFAULT '',
    FOREIGN KEY(customer_id) REFERENCES users(id)
  );
  CREATE TABLE IF NOT EXISTS order_status_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL, status TEXT NOT NULL,
    label TEXT NOT NULL, timestamp TEXT NOT NULL, note TEXT DEFAULT '', actor TEXT NOT NULL,
    FOREIGN KEY(order_id) REFERENCES orders(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS order_items (
    order_id TEXT NOT NULL, product_id TEXT NOT NULL, product_name TEXT NOT NULL,
    product_description TEXT NOT NULL DEFAULT '',
    quantity INTEGER NOT NULL CHECK(quantity > 0), unit_price REAL NOT NULL,
    FOREIGN KEY(order_id) REFERENCES orders(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY, customer_id TEXT NOT NULL, subject TEXT NOT NULL,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    FOREIGN KEY(customer_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS conversation_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT, conversation_id TEXT NOT NULL,
    sender_id TEXT NOT NULL, sender_role TEXT NOT NULL CHECK(sender_role IN ('customer','admin')),
    body TEXT NOT NULL, created_at TEXT NOT NULL,
    FOREIGN KEY(conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
    FOREIGN KEY(sender_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_conversations_customer_updated
    ON conversations(customer_id, updated_at DESC);
  CREATE INDEX IF NOT EXISTS idx_conversation_messages_thread
    ON conversation_messages(conversation_id, id);
`);

const migrations: Array<{ table: string; column: string; definition: string }> = [
  { table: 'orders', column: 'company_name', definition: "TEXT NOT NULL DEFAULT ''" },
  { table: 'orders', column: 'company_address', definition: "TEXT NOT NULL DEFAULT ''" },
  { table: 'orders', column: 'company_contact_name', definition: "TEXT NOT NULL DEFAULT ''" },
  { table: 'orders', column: 'company_email', definition: "TEXT NOT NULL DEFAULT ''" },
  { table: 'orders', column: 'company_phone', definition: "TEXT NOT NULL DEFAULT ''" },
  { table: 'order_items', column: 'product_description', definition: "TEXT NOT NULL DEFAULT ''" },
  { table: 'users', column: 'company_name', definition: "TEXT NOT NULL DEFAULT ''" },
  { table: 'users', column: 'company_address', definition: "TEXT NOT NULL DEFAULT ''" },
  { table: 'users', column: 'company_contact_name', definition: "TEXT NOT NULL DEFAULT ''" },
  { table: 'users', column: 'company_email', definition: "TEXT NOT NULL DEFAULT ''" },
  { table: 'users', column: 'company_phone', definition: "TEXT NOT NULL DEFAULT ''" },
];
for (const migration of migrations) {
  const columns = db.pragma(`table_info(${migration.table})`) as Array<{ name: string }>;
  if (!columns.some((column) => column.name === migration.column)) {
    db.exec(`ALTER TABLE ${migration.table} ADD COLUMN ${migration.column} ${migration.definition}`);
  }
}

const addUser = db.prepare(`
  INSERT OR IGNORE INTO users (id,name,email,password_hash,role,phone,address,created_at)
  VALUES (@id,@name,@email,@passwordHash,@role,@phone,@address,@createdAt)
`);
if (!db.prepare('SELECT 1 FROM users LIMIT 1').get()) {
  addUser.run({ id:'cust-001', name:'Test Customer', email:'customer@demo.com',
    passwordHash:bcrypt.hashSync('customer123',12), role:'customer',
    phone:'+63 917 000 0000', address:'Cagayan de Oro City', createdAt:new Date().toISOString() });
  addUser.run({ id:'staff-001', name:'Staff Reviewer', email:'staff@ptri.demo',
    passwordHash:bcrypt.hashSync('staff123',12), role:'staff',
    phone:'+63 920 000 0000', address:'PTRI Technology Center', createdAt:new Date().toISOString() });
}
const legacyAdmin = db.prepare("SELECT password_hash FROM users WHERE id='admin-001' AND email='admin@ptri.demo'").get() as { password_hash: string } | undefined;
if (legacyAdmin?.password_hash && bcrypt.compareSync('admin123', legacyAdmin.password_hash)) {
  db.prepare("DELETE FROM users WHERE id='admin-001' AND email='admin@ptri.demo'").run();
}

export function getUserByEmail(email: string): UserRecord | undefined {
  const row = db.prepare('SELECT * FROM users WHERE lower(email)=lower(?)').get(email.trim()) as any;
  return row ? mapUser(row) : undefined;
}
export function getUserById(id: string): UserRecord | undefined {
  const row = db.prepare('SELECT * FROM users WHERE id=?').get(id) as any;
  return row ? mapUser(row) : undefined;
}
export function createCustomerUser(input: {
  name:string; email:string; passwordHash:string; companyName:string; companyAddress:string;
  companyEmail:string; companyPhone:string;
}): UserRecord | undefined {
  const result=db.prepare(`INSERT INTO users(
    id,name,email,password_hash,role,phone,address,company_name,company_address,
    company_contact_name,company_email,company_phone,created_at
  ) VALUES(?,?,?,?,'customer',?,?,?,?,?,?,?,?)
  ON CONFLICT(email) DO NOTHING`).run(
    `customer-${randomUUID()}`,input.name,input.email,input.passwordHash,input.companyPhone,
    input.companyAddress,input.companyName,input.companyAddress,input.name,input.companyEmail,
    input.companyPhone,new Date().toISOString(),
  );
  return result.changes===0?undefined:getUserByEmail(input.email);
}
export function provisionAdminAccount(input:{name:string;email:string;passwordHash:string}):void {
  const existing=db.prepare('SELECT id FROM users WHERE lower(email)=lower(?)').get(input.email) as {id:string}|undefined;
  if(existing){
    db.prepare(`UPDATE users SET name=?,password_hash=?,role='admin',google_subject=NULL,phone='',address='',
      company_name='',company_address='',company_contact_name='',company_email='',company_phone=''
      WHERE id=?`).run(input.name,input.passwordHash,existing.id);
    return;
  }
  db.prepare(`INSERT INTO users(id,name,email,password_hash,role,created_at)
    VALUES(?,?,?,?,'admin',?)`).run(
      `admin-${randomUUID()}`,input.name,input.email,input.passwordHash,new Date().toISOString(),
    );
}
export function upsertGoogleUser(profile: { sub:string; name:string; email:string }): UserRecord {
  const linked = db.prepare('SELECT * FROM users WHERE google_subject=?').get(profile.sub) as any;
  if (linked) {
    if (linked.email.toLowerCase() !== profile.email.toLowerCase())
      throw new Error('The Google account email does not match the linked account.');
    db.prepare('UPDATE users SET name=? WHERE id=?').run(profile.name, linked.id);
    return getUserById(linked.id)!;
  }
  const matchingEmail = db.prepare('SELECT * FROM users WHERE lower(email)=lower(?)').get(profile.email) as any;
  if (matchingEmail) {
    if (matchingEmail.role !== 'customer')
      throw new Error('This email is assigned to a staff account and cannot be linked through customer sign-in.');
    if (matchingEmail.google_subject && matchingEmail.google_subject !== profile.sub)
      throw new Error('This email is already linked to a different Google account.');
    db.prepare('UPDATE users SET google_subject=?,name=? WHERE id=?').run(profile.sub, profile.name, matchingEmail.id);
    return getUserById(matchingEmail.id)!;
  }
  const id = `google-${profile.sub}`;
  db.prepare(`INSERT INTO users(id,name,email,password_hash,role,google_subject,created_at)
    VALUES(?,?,?,NULL,'customer',?,?)`).run(id, profile.name, profile.email, profile.sub, new Date().toISOString());
  return getUserById(id)!;
}
function mapUser(row:any): UserRecord {
  return { id:row.id,name:row.name,email:row.email,passwordHash:row.password_hash ?? '',
    role:row.role,phone:row.phone ?? '',address:row.address ?? '',
    companyName:row.company_name??'',companyAddress:row.company_address??'',
    companyContactName:row.company_contact_name??'',companyEmail:row.company_email??'',
    companyPhone:row.company_phone??'',createdAt:row.created_at };
}
function mapProduct(row:any): ProductRecord {
  return { id:row.id,name:row.name,category:row.category,description:row.description,
    unit:row.unit,price:row.price,availability:row.availability,image:row.image,
    lowStockThreshold:row.low_stock_threshold,status:row.status,sourceUrl:row.source_url,
    sourceNotes:row.source_notes,priceVisibility:row.price_visibility,priceEvidence:row.price_evidence,
    photoStatus:row.photo_status,photoSourceUrl:row.photo_source_url,
    photoRightsStatus:row.photo_rights_status,verifiedBy:row.verified_by,verifiedAt:row.verified_at,
    lastUpdatedBy:row.last_updated_by,lastUpdatedAt:row.last_updated_at,
    isPublished:!!row.is_published,isArchived:!!row.is_archived };
}
export function listPublishedCatalog(): ProductRecord[] {
  return (db.prepare('SELECT * FROM catalog WHERE is_published=1 AND is_archived=0').all() as any[]).map(mapProduct);
}
export function listAllCatalogForStaff(): ProductRecord[] {
  return (db.prepare('SELECT * FROM catalog WHERE is_archived=0').all() as any[]).map(mapProduct);
}
export function findCatalogItemById(id:string): ProductRecord|undefined {
  const row=db.prepare('SELECT * FROM catalog WHERE id=?').get(id) as any;
  return row?mapProduct(row):undefined;
}
export function createCatalogDraft(input:Partial<ProductRecord>&{name:string;category:string;description:string;unit:string}):ProductRecord {
  const r={id:input.id??`prod-${Date.now()}`,name:input.name,category:input.category,description:input.description,
    unit:input.unit,price:input.price??null,availability:input.availability??null,image:input.image??null,
    lowStockThreshold:input.lowStockThreshold??null,status:input.status??'draft',sourceUrl:input.sourceUrl??'',
    sourceNotes:input.sourceNotes??'',priceVisibility:input.priceVisibility??'not_published',
    priceEvidence:input.priceEvidence??'',photoStatus:input.photoStatus??'unavailable',
    photoSourceUrl:input.photoSourceUrl??'',photoRightsStatus:input.photoRightsStatus??'unavailable',
    verifiedBy:input.verifiedBy??'',verifiedAt:input.verifiedAt??'',lastUpdatedBy:input.lastUpdatedBy??'staff',
    lastUpdatedAt:input.lastUpdatedAt??new Date().toISOString()};
  db.prepare(`INSERT INTO catalog(id,name,category,description,unit,price,availability,image,low_stock_threshold,status,
    source_url,source_notes,price_visibility,price_evidence,photo_status,photo_source_url,photo_rights_status,
    verified_by,verified_at,last_updated_by,last_updated_at)
    VALUES(@id,@name,@category,@description,@unit,@price,@availability,@image,@lowStockThreshold,@status,
    @sourceUrl,@sourceNotes,@priceVisibility,@priceEvidence,@photoStatus,@photoSourceUrl,@photoRightsStatus,
    @verifiedBy,@verifiedAt,@lastUpdatedBy,@lastUpdatedAt)`).run(r);
  return findCatalogItemById(r.id)!;
}
export function updateCatalogStatus(id:string,status:ProductRecord['status'],actorName:string):ProductRecord|undefined {
  const now=new Date().toISOString();
  db.prepare(`UPDATE catalog SET status=?,is_published=?,is_archived=?,
    verified_by=CASE WHEN verified_by='' THEN ? ELSE verified_by END,
    verified_at=CASE WHEN ?='published' THEN ? ELSE verified_at END,
    last_updated_by=?,last_updated_at=? WHERE id=?`)
    .run(status,status==='published'?1:0,status==='archived'?1:0,actorName,status,now,actorName,now,id);
  return findCatalogItemById(id);
}
export function updateCartItem(userId:string,productId:string,quantity:number):void {
  if(quantity<=0) db.prepare('DELETE FROM cart_items WHERE user_id=? AND product_id=?').run(userId,productId);
  else db.prepare(`INSERT INTO cart_items(user_id,product_id,quantity) VALUES(?,?,?)
    ON CONFLICT(user_id,product_id) DO UPDATE SET quantity=excluded.quantity`).run(userId,productId,quantity);
}
export function getCart(userId:string) {
  return db.prepare(`SELECT c.product_id,c.quantity,p.name,p.description,p.category,p.image,p.price,p.unit,p.availability
    FROM cart_items c JOIN catalog p ON p.id=c.product_id
    WHERE c.user_id=? AND p.is_published=1 AND p.is_archived=0`).all(userId) as any[];
}
export function clearCart(userId:string):void { db.prepare('DELETE FROM cart_items WHERE user_id=?').run(userId); }

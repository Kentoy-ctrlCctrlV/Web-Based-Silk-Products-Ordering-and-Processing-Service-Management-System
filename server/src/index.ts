import cors from 'cors';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import { z } from 'zod';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { canAccessConversation, isValidOrderTransition } from './domain';
import {
  clearCart, createCustomerUser, db, findCatalogItemById, getCart, getUserByEmail, getUserById,
  createCatalogDraft, listAllCatalogForStaff, listPublishedCatalog, updateCartItem, updateCatalogStatus,
  upsertGoogleUser,
} from './store';
import type { UserRecord } from './domain';

dotenv.config();
type AuthRequest=Request&{user?:{sub:string;role:'customer'|'staff'|'admin';email:string}};
const app=express();
const secret=process.env.JWT_SECRET ?? 'development-secret-do-not-use-in-production';
const googleClientId=process.env.GOOGLE_CLIENT_ID;
const authorizedDomains=(process.env.AUTHORIZED_GOOGLE_DOMAINS??'').split(',').map(v=>v.trim().toLowerCase()).filter(Boolean);
const frontendOrigins=(process.env.FRONTEND_ORIGIN??'http://127.0.0.1:4200,http://localhost:4200')
  .split(',').map(origin=>origin.trim()).filter(Boolean);
const google=new OAuth2Client(googleClientId);

app.use(cors({origin:frontendOrigins,credentials:true}));
app.use(express.json({limit:'1mb'}));
const uploadDirectory=path.join(process.cwd(),'public','uploads','products');
fs.mkdirSync(uploadDirectory,{recursive:true});
app.use('/uploads',express.static(path.join(process.cwd(),'public','uploads')));
const imageUpload=multer({
  storage:multer.diskStorage({
    destination:(_req,_file,callback)=>callback(null,uploadDirectory),
    filename:(_req,file,callback)=>{
      const safeName=file.originalname.replace(/[^a-zA-Z0-9._-]/g,'-').toLowerCase();
      callback(null,`${Date.now()}-${safeName}`);
    },
  }),
  limits:{fileSize:5*1024*1024,files:1},
  fileFilter:(_req,file,callback)=>{
    if(!['image/jpeg','image/png','image/webp'].includes(file.mimetype))
      return callback(new Error('Only JPG, PNG, and WebP images are allowed.'));
    callback(null,true);
  },
});
app.get('/health',(_req,res)=>res.json({ok:true,service:'SilkMart API'}));
app.get('/api/auth/google/config',(_req,res)=>res.json({
  clientId: googleClientId ?? '',
  enabled: Boolean(googleClientId && authorizedDomains.length),
}));

const issueToken=(user:{id:string;role:'customer'|'staff'|'admin';email:string})=>jwt.sign(
  {sub:user.id,role:user.role,email:user.email},secret,{expiresIn:'8h'});
const publicUser=(user:UserRecord)=>({
  id:user.id,name:user.name,email:user.email,role:user.role,phone:user.phone,address:user.address,
  companyName:user.companyName,companyAddress:user.companyAddress,
  companyContactName:user.companyContactName,companyEmail:user.companyEmail,companyPhone:user.companyPhone,
});

app.post('/api/auth/register',(req,res)=>{
  const parsed=z.object({
    name:z.string().trim().min(2).max(120),
    email:z.string().trim().email().max(254),
    password:z.string().min(8).max(128),
    companyName:z.string().trim().min(2).max(160),
    companyAddress:z.string().trim().min(5).max(500),
    companyEmail:z.string().trim().email().max(254),
    companyPhone:z.string().trim().min(7).max(32),
  }).safeParse(req.body);
  if(!parsed.success) return res.status(400).json({error:'Enter valid account and company details.'});
  const user=createCustomerUser({
    name:parsed.data.name,
    email:parsed.data.email.toLowerCase(),
    passwordHash:bcrypt.hashSync(parsed.data.password,12),
    companyName:parsed.data.companyName,
    companyAddress:parsed.data.companyAddress,
    companyEmail:parsed.data.companyEmail.toLowerCase(),
    companyPhone:parsed.data.companyPhone,
  });
  if(!user) return res.status(409).json({error:'An account with this email already exists.'});
  return res.status(201).json({token:issueToken(user),user:publicUser(user)});
});

const requireAuth=(req:Request,res:Response,next:NextFunction)=>{
  const r=req as AuthRequest;
  const header=r.headers.authorization;
  if(!header?.startsWith('Bearer ')) return res.status(401).json({error:'Authentication required.'});
  try { r.user=jwt.verify(header.slice(7),secret) as AuthRequest['user']; return next(); }
  catch { return res.status(401).json({error:'Session is invalid or expired.'}); }
};

app.post('/api/auth/login',(req,res)=>{
  const parsed=z.object({email:z.string().email(),password:z.string().min(6)}).safeParse(req.body);
  if(!parsed.success) return res.status(400).json({error:'Enter a valid email and password.'});
  const user=getUserByEmail(parsed.data.email);
  if(!user?.passwordHash||!bcrypt.compareSync(parsed.data.password,user.passwordHash))
    return res.status(401).json({error:'Invalid email or password.'});
  return res.json({token:issueToken(user),user:publicUser(user)});
});

app.post('/api/auth/google',async(req,res)=>{
  if(!googleClientId||!authorizedDomains.length)
    return res.status(503).json({error:'Google authentication requires a client ID and at least one authorized email domain.'});
  const parsed=z.object({credential:z.string().min(1)}).safeParse(req.body);
  if(!parsed.success) return res.status(400).json({error:'Google credential is required.'});
  try {
    const ticket=await google.verifyIdToken({idToken:parsed.data.credential,audience:googleClientId});
    const payload=ticket.getPayload();
    if(!payload?.sub||!payload.email||payload.email_verified!==true)
      return res.status(401).json({error:'Google account verification failed.'});
    if(authorizedDomains.length){
      const domain=payload.email.split('@')[1]?.toLowerCase();
      if(!domain||!authorizedDomains.includes(domain))
        return res.status(403).json({error:'This Google account is outside the authorized institutional domains.'});
    }
    const user=upsertGoogleUser({sub:payload.sub,name:payload.name||payload.email,email:payload.email});
    return res.json({token:issueToken(user),user:publicUser(user)});
  } catch { return res.status(401).json({error:'Google authentication could not be verified.'}); }
});

app.get('/api/me',requireAuth,(req:AuthRequest,res)=>{
  const user=getUserById(req.user!.sub);
  if(!user) return res.status(401).json({error:'User not found.'});
  return res.json(publicUser(user));
});

app.post('/api/catalog/upload-image',requireAuth,(req:AuthRequest,res)=>{
  if(!req.user||!['staff','admin'].includes(req.user.role))
    return res.status(403).json({error:'Staff or administrator access required.'});
  imageUpload.single('image')(req,res,(error)=>{
    if(error) return res.status(400).json({error:error.message});
    if(!req.file) return res.status(400).json({error:'Choose an image file.'});
    const origin=process.env.PUBLIC_API_ORIGIN??`http://127.0.0.1:${process.env.PORT??4000}`;
    return res.status(201).json({
      url:`${origin}/uploads/products/${req.file.filename}`,
      path:`/uploads/products/${req.file.filename}`,
      fileName:req.file.filename,
    });
  });
});

app.get('/api/catalog',(req,res)=>{
  const header=req.headers.authorization;
  let role:'customer'|'staff'|'admin'='customer';
  if(header?.startsWith('Bearer ')){
    try {
      const payload=jwt.verify(header.slice(7),secret) as {role:'customer'|'staff'|'admin'};
      role=payload.role;
    } catch {}
  }
  const catalog=role==='customer'?listPublishedCatalog():listAllCatalogForStaff();
  return res.json(catalog);
});

app.get('/api/catalog/:id',(req,res)=>{
  const id=Array.isArray(req.params.id)?req.params.id[0]:req.params.id;
  const item=findCatalogItemById(id);
  if(!item||item.isArchived) return res.status(404).json({error:'Product not found.'});
  const header=req.headers.authorization;
  let canViewUnpublished=false;
  if(header?.startsWith('Bearer ')){
    try {
      const payload=jwt.verify(header.slice(7),secret) as {role:'customer'|'staff'|'admin'};
      canViewUnpublished=payload.role==='staff'||payload.role==='admin';
    } catch {}
  }
  if(!item.isPublished&&!canViewUnpublished) return res.status(404).json({error:'Product not found.'});
  return res.json(item);
});

app.post('/api/catalog',requireAuth,(req:AuthRequest,res)=>{
  if(!req.user||!['staff','admin'].includes(req.user.role)) return res.status(403).json({error:'Staff or administrator access required.'});
  const parsed=z.object({name:z.string().trim().min(1).max(120),category:z.string().trim().min(1).max(80),
    description:z.string().trim().min(1).max(3000),unit:z.string().trim().min(1).max(30),
    price:z.number().finite().nonnegative().nullable().optional(),availability:z.number().int().nonnegative().nullable().optional(),
    image:z.string().url().nullable().optional(),lowStockThreshold:z.number().int().nonnegative().nullable().optional(),
    sourceUrl:z.string().url().optional().or(z.literal('')),sourceNotes:z.string().max(1000).optional(),
    priceEvidence:z.string().max(1000).optional(),photoSourceUrl:z.string().url().optional().or(z.literal('')),
    verifiedBy:z.string().max(120).optional()}).safeParse(req.body);
  if(!parsed.success) return res.status(400).json({error:'Invalid catalog payload.'});
  const {name,category,description,unit,price,availability,image,lowStockThreshold}=parsed.data;
  const item=db.transaction(()=> {
    return createCatalogDraft({id:`prod-${Date.now()}`,name,category,description,unit,price:price??null,
      availability:availability??null,image:image??null,lowStockThreshold:lowStockThreshold??null,
      sourceUrl:parsed.data.sourceUrl??'',sourceNotes:parsed.data.sourceNotes??'Awaiting verification.',
      priceVisibility:price!==null&&price!==undefined?'published':'contact_ptri',
      priceEvidence:parsed.data.priceEvidence??'Price pending verification.',
      photoStatus:parsed.data.photoSourceUrl?'approved':'pending_staff_upload',
      photoSourceUrl:parsed.data.photoSourceUrl??'',photoRightsStatus:parsed.data.photoSourceUrl?'approved':'unavailable',
      verifiedBy:parsed.data.verifiedBy??'',lastUpdatedBy:req.user!.email,status:'draft',isPublished:false,isArchived:false});
  })();
  return res.status(201).json(item);
});

app.post('/api/catalog/:id/publish',requireAuth,(req:AuthRequest,res)=>{
  if(!req.user||!['staff','admin'].includes(req.user.role)) return res.status(403).json({error:'Staff or administrator access required.'});
  const id=Array.isArray(req.params.id)?req.params.id[0]:req.params.id;
  const item=findCatalogItemById(id);
  if(!item) return res.status(404).json({error:'Catalog item not found.'});
  if(!item.verifiedBy||item.priceVisibility==='not_published')
    return res.status(422).json({error:'The catalog record must have verification evidence before publication.'});
  return res.json(updateCatalogStatus(item.id,'published',req.user.email));
});

app.post('/api/catalog/:id/archive',requireAuth,(req:AuthRequest,res)=>{
  if(!req.user||!['staff','admin'].includes(req.user.role)) return res.status(403).json({error:'Staff or administrator access required.'});
  const id=Array.isArray(req.params.id)?req.params.id[0]:req.params.id;
  const item=findCatalogItemById(id);
  if(!item) return res.status(404).json({error:'Catalog item not found.'});
  return res.json(updateCatalogStatus(item.id,'archived',req.user.email));
});

app.get('/api/cart',requireAuth,(req:AuthRequest,res)=>{
  if(req.user!.role!=='customer') return res.status(403).json({error:'Only customer accounts can access a shopping cart.'});
  return res.json(getCart(req.user!.sub));
});
app.put('/api/cart/:productId',requireAuth,(req:AuthRequest,res)=>{
  if(req.user!.role!=='customer') return res.status(403).json({error:'Only customer accounts can manage a shopping cart.'});
  const parsed=z.object({quantity:z.number().int().min(0).max(1000)}).safeParse(req.body);
  if(!parsed.success) return res.status(400).json({error:'Quantity must be a whole number from 0 to 1000.'});
  const productId=Array.isArray(req.params.productId)?req.params.productId[0]:req.params.productId;
  const product=findCatalogItemById(productId);
  if(!product||!product.isPublished) return res.status(404).json({error:'Product not found.'});
  if(parsed.data.quantity>0&&product.price===null)
    return res.status(422).json({error:'This product cannot be ordered until its price is published.'});
  if(parsed.data.quantity>0&&(product.availability??0)<parsed.data.quantity)
    return res.status(409).json({error:'Requested quantity exceeds available inventory.'});
  updateCartItem(req.user!.sub,product.id,parsed.data.quantity);
  return res.json(getCart(req.user!.sub));
});

app.post('/api/orders',requireAuth,(req:AuthRequest,res)=>{
  if(req.user!.role==='staff'||req.user!.role==='admin') return res.status(403).json({error:'Staff accounts cannot place customer orders.'});
  const parsed=z.object({
    companyName:z.string().trim().min(2).max(160),
    companyAddress:z.string().trim().min(5).max(500),
    companyContactName:z.string().trim().min(2).max(120),
    companyEmail:z.string().trim().email().max(254),
    companyPhone:z.string().trim().min(7).max(32),
    deliveryLocation:z.string().trim().min(5).max(500),
    requestedDeliveryDate:z.string().datetime(),
    notes:z.string().max(1000).optional(),
  }).safeParse(req.body);
  if(!parsed.success) return res.status(400).json({error:'Invalid order details.'});
  if(new Date(parsed.data.requestedDeliveryDate).getTime()<=Date.now())
    return res.status(400).json({error:'Choose a future delivery date and time.'});
  const cart=getCart(req.user!.sub);
  if(!cart.length) return res.status(422).json({error:'Cart is empty.'});
  try {
    const order=db.transaction(()=>{
      for(const row of cart){
        const product=findCatalogItemById(row.product_id);
        if(!product||!product.isPublished||(product.availability??0)<row.quantity)
          throw new Error('A cart item is no longer available.');
        if(product.price===null) throw new Error('A cart item has no published price and cannot be ordered.');
      }
      const id=`ORD-${Date.now().toString(36).toUpperCase()}`;
      const user=getUserById(req.user!.sub)!;
      const submittedAt=new Date().toISOString();
      db.prepare(`UPDATE users SET phone=?,address=?,company_name=?,company_address=?,
        company_contact_name=?,company_email=?,company_phone=? WHERE id=?`).run(
        parsed.data.companyPhone,parsed.data.companyAddress,parsed.data.companyName,
        parsed.data.companyAddress,parsed.data.companyContactName,parsed.data.companyEmail.toLowerCase(),
        parsed.data.companyPhone,user.id,
      );
      db.prepare(`INSERT INTO orders(id,customer_id,customer_name,status,submitted_at,requested_delivery_date,
        delivery_location,notes,company_name,company_address,company_contact_name,company_email,company_phone)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id,user.id,user.name,'Pending',submittedAt,
          parsed.data.requestedDeliveryDate,parsed.data.deliveryLocation,parsed.data.notes??'',
          parsed.data.companyName,parsed.data.companyAddress,parsed.data.companyContactName,
          parsed.data.companyEmail,parsed.data.companyPhone);
      db.prepare(`INSERT INTO order_status_history(order_id,status,label,timestamp,note,actor)
        VALUES(?,?,?,?,?,?)`).run(id,'Pending','Order request submitted',submittedAt,
          'Your request is waiting for staff review.',user.name);
      const itemInsert=db.prepare(`INSERT INTO order_items(order_id,product_id,product_name,product_description,quantity,unit_price)
        VALUES(?,?,?,?,?,?)`);
      for(const row of cart){
        itemInsert.run(id,row.product_id,row.name,row.description,row.quantity,row.price);
        db.prepare('UPDATE catalog SET availability=? WHERE id=?').run((row.availability??0)-row.quantity,row.product_id);
      }
      clearCart(req.user!.sub);
      return id;
    })();
    return res.status(201).json({id:order});
  } catch(error) { return res.status(409).json({error:error instanceof Error?error.message:'Order could not be submitted.'}); }
});

const getOrderDetails=(order:any)=>{
  const items=db.prepare('SELECT * FROM order_items WHERE order_id=?').all(order.id) as any[];
  const statusHistory=db.prepare(`SELECT status,label,timestamp,note,actor FROM order_status_history
    WHERE order_id=? ORDER BY id`).all(order.id) as any[];
  return {
    id:order.id,
    customerId:order.customer_id,
    customerName:order.customer_name,
    status:order.status,
    submittedAt:order.submitted_at,
    requestedDeliveryDate:order.requested_delivery_date,
    deliveryLocation:order.delivery_location,
    companyName:order.company_name??'',
    companyAddress:order.company_address??'',
    companyContactName:order.company_contact_name??'',
    companyEmail:order.company_email??'',
    companyPhone:order.company_phone??'',
    notes:order.notes??'',
    staffReason:order.staff_reason??'',
    items:items.map(item=>({
      productId:item.product_id,
      productName:item.product_name,
      quantity:item.quantity,
      unitPrice:item.unit_price,
    })),
    statusHistory:statusHistory.map(event=>({
      status:event.status,
      label:event.label,
      timestamp:event.timestamp,
      note:event.note||undefined,
      actor:event.actor,
    })),
  };
};

app.get('/api/orders',requireAuth,(req:AuthRequest,res)=>{
  const role=req.user!.role;
  const rows=role==='admin'||role==='staff'
    ?db.prepare('SELECT * FROM orders ORDER BY submitted_at DESC').all()
    :db.prepare('SELECT * FROM orders WHERE customer_id=? ORDER BY submitted_at DESC').all(req.user!.sub);
  return res.json((rows as any[]).map(getOrderDetails));
});

app.get('/api/orders/:id',requireAuth,(req:AuthRequest,res)=>{
  const orderId=Array.isArray(req.params.id)?req.params.id[0]:req.params.id;
  const order=db.prepare('SELECT * FROM orders WHERE id=?').get(orderId) as any;
  if(!order||(!['staff','admin'].includes(req.user!.role)&&order.customer_id!==req.user!.sub))
    return res.status(404).json({error:'Order not found.'});
  return res.json(getOrderDetails(order));
});

app.post('/api/orders/:id/status',requireAuth,(req:AuthRequest,res)=>{
  if(!['staff','admin'].includes(req.user!.role)) return res.status(403).json({error:'Staff or administrator access required.'});
  const parsed=z.object({
    nextStatus:z.enum(['Confirmed','Processing','Ready','Scheduled','Completed','Rejected','Cancelled']),
    note:z.string().trim().max(1000).optional(),
  }).safeParse(req.body);
  if(!parsed.success) return res.status(400).json({error:'Invalid order status.'});
  const orderId=Array.isArray(req.params.id)?req.params.id[0]:req.params.id;
  const order=db.prepare('SELECT * FROM orders WHERE id=?').get(orderId) as any;
  if(!order) return res.status(404).json({error:'Order not found.'});
  if(!isValidOrderTransition(order.status,parsed.data.nextStatus)) return res.status(409).json({error:'Invalid order transition.'});
  const timestamp=new Date().toISOString();
  db.transaction(()=>{
    db.prepare('UPDATE orders SET status=?,staff_reason=? WHERE id=?')
      .run(parsed.data.nextStatus,parsed.data.note??'',order.id);
    db.prepare(`INSERT INTO order_status_history(order_id,status,label,timestamp,note,actor)
      VALUES(?,?,?,?,?,?)`).run(order.id,parsed.data.nextStatus,
        `Order status updated to ${parsed.data.nextStatus}`,timestamp,parsed.data.note??'',
        req.user!.role==='admin'?'Administrator':'Staff');
  })();
  const updated=db.prepare('SELECT * FROM orders WHERE id=?').get(order.id) as any;
  return res.json(getOrderDetails(updated));
});

const getConversationDetails=(conversationId:string)=>{
  const conversation=db.prepare(`SELECT c.id,c.customer_id,c.subject,c.created_at,c.updated_at,
    u.name AS customer_name,u.email AS customer_email
    FROM conversations c JOIN users u ON u.id=c.customer_id WHERE c.id=?`).get(conversationId) as any;
  if(!conversation) return undefined;
  const messages=db.prepare(`SELECT m.id,m.conversation_id,m.sender_id,m.sender_role,m.body,m.created_at,
    u.name AS sender_name FROM conversation_messages m JOIN users u ON u.id=m.sender_id
    WHERE m.conversation_id=? ORDER BY m.id`).all(conversationId) as any[];
  return {
    id:conversation.id,
    customerId:conversation.customer_id,
    customerName:conversation.customer_name,
    customerEmail:conversation.customer_email,
    subject:conversation.subject,
    createdAt:conversation.created_at,
    updatedAt:conversation.updated_at,
    messages:messages.map(message=>({
      id:message.id,
      conversationId:message.conversation_id,
      senderId:message.sender_id,
      senderRole:message.sender_role,
      senderName:message.sender_name,
      body:message.body,
      createdAt:message.created_at,
    })),
  };
};

app.get('/api/messages',requireAuth,(req:AuthRequest,res)=>{
  if(!['customer','admin'].includes(req.user!.role))
    return res.status(403).json({error:'Messaging is available to customer and administrator accounts.'});
  const rows=req.user!.role==='admin'
    ?db.prepare(`SELECT c.id,c.customer_id AS customerId,u.name AS customerName,u.email AS customerEmail,
      c.subject,c.created_at AS createdAt,c.updated_at AS updatedAt,
      (SELECT body FROM conversation_messages WHERE conversation_id=c.id ORDER BY id DESC LIMIT 1) AS lastMessage
      FROM conversations c JOIN users u ON u.id=c.customer_id ORDER BY c.updated_at DESC`).all()
    :db.prepare(`SELECT c.id,c.customer_id AS customerId,u.name AS customerName,u.email AS customerEmail,
      c.subject,c.created_at AS createdAt,c.updated_at AS updatedAt,
      (SELECT body FROM conversation_messages WHERE conversation_id=c.id ORDER BY id DESC LIMIT 1) AS lastMessage
      FROM conversations c JOIN users u ON u.id=c.customer_id
      WHERE c.customer_id=? ORDER BY c.updated_at DESC`).all(req.user!.sub);
  return res.json(rows);
});

app.post('/api/messages',requireAuth,(req:AuthRequest,res)=>{
  if(req.user!.role!=='customer')
    return res.status(403).json({error:'Only customer accounts can start an inquiry.'});
  const parsed=z.object({
    subject:z.string().trim().min(3).max(120),
    message:z.string().trim().min(1).max(5000),
  }).safeParse(req.body);
  if(!parsed.success) return res.status(400).json({error:'Enter a subject and message (up to 5,000 characters).'});
  const customer=getUserById(req.user!.sub);
  if(!customer) return res.status(401).json({error:'Customer account not found.'});
  const conversationId=`msg-${randomUUID()}`;
  const now=new Date().toISOString();
  db.transaction(()=>{
    db.prepare('INSERT INTO conversations(id,customer_id,subject,created_at,updated_at) VALUES(?,?,?,?,?)')
      .run(conversationId,customer.id,parsed.data.subject,now,now);
    db.prepare(`INSERT INTO conversation_messages(conversation_id,sender_id,sender_role,body,created_at)
      VALUES(?,?,'customer',?,?)`).run(conversationId,customer.id,parsed.data.message,now);
  })();
  return res.status(201).json(getConversationDetails(conversationId));
});

app.get('/api/messages/:id',requireAuth,(req:AuthRequest,res)=>{
  if(!['customer','admin'].includes(req.user!.role))
    return res.status(403).json({error:'Messaging is available to customer and administrator accounts.'});
  const conversationId=Array.isArray(req.params.id)?req.params.id[0]:req.params.id;
  const conversation=db.prepare('SELECT customer_id FROM conversations WHERE id=?').get(conversationId) as {customer_id:string}|undefined;
  if(!conversation||!canAccessConversation(req.user!.role,req.user!.sub,conversation.customer_id))
    return res.status(404).json({error:'Conversation not found.'});
  return res.json(getConversationDetails(conversationId));
});

app.post('/api/messages/:id/replies',requireAuth,(req:AuthRequest,res)=>{
  if(!['customer','admin'].includes(req.user!.role))
    return res.status(403).json({error:'Messaging is available to customer and administrator accounts.'});
  const parsed=z.object({message:z.string().trim().min(1).max(5000)})
    .safeParse(req.body);
  if(!parsed.success) return res.status(400).json({error:'Enter a reply of up to 5,000 characters.'});
  const conversationId=Array.isArray(req.params.id)?req.params.id[0]:req.params.id;
  const conversation=db.prepare('SELECT customer_id FROM conversations WHERE id=?').get(conversationId) as {customer_id:string}|undefined;
  if(!conversation||!canAccessConversation(req.user!.role,req.user!.sub,conversation.customer_id))
    return res.status(404).json({error:'Conversation not found.'});
  const now=new Date().toISOString();
  db.transaction(()=>{
    db.prepare(`INSERT INTO conversation_messages(conversation_id,sender_id,sender_role,body,created_at)
      VALUES(?,?,?,?,?)`).run(conversationId,req.user!.sub,req.user!.role,parsed.data.message,now);
    db.prepare('UPDATE conversations SET updated_at=? WHERE id=?').run(now,conversationId);
  })();
  return res.json(getConversationDetails(conversationId));
});

const port=Number(process.env.PORT??4000);
app.listen(port,()=>console.log(`SilkMart API running on http://localhost:${port}`));

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  AdminAuthStatus,
  AdminCustomerRow,
  AdminOverview,
  AuthUser,
  OrderRecord,
  OrderStatus,
  Product,
  ProductReview,
  ReturnReason,
  ReturnRecord,
  ReturnStatus,
  SavedAddress,
  SupportTicket,
  TicketCategory,
  TicketMessage,
  TicketPriority,
  TicketStatus,
  UserRole,
} from '../src/types.ts';
import {
  buildDailyRevenueSeries,
  buildStatusBreakdown,
  calculateOrderTotal,
  calculateReviewSummary,
  isValidEmail,
  isValidOrderStatus,
  isValidReturnReason,
  isValidReturnStatus,
  isValidTicketCategory,
  isValidTicketPriority,
  isValidTicketStatus,
  normalizeEmail,
  validateOrderQuantity,
  validatePasswordStrength,
} from '../src/utils/commerce.ts';
import {
  createSessionToken,
  getSessionExpiryIso,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from './security.ts';

export const DEFAULT_ADMIN_EMAIL = 'admin@bgsperfume.local';

export interface AppEnv {
  BGS_ADMIN_EMAIL?: string;
  BGS_ADMIN_PASSWORD?: string;
}

export interface BgsDatabase {
  db: DatabaseSync;
  close(): void;
  getProduct(): Product;
  updateProduct(input: {
    name: string;
    tagline: string;
    description: string;
    scentNotes: string;
    volumeMl: number;
    priceInr: number;
    stock: number;
  }): Product;
  listReviews(): ProductReview[];
  createReview(
    user: AuthUser | null,
    input: { authorName: string; authorCity: string; rating: number; title: string; body: string },
  ): ProductReview;
  deleteReview(reviewId: number): boolean;
  getAdminAuthStatus(env?: AppEnv): AdminAuthStatus;
  claimFirstRunAdmin(
    input: { name: string; email: string; password: string },
    env?: AppEnv,
  ): { user: AuthUser; token: string };
  registerCustomer(input: {
    name: string;
    email: string;
    password: string;
  }): { user: AuthUser; token: string };
  loginCustomer(input: {
    email: string;
    password: string;
  }): { user: AuthUser; token: string } | null;
  loginAdmin(
    input: { email: string; password: string },
    env?: AppEnv,
  ): { user: AuthUser; token: string } | null;
  getUserByToken(token: string): AuthUser | null;
  revokeSession(token: string): void;
  updateCustomerProfile(
    userId: number,
    input: { name: string; phone: string; address: string },
  ): AuthUser;
  toggleWishlist(userId: number): AuthUser;
  listCustomerAddresses(userId: number): SavedAddress[];
  createCustomerAddress(
    userId: number,
    input: { label: string; recipientName: string; phone: string; addressLine: string; isDefault?: boolean },
  ): SavedAddress;
  deleteCustomerAddress(userId: number, addressId: number): boolean;
  listCustomerOrders(userId: number): OrderRecord[];
  placeOrder(
    userId: number,
    input: {
      quantity: number;
      shippingName: string;
      shippingPhone: string;
      shippingAddress: string;
      notes?: string;
    },
  ): OrderRecord;
  listCustomerTickets(userId: number): SupportTicket[];
  createTicket(
    userId: number,
    input: { subject: string; category?: TicketCategory; priority?: TicketPriority; message: string },
  ): SupportTicket;
  addCustomerTicketMessage(userId: number, ticketId: number, body: string): SupportTicket | null;
  listCustomerReturns(userId: number): ReturnRecord[];
  createReturnRequest(
    userId: number,
    input: { orderId: number; reason: ReturnReason; details?: string },
  ): ReturnRecord;
  getAdminOverview(): AdminOverview;
  listAllOrders(): OrderRecord[];
  updateOrderStatus(orderId: number, status: OrderStatus): OrderRecord | null;
  listAllReturns(): ReturnRecord[];
  updateReturnStatus(
    returnId: number,
    input: { status: ReturnStatus; adminNote?: string },
  ): ReturnRecord | null;
  listAllCustomers(): AdminCustomerRow[];
  listAllTickets(): SupportTicket[];
  replyToTicket(
    ticketId: number,
    adminName: string,
    input: {
      reply?: string;
      status?: TicketStatus;
      priority?: TicketPriority;
      category?: TicketCategory;
      internalNote?: string;
    },
  ): SupportTicket | null;
}

export class DomainError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

function mapUserRow(row: Record<string, unknown>): AuthUser {
  return {
    id: Number(row.id),
    name: String(row.name),
    email: String(row.email),
    role: String(row.role) as UserRole,
    phone: String(row.phone ?? ''),
    address: String(row.address ?? ''),
    wishlisted: Boolean(row.wishlisted),
    createdAt: String(row.created_at),
  };
}

function mapAddressRow(row: Record<string, unknown>): SavedAddress {
  return {
    id: Number(row.id),
    userId: Number(row.user_id),
    label: String(row.label),
    recipientName: String(row.recipient_name),
    phone: String(row.phone),
    addressLine: String(row.address_line),
    isDefault: Boolean(row.is_default),
    createdAt: String(row.created_at),
  };
}

function mapProductRow(row: Record<string, unknown>): Product {
  return {
    id: Number(row.id),
    name: String(row.name),
    tagline: String(row.tagline),
    description: String(row.description),
    scentNotes: String(row.scent_notes),
    volumeMl: Number(row.volume_ml),
    priceInr: Number(row.price_inr),
    stock: Number(row.stock),
    updatedAt: String(row.updated_at),
  };
}

function mapReviewRow(row: Record<string, unknown>): ProductReview {
  return {
    id: Number(row.id),
    userId: row.user_id === null || row.user_id === undefined ? null : Number(row.user_id),
    authorName: String(row.author_name),
    authorCity: String(row.author_city ?? ''),
    rating: Number(row.rating),
    title: String(row.title),
    body: String(row.body),
    verifiedPurchase: Boolean(row.verified_purchase),
    createdAt: String(row.created_at),
  };
}

function mapOrderRow(row: Record<string, unknown>): OrderRecord {
  return {
    id: Number(row.id),
    orderCode: String(row.order_code),
    userId: Number(row.user_id),
    customerName: row.customer_name ? String(row.customer_name) : undefined,
    customerEmail: row.customer_email ? String(row.customer_email) : undefined,
    productId: Number(row.product_id),
    productName: String(row.product_name),
    quantity: Number(row.quantity),
    unitPriceInr: Number(row.unit_price_inr),
    totalInr: Number(row.total_inr),
    status: String(row.status) as OrderStatus,
    paymentStatus: String(row.payment_status),
    shippingName: String(row.shipping_name),
    shippingPhone: String(row.shipping_phone),
    shippingAddress: String(row.shipping_address),
    notes: String(row.notes ?? ''),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapMessageRow(row: Record<string, unknown>): TicketMessage {
  return {
    id: Number(row.id),
    ticketId: Number(row.ticket_id),
    senderRole: String(row.sender_role) as UserRole,
    senderName: String(row.sender_name),
    body: String(row.body),
    createdAt: String(row.created_at),
  };
}

function mapReturnRow(row: Record<string, unknown>): ReturnRecord {
  return {
    id: Number(row.id),
    returnCode: String(row.return_code),
    orderId: Number(row.order_id),
    orderCode: String(row.order_code),
    userId: Number(row.user_id),
    customerName: row.customer_name ? String(row.customer_name) : undefined,
    customerEmail: row.customer_email ? String(row.customer_email) : undefined,
    productName: String(row.product_name),
    quantity: Number(row.quantity),
    refundAmountInr: Number(row.refund_amount_inr),
    reason: String(row.reason) as ReturnReason,
    details: String(row.details ?? ''),
    status: String(row.status) as ReturnStatus,
    adminNote: String(row.admin_note ?? ''),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function daysAgoIso(days: number, hoursOffset = 0): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000 - hoursOffset * 3600 * 1000).toISOString();
}

export function createDatabase(dbPath: string = path.resolve(process.cwd(), 'data/bgs-perfume.db')): BgsDatabase {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('customer', 'admin')),
      phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      wishlisted INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS addresses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      label TEXT NOT NULL,
      recipient_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      address_line TEXT NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      name TEXT NOT NULL,
      tagline TEXT NOT NULL,
      description TEXT NOT NULL,
      scent_notes TEXT NOT NULL,
      volume_ml INTEGER NOT NULL,
      price_inr INTEGER NOT NULL,
      stock INTEGER NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      author_name TEXT NOT NULL,
      author_city TEXT NOT NULL DEFAULT '',
      rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      verified_purchase INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      product_name TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price_inr INTEGER NOT NULL,
      total_inr INTEGER NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Processing', 'Shipped', 'Delivered', 'Cancelled')),
      payment_status TEXT NOT NULL DEFAULT 'Unpaid (Pay on Delivery)',
      shipping_name TEXT NOT NULL,
      shipping_phone TEXT NOT NULL,
      shipping_address TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id)
    );

    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_code TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL,
      subject TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Order Delivery',
      priority TEXT NOT NULL DEFAULT 'Medium' CHECK(priority IN ('Low', 'Medium', 'High')),
      status TEXT NOT NULL DEFAULT 'Open' CHECK(status IN ('Open', 'In Progress', 'Resolved')),
      internal_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ticket_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL,
      sender_role TEXT NOT NULL CHECK(sender_role IN ('customer', 'admin')),
      sender_name TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS returns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      return_code TEXT NOT NULL UNIQUE,
      order_id INTEGER NOT NULL UNIQUE,
      order_code TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      product_name TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      refund_amount_inr INTEGER NOT NULL,
      reason TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Requested' CHECK(status IN ('Requested', 'Approved', 'Picked Up', 'Refunded', 'Rejected')),
      admin_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  const nowIso = new Date().toISOString();

  // Seed default signature product if empty
  const existingProduct = db.prepare('SELECT id FROM products WHERE id = 1').get();
  if (!existingProduct) {
    db.prepare(`
      INSERT INTO products (id, name, tagline, description, scent_notes, volume_ml, price_inr, stock, updated_at)
      VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'BGS Chocomade Musk',
      'No-alcohol perfume roll-on',
      'An alcohol-free, long-lasting concentrated perfume roll-on crafted around velvety roasted cocoa, Madagascar vanilla pod, and warm skin musk. Bottled in frosted glass for effortless everyday carry and enduring projection.',
      'Roasted Cocoa Bean · Madagascar Vanilla · Warm White Musk · Golden Amber',
      6,
      499,
      64,
      nowIso,
    );
  }

  // Seed realistic showcase customers, orders, reviews, and multi-turn support tickets on first boot
  const existingUsersCount = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  if (Number(existingUsersCount.count) === 0) {
    const disabledPassword = '!showcase-record-no-login';
    const insertUser = db.prepare(`
      INSERT INTO users (name, email, password_hash, role, phone, address, wishlisted, created_at)
      VALUES (?, ?, ?, 'customer', ?, ?, 1, ?)
    `);

    const r1 = insertUser.run(
      'Ananya Verma',
      'ananya.verma@example.in',
      disabledPassword,
      '+91 98204 51120',
      '14B Pali Hill Terrace, Bandra West, Mumbai 400050',
      daysAgoIso(6),
    );
    const r2 = insertUser.run(
      'Rohan Kulkarni',
      'rohan.k@example.in',
      disabledPassword,
      '+91 98112 77409',
      '42 Indiranagar 2nd Stage, Bengaluru 560038',
      daysAgoIso(4),
    );
    const r3 = insertUser.run(
      'Meera Nair',
      'meera.nair@example.in',
      disabledPassword,
      '+91 98451 60921',
      '8 Boat Club Road, RA Puram, Chennai 600028',
      daysAgoIso(2),
    );
    const r4 = insertUser.run(
      'Siddharth Malhotra',
      'siddharth.m@example.in',
      disabledPassword,
      '+91 98103 44812',
      'C-24 Defence Colony, New Delhi 110024',
      daysAgoIso(1),
    );

    const insertOrder = db.prepare(`
      INSERT INTO orders (
        order_code, user_id, product_id, product_name, quantity, unit_price_inr, total_inr,
        status, payment_status, shipping_name, shipping_phone, shipping_address, notes, created_at, updated_at
      ) VALUES (?, ?, 1, 'BGS Chocomade Musk', ?, 499, ?, ?, 'Unpaid (Pay on Delivery)', ?, ?, ?, ?, ?, ?)
    `);

    const o1 = insertOrder.run(
      'BGS-1001',
      Number(r1.lastInsertRowid),
      2,
      998,
      'Delivered',
      'Ananya Verma',
      '+91 98204 51120',
      '14B Pali Hill Terrace, Bandra West, Mumbai 400050',
      'Gift wrap preferred',
      daysAgoIso(5),
      daysAgoIso(3),
    );
    insertOrder.run(
      'BGS-1002',
      Number(r2.lastInsertRowid),
      1,
      499,
      'Shipped',
      'Rohan Kulkarni',
      '+91 98112 77409',
      '42 Indiranagar 2nd Stage, Bengaluru 560038',
      'Leave with building concierge',
      daysAgoIso(3),
      daysAgoIso(1),
    );
    insertOrder.run(
      'BGS-1003',
      Number(r3.lastInsertRowid),
      2,
      998,
      'Delivered',
      'Meera Nair',
      '+91 98451 60921',
      '8 Boat Club Road, RA Puram, Chennai 600028',
      '',
      daysAgoIso(2),
      daysAgoIso(1),
    );
    insertOrder.run(
      'BGS-1004',
      Number(r4.lastInsertRowid),
      3,
      1497,
      'Processing',
      'Siddharth Malhotra',
      '+91 98103 44812',
      'C-24 Defence Colony, New Delhi 110024',
      'Evening delivery preferred',
      daysAgoIso(0),
      daysAgoIso(0),
    );

    // Seed verified customer reviews
    const insertReview = db.prepare(`
      INSERT INTO reviews (user_id, author_name, author_city, rating, title, body, verified_purchase, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    `);
    insertReview.run(
      Number(r1.lastInsertRowid),
      'Ananya Verma',
      'Mumbai',
      5,
      'Rich cocoa and smooth musk that lasts all day',
      'The roasted cocoa opening melts into warm vanilla and soft white musk within minutes. Just a swipe on the wrists lasts over ten hours with zero harsh alcohol sting.',
      daysAgoIso(4),
    );
    insertReview.run(
      Number(r2.lastInsertRowid),
      'Rohan Kulkarni',
      'Bengaluru',
      5,
      'Premium frosted roll-on and impressive longevity',
      'Love how compact the 6 ml frosted glass roll-on is for travel and office days. The chocolate-musk dry-down feels refined, cozy, and never overly sweet.',
      daysAgoIso(2),
    );
    insertReview.run(
      Number(r3.lastInsertRowid),
      'Meera Nair',
      'Chennai',
      5,
      'Gentle on skin and truly alcohol-free',
      'BGS Chocomade Musk stays composed even in warm Chennai humidity. Ordered two more for gifting — the dark brown and gold box looks gorgeous in person.',
      daysAgoIso(1),
    );
    insertReview.run(
      Number(r4.lastInsertRowid),
      'Siddharth Malhotra',
      'New Delhi',
      4,
      'Warm evening favorite',
      'Smooth roll-on applicator and distinctive cocoa-amber warmth. Great value for a concentrated oil perfume; would love a twin gift pack next.',
      daysAgoIso(0),
    );

    // Seed multi-turn support tickets
    const t1 = db.prepare(`
      INSERT INTO tickets (ticket_code, user_id, subject, category, priority, status, internal_note, created_at, updated_at)
      VALUES ('TKT-101', ?, 'Delivery time estimate for Bengaluru', 'Order Delivery', 'Medium', 'In Progress', 'Courier dispatched via BlueDart air.', ?, ?)
    `).run(Number(r2.lastInsertRowid), daysAgoIso(1, 5), daysAgoIso(1, 2));

    const insertMsg = db.prepare(`
      INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, body, created_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    insertMsg.run(
      Number(t1.lastInsertRowid),
      'customer',
      'Rohan Kulkarni',
      'Hi BGS team, could you confirm when order #BGS-1002 is expected to arrive in Indiranagar?',
      daysAgoIso(1, 5),
    );
    insertMsg.run(
      Number(t1.lastInsertRowid),
      'admin',
      'BGS Concierge',
      'Hello Rohan, your parcel left our atelier yesterday evening and is scheduled for delivery tomorrow between 11 AM and 4 PM.',
      daysAgoIso(1, 3),
    );
    insertMsg.run(
      Number(t1.lastInsertRowid),
      'customer',
      'Rohan Kulkarni',
      'Thank you! Could the courier call 15 minutes before reaching?',
      daysAgoIso(1, 2),
    );

    const t2 = db.prepare(`
      INSERT INTO tickets (ticket_code, user_id, subject, category, priority, status, internal_note, created_at, updated_at)
      VALUES ('TKT-102', ?, 'Gift note for corporate order', 'Gifting', 'High', 'Open', '', ?, ?)
    `).run(Number(r4.lastInsertRowid), daysAgoIso(0, 3), daysAgoIso(0, 3));

    insertMsg.run(
      Number(t2.lastInsertRowid),
      'customer',
      'Siddharth Malhotra',
      'Hi, I ordered 3 bottles on #BGS-1004 for anniversary gifts. Can each bottle come in an individual gift box with blank cards?',
      daysAgoIso(0, 3),
    );

    // Seed showcase return request on a delivered order
    db.prepare(`
      INSERT INTO returns (
        return_code, order_id, order_code, user_id, product_name, quantity, refund_amount_inr,
        reason, details, status, admin_note, created_at, updated_at
      ) VALUES ('RET-101', ?, 'BGS-1001', ?, 'BGS Chocomade Musk', 2, 998, 'Packaging damaged in transit', 'One outer gift box arrived dented at the corner. Would appreciate a return pickup or replacement.', 'Requested', '', ?, ?)
    `).run(Number(o1.lastInsertRowid), Number(r1.lastInsertRowid), daysAgoIso(1, 4), daysAgoIso(1, 4));
  }

  function hydrateTickets(rows: Record<string, unknown>[]): SupportTicket[] {
    if (rows.length === 0) return [];
    const getMessages = db.prepare(
      'SELECT * FROM ticket_messages WHERE ticket_id = ? ORDER BY id ASC',
    );
    return rows.map((row) => {
      const ticketId = Number(row.id);
      const msgs = (getMessages.all(ticketId) as Record<string, unknown>[]).map(mapMessageRow);
      return {
        id: ticketId,
        ticketCode: String(row.ticket_code),
        userId: Number(row.user_id),
        customerName: row.customer_name ? String(row.customer_name) : undefined,
        customerEmail: row.customer_email ? String(row.customer_email) : undefined,
        subject: String(row.subject),
        category: String(row.category) as TicketCategory,
        priority: String(row.priority) as TicketPriority,
        status: String(row.status) as TicketStatus,
        internalNote: String(row.internal_note ?? ''),
        messages: msgs,
        createdAt: String(row.created_at),
        updatedAt: String(row.updated_at),
      };
    });
  }

  function issueSession(userId: number): string {
    const token = createSessionToken();
    const tokenHash = hashSessionToken(token);
    const createdAt = new Date().toISOString();
    const expiresAt = getSessionExpiryIso();
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').run(
      tokenHash,
      userId,
      expiresAt,
      createdAt,
    );
    return token;
  }

  function hasAdminRow(): boolean {
    const row = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
    return Boolean(row);
  }

  return {
    db,
    close() {
      db.close();
    },

    getProduct(): Product {
      const row = db.prepare('SELECT * FROM products WHERE id = 1').get() as Record<string, unknown>;
      return mapProductRow(row);
    },

    updateProduct(input) {
      const name = input.name.trim();
      const tagline = input.tagline.trim();
      const description = input.description.trim();
      const scentNotes = input.scentNotes.trim();
      if (name.length < 2 || name.length > 100) {
        throw new DomainError(400, 'Product name must be between 2 and 100 characters.');
      }
      if (description.length < 10 || description.length > 800) {
        throw new DomainError(400, 'Product description must be between 10 and 800 characters.');
      }
      if (!Number.isInteger(input.priceInr) || input.priceInr < 1 || input.priceInr > 1_000_000) {
        throw new DomainError(400, 'Price must be a valid whole number in INR.');
      }
      if (!Number.isInteger(input.volumeMl) || input.volumeMl < 5 || input.volumeMl > 1000) {
        throw new DomainError(400, 'Volume must be between 5 ml and 1000 ml.');
      }
      if (!Number.isInteger(input.stock) || input.stock < 0 || input.stock > 100_000) {
        throw new DomainError(400, 'Stock quantity must be 0 or greater.');
      }

      const updatedAt = new Date().toISOString();
      db.prepare(`
        UPDATE products
        SET name = ?, tagline = ?, description = ?, scent_notes = ?, volume_ml = ?, price_inr = ?, stock = ?, updated_at = ?
        WHERE id = 1
      `).run(
        name,
        tagline || 'No-alcohol perfume roll-on',
        description,
        scentNotes || 'Roasted Cocoa Bean · Madagascar Vanilla · Warm White Musk',
        input.volumeMl,
        input.priceInr,
        input.stock,
        updatedAt,
      );
      return this.getProduct();
    },

    listReviews(): ProductReview[] {
      const rows = db
        .prepare('SELECT * FROM reviews ORDER BY id DESC')
        .all() as Record<string, unknown>[];
      return rows.map(mapReviewRow);
    },

    createReview(user, input): ProductReview {
      const authorName = (user ? user.name : input.authorName).trim();
      const authorCity = input.authorCity.trim().slice(0, 60);
      const title = input.title.trim();
      const body = input.body.trim();
      const rating = Number(input.rating);

      if (authorName.length < 2 || authorName.length > 80) {
        throw new DomainError(400, 'Name must be between 2 and 80 characters.');
      }
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        throw new DomainError(400, 'Rating must be between 1 and 5 stars.');
      }
      if (title.length < 3 || title.length > 120) {
        throw new DomainError(400, 'Review headline must be between 3 and 120 characters.');
      }
      if (body.length < 10 || body.length > 1000) {
        throw new DomainError(400, 'Review text must be between 10 and 1000 characters.');
      }

      let verified = 0;
      if (user) {
        const orderRow = db
          .prepare('SELECT id FROM orders WHERE user_id = ? LIMIT 1')
          .get(user.id);
        verified = orderRow ? 1 : 0;
      }

      const createdAt = new Date().toISOString();
      const res = db.prepare(`
        INSERT INTO reviews (user_id, author_name, author_city, rating, title, body, verified_purchase, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(user ? user.id : null, authorName, authorCity, rating, title, body, verified, createdAt);

      const created = db
        .prepare('SELECT * FROM reviews WHERE id = ?')
        .get(Number(res.lastInsertRowid)) as Record<string, unknown>;
      return mapReviewRow(created);
    },

    deleteReview(reviewId: number): boolean {
      const res = db.prepare('DELETE FROM reviews WHERE id = ?').run(reviewId);
      return Number(res.changes) > 0;
    },

    getAdminAuthStatus(_env: AppEnv = process.env): AdminAuthStatus {
      const adminRow = db
        .prepare("SELECT email FROM users WHERE role = 'admin' LIMIT 1")
        .get() as { email: string } | undefined;
      return {
        hasAdmin: Boolean(adminRow),
        envConfigured: false,
        defaultAdminEmail: adminRow ? String(adminRow.email) : DEFAULT_ADMIN_EMAIL,
      };
    },

    claimFirstRunAdmin(input, _env: AppEnv = process.env) {
      if (hasAdminRow()) {
        throw new DomainError(409, 'Admin account is already configured. Please sign in instead.');
      }
      const name = (input.name || 'Store Administrator').trim();
      const email = normalizeEmail(input.email);
      if (name.length < 2 || name.length > 80) {
        throw new DomainError(400, 'Administrator name must be between 2 and 80 characters.');
      }
      if (!isValidEmail(email)) {
        throw new DomainError(400, 'Please enter a valid admin email address.');
      }
      const pwCheck = validatePasswordStrength(input.password);
      if (!pwCheck.ok) {
        throw new DomainError(400, pwCheck.error);
      }

      const existingEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (existingEmail) {
        throw new DomainError(409, 'That email address is already registered.');
      }

      const createdAt = new Date().toISOString();
      const passwordHash = hashPassword(input.password);

      db.exec('BEGIN IMMEDIATE');
      try {
        if (hasAdminRow()) {
          throw new DomainError(409, 'Admin account has already been claimed.');
        }
        const res = db.prepare(`
          INSERT INTO users (name, email, password_hash, role, phone, address, wishlisted, created_at)
          VALUES (?, ?, ?, 'admin', '', '', 0, ?)
        `).run(name, email, passwordHash, createdAt);
        db.exec('COMMIT');

        const userId = Number(res.lastInsertRowid);
        const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown>;
        const token = issueSession(userId);
        return { user: mapUserRow(row), token };
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },

    registerCustomer(input) {
      const name = input.name.trim();
      const email = normalizeEmail(input.email);
      if (name.length < 2 || name.length > 80) {
        throw new DomainError(400, 'Full name must be between 2 and 80 characters.');
      }
      if (!isValidEmail(email)) {
        throw new DomainError(400, 'Please enter a valid email address.');
      }
      const pwCheck = validatePasswordStrength(input.password);
      if (!pwCheck.ok) {
        throw new DomainError(400, pwCheck.error);
      }

      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (existing) {
        throw new DomainError(409, 'An account with this email already exists. Please sign in.');
      }

      const passwordHash = hashPassword(input.password);
      const createdAt = new Date().toISOString();
      const result = db.prepare(`
        INSERT INTO users (name, email, password_hash, role, phone, address, wishlisted, created_at)
        VALUES (?, ?, ?, 'customer', '', '', 0, ?)
      `).run(name, email, passwordHash, createdAt);

      const userId = Number(result.lastInsertRowid);
      const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown>;
      const token = issueSession(userId);
      return { user: mapUserRow(row), token };
    },

    loginCustomer(input) {
      const email = normalizeEmail(input.email);
      if (!email || !input.password) return null;
      const row = db
        .prepare("SELECT * FROM users WHERE email = ? AND role = 'customer'")
        .get(email) as Record<string, unknown> | undefined;
      if (!row) return null;
      if (!verifyPassword(input.password, String(row.password_hash))) {
        return null;
      }
      const user = mapUserRow(row);
      const token = issueSession(user.id);
      return { user, token };
    },

    loginAdmin(input, _env: AppEnv = process.env) {
      const email = normalizeEmail(input.email);
      if (!email || !input.password) return null;

      const row = db
        .prepare("SELECT * FROM users WHERE email = ? AND role = 'admin'")
        .get(email) as Record<string, unknown> | undefined;
      if (!row) return null;
      if (!verifyPassword(input.password, String(row.password_hash))) {
        return null;
      }
      const user = mapUserRow(row);
      const token = issueSession(user.id);
      return { user, token };
    },

    getUserByToken(token: string): AuthUser | null {
      if (!token) return null;
      const tokenHash = hashSessionToken(token);
      const now = new Date().toISOString();
      const row = db
        .prepare(`
          SELECT u.*
          FROM sessions s
          INNER JOIN users u ON u.id = s.user_id
          WHERE s.token_hash = ? AND s.expires_at > ?
        `)
        .get(tokenHash, now) as Record<string, unknown> | undefined;
      if (!row) return null;
      return mapUserRow(row);
    },

    revokeSession(token: string) {
      if (!token) return;
      const tokenHash = hashSessionToken(token);
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    },

    updateCustomerProfile(userId, input) {
      const name = input.name.trim();
      const phone = input.phone.trim();
      const address = input.address.trim();
      if (name.length < 2 || name.length > 80) {
        throw new DomainError(400, 'Full name must be between 2 and 80 characters.');
      }
      if (phone.length > 30) {
        throw new DomainError(400, 'Phone number is too long.');
      }
      if (address.length > 400) {
        throw new DomainError(400, 'Delivery address must be 400 characters or fewer.');
      }

      db.prepare('UPDATE users SET name = ?, phone = ?, address = ? WHERE id = ?').run(
        name,
        phone,
        address,
        userId,
      );
      const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown>;
      return mapUserRow(row);
    },

    toggleWishlist(userId: number): AuthUser {
      db.prepare('UPDATE users SET wishlisted = CASE WHEN wishlisted = 1 THEN 0 ELSE 1 END WHERE id = ?').run(
        userId,
      );
      const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown>;
      return mapUserRow(row);
    },

    listCustomerAddresses(userId: number): SavedAddress[] {
      const rows = db
        .prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC')
        .all(userId) as Record<string, unknown>[];
      return rows.map(mapAddressRow);
    },

    createCustomerAddress(userId, input): SavedAddress {
      const label = (input.label || 'Home').trim().slice(0, 40);
      const recipientName = input.recipientName.trim();
      const phone = input.phone.trim();
      const addressLine = input.addressLine.trim();
      if (recipientName.length < 2 || recipientName.length > 80) {
        throw new DomainError(400, 'Recipient name must be between 2 and 80 characters.');
      }
      if (phone.length < 7 || phone.length > 30) {
        throw new DomainError(400, 'Please enter a valid phone number.');
      }
      if (addressLine.length < 8 || addressLine.length > 400) {
        throw new DomainError(400, 'Please enter a complete delivery address.');
      }

      const now = new Date().toISOString();
      const existingCount = db
        .prepare('SELECT COUNT(*) as count FROM addresses WHERE user_id = ?')
        .get(userId) as { count: number };
      const shouldBeDefault = input.isDefault || Number(existingCount.count) === 0 ? 1 : 0;

      if (shouldBeDefault) {
        db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(userId);
      }

      const res = db.prepare(`
        INSERT INTO addresses (user_id, label, recipient_name, phone, address_line, is_default, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(userId, label, recipientName, phone, addressLine, shouldBeDefault, now);

      const created = db
        .prepare('SELECT * FROM addresses WHERE id = ?')
        .get(Number(res.lastInsertRowid)) as Record<string, unknown>;
      return mapAddressRow(created);
    },

    deleteCustomerAddress(userId: number, addressId: number): boolean {
      const res = db
        .prepare('DELETE FROM addresses WHERE id = ? AND user_id = ?')
        .run(addressId, userId);
      return Number(res.changes) > 0;
    },

    listCustomerOrders(userId) {
      const rows = db
        .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC')
        .all(userId) as Record<string, unknown>[];
      return rows.map(mapOrderRow);
    },

    placeOrder(userId, input) {
      const shippingName = input.shippingName.trim();
      const shippingPhone = input.shippingPhone.trim();
      const shippingAddress = input.shippingAddress.trim();
      const notes = (input.notes || '').trim().slice(0, 300);

      if (shippingName.length < 2 || shippingName.length > 80) {
        throw new DomainError(400, 'Recipient name must be between 2 and 80 characters.');
      }
      if (shippingPhone.length < 7 || shippingPhone.length > 30) {
        throw new DomainError(400, 'Please enter a valid contact phone number.');
      }
      if (shippingAddress.length < 8 || shippingAddress.length > 400) {
        throw new DomainError(400, 'Please enter a complete delivery address.');
      }

      db.exec('BEGIN IMMEDIATE');
      try {
        const product = this.getProduct();
        const qtyCheck = validateOrderQuantity(input.quantity, product.stock);
        if (!qtyCheck.ok) {
          throw new DomainError(400, qtyCheck.error);
        }

        const totalInr = calculateOrderTotal(product.priceInr, input.quantity);
        const now = new Date().toISOString();

        const lastOrder = db.prepare('SELECT COALESCE(MAX(id), 0) as maxId FROM orders').get() as {
          maxId: number;
        };
        const orderCode = `BGS-${1001 + Number(lastOrder.maxId)}`;

        db.prepare('UPDATE products SET stock = stock - ?, updated_at = ? WHERE id = 1').run(
          input.quantity,
          now,
        );

        const res = db.prepare(`
          INSERT INTO orders (
            order_code, user_id, product_id, product_name, quantity, unit_price_inr, total_inr,
            status, payment_status, shipping_name, shipping_phone, shipping_address, notes, created_at, updated_at
          ) VALUES (?, ?, 1, ?, ?, ?, ?, 'Processing', 'Unpaid (Pay on Delivery)', ?, ?, ?, ?, ?, ?)
        `).run(
          orderCode,
          userId,
          product.name,
          input.quantity,
          product.priceInr,
          totalInr,
          shippingName,
          shippingPhone,
          shippingAddress,
          notes,
          now,
          now,
        );

        db.prepare(`
          UPDATE users
          SET phone = CASE WHEN phone = '' THEN ? ELSE phone END,
              address = CASE WHEN address = '' THEN ? ELSE address END
          WHERE id = ?
        `).run(shippingPhone, shippingAddress, userId);

        db.exec('COMMIT');

        const created = db
          .prepare('SELECT * FROM orders WHERE id = ?')
          .get(Number(res.lastInsertRowid)) as Record<string, unknown>;
        return mapOrderRow(created);
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },

    listCustomerTickets(userId) {
      const rows = db
        .prepare(`
          SELECT t.*, u.name as customer_name, u.email as customer_email
          FROM tickets t
          INNER JOIN users u ON u.id = t.user_id
          WHERE t.user_id = ?
          ORDER BY t.updated_at DESC, t.id DESC
        `)
        .all(userId) as Record<string, unknown>[];
      return hydrateTickets(rows);
    },

    createTicket(userId, input) {
      const subject = input.subject.trim();
      const message = input.message.trim();
      const category =
        input.category && isValidTicketCategory(input.category)
          ? input.category
          : 'Order Delivery';
      const priority =
        input.priority && isValidTicketPriority(input.priority) ? input.priority : 'Medium';

      if (subject.length < 3 || subject.length > 140) {
        throw new DomainError(400, 'Subject must be between 3 and 140 characters.');
      }
      if (message.length < 6 || message.length > 1500) {
        throw new DomainError(400, 'Message must be between 6 and 1500 characters.');
      }

      const userRow = db
        .prepare('SELECT name FROM users WHERE id = ?')
        .get(userId) as { name: string };
      const now = new Date().toISOString();
      const last = db.prepare('SELECT COALESCE(MAX(id), 0) as maxId FROM tickets').get() as {
        maxId: number;
      };
      const ticketCode = `TKT-${101 + Number(last.maxId)}`;

      const res = db.prepare(`
        INSERT INTO tickets (ticket_code, user_id, subject, category, priority, status, internal_note, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 'Open', '', ?, ?)
      `).run(ticketCode, userId, subject, category, priority, now, now);

      const ticketId = Number(res.lastInsertRowid);
      db.prepare(`
        INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, body, created_at)
        VALUES (?, 'customer', ?, ?, ?)
      `).run(ticketId, userRow.name, message, now);

      const createdRows = db
        .prepare(`
          SELECT t.*, u.name as customer_name, u.email as customer_email
          FROM tickets t
          INNER JOIN users u ON u.id = t.user_id
          WHERE t.id = ?
        `)
        .all(ticketId) as Record<string, unknown>[];
      return hydrateTickets(createdRows)[0];
    },

    addCustomerTicketMessage(userId, ticketId, body) {
      const trimmed = body.trim();
      if (trimmed.length < 2 || trimmed.length > 1500) {
        throw new DomainError(400, 'Message must be between 2 and 1500 characters.');
      }
      const existing = db
        .prepare('SELECT id, user_id FROM tickets WHERE id = ? AND user_id = ?')
        .get(ticketId, userId);
      if (!existing) return null;

      const userRow = db
        .prepare('SELECT name FROM users WHERE id = ?')
        .get(userId) as { name: string };
      const now = new Date().toISOString();

      db.prepare(`
        INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, body, created_at)
        VALUES (?, 'customer', ?, ?, ?)
      `).run(ticketId, userRow.name, trimmed, now);

      db.prepare(`
        UPDATE tickets
        SET status = CASE WHEN status = 'Resolved' THEN 'Open' ELSE status END,
            updated_at = ?
        WHERE id = ?
      `).run(now, ticketId);

      const rows = db
        .prepare(`
          SELECT t.*, u.name as customer_name, u.email as customer_email
          FROM tickets t
          INNER JOIN users u ON u.id = t.user_id
          WHERE t.id = ?
        `)
        .all(ticketId) as Record<string, unknown>[];
      return hydrateTickets(rows)[0] ?? null;
    },

    listCustomerReturns(userId) {
      const rows = db
        .prepare(`
          SELECT r.*, u.name as customer_name, u.email as customer_email
          FROM returns r
          INNER JOIN users u ON u.id = r.user_id
          WHERE r.user_id = ?
          ORDER BY r.id DESC
        `)
        .all(userId) as Record<string, unknown>[];
      return rows.map(mapReturnRow);
    },

    createReturnRequest(userId, input) {
      if (!Number.isInteger(input.orderId) || input.orderId <= 0) {
        throw new DomainError(400, 'Please select a valid order to return.');
      }
      if (!isValidReturnReason(input.reason)) {
        throw new DomainError(400, 'Please choose a valid return reason.');
      }
      const details = (input.details ?? '').trim().slice(0, 600);

      const orderRow = db
        .prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?')
        .get(input.orderId, userId) as Record<string, unknown> | undefined;
      if (!orderRow) {
        throw new DomainError(404, 'Order not found in your account.');
      }
      if (String(orderRow.status) === 'Cancelled') {
        throw new DomainError(400, 'Cancelled orders cannot be returned.');
      }

      const existing = db
        .prepare('SELECT id FROM returns WHERE order_id = ?')
        .get(input.orderId);
      if (existing) {
        throw new DomainError(409, 'A return request already exists for this order.');
      }

      const last = db.prepare('SELECT COALESCE(MAX(id), 0) as maxId FROM returns').get() as {
        maxId: number;
      };
      const returnCode = `RET-${101 + Number(last.maxId)}`;
      const now = new Date().toISOString();

      const res = db.prepare(`
        INSERT INTO returns (
          return_code, order_id, order_code, user_id, product_name, quantity, refund_amount_inr,
          reason, details, status, admin_note, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Requested', '', ?, ?)
      `).run(
        returnCode,
        Number(orderRow.id),
        String(orderRow.order_code),
        userId,
        String(orderRow.product_name),
        Number(orderRow.quantity),
        Number(orderRow.total_inr),
        input.reason,
        details,
        now,
        now,
      );

      const created = db
        .prepare(`
          SELECT r.*, u.name as customer_name, u.email as customer_email
          FROM returns r
          INNER JOIN users u ON u.id = r.user_id
          WHERE r.id = ?
        `)
        .get(Number(res.lastInsertRowid)) as Record<string, unknown>;
      return mapReturnRow(created);
    },

    getAdminOverview(): AdminOverview {
      const allOrders = this.listAllOrders();
      const activeOrders = allOrders.filter((o) => o.status !== 'Cancelled');
      const totalSalesInr = activeOrders.reduce((sum, o) => sum + o.totalInr, 0);
      const avgOrderValueInr =
        activeOrders.length > 0 ? Math.round(totalSalesInr / activeOrders.length) : 0;

      const customerRow = db
        .prepare("SELECT COUNT(*) as count FROM users WHERE role = 'customer'")
        .get() as { count: number };
      const openTicketRow = db
        .prepare("SELECT COUNT(*) as count FROM tickets WHERE status != 'Resolved'")
        .get() as { count: number };
      const returnStats = db
        .prepare(`
          SELECT
            COUNT(*) as total_returns,
            COALESCE(SUM(CASE WHEN status IN ('Requested', 'Approved', 'Picked Up') THEN 1 ELSE 0 END), 0) as pending_returns,
            COALESCE(SUM(CASE WHEN status = 'Refunded' THEN refund_amount_inr ELSE 0 END), 0) as refunded_amount_inr
          FROM returns
        `)
        .get() as {
        total_returns: number;
        pending_returns: number;
        refunded_amount_inr: number;
      };
      const reviews = this.listReviews();
      const reviewSummary = calculateReviewSummary(reviews);

      return {
        totalSalesInr,
        totalOrders: allOrders.length,
        totalCustomers: Number(customerRow.count),
        avgOrderValueInr,
        openTickets: Number(openTicketRow.count),
        totalReturns: Number(returnStats.total_returns),
        pendingReturns: Number(returnStats.pending_returns),
        refundedAmountInr: Number(returnStats.refunded_amount_inr),
        avgRating: reviewSummary.average,
        reviewCount: reviewSummary.total,
        dailyRevenue: buildDailyRevenueSeries(allOrders, new Date(), 7),
        statusBreakdown: buildStatusBreakdown(allOrders),
        recentOrders: allOrders.slice(0, 5),
      };
    },

    listAllOrders() {
      const rows = db
        .prepare(`
          SELECT o.*, u.name as customer_name, u.email as customer_email
          FROM orders o
          INNER JOIN users u ON u.id = o.user_id
          ORDER BY o.id DESC
        `)
        .all() as Record<string, unknown>[];
      return rows.map(mapOrderRow);
    },

    updateOrderStatus(orderId, status) {
      if (!isValidOrderStatus(status)) {
        throw new DomainError(400, 'Invalid order status.');
      }
      const existing = db.prepare('SELECT id FROM orders WHERE id = ?').get(orderId);
      if (!existing) return null;

      const updatedAt = new Date().toISOString();
      db.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?').run(
        status,
        updatedAt,
        orderId,
      );
      const row = db
        .prepare(`
          SELECT o.*, u.name as customer_name, u.email as customer_email
          FROM orders o
          INNER JOIN users u ON u.id = o.user_id
          WHERE o.id = ?
        `)
        .get(orderId) as Record<string, unknown>;
      return mapOrderRow(row);
    },

    listAllReturns() {
      const rows = db
        .prepare(`
          SELECT r.*, u.name as customer_name, u.email as customer_email
          FROM returns r
          INNER JOIN users u ON u.id = r.user_id
          ORDER BY CASE WHEN r.status = 'Requested' THEN 0 WHEN r.status = 'Approved' THEN 1 WHEN r.status = 'Picked Up' THEN 2 ELSE 3 END, r.id DESC
        `)
        .all() as Record<string, unknown>[];
      return rows.map(mapReturnRow);
    },

    updateReturnStatus(returnId, input) {
      if (!isValidReturnStatus(input.status)) {
        throw new DomainError(400, 'Invalid return status.');
      }
      const existing = db
        .prepare('SELECT * FROM returns WHERE id = ?')
        .get(returnId) as Record<string, unknown> | undefined;
      if (!existing) return null;

      const adminNote =
        input.adminNote !== undefined
          ? input.adminNote.trim().slice(0, 600)
          : String(existing.admin_note ?? '');
      const now = new Date().toISOString();

      db.prepare(`
        UPDATE returns
        SET status = ?, admin_note = ?, updated_at = ?
        WHERE id = ?
      `).run(input.status, adminNote, now, returnId);

      if (input.status === 'Refunded') {
        db.prepare(`
          UPDATE orders
          SET payment_status = 'Refunded', updated_at = ?
          WHERE id = ?
        `).run(now, Number(existing.order_id));
      }

      const updated = db
        .prepare(`
          SELECT r.*, u.name as customer_name, u.email as customer_email
          FROM returns r
          INNER JOIN users u ON u.id = r.user_id
          WHERE r.id = ?
        `)
        .get(returnId) as Record<string, unknown>;
      return mapReturnRow(updated);
    },

    listAllCustomers(): AdminCustomerRow[] {
      const rows = db
        .prepare(`
          SELECT
            u.id,
            u.name,
            u.email,
            u.phone,
            u.address,
            u.created_at,
            COUNT(o.id) as order_count,
            COALESCE(SUM(CASE WHEN o.status != 'Cancelled' THEN o.total_inr ELSE 0 END), 0) as total_spent_inr
          FROM users u
          LEFT JOIN orders o ON o.user_id = u.id
          WHERE u.role = 'customer'
          GROUP BY u.id
          ORDER BY u.id DESC
        `)
        .all() as Record<string, unknown>[];

      return rows.map((row) => ({
        id: Number(row.id),
        name: String(row.name),
        email: String(row.email),
        phone: String(row.phone ?? ''),
        address: String(row.address ?? ''),
        orderCount: Number(row.order_count),
        totalSpentInr: Number(row.total_spent_inr),
        createdAt: String(row.created_at),
      }));
    },

    listAllTickets() {
      const rows = db
        .prepare(`
          SELECT t.*, u.name as customer_name, u.email as customer_email
          FROM tickets t
          INNER JOIN users u ON u.id = t.user_id
          ORDER BY CASE WHEN t.status = 'Open' THEN 0 WHEN t.status = 'In Progress' THEN 1 ELSE 2 END, t.updated_at DESC
        `)
        .all() as Record<string, unknown>[];
      return hydrateTickets(rows);
    },

    replyToTicket(ticketId, adminName, input) {
      const existing = db
        .prepare('SELECT * FROM tickets WHERE id = ?')
        .get(ticketId) as Record<string, unknown> | undefined;
      if (!existing) return null;

      const reply = (input.reply ?? '').trim();
      const nextStatus =
        input.status && isValidTicketStatus(input.status)
          ? input.status
          : reply.length > 0 && existing.status === 'Open'
            ? 'In Progress'
            : (String(existing.status) as TicketStatus);
      const nextPriority =
        input.priority && isValidTicketPriority(input.priority)
          ? input.priority
          : (String(existing.priority) as TicketPriority);
      const nextCategory =
        input.category && isValidTicketCategory(input.category)
          ? input.category
          : (String(existing.category) as TicketCategory);
      const nextNote =
        input.internalNote !== undefined
          ? input.internalNote.trim().slice(0, 600)
          : String(existing.internal_note ?? '');

      if (reply.length > 1500) {
        throw new DomainError(400, 'Reply must be 1500 characters or fewer.');
      }

      const now = new Date().toISOString();
      if (reply.length >= 1) {
        db.prepare(`
          INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, body, created_at)
          VALUES (?, 'admin', ?, ?, ?)
        `).run(ticketId, adminName || 'BGS Concierge', reply, now);
      }

      db.prepare(`
        UPDATE tickets
        SET status = ?, priority = ?, category = ?, internal_note = ?, updated_at = ?
        WHERE id = ?
      `).run(nextStatus, nextPriority, nextCategory, nextNote, now, ticketId);

      const rows = db
        .prepare(`
          SELECT t.*, u.name as customer_name, u.email as customer_email
          FROM tickets t
          INNER JOIN users u ON u.id = t.user_id
          WHERE t.id = ?
        `)
        .all(ticketId) as Record<string, unknown>[];
      return hydrateTickets(rows)[0] ?? null;
    },
  };
}

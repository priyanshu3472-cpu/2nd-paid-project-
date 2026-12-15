import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  AuthUser,
  OrderStatus,
  ReturnReason,
  ReturnStatus,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from './src/types.ts';
import { createDatabase, DomainError } from './server/db.ts';
import { checkRateLimit } from './server/security.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface AuthedRequest extends Request {
  authUser?: AuthUser;
  authToken?: string;
}

const store = createDatabase(path.resolve(__dirname, 'data/bgs-perfume.db'));

function extractBearerToken(req: Request): string {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

function getClientKey(req: Request, bucket: string): string {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  return `${bucket}:${ip}`;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const user = store.getUserByToken(token);
  if (!user) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  req.authUser = user;
  req.authToken = token;
  next();
}

function requireCustomer(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.authUser?.role !== 'customer') {
      res.status(403).json({ error: 'Customer account access required.' });
      return;
    }
    next();
  });
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.authUser?.role !== 'admin') {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    next();
  });
}

function handleRouteError(res: Response, err: unknown): void {
  if (err instanceof DomainError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  console.error('API error:', err);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '100kb' }));

  // Public storefront endpoints
  app.get('/api/product', (_req, res) => {
    try {
      res.json({ product: store.getProduct() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/reviews', (_req, res) => {
    try {
      res.json({ reviews: store.listReviews() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/reviews', (req, res) => {
    if (!checkRateLimit(getClientKey(req, 'review'), 12, 60_000)) {
      res.status(429).json({ error: 'Too many review submissions. Please wait a minute.' });
      return;
    }
    try {
      const token = extractBearerToken(req);
      const authedUser = token ? store.getUserByToken(token) : null;
      const { authorName = '', authorCity = '', rating, title = '', body = '' } = req.body ?? {};
      const review = store.createReview(authedUser, {
        authorName: String(authorName),
        authorCity: String(authorCity),
        rating: Number(rating),
        title: String(title),
        body: String(body),
      });
      res.status(201).json({ review });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Auth endpoints
  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.authUser });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) store.revokeSession(token);
    res.json({ ok: true });
  });

  app.post('/api/auth/register', (req, res) => {
    if (!checkRateLimit(getClientKey(req, 'register'), 15, 60_000)) {
      res.status(429).json({ error: 'Too many registration attempts. Please wait a minute.' });
      return;
    }
    try {
      const { name = '', email = '', password = '' } = req.body ?? {};
      const result = store.registerCustomer({
        name: String(name),
        email: String(email),
        password: String(password),
      });
      res.status(201).json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/auth/login', (req, res) => {
    if (!checkRateLimit(getClientKey(req, 'customer-login'), 20, 60_000)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a minute.' });
      return;
    }
    try {
      const { email = '', password = '' } = req.body ?? {};
      const result = store.loginCustomer({
        email: String(email),
        password: String(password),
      });
      if (!result) {
        res.status(401).json({ error: 'Invalid email address or password.' });
        return;
      }
      res.json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/auth/admin/status', (_req, res) => {
    try {
      res.json(store.getAdminAuthStatus(process.env));
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/auth/admin/claim', (req, res) => {
    if (!checkRateLimit(getClientKey(req, 'admin-claim'), 10, 60_000)) {
      res.status(429).json({ error: 'Too many setup attempts. Please wait a minute.' });
      return;
    }
    try {
      const { name = 'Store Administrator', email = '', password = '' } = req.body ?? {};
      const result = store.claimFirstRunAdmin(
        {
          name: String(name),
          email: String(email),
          password: String(password),
        },
        process.env,
      );
      res.status(201).json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/auth/admin/login', (req, res) => {
    if (!checkRateLimit(getClientKey(req, 'admin-login'), 15, 60_000)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a minute.' });
      return;
    }
    try {
      const { email = '', password = '' } = req.body ?? {};
      const result = store.loginAdmin(
        {
          email: String(email),
          password: String(password),
        },
        process.env,
      );
      if (!result) {
        res.status(401).json({ error: 'Invalid administrator credentials.' });
        return;
      }
      res.json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Customer portal routes (resource-owned by authenticated customer)
  app.get('/api/customer/orders', requireCustomer, (req: AuthedRequest, res) => {
    try {
      res.json({ orders: store.listCustomerOrders(req.authUser!.id) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/customer/orders', requireCustomer, (req: AuthedRequest, res) => {
    try {
      const { quantity, shippingName = '', shippingPhone = '', shippingAddress = '', notes = '' } =
        req.body ?? {};
      const order = store.placeOrder(req.authUser!.id, {
        quantity: Number(quantity),
        shippingName: String(shippingName),
        shippingPhone: String(shippingPhone),
        shippingAddress: String(shippingAddress),
        notes: String(notes),
      });
      res.status(201).json({ order, product: store.getProduct() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.put('/api/customer/profile', requireCustomer, (req: AuthedRequest, res) => {
    try {
      const { name = '', phone = '', address = '' } = req.body ?? {};
      const user = store.updateCustomerProfile(req.authUser!.id, {
        name: String(name),
        phone: String(phone),
        address: String(address),
      });
      res.json({ user });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/customer/wishlist', requireCustomer, (req: AuthedRequest, res) => {
    try {
      const user = store.toggleWishlist(req.authUser!.id);
      res.json({ user });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/customer/addresses', requireCustomer, (req: AuthedRequest, res) => {
    try {
      res.json({ addresses: store.listCustomerAddresses(req.authUser!.id) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/customer/addresses', requireCustomer, (req: AuthedRequest, res) => {
    try {
      const {
        label = 'Home',
        recipientName = '',
        phone = '',
        addressLine = '',
        isDefault = false,
      } = req.body ?? {};
      const address = store.createCustomerAddress(req.authUser!.id, {
        label: String(label),
        recipientName: String(recipientName),
        phone: String(phone),
        addressLine: String(addressLine),
        isDefault: Boolean(isDefault),
      });
      res.status(201).json({ address });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.delete('/api/customer/addresses/:id', requireCustomer, (req: AuthedRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid address ID.' });
        return;
      }
      const deleted = store.deleteCustomerAddress(req.authUser!.id, id);
      if (!deleted) {
        res.status(404).json({ error: 'Address not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/customer/tickets', requireCustomer, (req: AuthedRequest, res) => {
    try {
      res.json({ tickets: store.listCustomerTickets(req.authUser!.id) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/customer/tickets', requireCustomer, (req: AuthedRequest, res) => {
    try {
      const { subject = '', category, priority, message = '' } = req.body ?? {};
      const ticket = store.createTicket(req.authUser!.id, {
        subject: String(subject),
        category: category ? (String(category) as TicketCategory) : undefined,
        priority: priority ? (String(priority) as TicketPriority) : undefined,
        message: String(message),
      });
      res.status(201).json({ ticket });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/customer/tickets/:id/messages', requireCustomer, (req: AuthedRequest, res) => {
    try {
      const ticketId = Number(req.params.id);
      if (!Number.isInteger(ticketId) || ticketId <= 0) {
        res.status(400).json({ error: 'Invalid ticket ID.' });
        return;
      }
      const body = String(req.body?.body || '');
      const ticket = store.addCustomerTicketMessage(req.authUser!.id, ticketId, body);
      if (!ticket) {
        res.status(404).json({ error: 'Support ticket not found.' });
        return;
      }
      res.json({ ticket });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/customer/returns', requireCustomer, (req: AuthedRequest, res) => {
    try {
      res.json({ returns: store.listCustomerReturns(req.authUser!.id) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/customer/returns', requireCustomer, (req: AuthedRequest, res) => {
    try {
      const { orderId, reason = '', details = '' } = req.body ?? {};
      const returnRequest = store.createReturnRequest(req.authUser!.id, {
        orderId: Number(orderId),
        reason: String(reason) as ReturnReason,
        details: String(details),
      });
      res.status(201).json({ returnRequest });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Admin management routes (server-enforced admin role)
  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    try {
      res.json({ overview: store.getAdminOverview() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/admin/orders', requireAdmin, (_req, res) => {
    try {
      res.json({ orders: store.listAllOrders() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.patch('/api/admin/orders/:id', requireAdmin, (req, res) => {
    try {
      const orderId = Number(req.params.id);
      if (!Number.isInteger(orderId) || orderId <= 0) {
        res.status(400).json({ error: 'Invalid order ID.' });
        return;
      }
      const status = String(req.body?.status || '') as OrderStatus;
      const updated = store.updateOrderStatus(orderId, status);
      if (!updated) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      res.json({ order: updated });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/admin/customers', requireAdmin, (_req, res) => {
    try {
      res.json({ customers: store.listAllCustomers() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/admin/tickets', requireAdmin, (_req, res) => {
    try {
      res.json({ tickets: store.listAllTickets() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.patch('/api/admin/tickets/:id', requireAdmin, (req: AuthedRequest, res) => {
    try {
      const ticketId = Number(req.params.id);
      if (!Number.isInteger(ticketId) || ticketId <= 0) {
        res.status(400).json({ error: 'Invalid ticket ID.' });
        return;
      }
      const { reply, status, priority, category, internalNote } = req.body ?? {};
      const updated = store.replyToTicket(ticketId, req.authUser?.name || 'BGS Concierge', {
        reply: reply !== undefined ? String(reply) : undefined,
        status: status !== undefined ? (String(status) as TicketStatus) : undefined,
        priority: priority !== undefined ? (String(priority) as TicketPriority) : undefined,
        category: category !== undefined ? (String(category) as TicketCategory) : undefined,
        internalNote: internalNote !== undefined ? String(internalNote) : undefined,
      });
      if (!updated) {
        res.status(404).json({ error: 'Support ticket not found.' });
        return;
      }
      res.json({ ticket: updated });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/admin/returns', requireAdmin, (_req, res) => {
    try {
      res.json({ returns: store.listAllReturns() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.patch('/api/admin/returns/:id', requireAdmin, (req, res) => {
    try {
      const returnId = Number(req.params.id);
      if (!Number.isInteger(returnId) || returnId <= 0) {
        res.status(400).json({ error: 'Invalid return ID.' });
        return;
      }
      const { status = '', adminNote } = req.body ?? {};
      const updated = store.updateReturnStatus(returnId, {
        status: String(status) as ReturnStatus,
        adminNote: adminNote !== undefined ? String(adminNote) : undefined,
      });
      if (!updated) {
        res.status(404).json({ error: 'Return request not found.' });
        return;
      }
      res.json({ returnRequest: updated });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.delete('/api/admin/reviews/:id', requireAdmin, (req, res) => {
    try {
      const reviewId = Number(req.params.id);
      if (!Number.isInteger(reviewId) || reviewId <= 0) {
        res.status(400).json({ error: 'Invalid review ID.' });
        return;
      }
      const deleted = store.deleteReview(reviewId);
      if (!deleted) {
        res.status(404).json({ error: 'Review not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.put('/api/admin/product', requireAdmin, (req, res) => {
    try {
      const {
        name = '',
        tagline = '',
        description = '',
        scentNotes = '',
        volumeMl,
        priceInr,
        stock,
      } = req.body ?? {};
      const product = store.updateProduct({
        name: String(name),
        tagline: String(tagline),
        description: String(description),
        scentNotes: String(scentNotes),
        volumeMl: Number(volumeMl),
        priceInr: Number(priceInr),
        stock: Number(stock),
      });
      res.json({ product });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint not found.' });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BGS Perfume server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

import type {
  DailyRevenuePoint,
  OrderRecord,
  OrderStatus,
  ProductReview,
  ReturnReason,
  ReturnStatus,
  StatusBreakdownItem,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from '../types.ts';

export const ORDER_STATUSES: readonly OrderStatus[] = [
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
] as const;

export const TICKET_STATUSES: readonly TicketStatus[] = [
  'Open',
  'In Progress',
  'Resolved',
] as const;

export const TICKET_PRIORITIES: readonly TicketPriority[] = [
  'Low',
  'Medium',
  'High',
] as const;

export const TICKET_CATEGORIES: readonly TicketCategory[] = [
  'Order Delivery',
  'Product Question',
  'Gifting',
  'Returns',
] as const;

export const RETURN_STATUSES: readonly ReturnStatus[] = [
  'Requested',
  'Approved',
  'Picked Up',
  'Refunded',
  'Rejected',
] as const;

export const RETURN_REASONS: readonly ReturnReason[] = [
  'Damaged or leaked bottle',
  'Packaging damaged in transit',
  'Wrong item delivered',
  'Scent not as expected',
  'Changed mind (Unopened)',
] as const;

export const MAX_ORDER_QUANTITY = 10;

export function formatInr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `₹${safe.toLocaleString('en-IN')}`;
}

export function calculateOrderTotal(unitPriceInr: number, quantity: number): number {
  if (!Number.isFinite(unitPriceInr) || unitPriceInr < 0) return 0;
  if (!Number.isInteger(quantity) || quantity <= 0) return 0;
  return Math.round(unitPriceInr) * quantity;
}

export function validateOrderQuantity(
  quantity: number,
  availableStock: number,
): { ok: true } | { ok: false; error: string } {
  if (!Number.isInteger(quantity) || quantity < 1) {
    return { ok: false, error: 'Quantity must be at least 1 bottle.' };
  }
  if (quantity > MAX_ORDER_QUANTITY) {
    return { ok: false, error: `Maximum ${MAX_ORDER_QUANTITY} bottles per order.` };
  }
  if (availableStock <= 0) {
    return { ok: false, error: 'This fragrance is currently out of stock.' };
  }
  if (quantity > availableStock) {
    return {
      ok: false,
      error: `Only ${availableStock} ${availableStock === 1 ? 'bottle' : 'bottles'} currently in stock.`,
    };
  }
  return { ok: true };
}

export function isValidOrderStatus(value: string): value is OrderStatus {
  return (ORDER_STATUSES as readonly string[]).includes(value);
}

export function isValidTicketStatus(value: string): value is TicketStatus {
  return (TICKET_STATUSES as readonly string[]).includes(value);
}

export function isValidTicketPriority(value: string): value is TicketPriority {
  return (TICKET_PRIORITIES as readonly string[]).includes(value);
}

export function isValidTicketCategory(value: string): value is TicketCategory {
  return (TICKET_CATEGORIES as readonly string[]).includes(value);
}

export function isValidReturnStatus(value: string): value is ReturnStatus {
  return (RETURN_STATUSES as readonly string[]).includes(value);
}

export function isValidReturnReason(value: string): value is ReturnReason {
  return (RETURN_REASONS as readonly string[]).includes(value);
}

export function isValidEmail(email: string): boolean {
  const trimmed = email.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed) && trimmed.length <= 180;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validatePasswordStrength(password: string): { ok: true } | { ok: false; error: string } {
  if (typeof password !== 'string' || password.length < 8) {
    return { ok: false, error: 'Password must be at least 8 characters long.' };
  }
  if (password.length > 128) {
    return { ok: false, error: 'Password must be 128 characters or fewer.' };
  }
  return { ok: true };
}

export function parseScentNotes(scentNotes: string): string[] {
  return scentNotes
    .split(/[·,|]/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatTimeShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function calculateReviewSummary(reviews: Pick<ProductReview, 'rating'>[]): {
  average: number;
  total: number;
  distribution: { stars: number; count: number; percentage: number }[];
} {
  const total = reviews.length;
  if (total === 0) {
    return {
      average: 0,
      total: 0,
      distribution: [5, 4, 3, 2, 1].map((stars) => ({ stars, count: 0, percentage: 0 })),
    };
  }
  const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
  const average = Math.round((sum / total) * 10) / 10;
  const distribution = [5, 4, 3, 2, 1].map((stars) => {
    const count = reviews.filter((r) => r.rating === stars).length;
    return {
      stars,
      count,
      percentage: Math.round((count / total) * 100),
    };
  });
  return { average, total, distribution };
}

export function buildDailyRevenueSeries(
  orders: Pick<OrderRecord, 'createdAt' | 'totalInr' | 'status'>[],
  now: Date = new Date(),
  days = 7,
): DailyRevenuePoint[] {
  const buckets: DailyRevenuePoint[] = [];
  const byKey = new Map<string, DailyRevenuePoint>();
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const d = new Date(now.getTime() - offset * 24 * 60 * 60 * 1000);
    const key = d.toISOString().slice(0, 10);
    const point: DailyRevenuePoint = {
      label: dayNames[d.getUTCDay()],
      dateKey: key,
      revenueInr: 0,
      ordersCount: 0,
    };
    buckets.push(point);
    byKey.set(key, point);
  }

  for (const order of orders) {
    if (order.status === 'Cancelled') continue;
    const key = String(order.createdAt).slice(0, 10);
    const bucket = byKey.get(key);
    if (bucket) {
      bucket.revenueInr += order.totalInr;
      bucket.ordersCount += 1;
    }
  }

  return buckets;
}

export function buildStatusBreakdown(
  orders: Pick<OrderRecord, 'status'>[],
): StatusBreakdownItem[] {
  const total = orders.length;
  return ORDER_STATUSES.map((status) => {
    const count = orders.filter((o) => o.status === status).length;
    const percentage = total > 0 ? Math.round((count / total) * 100) : 0;
    return { status, count, percentage };
  });
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function serializeOrdersCsv(orders: OrderRecord[]): string {
  const header = [
    'Order Code',
    'Date',
    'Customer',
    'Email',
    'Product',
    'Quantity',
    'Total (INR)',
    'Status',
    'Shipping Address',
  ];
  const rows = orders.map((o) =>
    [
      o.orderCode,
      formatShortDate(o.createdAt),
      o.customerName ?? o.shippingName,
      o.customerEmail ?? '',
      o.productName,
      o.quantity,
      o.totalInr,
      o.status,
      o.shippingAddress,
    ]
      .map(escapeCsvCell)
      .join(','),
  );
  return [header.join(','), ...rows].join('\n');
}

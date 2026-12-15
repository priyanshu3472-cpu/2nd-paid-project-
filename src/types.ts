export type UserRole = 'customer' | 'admin';

export type OrderStatus = 'Processing' | 'Shipped' | 'Delivered' | 'Cancelled';

export type TicketStatus = 'Open' | 'In Progress' | 'Resolved';

export type TicketPriority = 'Low' | 'Medium' | 'High';

export type TicketCategory =
  | 'Order Delivery'
  | 'Product Question'
  | 'Gifting'
  | 'Returns';

export type ReturnStatus = 'Requested' | 'Approved' | 'Picked Up' | 'Refunded' | 'Rejected';

export type ReturnReason =
  | 'Damaged or leaked bottle'
  | 'Packaging damaged in transit'
  | 'Wrong item delivered'
  | 'Scent not as expected'
  | 'Changed mind (Unopened)';

export type PageView =
  | 'store'
  | 'customer-login'
  | 'customer-register'
  | 'admin-login'
  | 'customer-dashboard'
  | 'admin-dashboard';

export type CustomerTab = 'orders' | 'returns' | 'profile' | 'addresses' | 'wishlist' | 'support';

export type AdminTab =
  | 'overview'
  | 'orders'
  | 'returns'
  | 'customers'
  | 'support'
  | 'reviews'
  | 'product';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  phone: string;
  address: string;
  wishlisted: boolean;
  createdAt: string;
}

export interface SavedAddress {
  id: number;
  userId: number;
  label: string;
  recipientName: string;
  phone: string;
  addressLine: string;
  isDefault: boolean;
  createdAt: string;
}

export interface Product {
  id: number;
  name: string;
  tagline: string;
  description: string;
  scentNotes: string;
  volumeMl: number;
  priceInr: number;
  stock: number;
  updatedAt: string;
}

export interface ProductReview {
  id: number;
  userId: number | null;
  authorName: string;
  authorCity: string;
  rating: number;
  title: string;
  body: string;
  verifiedPurchase: boolean;
  createdAt: string;
}

export interface OrderRecord {
  id: number;
  orderCode: string;
  userId: number;
  customerName?: string;
  customerEmail?: string;
  productId: number;
  productName: string;
  quantity: number;
  unitPriceInr: number;
  totalInr: number;
  status: OrderStatus;
  paymentStatus: string;
  shippingName: string;
  shippingPhone: string;
  shippingAddress: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface TicketMessage {
  id: number;
  ticketId: number;
  senderRole: UserRole;
  senderName: string;
  body: string;
  createdAt: string;
}

export interface SupportTicket {
  id: number;
  ticketCode: string;
  userId: number;
  customerName?: string;
  customerEmail?: string;
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  internalNote: string;
  messages: TicketMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface ReturnRecord {
  id: number;
  returnCode: string;
  orderId: number;
  orderCode: string;
  userId: number;
  customerName?: string;
  customerEmail?: string;
  productName: string;
  quantity: number;
  refundAmountInr: number;
  reason: ReturnReason;
  details: string;
  status: ReturnStatus;
  adminNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface DailyRevenuePoint {
  label: string;
  dateKey: string;
  revenueInr: number;
  ordersCount: number;
}

export interface StatusBreakdownItem {
  status: OrderStatus;
  count: number;
  percentage: number;
}

export interface AdminOverview {
  totalSalesInr: number;
  totalOrders: number;
  totalCustomers: number;
  avgOrderValueInr: number;
  openTickets: number;
  totalReturns: number;
  pendingReturns: number;
  refundedAmountInr: number;
  avgRating: number;
  reviewCount: number;
  dailyRevenue: DailyRevenuePoint[];
  statusBreakdown: StatusBreakdownItem[];
  recentOrders: OrderRecord[];
}

export interface AdminCustomerRow {
  id: number;
  name: string;
  email: string;
  phone: string;
  address: string;
  orderCount: number;
  totalSpentInr: number;
  createdAt: string;
}

export interface AdminAuthStatus {
  hasAdmin: boolean;
  envConfigured: boolean;
  defaultAdminEmail: string;
}

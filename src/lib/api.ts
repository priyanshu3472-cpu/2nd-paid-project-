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
  TicketPriority,
  TicketStatus,
} from '../types';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string | null;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const res = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const message =
      typeof payload.error === 'string'
        ? payload.error
        : `Request failed (${res.status})`;
    throw new ApiError(res.status, message);
  }
  return payload as T;
}

export const api = {
  getProduct() {
    return request<{ product: Product }>('/api/product');
  },

  getReviews() {
    return request<{ reviews: ProductReview[] }>('/api/reviews');
  },

  createReview(
    body: { authorName: string; authorCity: string; rating: number; title: string; body: string },
    token?: string | null,
  ) {
    return request<{ review: ProductReview }>('/api/reviews', {
      method: 'POST',
      body,
      token,
    });
  },

  getAdminStatus() {
    return request<AdminAuthStatus>('/api/auth/admin/status');
  },

  claimAdmin(body: { name: string; email: string; password: string }) {
    return request<{ user: AuthUser; token: string }>('/api/auth/admin/claim', {
      method: 'POST',
      body,
    });
  },

  registerCustomer(body: { name: string; email: string; password: string }) {
    return request<{ user: AuthUser; token: string }>('/api/auth/register', {
      method: 'POST',
      body,
    });
  },

  loginCustomer(body: { email: string; password: string }) {
    return request<{ user: AuthUser; token: string }>('/api/auth/login', {
      method: 'POST',
      body,
    });
  },

  loginAdmin(body: { email: string; password: string }) {
    return request<{ user: AuthUser; token: string }>('/api/auth/admin/login', {
      method: 'POST',
      body,
    });
  },

  logout(token: string) {
    return request<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
      token,
    });
  },

  getCustomerOrders(token: string) {
    return request<{ orders: OrderRecord[] }>('/api/customer/orders', { token });
  },

  placeOrder(
    token: string,
    body: {
      quantity: number;
      shippingName: string;
      shippingPhone: string;
      shippingAddress: string;
      notes?: string;
    },
  ) {
    return request<{ order: OrderRecord; product: Product }>('/api/customer/orders', {
      method: 'POST',
      body,
      token,
    });
  },

  updateCustomerProfile(
    token: string,
    body: { name: string; phone: string; address: string },
  ) {
    return request<{ user: AuthUser }>('/api/customer/profile', {
      method: 'PUT',
      body,
      token,
    });
  },

  toggleWishlist(token: string) {
    return request<{ user: AuthUser }>('/api/customer/wishlist', {
      method: 'POST',
      token,
    });
  },

  getCustomerAddresses(token: string) {
    return request<{ addresses: SavedAddress[] }>('/api/customer/addresses', { token });
  },

  createCustomerAddress(
    token: string,
    body: { label: string; recipientName: string; phone: string; addressLine: string; isDefault?: boolean },
  ) {
    return request<{ address: SavedAddress }>('/api/customer/addresses', {
      method: 'POST',
      body,
      token,
    });
  },

  deleteCustomerAddress(token: string, addressId: number) {
    return request<{ ok: boolean }>(`/api/customer/addresses/${addressId}`, {
      method: 'DELETE',
      token,
    });
  },

  getCustomerTickets(token: string) {
    return request<{ tickets: SupportTicket[] }>('/api/customer/tickets', { token });
  },

  createTicket(
    token: string,
    body: { subject: string; category?: TicketCategory; priority?: TicketPriority; message: string },
  ) {
    return request<{ ticket: SupportTicket }>('/api/customer/tickets', {
      method: 'POST',
      body,
      token,
    });
  },

  sendCustomerTicketMessage(token: string, ticketId: number, body: string) {
    return request<{ ticket: SupportTicket }>(`/api/customer/tickets/${ticketId}/messages`, {
      method: 'POST',
      body: { body },
      token,
    });
  },

  getCustomerReturns(token: string) {
    return request<{ returns: ReturnRecord[] }>('/api/customer/returns', { token });
  },

  createCustomerReturn(
    token: string,
    body: { orderId: number; reason: ReturnReason; details?: string },
  ) {
    return request<{ returnRequest: ReturnRecord }>('/api/customer/returns', {
      method: 'POST',
      body,
      token,
    });
  },

  getAdminOverview(token: string) {
    return request<{ overview: AdminOverview }>('/api/admin/overview', { token });
  },

  getAdminOrders(token: string) {
    return request<{ orders: OrderRecord[] }>('/api/admin/orders', { token });
  },

  updateAdminOrderStatus(token: string, orderId: number, status: OrderStatus) {
    return request<{ order: OrderRecord }>(`/api/admin/orders/${orderId}`, {
      method: 'PATCH',
      body: { status },
      token,
    });
  },

  getAdminCustomers(token: string) {
    return request<{ customers: AdminCustomerRow[] }>('/api/admin/customers', { token });
  },

  getAdminTickets(token: string) {
    return request<{ tickets: SupportTicket[] }>('/api/admin/tickets', { token });
  },

  updateAdminTicket(
    token: string,
    ticketId: number,
    body: {
      reply?: string;
      status?: TicketStatus;
      priority?: TicketPriority;
      category?: TicketCategory;
      internalNote?: string;
    },
  ) {
    return request<{ ticket: SupportTicket }>(`/api/admin/tickets/${ticketId}`, {
      method: 'PATCH',
      body,
      token,
    });
  },

  getAdminReturns(token: string) {
    return request<{ returns: ReturnRecord[] }>('/api/admin/returns', { token });
  },

  updateAdminReturn(
    token: string,
    returnId: number,
    body: { status: ReturnStatus; adminNote?: string },
  ) {
    return request<{ returnRequest: ReturnRecord }>(`/api/admin/returns/${returnId}`, {
      method: 'PATCH',
      body,
      token,
    });
  },

  deleteAdminReview(token: string, reviewId: number) {
    return request<{ ok: boolean }>(`/api/admin/reviews/${reviewId}`, {
      method: 'DELETE',
      token,
    });
  },

  updateAdminProduct(
    token: string,
    body: {
      name: string;
      tagline: string;
      description: string;
      scentNotes: string;
      volumeMl: number;
      priceInr: number;
      stock: number;
    },
  ) {
    return request<{ product: Product }>('/api/admin/product', {
      method: 'PUT',
      body,
      token,
    });
  },
};

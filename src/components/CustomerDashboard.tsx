import { useCallback, useEffect, useState } from 'react';
import {
  ChevronRight,
  Clock,
  Heart,
  MapPin,
  MessageSquare,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Send,
  Trash2,
  Truck,
  User,
} from 'lucide-react';
import type {
  AuthUser,
  CustomerTab,
  OrderRecord,
  OrderStatus,
  Product,
  ReturnReason,
  ReturnRecord,
  ReturnStatus,
  SavedAddress,
  SupportTicket,
  TicketCategory,
  TicketPriority,
} from '../types';
import { api, ApiError } from '../lib/api';
import {
  calculateOrderTotal,
  formatInr,
  formatShortDate,
  formatTimeShort,
  MAX_ORDER_QUANTITY,
  RETURN_REASONS,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
} from '../utils/commerce';

const HERO_BOTTLE_IMG = '/assets/aistudio/1797364594975_2f13f571.png';

interface CustomerDashboardProps {
  user: AuthUser;
  token: string;
  product: Product | null;
  initialQuantity: number;
  initialShowOrderForm: boolean;
  initialTab?: CustomerTab;
  onUserUpdated: (user: AuthUser) => void;
  onProductUpdated: (product: Product) => void;
  onNotify: (message: string, isError?: boolean) => void;
  onNavigateStore: () => void;
}

function statusTextColor(status: OrderStatus): string {
  switch (status) {
    case 'Delivered':
      return 'text-sage';
    case 'Processing':
      return 'text-gold';
    case 'Cancelled':
      return 'text-crimson';
    case 'Shipped':
    default:
      return 'text-ink';
  }
}

const TRACKING_STEPS = ['Order Placed', 'Processing', 'Shipped', 'Delivered'] as const;
const RETURN_STEPS = ['Requested', 'Approved', 'Picked Up', 'Refunded'] as const;

function getStepIndex(status: OrderStatus): number {
  if (status === 'Delivered') return 3;
  if (status === 'Shipped') return 2;
  if (status === 'Processing') return 1;
  return 0;
}

function getReturnStepIndex(status: ReturnStatus): number {
  if (status === 'Refunded') return 3;
  if (status === 'Picked Up') return 2;
  if (status === 'Approved') return 1;
  return 0;
}

function returnStatusColor(status: ReturnStatus): string {
  switch (status) {
    case 'Refunded':
      return 'text-sage';
    case 'Rejected':
      return 'text-crimson';
    case 'Approved':
    case 'Picked Up':
      return 'text-ink';
    case 'Requested':
    default:
      return 'text-gold';
  }
}

export function CustomerDashboard({
  user,
  token,
  product,
  initialQuantity,
  initialShowOrderForm,
  initialTab = 'orders',
  onUserUpdated,
  onProductUpdated,
  onNotify,
  onNavigateStore,
}: CustomerDashboardProps) {
  const [tab, setTab] = useState<CustomerTab>(initialTab);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [returns, setReturns] = useState<ReturnRecord[]>([]);
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);

  // Order history search, sort, & tracking state
  const [orderSearch, setOrderSearch] = useState('');
  const [orderSort, setOrderSort] = useState<'newest' | 'oldest' | 'highest'>('newest');
  const [trackingOrderId, setTrackingOrderId] = useState<number | null>(null);

  // Order composer state
  const [showOrderForm, setShowOrderForm] = useState(initialShowOrderForm);
  const [orderQty, setOrderQty] = useState(initialQuantity);
  const [shippingName, setShippingName] = useState(user.name);
  const [shippingPhone, setShippingPhone] = useState(user.phone);
  const [shippingAddress, setShippingAddress] = useState(user.address);
  const [orderNotes, setOrderNotes] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);

  // Profile form state
  const [profileName, setProfileName] = useState(user.name);
  const [profilePhone, setProfilePhone] = useState(user.phone);
  const [profileAddress, setProfileAddress] = useState(user.address);
  const [savingProfile, setSavingProfile] = useState(false);

  // Saved addresses composer
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrRecipient, setAddrRecipient] = useState(user.name);
  const [addrPhone, setAddrPhone] = useState(user.phone);
  const [addrLine, setAddrLine] = useState('');
  const [savingAddress, setSavingAddress] = useState(false);

  // Support desk state
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
  const [showNewTicket, setShowNewTicket] = useState(false);
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketCategory, setTicketCategory] = useState<TicketCategory>('Order Delivery');
  const [ticketPriority, setTicketPriority] = useState<TicketPriority>('Medium');
  const [ticketMessage, setTicketMessage] = useState('');
  const [submittingTicket, setSubmittingTicket] = useState(false);
  const [followUpText, setFollowUpText] = useState('');
  const [sendingFollowUp, setSendingFollowUp] = useState(false);

  // Returns request state
  const [showReturnForm, setShowReturnForm] = useState(false);
  const [returnOrderId, setReturnOrderId] = useState<number | ''>('');
  const [returnReason, setReturnReason] = useState<ReturnReason>(RETURN_REASONS[0]);
  const [returnDetails, setReturnDetails] = useState('');
  const [submittingReturn, setSubmittingReturn] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ordersRes, returnsRes, addrRes, ticketsRes] = await Promise.all([
        api.getCustomerOrders(token),
        api.getCustomerReturns(token),
        api.getCustomerAddresses(token),
        api.getCustomerTickets(token),
      ]);
      setOrders(ordersRes.orders);
      setReturns(returnsRes.returns);
      setAddresses(addrRes.addresses);
      setTickets(ticketsRes.tickets);
      if (ticketsRes.tickets.length > 0) {
        setSelectedTicketId((prev) => prev ?? ticketsRes.tickets[0].id);
      }
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Unable to load your account data.',
        true,
      );
    } finally {
      setLoading(false);
    }
  }, [token, onNotify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    setProfileName(user.name);
    setProfilePhone(user.phone);
    setProfileAddress(user.address);
    if (!shippingName) setShippingName(user.name);
    if (!shippingPhone && user.phone) setShippingPhone(user.phone);
    if (!shippingAddress && user.address) setShippingAddress(user.address);
  }, [user, shippingName, shippingPhone, shippingAddress]);

  async function handlePlaceOrder(e: React.FormEvent) {
    e.preventDefault();
    setPlacingOrder(true);
    try {
      const res = await api.placeOrder(token, {
        quantity: orderQty,
        shippingName,
        shippingPhone,
        shippingAddress,
        notes: orderNotes,
      });
      setOrders((prev) => [res.order, ...prev]);
      onProductUpdated(res.product);
      setShowOrderForm(false);
      setOrderNotes('');
      setTrackingOrderId(res.order.id);
      onNotify(`Order #${res.order.orderCode} confirmed — preparing shipment.`);
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Could not place order.', true);
    } finally {
      setPlacingOrder(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await api.updateCustomerProfile(token, {
        name: profileName,
        phone: profilePhone,
        address: profileAddress,
      });
      onUserUpdated(res.user);
      setShippingName(res.user.name);
      setShippingPhone(res.user.phone);
      setShippingAddress(res.user.address);
      onNotify('Account details saved.');
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Could not save profile.', true);
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleAddAddress(e: React.FormEvent) {
    e.preventDefault();
    setSavingAddress(true);
    try {
      const res = await api.createCustomerAddress(token, {
        label: addrLabel,
        recipientName: addrRecipient,
        phone: addrPhone,
        addressLine: addrLine,
        isDefault: addresses.length === 0,
      });
      setAddresses((prev) => [res.address, ...prev]);
      setAddrLine('');
      onNotify('Delivery address saved.');
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Could not save address.', true);
    } finally {
      setSavingAddress(false);
    }
  }

  async function handleDeleteAddress(id: number) {
    try {
      await api.deleteCustomerAddress(token, id);
      setAddresses((prev) => prev.filter((a) => a.id !== id));
      onNotify('Address removed.');
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Could not remove address.', true);
    }
  }

  async function handleToggleWishlist() {
    try {
      const res = await api.toggleWishlist(token);
      onUserUpdated(res.user);
      onNotify(res.user.wishlisted ? 'Saved to your wishlist.' : 'Removed from wishlist.');
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Unable to update wishlist.', true);
    }
  }

  async function handleSubmitTicket(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingTicket(true);
    try {
      const res = await api.createTicket(token, {
        subject: ticketSubject,
        category: ticketCategory,
        priority: ticketPriority,
        message: ticketMessage,
      });
      setTickets((prev) => [res.ticket, ...prev]);
      setSelectedTicketId(res.ticket.id);
      setShowNewTicket(false);
      setTicketSubject('');
      setTicketMessage('');
      onNotify(`Support ticket ${res.ticket.ticketCode} opened.`);
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Could not open support ticket.',
        true,
      );
    } finally {
      setSubmittingTicket(false);
    }
  }

  async function handleSendFollowUp(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTicketId || followUpText.trim().length < 2) return;
    setSendingFollowUp(true);
    try {
      const res = await api.sendCustomerTicketMessage(token, selectedTicketId, followUpText);
      setTickets((prev) => prev.map((t) => (t.id === selectedTicketId ? res.ticket : t)));
      setFollowUpText('');
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Could not send message.', true);
    } finally {
      setSendingFollowUp(false);
    }
  }

  function handleNeedHelpForOrder(orderCode: string) {
    setTab('support');
    setShowNewTicket(true);
    setTicketSubject(`Question about order #${orderCode}`);
    setTicketCategory('Order Delivery');
  }

  const maxOrderQty = product
    ? Math.max(1, Math.min(MAX_ORDER_QUANTITY, product.stock || 1))
    : 1;
  const orderTotal = product ? calculateOrderTotal(product.priceInr, orderQty) : 0;

  const filteredOrders = orders
    .filter((o) => {
      const q = orderSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        o.orderCode.toLowerCase().includes(q) ||
        o.productName.toLowerCase().includes(q) ||
        o.status.toLowerCase().includes(q) ||
        o.shippingAddress.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      if (orderSort === 'oldest') return a.id - b.id;
      if (orderSort === 'highest') return b.totalInr - a.totalInr;
      return b.id - a.id;
    });

  async function handleSubmitReturn(e: React.FormEvent) {
    e.preventDefault();
    if (!returnOrderId) {
      onNotify('Please select an order to return.', true);
      return;
    }
    setSubmittingReturn(true);
    try {
      const res = await api.createCustomerReturn(token, {
        orderId: Number(returnOrderId),
        reason: returnReason,
        details: returnDetails,
      });
      setReturns((prev) => [res.returnRequest, ...prev]);
      setShowReturnForm(false);
      setReturnOrderId('');
      setReturnDetails('');
      onNotify(`Return request #${res.returnRequest.returnCode} submitted.`);
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Could not submit return request.', true);
    } finally {
      setSubmittingReturn(false);
    }
  }

  function handleStartReturnForOrder(orderId: number) {
    setReturnOrderId(orderId);
    setShowReturnForm(true);
    setTab('returns');
  }

  const returnByOrderId = new Map<number, ReturnRecord>(
    returns.map((r) => [r.orderId, r]),
  );
  const eligibleReturnOrders = orders.filter(
    (o) => o.status !== 'Cancelled' && !returnByOrderId.has(o.id),
  );

  const activeTicket = tickets.find((t) => t.id === selectedTicketId) ?? tickets[0] ?? null;

  const tabTitles: Record<CustomerTab, string> = {
    profile: 'Account Details',
    orders: 'Order History',
    returns: 'Returns',
    addresses: 'Addresses',
    wishlist: 'Wishlist',
    support: 'Customer Support',
  };

  return (
    <div className="mx-auto max-w-[1260px] px-4 py-6 sm:px-6 sm:py-9 lg:px-8">
      {/* Breadcrumb bar (inspired by Reference 1) */}
      <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-1.5 text-xs text-muted">
        <button
          type="button"
          onClick={onNavigateStore}
          className="cursor-pointer hover:text-ink"
        >
          Store
        </button>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        <span>My Account</span>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="font-semibold text-ink">{tabTitles[tab]}</span>
      </nav>

      {/* Main 2-column Account Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[250px_1fr]">
        {/* Left Account Sidebar */}
        <aside
          aria-label="Customer account sections"
          className="rounded-2xl border border-line bg-paper p-3 lg:self-start"
        >
          <div className="border-b border-line px-3 pb-3 pt-1">
            <p className="text-sm font-semibold text-ink">{user.name}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>

          <div className="mt-2 flex flex-row gap-1 overflow-x-auto lg:flex-col">
            {(
              [
                { id: 'profile', label: 'Account Details', icon: User, count: null },
                { id: 'orders', label: 'Order History', icon: Clock, count: orders.length },
                { id: 'returns', label: 'Returns', icon: RotateCcw, count: returns.length },
                { id: 'addresses', label: 'Addresses', icon: MapPin, count: addresses.length },
                {
                  id: 'wishlist',
                  label: 'Wishlist',
                  icon: Heart,
                  count: user.wishlisted ? 1 : 0,
                },
                {
                  id: 'support',
                  label: 'Customer Support',
                  icon: MessageSquare,
                  count: tickets.length,
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-3 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-left text-sm transition-colors ${
                    active
                      ? 'bg-cream font-semibold text-ink'
                      : 'text-muted hover:bg-cream/60 hover:text-ink'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 ${active ? 'text-gold' : 'text-muted'}`}
                      aria-hidden="true"
                    />
                    {item.label}
                  </span>
                  {item.count !== null && (
                    <span className="font-mono text-xs text-muted tabular-nums">
                      ({item.count})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Main Content Area */}
        <section className="min-w-0">
          {/* ORDER HISTORY TAB (Reference 1 layout) */}
          {tab === 'orders' && (
            <div>
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h1 className="font-serif text-3xl font-semibold text-ink sm:text-4xl">
                    Order history
                  </h1>
                  <p className="mt-1 text-xs text-muted tabular-nums">
                    <span data-testid="customer-orders-count">{orders.length}</span>{' '}
                    {orders.length === 1 ? 'order' : 'orders'} in your BGS account
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      aria-label="Search order history"
                      placeholder="Search orders..."
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      className="min-h-[40px] w-48 rounded-lg border border-line bg-paper py-2 pl-9 pr-3 text-sm text-ink sm:w-52"
                    />
                  </div>

                  <select
                    aria-label="Sort orders"
                    value={orderSort}
                    onChange={(e) =>
                      setOrderSort(e.target.value as 'newest' | 'oldest' | 'highest')
                    }
                    className="min-h-[40px] cursor-pointer rounded-lg border border-line bg-paper px-3 py-2 text-xs font-medium text-ink"
                  >
                    <option value="newest">Sort: Newest first</option>
                    <option value="oldest">Sort: Oldest first</option>
                    <option value="highest">Sort: Highest total</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setShowOrderForm((prev) => !prev)}
                    className="min-h-[40px] cursor-pointer whitespace-nowrap rounded-lg bg-gold px-4 py-2 text-xs font-semibold text-paper hover:bg-gold-hover sm:text-sm"
                  >
                    {showOrderForm ? 'Close Form' : 'Place New Order'}
                  </button>
                </div>
              </div>

              {/* Place New Order Drawer */}
              {showOrderForm && product && (
                <form
                  onSubmit={handlePlaceOrder}
                  className="mt-6 rounded-2xl border border-line bg-paper p-6 sm:p-7"
                  aria-label="Place new fragrance order"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
                    <div>
                      <h2 className="font-serif text-2xl font-semibold text-ink">
                        Order {product.name} ({product.volumeMl} ml)
                      </h2>
                      <p className="mt-0.5 text-xs text-muted">
                        Unit price {formatInr(product.priceInr)} · Pay on Delivery (unpaid demo
                        order)
                      </p>
                    </div>
                  </div>

                  {addresses.length > 0 && (
                    <div className="mt-4">
                      <p className="text-xs font-semibold text-muted">Use a saved address</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {addresses.map((addr) => (
                          <button
                            key={addr.id}
                            type="button"
                            onClick={() => {
                              setShippingName(addr.recipientName);
                              setShippingPhone(addr.phone);
                              setShippingAddress(addr.addressLine);
                            }}
                            className="min-h-[36px] cursor-pointer rounded-lg border border-line bg-cream px-3 py-1.5 text-xs font-medium text-ink hover:border-gold"
                          >
                            {addr.label}: {addr.recipientName}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="order-name" className="block text-xs font-semibold text-ink">
                        Recipient full name
                      </label>
                      <input
                        id="order-name"
                        type="text"
                        required
                        minLength={2}
                        value={shippingName}
                        onChange={(e) => setShippingName(e.target.value)}
                        className="mt-1.5 min-h-[44px] w-full rounded-lg border border-line bg-white px-3.5 py-2 text-sm text-ink"
                      />
                    </div>
                    <div>
                      <label htmlFor="order-phone" className="block text-xs font-semibold text-ink">
                        Phone number
                      </label>
                      <input
                        id="order-phone"
                        type="tel"
                        required
                        minLength={7}
                        placeholder="+91 98765 43210"
                        value={shippingPhone}
                        onChange={(e) => setShippingPhone(e.target.value)}
                        className="mt-1.5 min-h-[44px] w-full rounded-lg border border-line bg-white px-3.5 py-2 text-sm text-ink"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="order-address"
                        className="block text-xs font-semibold text-ink"
                      >
                        Delivery address
                      </label>
                      <textarea
                        id="order-address"
                        required
                        minLength={8}
                        rows={2}
                        placeholder="House/Flat, Street, City, PIN code"
                        value={shippingAddress}
                        onChange={(e) => setShippingAddress(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-line bg-white px-3.5 py-2.5 text-sm text-ink"
                      />
                    </div>
                    <div>
                      <span className="block text-xs font-semibold text-ink">Quantity</span>
                      <div className="mt-1.5 inline-flex items-center rounded-lg border border-line bg-cream">
                        <button
                          type="button"
                          aria-label="Decrease order quantity"
                          disabled={orderQty <= 1}
                          onClick={() => setOrderQty((q) => Math.max(1, q - 1))}
                          className="flex h-11 w-11 cursor-pointer items-center justify-center text-ink hover:bg-sand disabled:opacity-40"
                        >
                          <Minus className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <span className="min-w-[2.5rem] text-center font-mono text-sm font-medium text-ink tabular-nums">
                          {orderQty}
                        </span>
                        <button
                          type="button"
                          aria-label="Increase order quantity"
                          disabled={orderQty >= maxOrderQty}
                          onClick={() => setOrderQty((q) => Math.min(maxOrderQty, q + 1))}
                          className="flex h-11 w-11 cursor-pointer items-center justify-center text-ink hover:bg-sand disabled:opacity-40"
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    <div>
                      <label htmlFor="order-notes" className="block text-xs font-semibold text-ink">
                        Delivery notes (optional)
                      </label>
                      <input
                        id="order-notes"
                        type="text"
                        placeholder="Gift wrap or gate instructions"
                        value={orderNotes}
                        onChange={(e) => setOrderNotes(e.target.value)}
                        className="mt-1.5 min-h-[44px] w-full rounded-lg border border-line bg-white px-3.5 py-2 text-sm text-ink"
                      />
                    </div>
                  </div>

                  <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
                    <div>
                      <p className="text-xs text-muted">Order total</p>
                      <p className="font-serif text-2xl font-semibold text-ink tabular-nums">
                        {formatInr(orderTotal)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setShowOrderForm(false)}
                        className="min-h-[42px] cursor-pointer rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-cream"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={placingOrder || product.stock <= 0}
                        className="min-h-[42px] cursor-pointer rounded-lg bg-gold px-5 py-2 text-sm font-semibold text-paper hover:bg-gold-hover disabled:opacity-50"
                      >
                        {placingOrder ? 'Confirming...' : 'Confirm Order'}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* Order Cards Feed (matching Reference 1) */}
              {loading ? (
                <div className="mt-6 space-y-4">
                  <div className="h-36 animate-pulse rounded-2xl bg-paper" />
                  <div className="h-36 animate-pulse rounded-2xl bg-paper" />
                </div>
              ) : filteredOrders.length === 0 ? (
                <div className="mt-6 rounded-2xl border border-line bg-paper p-10 text-center">
                  <p className="font-serif text-2xl text-ink">
                    {orders.length === 0 ? 'No orders placed yet.' : 'No orders match your search.'}
                  </p>
                  <p className="mt-1 text-sm text-muted">
                    {orders.length === 0
                      ? 'Place your first bottle order to track live fulfillment here.'
                      : 'Try clearing the search filter.'}
                  </p>
                  {orders.length === 0 && (
                    <button
                      type="button"
                      onClick={() => setShowOrderForm(true)}
                      className="mt-5 min-h-[42px] cursor-pointer rounded-lg bg-ink px-5 py-2 text-sm font-semibold text-paper hover:bg-gold"
                    >
                      Order Your First Bottle
                    </button>
                  )}
                </div>
              ) : (
                <div className="mt-6 space-y-4">
                  {filteredOrders.map((order) => {
                    const isTracking = trackingOrderId === order.id;
                    const stepIdx = getStepIndex(order.status);
                    return (
                      <article
                        key={order.id}
                        className="rounded-2xl border border-line bg-paper p-5 sm:p-6"
                      >
                        {/* Top metadata header */}
                        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
                          <div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                              <span className="font-mono text-sm font-semibold text-ink tabular-nums">
                                Order Number: #{order.orderCode}
                              </span>
                              <span className="text-xs text-muted tabular-nums">
                                {formatShortDate(order.createdAt)}
                              </span>
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                              <span className={`font-semibold ${statusTextColor(order.status)}`}>
                                {order.status}
                              </span>
                              <span className="text-muted">· {order.paymentStatus}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setTrackingOrderId(isTracking ? null : order.id)
                                }
                                className="inline-flex cursor-pointer items-center gap-1 font-semibold text-gold underline underline-offset-2 hover:text-gold-hover"
                              >
                                <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                                {isTracking ? 'Hide tracking' : 'Track order'}
                              </button>
                            </div>
                          </div>

                          <div className="text-right">
                            <p className="text-xs text-muted">Order total</p>
                            <p className="font-mono text-lg font-semibold text-ink tabular-nums">
                              {formatInr(order.totalInr)}
                            </p>
                          </div>
                        </div>

                        {/* Interactive 4-step Shipment Timeline */}
                        {isTracking && (
                          <div className="border-b border-line py-5">
                            {order.status === 'Cancelled' ? (
                              <p className="text-xs font-semibold text-crimson">
                                This order was cancelled. Contact support if you need assistance.
                              </p>
                            ) : (
                              <ol className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                                {TRACKING_STEPS.map((label, idx) => {
                                  const reached = idx <= stepIdx;
                                  return (
                                    <li key={label} className="flex flex-col gap-1.5">
                                      <div
                                        className={`h-1.5 rounded-full ${
                                          reached ? 'bg-gold' : 'bg-cream'
                                        }`}
                                      />
                                      <span
                                        className={`text-xs ${
                                          reached
                                            ? 'font-semibold text-ink'
                                            : 'text-muted'
                                        }`}
                                      >
                                        {idx + 1}. {label}
                                      </span>
                                    </li>
                                  );
                                })}
                              </ol>
                            )}
                          </div>
                        )}

                        {/* Itemized Product Row */}
                        <div className="mt-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                          <div className="flex items-start gap-4">
                            <img
                              src={HERO_BOTTLE_IMG}
                              alt={order.productName}
                              referrerPolicy="no-referrer"
                              className="h-16 w-14 shrink-0 rounded-xl border border-line bg-[#1C120B] object-cover object-[50%_58%]"
                            />
                            <div>
                              <h3 className="text-sm font-semibold text-ink">
                                {order.productName}
                              </h3>
                              <p className="mt-0.5 text-xs text-muted tabular-nums">
                                Quantity: {order.quantity} × {formatInr(order.unitPriceInr)}
                              </p>
                              <p className="mt-1 text-xs text-muted">
                                Ship to: {order.shippingName} — {order.shippingAddress}
                              </p>
                              {order.notes && (
                                <p className="mt-0.5 text-xs text-muted">Note: {order.notes}</p>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap shrink-0 items-center gap-2.5">
                            {(() => {
                              const existingRet = returnByOrderId.get(order.id);
                              if (existingRet) {
                                return (
                                  <button
                                    type="button"
                                    onClick={() => setTab('returns')}
                                    className="min-h-[38px] cursor-pointer rounded-lg border border-gold/40 bg-cream/60 px-3.5 py-1.5 text-xs font-semibold text-gold hover:bg-cream"
                                  >
                                    Return #{existingRet.returnCode} · {existingRet.status}
                                  </button>
                                );
                              }
                              if (order.status !== 'Cancelled') {
                                return (
                                  <button
                                    type="button"
                                    onClick={() => handleStartReturnForOrder(order.id)}
                                    className="min-h-[38px] cursor-pointer rounded-lg border border-line px-3.5 py-1.5 text-xs font-semibold text-ink hover:border-gold hover:text-gold"
                                  >
                                    Request Return
                                  </button>
                                );
                              }
                              return null;
                            })()}
                            <button
                              type="button"
                              onClick={() => handleNeedHelpForOrder(order.orderCode)}
                              className="min-h-[38px] cursor-pointer rounded-lg border border-line px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-cream"
                            >
                              Need Help?
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* RETURNS TAB */}
          {tab === 'returns' && (
            <div>
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h1 className="font-serif text-3xl font-semibold text-ink sm:text-4xl">
                    Returns & refunds
                  </h1>
                  <p className="mt-1 text-xs text-muted tabular-nums">
                    <span data-testid="customer-returns-count">{returns.length}</span>{' '}
                    {returns.length === 1 ? 'return request' : 'return requests'} · Hassle-free
                    7-day pickup for damaged or unopened bottles
                  </p>
                </div>

                {eligibleReturnOrders.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!returnOrderId && eligibleReturnOrders.length > 0) {
                        setReturnOrderId(eligibleReturnOrders[0].id);
                      }
                      setShowReturnForm((prev) => !prev);
                    }}
                    className="min-h-[40px] cursor-pointer self-start whitespace-nowrap rounded-lg bg-ink px-4 py-2 text-xs font-semibold text-paper hover:bg-gold sm:self-auto sm:text-sm"
                  >
                    {showReturnForm ? 'Close Return Form' : 'Request a Return'}
                  </button>
                )}
              </div>

              {showReturnForm && (
                <form
                  onSubmit={handleSubmitReturn}
                  className="mt-6 rounded-2xl border border-line bg-paper p-6 sm:p-7"
                  aria-label="Submit a return request"
                >
                  <h2 className="font-serif text-2xl font-semibold text-ink">
                    Start a return request
                  </h2>
                  <p className="mt-1 text-xs text-muted">
                    Choose the order and tell us what happened. Our concierge team reviews pickup
                    requests within 24 hours.
                  </p>

                  <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="ret-order" className="block text-xs font-semibold text-ink">
                        Select order
                      </label>
                      <select
                        id="ret-order"
                        required
                        value={returnOrderId}
                        onChange={(e) => setReturnOrderId(Number(e.target.value))}
                        className="mt-1.5 min-h-[44px] w-full rounded-lg border border-line bg-white px-3.5 py-2 text-sm text-ink"
                      >
                        <option value="" disabled>
                          Choose an eligible order...
                        </option>
                        {eligibleReturnOrders.map((o) => (
                          <option key={o.id} value={o.id}>
                            #{o.orderCode} · {o.productName} ({o.quantity}× · {formatInr(o.totalInr)})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="ret-reason" className="block text-xs font-semibold text-ink">
                        Reason for return
                      </label>
                      <select
                        id="ret-reason"
                        value={returnReason}
                        onChange={(e) => setReturnReason(e.target.value as ReturnReason)}
                        className="mt-1.5 min-h-[44px] w-full rounded-lg border border-line bg-white px-3.5 py-2 text-sm text-ink"
                      >
                        {RETURN_REASONS.map((reason) => (
                          <option key={reason} value={reason}>
                            {reason}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label htmlFor="ret-details" className="block text-xs font-semibold text-ink">
                        Additional details (optional)
                      </label>
                      <textarea
                        id="ret-details"
                        rows={3}
                        value={returnDetails}
                        onChange={(e) => setReturnDetails(e.target.value)}
                        placeholder="Describe any damage, preferred pickup time window, or refund/replacement preference..."
                        className="mt-1.5 w-full rounded-lg border border-line bg-white px-3.5 py-2.5 text-sm text-ink"
                      />
                    </div>
                  </div>

                  <div className="mt-5 flex justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setShowReturnForm(false)}
                      className="min-h-[42px] cursor-pointer rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-cream"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submittingReturn}
                      className="min-h-[42px] cursor-pointer rounded-lg bg-gold px-5 py-2 text-sm font-semibold text-paper hover:bg-gold-hover disabled:opacity-60"
                    >
                      {submittingReturn ? 'Submitting...' : 'Submit Return Request'}
                    </button>
                  </div>
                </form>
              )}

              {loading ? (
                <div className="mt-6 space-y-4">
                  <div className="h-36 animate-pulse rounded-2xl border border-line bg-paper" />
                </div>
              ) : returns.length === 0 ? (
                <div className="mt-6 rounded-2xl border border-line bg-paper p-10 text-center">
                  <RotateCcw className="mx-auto h-7 w-7 text-gold" aria-hidden="true" />
                  <p className="mt-3 font-serif text-2xl font-semibold text-ink">
                    No return requests yet
                  </p>
                  <p className="mt-1 text-sm text-muted">
                    Need to return an order? You can request a pickup directly from Order History or
                    using the button above.
                  </p>
                </div>
              ) : (
                <div className="mt-6 space-y-4">
                  {returns.map((ret) => {
                    const activeStep = getReturnStepIndex(ret.status);
                    return (
                      <article
                        key={ret.id}
                        className="rounded-2xl border border-line bg-paper p-5 sm:p-6"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                            <span className="font-mono text-xs font-semibold text-ink">
                              Return #{ret.returnCode}
                            </span>
                            <span className="text-xs text-muted">
                              for Order <span className="font-mono text-ink">#{ret.orderCode}</span>
                            </span>
                            <span aria-hidden="true" className="text-line">
                              ·
                            </span>
                            <span className="text-xs text-muted">
                              {formatShortDate(ret.createdAt)}
                            </span>
                          </div>
                          <div className="flex items-center gap-4">
                            <span className={`text-xs font-semibold ${returnStatusColor(ret.status)}`}>
                              {ret.status}
                            </span>
                            <span className="font-serif text-lg font-semibold text-ink tabular-nums">
                              {formatInr(ret.refundAmountInr)}
                            </span>
                          </div>
                        </div>

                        {/* 4-step return progress */}
                        {ret.status === 'Rejected' ? (
                          <div className="mt-4 rounded-xl border border-crimson/25 bg-crimson/5 px-4 py-3 text-xs text-crimson">
                            This return request could not be approved. Please see our concierge note
                            below or message Customer Support.
                          </div>
                        ) : (
                          <div className="mt-4 rounded-xl border border-line bg-cream/40 px-4 py-3.5">
                            <ol className="grid grid-cols-4 gap-2">
                              {RETURN_STEPS.map((step, idx) => {
                                const done = idx <= activeStep;
                                return (
                                  <li key={step} className="flex flex-col gap-1.5">
                                    <div
                                      className={`h-1.5 rounded-full ${
                                        done ? 'bg-gold' : 'bg-line'
                                      }`}
                                    />
                                    <span
                                      className={`text-[11px] font-medium ${
                                        done ? 'text-ink' : 'text-muted'
                                      }`}
                                    >
                                      {step}
                                    </span>
                                  </li>
                                );
                              })}
                            </ol>
                          </div>
                        )}

                        <div className="mt-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                          <div className="flex items-start gap-4">
                            <img
                              src={HERO_BOTTLE_IMG}
                              alt={ret.productName}
                              referrerPolicy="no-referrer"
                              className="h-16 w-14 shrink-0 rounded-xl border border-line bg-[#1C120B] object-cover object-[50%_58%]"
                            />
                            <div>
                              <h3 className="text-sm font-semibold text-ink">
                                {ret.productName} · {ret.quantity}{' '}
                                {ret.quantity === 1 ? 'bottle' : 'bottles'}
                              </h3>
                              <p className="mt-0.5 text-xs font-medium text-gold">
                                Reason: {ret.reason}
                              </p>
                              {ret.details && (
                                <p className="mt-1 text-xs text-muted">{ret.details}</p>
                              )}
                              {ret.adminNote && (
                                <div className="mt-2.5 rounded-lg border border-line bg-cream/60 px-3 py-2 text-xs text-ink">
                                  <span className="font-semibold text-gold">BGS Concierge: </span>
                                  {ret.adminNote}
                                </div>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleNeedHelpForOrder(ret.orderCode)}
                            className="min-h-[38px] shrink-0 cursor-pointer self-start rounded-lg border border-line px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-cream"
                          >
                            Message Support
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ACCOUNT DETAILS / PROFILE TAB */}
          {tab === 'profile' && (
            <div className="rounded-2xl border border-line bg-paper p-6 sm:p-8">
              <div className="border-b border-line pb-4">
                <h1 className="font-serif text-3xl font-semibold text-ink">Account details</h1>
                <p className="mt-1 text-sm text-muted">
                  Manage your name, phone number, and primary delivery details.
                </p>
              </div>

              <form onSubmit={handleSaveProfile} className="mt-6 max-w-lg space-y-5">
                <div>
                  <label htmlFor="profile-name" className="block text-xs font-semibold text-ink">
                    Full name
                  </label>
                  <input
                    id="profile-name"
                    type="text"
                    required
                    minLength={2}
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-line bg-white px-3.5 py-2 text-sm text-ink"
                  />
                </div>
                <div>
                  <label htmlFor="profile-email" className="block text-xs font-semibold text-ink">
                    Email address
                  </label>
                  <input
                    id="profile-email"
                    type="email"
                    disabled
                    value={user.email}
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-line bg-cream px-3.5 py-2 text-sm text-muted"
                  />
                </div>
                <div>
                  <label htmlFor="profile-phone" className="block text-xs font-semibold text-ink">
                    Phone number
                  </label>
                  <input
                    id="profile-phone"
                    type="tel"
                    placeholder="+91 98765 43210"
                    value={profilePhone}
                    onChange={(e) => setProfilePhone(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-line bg-white px-3.5 py-2 text-sm text-ink"
                  />
                </div>
                <div>
                  <label
                    htmlFor="profile-address"
                    className="block text-xs font-semibold text-ink"
                  >
                    Default delivery address
                  </label>
                  <textarea
                    id="profile-address"
                    rows={3}
                    placeholder="Street, city, and PIN code"
                    value={profileAddress}
                    onChange={(e) => setProfileAddress(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-line bg-white px-3.5 py-2.5 text-sm text-ink"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="min-h-[44px] cursor-pointer rounded-lg bg-gold px-6 py-2.5 text-sm font-semibold text-paper hover:bg-gold-hover disabled:opacity-60"
                >
                  {savingProfile ? 'Saving...' : 'Save Profile'}
                </button>
              </form>
            </div>
          )}

          {/* SAVED ADDRESSES TAB */}
          {tab === 'addresses' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-line bg-paper p-6 sm:p-8">
                <h1 className="font-serif text-3xl font-semibold text-ink">Saved addresses</h1>
                <p className="mt-1 text-sm text-muted">
                  Store multiple home, office, or gifting addresses for one-click ordering.
                </p>

                {addresses.length === 0 ? (
                  <p className="mt-6 text-sm text-muted">No saved addresses yet. Add one below.</p>
                ) : (
                  <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {addresses.map((addr) => (
                      <div
                        key={addr.id}
                        className="flex flex-col justify-between rounded-xl border border-line bg-cream/50 p-4"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold tracking-[0.12em] text-gold">
                              {addr.label}
                              {addr.isDefault ? ' · Default' : ''}
                            </span>
                            <button
                              type="button"
                              aria-label={`Delete address ${addr.label}`}
                              onClick={() => handleDeleteAddress(addr.id)}
                              className="cursor-pointer p-1 text-muted hover:text-crimson"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                          <p className="mt-2 text-sm font-semibold text-ink">
                            {addr.recipientName}
                          </p>
                          <p className="mt-0.5 text-xs text-muted">{addr.phone}</p>
                          <p className="mt-1 text-xs leading-relaxed text-ink/85">
                            {addr.addressLine}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <form
                onSubmit={handleAddAddress}
                className="rounded-2xl border border-line bg-paper p-6 sm:p-8"
              >
                <h2 className="font-serif text-2xl font-semibold text-ink">Add new address</h2>
                <div className="mt-5 grid max-w-xl grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="addr-label" className="block text-xs font-semibold text-ink">
                      Label
                    </label>
                    <input
                      id="addr-label"
                      type="text"
                      required
                      value={addrLabel}
                      onChange={(e) => setAddrLabel(e.target.value)}
                      placeholder="Home / Office"
                      className="mt-1.5 min-h-[44px] w-full rounded-lg border border-line bg-white px-3.5 py-2 text-sm text-ink"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="addr-recipient"
                      className="block text-xs font-semibold text-ink"
                    >
                      Recipient name
                    </label>
                    <input
                      id="addr-recipient"
                      type="text"
                      required
                      minLength={2}
                      value={addrRecipient}
                      onChange={(e) => setAddrRecipient(e.target.value)}
                      className="mt-1.5 min-h-[44px] w-full rounded-lg border border-line bg-white px-3.5 py-2 text-sm text-ink"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="addr-phone" className="block text-xs font-semibold text-ink">
                      Contact phone
                    </label>
                    <input
                      id="addr-phone"
                      type="tel"
                      required
                      minLength={7}
                      placeholder="+91 98765 43210"
                      value={addrPhone}
                      onChange={(e) => setAddrPhone(e.target.value)}
                      className="mt-1.5 min-h-[44px] w-full rounded-lg border border-line bg-white px-3.5 py-2 text-sm text-ink"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="addr-line" className="block text-xs font-semibold text-ink">
                      Full street address & PIN
                    </label>
                    <textarea
                      id="addr-line"
                      required
                      minLength={8}
                      rows={2}
                      value={addrLine}
                      onChange={(e) => setAddrLine(e.target.value)}
                      placeholder="Flat, Building, Street, City, PIN"
                      className="mt-1.5 w-full rounded-lg border border-line bg-white px-3.5 py-2.5 text-sm text-ink"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={savingAddress}
                  className="mt-5 min-h-[44px] cursor-pointer rounded-lg bg-gold px-6 py-2.5 text-sm font-semibold text-paper hover:bg-gold-hover disabled:opacity-60"
                >
                  {savingAddress ? 'Saving...' : 'Save Address'}
                </button>
              </form>
            </div>
          )}

          {/* WISHLIST TAB */}
          {tab === 'wishlist' && product && (
            <div className="rounded-2xl border border-line bg-paper p-6 sm:p-8">
              <h1 className="font-serif text-3xl font-semibold text-ink">Saved wishlist</h1>
              <p className="mt-1 text-sm text-muted">
                Keep your signature fragrance ready whenever you wish to reorder.
              </p>

              {user.wishlisted ? (
                <div className="mt-6 flex flex-col items-start justify-between gap-5 rounded-xl border border-line bg-cream/40 p-5 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-4">
                    <img
                      src={HERO_BOTTLE_IMG}
                      alt={product.name}
                      referrerPolicy="no-referrer"
                      className="h-20 w-16 rounded-xl border border-line bg-[#1C120B] object-cover object-[50%_58%]"
                    />
                    <div>
                      <h2 className="font-serif text-2xl font-semibold text-ink">
                        {product.name}
                      </h2>
                      <p className="text-xs text-muted">
                        {product.volumeMl} ml · {formatInr(product.priceInr)} ·{' '}
                        {product.stock > 0 ? 'In stock' : 'Out of stock'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setTab('orders');
                        setShowOrderForm(true);
                      }}
                      className="min-h-[42px] cursor-pointer rounded-lg bg-gold px-4 py-2 text-xs font-semibold text-paper hover:bg-gold-hover"
                    >
                      Order Now
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleWishlist}
                      className="min-h-[42px] cursor-pointer rounded-lg border border-line px-4 py-2 text-xs font-semibold text-ink hover:bg-cream"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-8 py-8 text-center">
                  <p className="font-serif text-xl text-ink">Your wishlist is empty.</p>
                  <button
                    type="button"
                    onClick={handleToggleWishlist}
                    className="mt-4 min-h-[42px] cursor-pointer rounded-lg bg-ink px-5 py-2 text-sm font-semibold text-paper hover:bg-gold"
                  >
                    Save {product.name} to Wishlist
                  </button>
                </div>
              )}
            </div>
          )}

          {/* CUSTOMER SUPPORT THREADED PORTAL (Reference 2 style) */}
          {tab === 'support' && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-serif text-3xl font-semibold text-ink sm:text-4xl">
                    Customer support
                  </h1>
                  <p className="mt-1 text-xs text-muted tabular-nums">
                    <span data-testid="customer-tickets-count">{tickets.length}</span>{' '}
                    {tickets.length === 1 ? 'conversation' : 'conversations'} with BGS Concierge
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewTicket((prev) => !prev)}
                  className="min-h-[40px] cursor-pointer rounded-lg bg-gold px-4 py-2 text-xs font-semibold text-paper hover:bg-gold-hover sm:text-sm"
                >
                  {showNewTicket ? 'Back to Conversations' : 'New Support Request'}
                </button>
              </div>

              {showNewTicket ? (
                <form
                  onSubmit={handleSubmitTicket}
                  className="mt-6 rounded-2xl border border-line bg-paper p-6 sm:p-8"
                >
                  <h2 className="font-serif text-2xl font-semibold text-ink">
                    Start a support conversation
                  </h2>
                  <div className="mt-5 grid max-w-2xl grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="ticket-subject"
                        className="block text-xs font-semibold text-ink"
                      >
                        Subject
                      </label>
                      <input
                        id="ticket-subject"
                        type="text"
                        required
                        minLength={3}
                        placeholder="e.g. Delivery timing or gifting request"
                        value={ticketSubject}
                        onChange={(e) => setTicketSubject(e.target.value)}
                        className="mt-1.5 min-h-[44px] w-full rounded-lg border border-line bg-white px-3.5 py-2 text-sm text-ink"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="ticket-category"
                        className="block text-xs font-semibold text-ink"
                      >
                        Topic
                      </label>
                      <select
                        id="ticket-category"
                        value={ticketCategory}
                        onChange={(e) => setTicketCategory(e.target.value as TicketCategory)}
                        className="mt-1.5 min-h-[44px] w-full rounded-lg border border-line bg-white px-3.5 py-2 text-sm text-ink"
                      >
                        {TICKET_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="ticket-priority"
                        className="block text-xs font-semibold text-ink"
                      >
                        Priority
                      </label>
                      <select
                        id="ticket-priority"
                        value={ticketPriority}
                        onChange={(e) => setTicketPriority(e.target.value as TicketPriority)}
                        className="mt-1.5 min-h-[44px] w-full rounded-lg border border-line bg-white px-3.5 py-2 text-sm text-ink"
                      >
                        {TICKET_PRIORITIES.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="ticket-message"
                        className="block text-xs font-semibold text-ink"
                      >
                        Message
                      </label>
                      <textarea
                        id="ticket-message"
                        required
                        minLength={6}
                        rows={4}
                        placeholder="Describe how our team can help you..."
                        value={ticketMessage}
                        onChange={(e) => setTicketMessage(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-line bg-white px-3.5 py-2.5 text-sm text-ink"
                      />
                    </div>
                  </div>
                  <div className="mt-5 flex items-center gap-3">
                    <button
                      type="submit"
                      disabled={submittingTicket}
                      className="min-h-[44px] cursor-pointer rounded-lg bg-gold px-6 py-2.5 text-sm font-semibold text-paper hover:bg-gold-hover disabled:opacity-60"
                    >
                      {submittingTicket ? 'Submitting...' : 'Submit Support Request'}
                    </button>
                  </div>
                </form>
              ) : tickets.length === 0 ? (
                <div className="mt-6 rounded-2xl border border-line bg-paper p-10 text-center">
                  <p className="font-serif text-2xl text-ink">No support conversations yet.</p>
                  <p className="mt-1 text-sm text-muted">
                    Need help with an order or gifting note? Start a direct thread with our team.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowNewTicket(true)}
                    className="mt-5 min-h-[42px] cursor-pointer rounded-lg bg-ink px-5 py-2 text-sm font-semibold text-paper hover:bg-gold"
                  >
                    Open Support Request
                  </button>
                </div>
              ) : (
                <div className="mt-6 grid grid-cols-1 overflow-hidden rounded-2xl border border-line bg-paper lg:grid-cols-[260px_1fr]">
                  {/* Left thread list */}
                  <div className="border-b border-line lg:border-b-0 lg:border-r">
                    <div className="border-b border-line px-4 py-3 text-xs font-semibold text-muted">
                      Your threads ({tickets.length})
                    </div>
                    <div className="divide-y divide-line">
                      {tickets.map((t) => {
                        const isSelected = activeTicket?.id === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setSelectedTicketId(t.id)}
                            className={`block w-full cursor-pointer px-4 py-3.5 text-left transition-colors ${
                              isSelected ? 'bg-cream' : 'hover:bg-cream/50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
                              <span className="font-mono font-semibold text-ink">
                                #{t.ticketCode}
                              </span>
                              <span
                                className={
                                  t.status === 'Resolved'
                                    ? 'font-semibold text-sage'
                                    : 'font-semibold text-gold'
                                }
                              >
                                {t.status}
                              </span>
                            </div>
                            <p className="mt-1 truncate text-sm font-semibold text-ink">
                              {t.subject}
                            </p>
                            <p className="mt-0.5 text-[11px] text-muted">
                              {t.category} · {t.messages.length} messages
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right active conversation thread */}
                  {activeTicket && (
                    <div className="flex flex-col justify-between">
                      <div className="border-b border-line px-5 py-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h2 className="text-base font-semibold text-ink">
                            #{activeTicket.ticketCode} · {activeTicket.subject}
                          </h2>
                          <span className="text-xs font-semibold text-gold">
                            {activeTicket.status} · {activeTicket.priority} priority
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-muted">
                          {activeTicket.category} · Opened {formatShortDate(activeTicket.createdAt)}
                        </p>
                      </div>

                      <div className="max-h-[380px] space-y-4 overflow-y-auto px-5 py-5">
                        {activeTicket.messages.map((msg) => {
                          const isAdmin = msg.senderRole === 'admin';
                          return (
                            <div
                              key={msg.id}
                              className={`flex flex-col ${isAdmin ? 'items-start' : 'items-end'}`}
                            >
                              <div
                                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                                  isAdmin
                                    ? 'border border-gold/25 bg-cream text-ink'
                                    : 'bg-ink text-paper'
                                }`}
                              >
                                <p className="text-[11px] font-semibold opacity-75">
                                  {msg.senderName}
                                </p>
                                <p className="mt-1 whitespace-pre-wrap leading-relaxed">
                                  {msg.body}
                                </p>
                              </div>
                              <span className="mt-1 text-[11px] text-muted tabular-nums">
                                {formatShortDate(msg.createdAt)} · {formatTimeShort(msg.createdAt)}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      <form
                        onSubmit={handleSendFollowUp}
                        className="flex items-center gap-2 border-t border-line bg-cream/30 p-3.5"
                      >
                        <input
                          type="text"
                          aria-label="Reply to support thread"
                          placeholder="Write a follow-up message..."
                          value={followUpText}
                          onChange={(e) => setFollowUpText(e.target.value)}
                          className="min-h-[42px] flex-1 rounded-lg border border-line bg-white px-3.5 py-2 text-sm text-ink"
                        />
                        <button
                          type="submit"
                          disabled={sendingFollowUp || followUpText.trim().length < 2}
                          className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-lg bg-gold px-4 py-2 text-xs font-semibold text-paper hover:bg-gold-hover disabled:opacity-50"
                        >
                          <Send className="h-3.5 w-3.5" aria-hidden="true" />
                          Send
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

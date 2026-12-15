import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Download,
  IndianRupee,
  LayoutDashboard,
  MessageSquare,
  Package,
  RotateCcw,
  Search,
  Send,
  ShoppingBag,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  AdminCustomerRow,
  AdminOverview,
  AdminTab,
  AuthUser,
  OrderRecord,
  OrderStatus,
  Product,
  ProductReview,
  ReturnRecord,
  ReturnStatus,
  SupportTicket,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from '../types';
import { api, ApiError } from '../lib/api';
import {
  formatInr,
  formatShortDate,
  formatTimeShort,
  ORDER_STATUSES,
  RETURN_STATUSES,
  serializeOrdersCsv,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
} from '../utils/commerce';

interface AdminDashboardProps {
  user: AuthUser;
  token: string;
  product: Product | null;
  reviews: ProductReview[];
  onProductUpdated: (product: Product) => void;
  onReviewDeleted: (reviewId: number) => void;
  onNotify: (message: string, isError?: boolean) => void;
}

const STATUS_COLORS: Record<OrderStatus, string> = {
  Delivered: '#385E47',
  Shipped: '#211B18',
  Processing: '#9A6F3D',
  Cancelled: '#9C3E34',
};

export function AdminDashboard({
  user,
  token,
  product,
  reviews,
  onProductUpdated,
  onReviewDeleted,
  onNotify,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [returns, setReturns] = useState<ReturnRecord[]>([]);
  const [customers, setCustomers] = useState<AdminCustomerRow[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);

  // Hover point for Revenue Area Chart
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);

  // Filters
  const [orderStatusFilter, setOrderStatusFilter] = useState<'All' | OrderStatus>('All');
  const [orderQuery, setOrderQuery] = useState('');
  const [returnStatusFilter, setReturnStatusFilter] = useState<'All' | ReturnStatus>('All');
  const [returnQuery, setReturnQuery] = useState('');
  const [returnNoteDrafts, setReturnNoteDrafts] = useState<Record<number, string>>({});
  const [updatingReturnId, setUpdatingReturnId] = useState<number | null>(null);
  const [customerQuery, setCustomerQuery] = useState('');

  // 3-Pane Support Desk state (Reference 2)
  const [ticketFilter, setTicketFilter] = useState<'All' | TicketStatus>('All');
  const [ticketSearch, setTicketSearch] = useState('');
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
  const [replyInput, setReplyInput] = useState('');
  const [detailStatus, setDetailStatus] = useState<TicketStatus>('Open');
  const [detailPriority, setDetailPriority] = useState<TicketPriority>('Medium');
  const [detailCategory, setDetailCategory] = useState<TicketCategory>('Order Delivery');
  const [detailNote, setDetailNote] = useState('');
  const [savingTicket, setSavingTicket] = useState(false);

  const [updatingOrderId, setUpdatingOrderId] = useState<number | null>(null);

  // Product settings state
  const [prodName, setProdName] = useState(product?.name ?? '');
  const [prodTagline, setProdTagline] = useState(product?.tagline ?? '');
  const [prodPrice, setProdPrice] = useState(String(product?.priceInr ?? 499));
  const [prodVolume, setProdVolume] = useState(String(product?.volumeMl ?? 6));
  const [prodStock, setProdStock] = useState(String(product?.stock ?? 64));
  const [prodNotes, setProdNotes] = useState(product?.scentNotes ?? '');
  const [prodDesc, setProdDesc] = useState(product?.description ?? '');
  const [savingProduct, setSavingProduct] = useState(false);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const [overviewRes, ordersRes, returnsRes, customersRes, ticketsRes] = await Promise.all([
        api.getAdminOverview(token),
        api.getAdminOrders(token),
        api.getAdminReturns(token),
        api.getAdminCustomers(token),
        api.getAdminTickets(token),
      ]);
      setOverview(overviewRes.overview);
      setOrders(ordersRes.orders);
      setReturns(returnsRes.returns);
      setReturnNoteDrafts(
        Object.fromEntries(returnsRes.returns.map((r) => [r.id, r.adminNote])),
      );
      setCustomers(customersRes.customers);
      setTickets(ticketsRes.tickets);
      if (ticketsRes.tickets.length > 0) {
        setSelectedTicketId((prev) => prev ?? ticketsRes.tickets[0].id);
      }
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Unable to load management dashboard.',
        true,
      );
    } finally {
      setLoading(false);
    }
  }, [token, onNotify]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  useEffect(() => {
    if (!product) return;
    setProdName(product.name);
    setProdTagline(product.tagline);
    setProdPrice(String(product.priceInr));
    setProdVolume(String(product.volumeMl));
    setProdStock(String(product.stock));
    setProdNotes(product.scentNotes);
    setProdDesc(product.description);
  }, [product]);

  const activeTicket =
    tickets.find((t) => t.id === selectedTicketId) ?? tickets[0] ?? null;

  useEffect(() => {
    if (!activeTicket) return;
    setDetailStatus(activeTicket.status);
    setDetailPriority(activeTicket.priority);
    setDetailCategory(activeTicket.category);
    setDetailNote(activeTicket.internalNote);
  }, [activeTicket]);

  async function handleUpdateReturn(
    returnId: number,
    status: ReturnStatus,
    adminNote?: string,
  ) {
    setUpdatingReturnId(returnId);
    try {
      const res = await api.updateAdminReturn(token, returnId, {
        status,
        adminNote: adminNote !== undefined ? adminNote : returnNoteDrafts[returnId] ?? '',
      });
      setReturns((prev) =>
        prev.map((r) => (r.id === returnId ? res.returnRequest : r)),
      );
      setReturnNoteDrafts((prev) => ({
        ...prev,
        [returnId]: res.returnRequest.adminNote,
      }));
      const [overviewRes, ordersRes] = await Promise.all([
        api.getAdminOverview(token),
        api.getAdminOrders(token),
      ]);
      setOverview(overviewRes.overview);
      setOrders(ordersRes.orders);
      onNotify(`Return #${res.returnRequest.returnCode} updated to ${status}.`);
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Could not update return.', true);
    } finally {
      setUpdatingReturnId(null);
    }
  }

  async function handleOrderStatusChange(orderId: number, status: OrderStatus) {
    setUpdatingOrderId(orderId);
    try {
      const res = await api.updateAdminOrderStatus(token, orderId, status);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      const overviewRes = await api.getAdminOverview(token);
      setOverview(overviewRes.overview);
      onNotify(`Order #${res.order.orderCode} updated to ${status}.`);
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Failed to update order status.', true);
    } finally {
      setUpdatingOrderId(null);
    }
  }

  async function handleSendTicketReply(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTicket || replyInput.trim().length < 2) return;
    setSavingTicket(true);
    try {
      const res = await api.updateAdminTicket(token, activeTicket.id, {
        reply: replyInput,
        status: detailStatus === 'Open' ? 'In Progress' : detailStatus,
        priority: detailPriority,
        category: detailCategory,
        internalNote: detailNote,
      });
      setTickets((prev) => prev.map((t) => (t.id === activeTicket.id ? res.ticket : t)));
      setReplyInput('');
      const overviewRes = await api.getAdminOverview(token);
      setOverview(overviewRes.overview);
      onNotify(`Reply sent on #${res.ticket.ticketCode}.`);
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Failed to send reply.', true);
    } finally {
      setSavingTicket(false);
    }
  }

  async function handleSaveTicketDetails(nextOverrides?: Partial<{
    status: TicketStatus;
    priority: TicketPriority;
    category: TicketCategory;
    internalNote: string;
  }>) {
    if (!activeTicket) return;
    setSavingTicket(true);
    try {
      const res = await api.updateAdminTicket(token, activeTicket.id, {
        status: nextOverrides?.status ?? detailStatus,
        priority: nextOverrides?.priority ?? detailPriority,
        category: nextOverrides?.category ?? detailCategory,
        internalNote: nextOverrides?.internalNote ?? detailNote,
      });
      setTickets((prev) => prev.map((t) => (t.id === activeTicket.id ? res.ticket : t)));
      const overviewRes = await api.getAdminOverview(token);
      setOverview(overviewRes.overview);
      onNotify(`Ticket #${res.ticket.ticketCode} updated.`);
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Failed to update ticket.', true);
    } finally {
      setSavingTicket(false);
    }
  }

  async function handleDeleteReview(reviewId: number) {
    try {
      await api.deleteAdminReview(token, reviewId);
      onReviewDeleted(reviewId);
      const overviewRes = await api.getAdminOverview(token);
      setOverview(overviewRes.overview);
      onNotify('Review removed from storefront.');
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Failed to remove review.', true);
    }
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    setSavingProduct(true);
    try {
      const res = await api.updateAdminProduct(token, {
        name: prodName,
        tagline: prodTagline,
        description: prodDesc,
        scentNotes: prodNotes,
        volumeMl: Number(prodVolume),
        priceInr: Number(prodPrice),
        stock: Number(prodStock),
      });
      onProductUpdated(res.product);
      onNotify('Storefront product settings saved.');
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Could not update product.', true);
    } finally {
      setSavingProduct(false);
    }
  }

  function handleExportCsv() {
    const csv = serializeOrdersCsv(orders);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bgs-perfume-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Orders CSV report downloaded.');
  }

  const filteredOrders = orders.filter((order) => {
    if (orderStatusFilter !== 'All' && order.status !== orderStatusFilter) return false;
    const q = orderQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      order.orderCode.toLowerCase().includes(q) ||
      (order.customerName ?? '').toLowerCase().includes(q) ||
      (order.customerEmail ?? '').toLowerCase().includes(q) ||
      order.shippingName.toLowerCase().includes(q)
    );
  });

  const filteredCustomers = customers.filter((c) => {
    const q = customerQuery.trim().toLowerCase();
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q);
  });

  const filteredTickets = tickets.filter((t) => {
    if (ticketFilter !== 'All' && t.status !== ticketFilter) return false;
    const q = ticketSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      t.ticketCode.toLowerCase().includes(q) ||
      t.subject.toLowerCase().includes(q) ||
      (t.customerName ?? '').toLowerCase().includes(q)
    );
  });

  // SVG Revenue Area Chart geometry
  const revenueSeries = overview?.dailyRevenue ?? [];
  const maxDailyRev = Math.max(2500, ...revenueSeries.map((d) => d.revenueInr));
  const chartW = 560;
  const chartH = 200;
  const padX = 24;
  const padY = 20;
  const usableW = chartW - padX * 2;
  const usableH = chartH - padY * 2;

  const chartPoints = revenueSeries.map((d, idx) => {
    const x =
      revenueSeries.length > 1
        ? padX + (idx / (revenueSeries.length - 1)) * usableW
        : chartW / 2;
    const y = padY + usableH - (d.revenueInr / maxDailyRev) * usableH;
    return { ...d, x, y };
  });

  const linePath = chartPoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    chartPoints.length > 0
      ? `${linePath} L ${chartPoints[chartPoints.length - 1].x.toFixed(1)} ${(padY + usableH).toFixed(1)} L ${chartPoints[0].x.toFixed(1)} ${(padY + usableH).toFixed(1)} Z`
      : '';

  // SVG Donut geometry
  const donutRadius = 56;
  const donutCirc = 2 * Math.PI * donutRadius;
  let donutOffset = 0;

  return (
    <div className="mx-auto max-w-[1340px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[235px_1fr]">
        {/* Structured Left Sidebar (Reference 3 grouping) */}
        <aside
          aria-label="Admin navigation"
          className="rounded-2xl border border-line bg-paper p-3 lg:self-start"
        >
          <div className="border-b border-line px-3 pb-3 pt-1">
            <p className="text-[11px] font-semibold tracking-[0.18em] text-gold">
              BGS Management
            </p>
            <p className="mt-1 truncate text-sm font-semibold text-ink">{user.name}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>

          <div className="mt-3 flex flex-row gap-1 overflow-x-auto lg:flex-col">
            <p className="hidden px-3 pb-1 text-[10px] font-semibold tracking-[0.18em] text-muted lg:block">
              COMMERCE
            </p>
            {(
              [
                { id: 'overview', label: 'Dashboard', icon: LayoutDashboard, badge: null },
                { id: 'orders', label: 'Orders', icon: ShoppingBag, badge: null },
                {
                  id: 'returns',
                  label: 'Returns',
                  icon: RotateCcw,
                  badge: overview && overview.pendingReturns > 0 ? overview.pendingReturns : null,
                },
                { id: 'customers', label: 'Customers', icon: Users, badge: null },
                { id: 'product', label: 'Product Settings', icon: Package, badge: null },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex min-h-[42px] cursor-pointer items-center justify-between gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-left text-sm transition-colors ${
                    active
                      ? 'bg-ink font-semibold text-paper'
                      : 'text-muted hover:bg-cream hover:text-ink'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {item.label}
                  </span>
                  {item.badge !== null && (
                    <span
                      data-testid={item.id === 'returns' ? 'admin-pending-returns' : undefined}
                      className={`font-mono text-xs font-semibold tabular-nums ${
                        active ? 'text-sand' : 'text-gold'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}

            <p className="hidden px-3 pb-1 pt-4 text-[10px] font-semibold tracking-[0.18em] text-muted lg:block">
              SUPPORT & FEEDBACK
            </p>
            <button
              type="button"
              onClick={() => setTab('support')}
              className={`flex min-h-[42px] cursor-pointer items-center justify-between gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-left text-sm transition-colors ${
                tab === 'support'
                  ? 'bg-ink font-semibold text-paper'
                  : 'text-muted hover:bg-cream hover:text-ink'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
                Support Desk
              </span>
              {overview && overview.openTickets > 0 && (
                <span
                  data-testid="admin-open-tickets"
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    tab === 'support' ? 'text-sand' : 'text-gold'
                  }`}
                >
                  {overview.openTickets}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setTab('reviews')}
              className={`flex min-h-[42px] cursor-pointer items-center justify-between gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-left text-sm transition-colors ${
                tab === 'reviews'
                  ? 'bg-ink font-semibold text-paper'
                  : 'text-muted hover:bg-cream hover:text-ink'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Star className="h-4 w-4 shrink-0" aria-hidden="true" />
                Reviews
              </span>
              <span className="font-mono text-xs tabular-nums opacity-75">
                {reviews.length}
              </span>
            </button>
          </div>
        </aside>

        {/* Main Workspace Viewport */}
        <section className="min-w-0">
          {loading ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-28 animate-pulse rounded-2xl bg-paper" />
                ))}
              </div>
              <div className="h-72 animate-pulse rounded-2xl bg-paper" />
            </div>
          ) : (
            <>
              {/* OVERVIEW ANALYTICS DASHBOARD (Reference 3 inspired in warm luxury palette) */}
              {tab === 'overview' && overview && (
                <div className="space-y-6">
                  {/* Top Action Bar */}
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                    <div>
                      <h1 className="font-serif text-3xl font-semibold text-ink sm:text-4xl">
                        Dashboard
                      </h1>
                      <p className="mt-1 text-sm text-muted">
                        Live storefront sales, fulfillment status, and customer activity.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 self-start whitespace-nowrap rounded-lg bg-gold px-4 py-2 text-xs font-semibold text-paper hover:bg-gold-hover sm:self-auto sm:text-sm"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      Download Report (CSV)
                    </button>
                  </div>

                  {/* 4 KPI Cards */}
                  <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                    <div className="rounded-2xl border border-line bg-paper p-5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted">Total Revenue</span>
                        <IndianRupee className="h-4 w-4 text-gold" aria-hidden="true" />
                      </div>
                      <p
                        data-testid="admin-total-sales"
                        className="mt-2 font-serif text-3xl font-semibold text-ink tabular-nums"
                      >
                        {formatInr(overview.totalSalesInr)}
                      </p>
                      <p className="mt-1 text-xs text-sage">Active non-cancelled orders</p>
                    </div>

                    <div className="rounded-2xl border border-line bg-paper p-5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted">Total Orders</span>
                        <ShoppingBag className="h-4 w-4 text-gold" aria-hidden="true" />
                      </div>
                      <p
                        data-testid="admin-total-orders"
                        className="mt-2 font-serif text-3xl font-semibold text-ink tabular-nums"
                      >
                        {overview.totalOrders}
                      </p>
                      <p className="mt-1 text-xs text-muted tabular-nums">
                        {overview.pendingReturns} active{' '}
                        {overview.pendingReturns === 1 ? 'return' : 'returns'} ·{' '}
                        {overview.openTickets} open tickets
                      </p>
                    </div>

                    <div className="rounded-2xl border border-line bg-paper p-5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted">Customers</span>
                        <Users className="h-4 w-4 text-gold" aria-hidden="true" />
                      </div>
                      <p
                        data-testid="admin-total-customers"
                        className="mt-2 font-serif text-3xl font-semibold text-ink tabular-nums"
                      >
                        {overview.totalCustomers}
                      </p>
                      <p className="mt-1 text-xs text-muted">Registered storefront accounts</p>
                    </div>

                    <div className="rounded-2xl border border-line bg-paper p-5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted">Avg. Order Value</span>
                        <BarChart3 className="h-4 w-4 text-gold" aria-hidden="true" />
                      </div>
                      <p className="mt-2 font-serif text-3xl font-semibold text-ink tabular-nums">
                        {formatInr(overview.avgOrderValueInr)}
                      </p>
                      <p className="mt-1 text-xs text-muted tabular-nums">
                        {overview.avgRating.toFixed(1)} ★ across {overview.reviewCount} reviews
                      </p>
                    </div>
                  </div>

                  {/* Middle Row: 8-col Revenue Area Chart + 4-col Fulfillment Donut */}
                  <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                    <div className="rounded-2xl border border-line bg-paper p-6 xl:col-span-8">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h2 className="font-serif text-2xl font-semibold text-ink">
                            Revenue Overview
                          </h2>
                          <p className="text-xs text-muted">
                            Daily revenue across the last 7 days
                          </p>
                        </div>
                        {hoveredDayIdx !== null && chartPoints[hoveredDayIdx] && (
                          <div className="rounded-lg bg-cream px-3 py-1.5 text-xs font-medium text-ink tabular-nums">
                            {chartPoints[hoveredDayIdx].label}:{' '}
                            <strong className="font-mono">
                              {formatInr(chartPoints[hoveredDayIdx].revenueInr)}
                            </strong>{' '}
                            ({chartPoints[hoveredDayIdx].ordersCount} orders)
                          </div>
                        )}
                      </div>

                      <div className="mt-5 w-full overflow-x-auto">
                        <svg
                          viewBox={`0 0 ${chartW} ${chartH + 26}`}
                          className="h-56 w-full min-w-[440px]"
                          role="img"
                          aria-label="Seven day revenue overview chart"
                        >
                          <defs>
                            <linearGradient id="bgsRevFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#9A6F3D" stopOpacity="0.28" />
                              <stop offset="100%" stopColor="#9A6F3D" stopOpacity="0.02" />
                            </linearGradient>
                          </defs>

                          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                            const y = padY + usableH * (1 - ratio);
                            return (
                              <line
                                key={ratio}
                                x1={padX}
                                y1={y}
                                x2={chartW - padX}
                                y2={y}
                                stroke="#E7DDD1"
                                strokeDasharray="3 4"
                              />
                            );
                          })}

                          {areaPath && <path d={areaPath} fill="url(#bgsRevFill)" />}
                          {linePath && (
                            <path
                              d={linePath}
                              fill="none"
                              stroke="#9A6F3D"
                              strokeWidth="2.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          )}

                          {chartPoints.map((pt, idx) => (
                            <g
                              key={pt.dateKey}
                              onMouseEnter={() => setHoveredDayIdx(idx)}
                              onMouseLeave={() => setHoveredDayIdx(null)}
                              className="cursor-pointer"
                            >
                              <circle
                                cx={pt.x}
                                cy={pt.y}
                                r={hoveredDayIdx === idx ? 6 : 4}
                                fill={hoveredDayIdx === idx ? '#211B18' : '#9A6F3D'}
                                stroke="#FFFDF9"
                                strokeWidth="2"
                              />
                              <text
                                x={pt.x}
                                y={chartH + 16}
                                textAnchor="middle"
                                className="fill-[#72675E] text-[11px]"
                              >
                                {pt.label}
                              </text>
                            </g>
                          ))}
                        </svg>
                      </div>
                    </div>

                    {/* Fulfillment Breakdown Donut */}
                    <div className="rounded-2xl border border-line bg-paper p-6 xl:col-span-4">
                      <h2 className="font-serif text-2xl font-semibold text-ink">
                        Order Breakdown
                      </h2>
                      <p className="text-xs text-muted">Fulfillment status distribution</p>

                      <div className="mt-5 flex flex-col items-center">
                        <div className="relative flex h-40 w-40 items-center justify-center">
                          <svg viewBox="0 0 150 150" className="h-40 w-40 -rotate-90">
                            <circle
                              cx="75"
                              cy="75"
                              r={donutRadius}
                              fill="none"
                              stroke="#F6F1E9"
                              strokeWidth="16"
                            />
                            {overview.statusBreakdown.map((item) => {
                              const frac =
                                overview.totalOrders > 0
                                  ? item.count / overview.totalOrders
                                  : 0;
                              const dash = frac * donutCirc;
                              const seg = (
                                <circle
                                  key={item.status}
                                  cx="75"
                                  cy="75"
                                  r={donutRadius}
                                  fill="none"
                                  stroke={STATUS_COLORS[item.status]}
                                  strokeWidth="16"
                                  strokeDasharray={`${dash} ${donutCirc - dash}`}
                                  strokeDashoffset={-donutOffset}
                                />
                              );
                              donutOffset += dash;
                              return seg;
                            })}
                          </svg>
                          <div className="absolute text-center">
                            <span className="block font-serif text-3xl font-semibold text-ink tabular-nums">
                              {overview.totalOrders}
                            </span>
                            <span className="text-[11px] text-muted">Total orders</span>
                          </div>
                        </div>

                        <ul className="mt-5 w-full space-y-2 text-xs">
                          {overview.statusBreakdown.map((item) => (
                            <li
                              key={item.status}
                              className="flex items-center justify-between text-ink"
                            >
                              <span className="flex items-center gap-2">
                                <span
                                  style={{ backgroundColor: STATUS_COLORS[item.status] }}
                                  className="h-2.5 w-2.5 rounded-sm"
                                  aria-hidden="true"
                                />
                                {item.status}
                              </span>
                              <span className="font-mono text-muted tabular-nums">
                                {item.count} ({item.percentage}%)
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>

                  {/* Bottom Row: 3 Operational Panels (Reference 3 style) */}
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                    {/* Recent Transactions */}
                    <div className="rounded-2xl border border-line bg-paper p-6 lg:col-span-2">
                      <div className="flex items-center justify-between">
                        <h3 className="font-serif text-xl font-semibold text-ink">
                          Recent Transactions
                        </h3>
                        <button
                          type="button"
                          onClick={() => setTab('orders')}
                          className="cursor-pointer text-xs font-semibold text-gold hover:underline"
                        >
                          View All
                        </button>
                      </div>
                      <div className="mt-4 divide-y divide-line">
                        {overview.recentOrders.map((o) => (
                          <div
                            key={o.id}
                            className="flex items-center justify-between gap-4 py-3 text-sm"
                          >
                            <div>
                              <p className="font-mono text-xs font-semibold text-ink">
                                #{o.orderCode}
                              </p>
                              <p className="text-xs text-muted">
                                {o.customerName ?? o.shippingName} · {o.quantity} bottle
                                {o.quantity > 1 ? 's' : ''}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="font-mono text-sm font-semibold text-ink tabular-nums">
                                {formatInr(o.totalInr)}
                              </p>
                              <p className="text-[11px] font-medium text-muted">{o.status}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Inventory & Product Snapshot */}
                    <div className="rounded-2xl border border-line bg-paper p-6">
                      <div className="flex items-center justify-between">
                        <h3 className="font-serif text-xl font-semibold text-ink">
                          Catalog & Rating
                        </h3>
                        <button
                          type="button"
                          onClick={() => setTab('product')}
                          className="cursor-pointer text-xs font-semibold text-gold hover:underline"
                        >
                          Edit
                        </button>
                      </div>
                      {product && (
                        <div className="mt-4 space-y-4">
                          <div className="flex items-center gap-3.5 border-b border-line pb-4">
                            <img
                              src="/assets/aistudio/1797364594975_2f13f571.png"
                              alt={product.name}
                              referrerPolicy="no-referrer"
                              className="h-16 w-14 shrink-0 rounded-lg border border-line bg-[#1C120B] object-cover object-[50%_58%]"
                            />
                            <div>
                              <p className="text-sm font-semibold text-ink">{product.name}</p>
                              <p className="mt-0.5 text-xs text-muted">
                                {product.volumeMl} ml · {formatInr(product.priceInr)}
                              </p>
                              <p className="mt-1.5 text-xs font-semibold text-sage tabular-nums">
                                {product.stock} bottles in stock
                              </p>
                            </div>
                          </div>

                          <div>
                            <p className="text-xs text-muted">Storefront rating</p>
                            <p className="mt-1 font-serif text-3xl font-semibold text-ink tabular-nums">
                              {overview.avgRating.toFixed(1)} / 5.0
                            </p>
                            <p className="mt-0.5 text-xs text-muted tabular-nums">
                              From {overview.reviewCount} customer reviews
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* ORDERS MANAGEMENT TAB */}
              {tab === 'orders' && (
                <div className="rounded-2xl border border-line bg-paper p-6 sm:p-8">
                  <div className="flex flex-col justify-between gap-4 border-b border-line pb-4 sm:flex-row sm:items-end">
                    <div>
                      <h1 className="font-serif text-3xl font-semibold text-ink">
                        Order management
                      </h1>
                      <p className="mt-1 text-sm text-muted">
                        Update fulfillment statuses in real time; customers see changes instantly.
                      </p>
                    </div>
                    <div className="relative w-full sm:w-64">
                      <Search
                        className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        aria-label="Search orders"
                        placeholder="Search order or customer..."
                        value={orderQuery}
                        onChange={(e) => setOrderQuery(e.target.value)}
                        className="min-h-[40px] w-full rounded-lg border border-line bg-white py-2 pl-9 pr-3 text-sm text-ink"
                      />
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-1.5">
                    {(['All', ...ORDER_STATUSES] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setOrderStatusFilter(status)}
                        className={`min-h-[36px] cursor-pointer whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          orderStatusFilter === status
                            ? 'bg-ink text-paper'
                            : 'bg-cream text-muted hover:text-ink'
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>

                  {filteredOrders.length === 0 ? (
                    <p className="mt-8 text-sm text-muted">No orders match the current filter.</p>
                  ) : (
                    <div className="mt-5 overflow-x-auto">
                      <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-line text-xs font-semibold text-muted">
                            <th className="pb-3 pr-4">Order</th>
                            <th className="pb-3 pr-4">Customer & Delivery</th>
                            <th className="pb-3 pr-4">Qty</th>
                            <th className="pb-3 pr-4 text-right">Amount</th>
                            <th className="pb-3">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {filteredOrders.map((order) => (
                            <tr key={order.id} className="hover:bg-cream/40">
                              <td className="py-4 pr-4">
                                <span className="font-mono text-xs font-semibold text-ink tabular-nums">
                                  #{order.orderCode}
                                </span>
                                <span className="block text-[11px] text-muted tabular-nums">
                                  {formatShortDate(order.createdAt)}
                                </span>
                              </td>
                              <td className="py-4 pr-4">
                                <p className="font-medium text-ink">
                                  {order.customerName ?? order.shippingName}
                                </p>
                                <p className="text-xs text-muted">
                                  {order.customerEmail} · {order.shippingPhone}
                                </p>
                                <p className="mt-0.5 text-xs text-muted">{order.shippingAddress}</p>
                              </td>
                              <td className="py-4 pr-4 font-mono text-xs text-ink tabular-nums">
                                {order.quantity}
                              </td>
                              <td className="py-4 pr-4 text-right font-mono text-sm font-medium text-ink tabular-nums">
                                {formatInr(order.totalInr)}
                              </td>
                              <td className="py-4">
                                <select
                                  aria-label={`Order status for ${order.orderCode}`}
                                  disabled={updatingOrderId === order.id}
                                  value={order.status}
                                  onChange={(e) =>
                                    handleOrderStatusChange(
                                      order.id,
                                      e.target.value as OrderStatus,
                                    )
                                  }
                                  className="min-h-[38px] cursor-pointer rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-semibold text-ink"
                                >
                                  {ORDER_STATUSES.map((st) => (
                                    <option key={st} value={st}>
                                      {st}
                                    </option>
                                  ))}
                                </select>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* RETURNS & REFUNDS MANAGEMENT TAB */}
              {tab === 'returns' && (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-line bg-paper p-6 sm:p-8">
                    <div className="flex flex-col justify-between gap-4 border-b border-line pb-5 sm:flex-row sm:items-end">
                      <div>
                        <h1 className="font-serif text-3xl font-semibold text-ink">
                          Returns & refunds
                        </h1>
                        <p className="mt-1 text-sm text-muted">
                          Review customer return requests, schedule pickups, and process refunds.
                        </p>
                      </div>
                      <div className="relative w-full sm:w-64">
                        <Search
                          className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          aria-label="Search returns"
                          placeholder="Search #RET, #BGS, customer..."
                          value={returnQuery}
                          onChange={(e) => setReturnQuery(e.target.value)}
                          className="min-h-[40px] w-full rounded-lg border border-line bg-white py-2 pl-9 pr-3 text-sm text-ink"
                        />
                      </div>
                    </div>

                    {/* Return summary metrics */}
                    <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div className="rounded-xl border border-line bg-cream/40 px-4 py-3.5">
                        <p className="text-xs text-muted">Total return requests</p>
                        <p className="mt-1 font-serif text-2xl font-semibold text-ink tabular-nums">
                          {returns.length}
                        </p>
                      </div>
                      <div className="rounded-xl border border-line bg-cream/40 px-4 py-3.5">
                        <p className="text-xs text-muted">Active / awaiting action</p>
                        <p className="mt-1 font-serif text-2xl font-semibold text-gold tabular-nums">
                          {
                            returns.filter(
                              (r) =>
                                r.status === 'Requested' ||
                                r.status === 'Approved' ||
                                r.status === 'Picked Up',
                            ).length
                          }
                        </p>
                      </div>
                      <div className="rounded-xl border border-line bg-cream/40 px-4 py-3.5">
                        <p className="text-xs text-muted">Total refunded</p>
                        <p className="mt-1 font-serif text-2xl font-semibold text-sage tabular-nums">
                          {formatInr(
                            returns
                              .filter((r) => r.status === 'Refunded')
                              .reduce((sum, r) => sum + r.refundAmountInr, 0),
                          )}
                        </p>
                      </div>
                    </div>

                    {/* Status filter buttons */}
                    <div className="mt-5 flex flex-wrap gap-2">
                      {(['All', ...RETURN_STATUSES] as const).map((st) => {
                        const active = returnStatusFilter === st;
                        const count =
                          st === 'All'
                            ? returns.length
                            : returns.filter((r) => r.status === st).length;
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setReturnStatusFilter(st)}
                            className={`min-h-[36px] cursor-pointer rounded-lg border px-3 py-1 text-xs font-semibold transition-colors ${
                              active
                                ? 'border-ink bg-ink text-paper'
                                : 'border-line bg-cream/50 text-ink hover:bg-cream'
                            }`}
                          >
                            {st} ({count})
                          </button>
                        );
                      })}
                    </div>

                    {/* Return list */}
                    {(() => {
                      const q = returnQuery.trim().toLowerCase();
                      const filteredReturns = returns.filter((r) => {
                        if (returnStatusFilter !== 'All' && r.status !== returnStatusFilter) {
                          return false;
                        }
                        if (!q) return true;
                        return (
                          r.returnCode.toLowerCase().includes(q) ||
                          r.orderCode.toLowerCase().includes(q) ||
                          (r.customerName ?? '').toLowerCase().includes(q) ||
                          (r.customerEmail ?? '').toLowerCase().includes(q) ||
                          r.reason.toLowerCase().includes(q)
                        );
                      });

                      if (filteredReturns.length === 0) {
                        return (
                          <p className="mt-8 text-center text-sm text-muted">
                            No return requests match your filter.
                          </p>
                        );
                      }

                      return (
                        <div className="mt-6 space-y-4">
                          {filteredReturns.map((ret) => {
                            const draftNote = returnNoteDrafts[ret.id] ?? ret.adminNote;
                            const busy = updatingReturnId === ret.id;
                            return (
                              <article
                                key={ret.id}
                                className="rounded-xl border border-line bg-cream/25 p-5"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3.5">
                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                    <span className="font-mono text-xs font-semibold text-gold">
                                      #{ret.returnCode}
                                    </span>
                                    <span className="text-xs text-muted">
                                      Order{' '}
                                      <strong className="font-mono text-ink">
                                        #{ret.orderCode}
                                      </strong>
                                    </span>
                                    <span className="text-xs text-muted">
                                      · {formatShortDate(ret.createdAt)}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-3">
                                    <span className="font-serif text-xl font-semibold text-ink tabular-nums">
                                      {formatInr(ret.refundAmountInr)}
                                    </span>
                                    <select
                                      aria-label={`Return status for ${ret.returnCode}`}
                                      disabled={busy}
                                      value={ret.status}
                                      onChange={(e) =>
                                        handleUpdateReturn(
                                          ret.id,
                                          e.target.value as ReturnStatus,
                                          draftNote,
                                        )
                                      }
                                      className="min-h-[38px] cursor-pointer rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-semibold text-ink"
                                    >
                                      {RETURN_STATUSES.map((st) => (
                                        <option key={st} value={st}>
                                          {st}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                </div>

                                <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
                                  <div className="flex items-start gap-3.5 lg:col-span-6">
                                    <img
                                      src="/assets/aistudio/1797364594975_2f13f571.png"
                                      alt={ret.productName}
                                      referrerPolicy="no-referrer"
                                      className="h-16 w-14 shrink-0 rounded-lg border border-line bg-[#1C120B] object-cover object-[50%_58%]"
                                    />
                                    <div>
                                      <p className="text-sm font-semibold text-ink">
                                        {ret.customerName ?? 'Customer'}{' '}
                                        <span className="font-normal text-xs text-muted">
                                          ({ret.customerEmail})
                                        </span>
                                      </p>
                                      <p className="mt-0.5 text-xs text-muted">
                                        {ret.productName} · Qty {ret.quantity}
                                      </p>
                                      <p className="mt-1.5 text-xs font-semibold text-gold">
                                        Reason: {ret.reason}
                                      </p>
                                      {ret.details && (
                                        <p className="mt-1 text-xs leading-relaxed text-ink">
                                          “{ret.details}”
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  <div className="space-y-2.5 lg:col-span-6">
                                    <label
                                      htmlFor={`ret-note-${ret.id}`}
                                      className="block text-xs font-semibold text-ink"
                                    >
                                      Concierge note to customer (pickup / refund details)
                                    </label>
                                    <div className="flex flex-col gap-2 sm:flex-row">
                                      <input
                                        id={`ret-note-${ret.id}`}
                                        type="text"
                                        value={draftNote}
                                        onChange={(e) =>
                                          setReturnNoteDrafts((prev) => ({
                                            ...prev,
                                            [ret.id]: e.target.value,
                                          }))
                                        }
                                        placeholder="e.g. Pickup scheduled via BlueDart for tomorrow 11 AM..."
                                        className="min-h-[38px] flex-1 rounded-lg border border-line bg-white px-3 py-1.5 text-xs text-ink"
                                      />
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                          handleUpdateReturn(ret.id, ret.status, draftNote)
                                        }
                                        className="min-h-[38px] cursor-pointer whitespace-nowrap rounded-lg border border-line bg-paper px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-cream disabled:opacity-50"
                                      >
                                        Save Note
                                      </button>
                                    </div>

                                    <div className="flex flex-wrap gap-2 pt-1">
                                      {ret.status === 'Requested' && (
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() =>
                                            handleUpdateReturn(
                                              ret.id,
                                              'Approved',
                                              draftNote ||
                                                'Return approved — our courier partner will contact you for pickup.',
                                            )
                                          }
                                          className="min-h-[34px] cursor-pointer rounded-lg bg-ink px-3 py-1 text-xs font-semibold text-paper hover:bg-gold disabled:opacity-50"
                                        >
                                          Approve Pickup
                                        </button>
                                      )}
                                      {ret.status !== 'Refunded' && ret.status !== 'Rejected' && (
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() =>
                                            handleUpdateReturn(
                                              ret.id,
                                              'Refunded',
                                              draftNote ||
                                                'Return received and refund completed.',
                                            )
                                          }
                                          className="min-h-[34px] cursor-pointer rounded-lg bg-sage px-3 py-1 text-xs font-semibold text-paper hover:opacity-90 disabled:opacity-50"
                                        >
                                          Mark Refunded
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}

              {/* CUSTOMERS TAB */}
              {tab === 'customers' && (
                <div className="rounded-2xl border border-line bg-paper p-6 sm:p-8">
                  <div className="flex flex-col justify-between gap-4 border-b border-line pb-4 sm:flex-row sm:items-end">
                    <div>
                      <h1 className="font-serif text-3xl font-semibold text-ink">Customers</h1>
                      <p className="mt-1 text-sm text-muted">
                        Registered customer directory and lifetime spend.
                      </p>
                    </div>
                    <div className="relative w-full sm:w-64">
                      <Search
                        className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        aria-label="Search customers"
                        placeholder="Search by name or email..."
                        value={customerQuery}
                        onChange={(e) => setCustomerQuery(e.target.value)}
                        className="min-h-[40px] w-full rounded-lg border border-line bg-white py-2 pl-9 pr-3 text-sm text-ink"
                      />
                    </div>
                  </div>

                  {filteredCustomers.length === 0 ? (
                    <p className="mt-8 text-sm text-muted">No matching customers found.</p>
                  ) : (
                    <div className="mt-5 overflow-x-auto">
                      <table className="w-full min-w-[620px] border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-line text-xs font-semibold text-muted">
                            <th className="pb-3 pr-4">Customer</th>
                            <th className="pb-3 pr-4">Contact</th>
                            <th className="pb-3 pr-4 text-right">Orders</th>
                            <th className="pb-3 pr-4 text-right">Total spent</th>
                            <th className="pb-3">Joined</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {filteredCustomers.map((customer) => (
                            <tr key={customer.id} className="hover:bg-cream/40">
                              <td className="py-4 pr-4">
                                <p className="font-medium text-ink">{customer.name}</p>
                                <p className="text-xs text-muted">{customer.email}</p>
                              </td>
                              <td className="py-4 pr-4 text-xs text-muted">
                                {customer.phone || 'Not provided'}
                              </td>
                              <td className="py-4 pr-4 text-right font-mono text-sm text-ink tabular-nums">
                                {customer.orderCount}
                              </td>
                              <td className="py-4 pr-4 text-right font-mono text-sm font-medium text-ink tabular-nums">
                                {formatInr(customer.totalSpentInr)}
                              </td>
                              <td className="py-4 text-xs text-muted tabular-nums">
                                {formatShortDate(customer.createdAt)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* 3-PANE SUPPORT DESK (Reference 2 inspired) */}
              {tab === 'support' && (
                <div className="overflow-hidden rounded-2xl border border-line bg-paper">
                  <div className="grid min-h-[600px] grid-cols-1 xl:grid-cols-[270px_1fr_270px]">
                    {/* Pane 1: Ticket Queue */}
                    <div className="flex flex-col border-b border-line xl:border-b-0 xl:border-r">
                      <div className="border-b border-line p-4">
                        <div className="flex items-center justify-between">
                          <h1 className="text-sm font-semibold text-ink">
                            Total tickets ({tickets.length})
                          </h1>
                          <select
                            aria-label="Filter tickets by status"
                            value={ticketFilter}
                            onChange={(e) =>
                              setTicketFilter(e.target.value as 'All' | TicketStatus)
                            }
                            className="cursor-pointer rounded-md border border-line bg-cream px-2 py-1 text-xs font-medium text-ink"
                          >
                            <option value="All">All</option>
                            {TICKET_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="relative mt-3">
                          <Search
                            className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted"
                            aria-hidden="true"
                          />
                          <input
                            type="search"
                            aria-label="Search support tickets"
                            placeholder="Search tickets..."
                            value={ticketSearch}
                            onChange={(e) => setTicketSearch(e.target.value)}
                            className="min-h-[36px] w-full rounded-lg border border-line bg-white py-1.5 pl-8 pr-3 text-xs text-ink"
                          />
                        </div>
                      </div>

                      <div className="flex-1 divide-y divide-line overflow-y-auto">
                        {filteredTickets.length === 0 ? (
                          <p className="p-4 text-xs text-muted">No tickets in this queue.</p>
                        ) : (
                          filteredTickets.map((t) => {
                            const selected = activeTicket?.id === t.id;
                            return (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => setSelectedTicketId(t.id)}
                                className={`block w-full cursor-pointer px-4 py-3.5 text-left transition-colors ${
                                  selected ? 'bg-cream' : 'hover:bg-cream/50'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className="font-mono font-semibold text-ink">
                                    #{t.ticketCode}
                                  </span>
                                  <span className="text-muted tabular-nums">
                                    {formatShortDate(t.updatedAt)}
                                  </span>
                                </div>
                                <p className="mt-1 text-xs font-semibold text-ink">
                                  {t.customerName}
                                </p>
                                <p className="mt-0.5 truncate text-xs text-muted">{t.subject}</p>
                                <p className="mt-1 text-[11px] text-muted">
                                  <span
                                    className={
                                      t.status === 'Resolved'
                                        ? 'font-semibold text-sage'
                                        : 'font-semibold text-gold'
                                    }
                                  >
                                    {t.status}
                                  </span>{' '}
                                  · {t.priority}
                                </p>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* Pane 2: Active Threaded Conversation */}
                    {activeTicket ? (
                      <div className="flex flex-col justify-between border-b border-line xl:border-b-0 xl:border-r">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-ink">
                              <span className="font-mono text-gold">#{activeTicket.ticketCode}</span>{' '}
                              · {activeTicket.subject}
                            </p>
                            <p className="mt-0.5 text-xs text-muted">
                              {activeTicket.customerName} ({activeTicket.customerEmail})
                            </p>
                          </div>
                          {activeTicket.status !== 'Resolved' && (
                            <button
                              type="button"
                              disabled={savingTicket}
                              onClick={() => handleSaveTicketDetails({ status: 'Resolved' })}
                              className="min-h-[36px] cursor-pointer whitespace-nowrap rounded-lg bg-sage px-3 py-1.5 text-xs font-semibold text-paper hover:opacity-90"
                            >
                              Mark Resolved
                            </button>
                          )}
                        </div>

                        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
                          {activeTicket.messages.map((msg) => {
                            const isAdmin = msg.senderRole === 'admin';
                            const initial = msg.senderName.charAt(0).toUpperCase();
                            return (
                              <div
                                key={msg.id}
                                className={`flex items-start gap-2.5 ${
                                  isAdmin ? 'flex-row-reverse' : 'flex-row'
                                }`}
                              >
                                <div
                                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                                    isAdmin
                                      ? 'bg-gold text-paper'
                                      : 'bg-sand text-ink'
                                  }`}
                                  aria-hidden="true"
                                >
                                  {initial}
                                </div>
                                <div
                                  className={`max-w-[80%] ${isAdmin ? 'text-right' : 'text-left'}`}
                                >
                                  <div
                                    className={`inline-block rounded-2xl px-4 py-3 text-left text-sm ${
                                      isAdmin
                                        ? 'border border-gold/25 bg-cream text-ink'
                                        : 'border border-line bg-white text-ink'
                                    }`}
                                  >
                                    <p className="text-[11px] font-semibold text-muted">
                                      {msg.senderName}
                                    </p>
                                    <p className="mt-1 whitespace-pre-wrap leading-relaxed">
                                      {msg.body}
                                    </p>
                                  </div>
                                  <p className="mt-1 text-[11px] text-muted tabular-nums">
                                    {formatShortDate(msg.createdAt)} ·{' '}
                                    {formatTimeShort(msg.createdAt)}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <form
                          onSubmit={handleSendTicketReply}
                          className="border-t border-line bg-cream/30 p-4"
                        >
                          <label htmlFor="admin-reply-input" className="sr-only">
                            Write reply to customer
                          </label>
                          <div className="flex items-end gap-2">
                            <textarea
                              id="admin-reply-input"
                              rows={2}
                              placeholder="Type your reply to the customer..."
                              value={replyInput}
                              onChange={(e) => setReplyInput(e.target.value)}
                              className="flex-1 rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink"
                            />
                            <button
                              type="submit"
                              disabled={savingTicket || replyInput.trim().length < 2}
                              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl bg-ink px-4 py-2 text-xs font-semibold text-paper hover:bg-gold disabled:opacity-50"
                            >
                              <Send className="h-3.5 w-3.5" aria-hidden="true" />
                              Send Reply
                            </button>
                          </div>
                        </form>
                      </div>
                    ) : (
                      <div className="flex items-center justify-center p-10 text-sm text-muted">
                        Select a ticket to view the conversation.
                      </div>
                    )}

                    {/* Pane 3: Ticket Details Inspector (Reference 2 right column) */}
                    {activeTicket && (
                      <div className="p-4">
                        <h2 className="text-sm font-semibold text-ink">Ticket details</h2>
                        <div className="mt-4 space-y-4">
                          <div>
                            <label
                              htmlFor="detail-category"
                              className="block text-xs font-medium text-muted"
                            >
                              Ticket type
                            </label>
                            <select
                              id="detail-category"
                              value={detailCategory}
                              onChange={(e) =>
                                setDetailCategory(e.target.value as TicketCategory)
                              }
                              className="mt-1 min-h-[38px] w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-medium text-ink"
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
                              htmlFor="detail-status"
                              className="block text-xs font-medium text-muted"
                            >
                              Set status
                            </label>
                            <select
                              id="detail-status"
                              value={detailStatus}
                              onChange={(e) => setDetailStatus(e.target.value as TicketStatus)}
                              className="mt-1 min-h-[38px] w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-medium text-ink"
                            >
                              {TICKET_STATUSES.map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <span className="block text-xs font-medium text-muted">
                              Set priority
                            </span>
                            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                              {TICKET_PRIORITIES.map((p) => (
                                <button
                                  key={p}
                                  type="button"
                                  onClick={() => setDetailPriority(p)}
                                  className={`min-h-[34px] cursor-pointer rounded-lg border text-xs font-semibold transition-colors ${
                                    detailPriority === p
                                      ? 'border-gold bg-cream text-ink'
                                      : 'border-line bg-white text-muted hover:text-ink'
                                  }`}
                                >
                                  {p}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="border-t border-line pt-4 text-xs">
                            <p className="font-semibold text-ink">Attributes</p>
                            <dl className="mt-2 space-y-1.5">
                              <div className="flex justify-between gap-2">
                                <dt className="text-muted">ID</dt>
                                <dd className="font-mono text-ink">{activeTicket.ticketCode}</dd>
                              </div>
                              <div className="flex justify-between gap-2">
                                <dt className="text-muted">Customer</dt>
                                <dd className="truncate text-ink">{activeTicket.customerName}</dd>
                              </div>
                              <div className="flex justify-between gap-2">
                                <dt className="text-muted">Submitted</dt>
                                <dd className="tabular-nums text-ink">
                                  {formatShortDate(activeTicket.createdAt)}
                                </dd>
                              </div>
                            </dl>
                          </div>

                          <div className="border-t border-line pt-4">
                            <label
                              htmlFor="detail-note"
                              className="block text-xs font-semibold text-ink"
                            >
                              Internal note
                            </label>
                            <textarea
                              id="detail-note"
                              rows={3}
                              placeholder="Private team note (not visible to customer)..."
                              value={detailNote}
                              onChange={(e) => setDetailNote(e.target.value)}
                              className="mt-1.5 w-full rounded-lg border border-line bg-white px-3 py-2 text-xs text-ink"
                            />
                            <button
                              type="button"
                              disabled={savingTicket}
                              onClick={() => handleSaveTicketDetails()}
                              className="mt-2.5 min-h-[38px] w-full cursor-pointer rounded-lg bg-gold px-3 py-1.5 text-xs font-semibold text-paper hover:bg-gold-hover disabled:opacity-60"
                            >
                              Save Ticket Details
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* REVIEWS MODERATION TAB */}
              {tab === 'reviews' && (
                <div className="rounded-2xl border border-line bg-paper p-6 sm:p-8">
                  <div className="border-b border-line pb-4">
                    <h1 className="font-serif text-3xl font-semibold text-ink">
                      Customer reviews
                    </h1>
                    <p className="mt-1 text-sm text-muted">
                      Monitor verified buyer feedback published on the BGS storefront.
                    </p>
                  </div>

                  {reviews.length === 0 ? (
                    <p className="mt-8 text-sm text-muted">No product reviews yet.</p>
                  ) : (
                    <div className="mt-4 divide-y divide-line">
                      {reviews.map((rev) => (
                        <article
                          key={rev.id}
                          className="flex flex-col justify-between gap-4 py-5 sm:flex-row sm:items-start"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-mono font-semibold text-gold tabular-nums">
                                {rev.rating}.0 ★
                              </span>
                              <span className="font-semibold text-ink">{rev.title}</span>
                              {rev.verifiedPurchase && (
                                <span className="font-semibold text-sage">· Verified Buyer</span>
                              )}
                            </div>
                            <p className="mt-1.5 text-sm text-muted">{rev.body}</p>
                            <p className="mt-2 text-xs text-muted">
                              {rev.authorName}
                              {rev.authorCity ? ` · ${rev.authorCity}` : ''} ·{' '}
                              {formatShortDate(rev.createdAt)}
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label={`Delete review by ${rev.authorName}`}
                            onClick={() => handleDeleteReview(rev.id)}
                            className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-crimson hover:bg-crimson/5"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Remove
                          </button>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* PRODUCT SETTINGS TAB */}
              {tab === 'product' && (
                <div className="rounded-2xl border border-line bg-paper p-6 sm:p-8">
                  <div className="border-b border-line pb-4">
                    <h1 className="font-serif text-3xl font-semibold text-ink">
                      Product settings
                    </h1>
                    <p className="mt-1 text-sm text-muted">
                      Changes here save to SQLite and immediately update the live BGS storefront.
                    </p>
                  </div>

                  <form onSubmit={handleSaveProduct} className="mt-6 max-w-xl space-y-5">
                    <div>
                      <label htmlFor="prod-name" className="block text-xs font-semibold text-ink">
                        Product name
                      </label>
                      <input
                        id="prod-name"
                        type="text"
                        required
                        minLength={2}
                        value={prodName}
                        onChange={(e) => setProdName(e.target.value)}
                        className="mt-1.5 min-h-[44px] w-full rounded-lg border border-line bg-white px-3.5 py-2 text-sm text-ink"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="prod-tagline"
                        className="block text-xs font-semibold text-ink"
                      >
                        Subtitle / concentration
                      </label>
                      <input
                        id="prod-tagline"
                        type="text"
                        required
                        value={prodTagline}
                        onChange={(e) => setProdTagline(e.target.value)}
                        className="mt-1.5 min-h-[44px] w-full rounded-lg border border-line bg-white px-3.5 py-2 text-sm text-ink"
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div>
                        <label
                          htmlFor="prod-price"
                          className="block text-xs font-semibold text-ink"
                        >
                          Price (INR)
                        </label>
                        <input
                          id="prod-price"
                          type="number"
                          required
                          min={1}
                          step={1}
                          value={prodPrice}
                          onChange={(e) => setProdPrice(e.target.value)}
                          className="mt-1.5 min-h-[44px] w-full rounded-lg border border-line bg-white px-3.5 py-2 font-mono text-sm text-ink tabular-nums"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="prod-volume"
                          className="block text-xs font-semibold text-ink"
                        >
                          Volume (ml)
                        </label>
                        <input
                          id="prod-volume"
                          type="number"
                          required
                          min={5}
                          step={1}
                          value={prodVolume}
                          onChange={(e) => setProdVolume(e.target.value)}
                          className="mt-1.5 min-h-[44px] w-full rounded-lg border border-line bg-white px-3.5 py-2 font-mono text-sm text-ink tabular-nums"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="prod-stock"
                          className="block text-xs font-semibold text-ink"
                        >
                          Stock quantity
                        </label>
                        <input
                          id="prod-stock"
                          type="number"
                          required
                          min={0}
                          step={1}
                          value={prodStock}
                          onChange={(e) => setProdStock(e.target.value)}
                          className="mt-1.5 min-h-[44px] w-full rounded-lg border border-line bg-white px-3.5 py-2 font-mono text-sm text-ink tabular-nums"
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="prod-notes" className="block text-xs font-semibold text-ink">
                        Scent notes (separated by · or commas)
                      </label>
                      <input
                        id="prod-notes"
                        type="text"
                        required
                        value={prodNotes}
                        onChange={(e) => setProdNotes(e.target.value)}
                        className="mt-1.5 min-h-[44px] w-full rounded-lg border border-line bg-white px-3.5 py-2 text-sm text-ink"
                      />
                    </div>
                    <div>
                      <label htmlFor="prod-desc" className="block text-xs font-semibold text-ink">
                        Product description
                      </label>
                      <textarea
                        id="prod-desc"
                        required
                        minLength={10}
                        rows={4}
                        value={prodDesc}
                        onChange={(e) => setProdDesc(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-line bg-white px-3.5 py-2.5 text-sm text-ink"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingProduct}
                      className="min-h-[44px] cursor-pointer rounded-lg bg-gold px-6 py-2.5 text-sm font-semibold text-paper hover:bg-gold-hover disabled:opacity-60"
                    >
                      {savingProduct ? 'Saving...' : 'Save Product Settings'}
                    </button>
                  </form>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

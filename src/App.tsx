import { useCallback, useEffect, useState } from 'react';
import type { AuthUser, CustomerTab, PageView, Product, ProductReview } from './types';
import { api, ApiError } from './lib/api';
import { TopBar } from './components/TopBar';
import { StorefrontView } from './components/StorefrontView';
import { AuthViews } from './components/AuthViews';
import { CustomerDashboard } from './components/CustomerDashboard';
import { AdminDashboard } from './components/AdminDashboard';

interface ToastState {
  message: string;
  isError: boolean;
}

// Set to false to restore the full BGS Perfume storefront and dashboards immediately.
const SITE_TEMPORARILY_SUSPENDED = true;

const SHUTDOWN_IMAGE =
  '/assets/aistudio/IMG_17c5327f-b32d-45ef-9464-3e7a1656fd58_33fd07ef.jpg';

export default function App() {
  if (SITE_TEMPORARILY_SUSPENDED) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-cream px-4 py-10 text-center text-ink">
        <div className="w-full max-w-md overflow-hidden rounded-2xl border border-line bg-paper p-5 shadow-sm sm:p-7">
          <div className="overflow-hidden rounded-xl border border-line bg-ink">
            <img
              src={SHUTDOWN_IMAGE}
              alt="Notice"
              referrerPolicy="no-referrer"
              className="mx-auto max-h-[420px] w-full object-cover object-center"
            />
          </div>
          <h1 className="mt-6 font-serif text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            ole le le mera bachha 😑
          </h1>
        </div>
      </main>
    );
  }

  return <StoreApp />;
}

function StoreApp() {
  const [view, setView] = useState<PageView>('store');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const [product, setProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [loadingStore, setLoadingStore] = useState(true);
  const [selectedQuantity, setSelectedQuantity] = useState(1);
  const [pendingOrderIntent, setPendingOrderIntent] = useState(false);
  const [customerInitialTab, setCustomerInitialTab] = useState<CustomerTab>('orders');

  const [toast, setToast] = useState<ToastState | null>(null);

  const notify = useCallback((message: string, isError = false) => {
    setToast({ message, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const loadStoreData = useCallback(async () => {
    setLoadingStore(true);
    try {
      const [prodRes, revRes] = await Promise.all([api.getProduct(), api.getReviews()]);
      setProduct(prodRes.product);
      setReviews(revRes.reviews);
    } catch {
      notify('Unable to load storefront catalog.', true);
    } finally {
      setLoadingStore(false);
    }
  }, [notify]);

  useEffect(() => {
    loadStoreData();
  }, [loadStoreData]);

  function handleNavigate(nextView: PageView, sectionId?: string) {
    if (nextView === 'customer-dashboard' && user?.role !== 'customer') {
      setView('customer-login');
    } else if (nextView === 'admin-dashboard' && user?.role !== 'admin') {
      setView('admin-login');
    } else {
      setView(nextView);
    }

    if (nextView === 'store' && sectionId) {
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function handleOrderIntent() {
    setCustomerInitialTab('orders');
    if (user?.role === 'customer') {
      setPendingOrderIntent(true);
      setView('customer-dashboard');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setPendingOrderIntent(true);
    setView('customer-login');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleOpenCustomerSupport() {
    setCustomerInitialTab('support');
    if (user?.role === 'customer') {
      setView('customer-dashboard');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setView('customer-login');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleToggleStorefrontWishlist() {
    if (!token || user?.role !== 'customer') return;
    try {
      const res = await api.toggleWishlist(token);
      setUser(res.user);
      notify(res.user.wishlisted ? 'Saved to your wishlist.' : 'Removed from wishlist.');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to update wishlist.', true);
    }
  }

  function handleAuthSuccess(authedUser: AuthUser, sessionToken: string) {
    setUser(authedUser);
    setToken(sessionToken);
    if (authedUser.role === 'admin') {
      setPendingOrderIntent(false);
      setView('admin-dashboard');
      notify('Signed in to BGS Admin Suite.');
    } else {
      setView('customer-dashboard');
      notify(`Welcome, ${authedUser.name}.`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleSignOut() {
    if (token) {
      await api.logout(token).catch(() => undefined);
    }
    setUser(null);
    setToken(null);
    setPendingOrderIntent(false);
    setCustomerInitialTab('orders');
    setView('store');
    notify('You have been signed out.');
  }

  function handleTopBarPrimaryAction() {
    if (user) {
      handleSignOut();
      return;
    }
    handleNavigate('customer-register');
  }

  return (
    <div className="flex min-h-screen flex-col bg-cream text-ink">
      <TopBar
        currentView={view}
        user={user}
        onNavigate={handleNavigate}
        onPrimaryAction={handleTopBarPrimaryAction}
      />

      <main className="flex-1">
        {view === 'store' && (
          <StorefrontView
            product={product}
            reviews={reviews}
            loading={loadingStore}
            user={user}
            token={token}
            selectedQuantity={selectedQuantity}
            onQuantityChange={setSelectedQuantity}
            onOrderIntent={handleOrderIntent}
            onToggleWishlist={handleToggleStorefrontWishlist}
            onReviewCreated={(rev) => setReviews((prev) => [rev, ...prev])}
            onNotify={notify}
            onNavigate={handleNavigate}
            onOpenCustomerSupport={handleOpenCustomerSupport}
          />
        )}

        {(view === 'customer-login' ||
          view === 'customer-register' ||
          view === 'admin-login') && (
          <AuthViews
            mode={view}
            onAuthSuccess={handleAuthSuccess}
            onNavigate={handleNavigate}
          />
        )}

        {view === 'customer-dashboard' && user?.role === 'customer' && token && (
          <CustomerDashboard
            user={user}
            token={token}
            product={product}
            initialQuantity={selectedQuantity}
            initialShowOrderForm={pendingOrderIntent}
            initialTab={customerInitialTab}
            onUserUpdated={setUser}
            onProductUpdated={setProduct}
            onNotify={notify}
            onNavigateStore={() => handleNavigate('store')}
          />
        )}

        {view === 'admin-dashboard' && user?.role === 'admin' && token && (
          <AdminDashboard
            user={user}
            token={token}
            product={product}
            reviews={reviews}
            onProductUpdated={setProduct}
            onReviewDeleted={(id) => setReviews((prev) => prev.filter((r) => r.id !== id))}
            onNotify={notify}
          />
        )}
      </main>

      <footer className="border-t border-line bg-paper/60 py-7 text-center text-xs tracking-[0.18em] text-muted">
        BGS PERFUME · THE ART OF PRESENCE
      </footer>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-lg px-4 py-3 text-sm font-medium text-paper shadow-lg ${
            toast.isError ? 'bg-crimson' : 'bg-ink'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}

import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { AuthUser, PageView } from '../types';

interface TopBarProps {
  currentView: PageView;
  user: AuthUser | null;
  onNavigate: (view: PageView, sectionId?: string) => void;
  onPrimaryAction: () => void;
}

export function TopBar({
  currentView,
  user,
  onNavigate,
  onPrimaryAction,
}: TopBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isStore = currentView === 'store';
  const isCustomerArea =
    currentView === 'customer-login' ||
    currentView === 'customer-register' ||
    currentView === 'customer-dashboard';
  const isAdminArea =
    currentView === 'admin-login' || currentView === 'admin-dashboard';

  const primaryLabel = user ? 'Sign Out' : 'Create Account';

  function handleNavClick(nextView: PageView, sectionId?: string) {
    setMobileMenuOpen(false);
    onNavigate(nextView, sectionId);
  }

  function handlePrimaryClick() {
    setMobileMenuOpen(false);
    onPrimaryAction();
  }

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1260px] items-center justify-between gap-4 px-4 sm:h-16 sm:gap-8 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line brand wordmark */}
        <a
          href="#store"
          onClick={(e) => {
            e.preventDefault();
            handleNavClick('store');
          }}
          className="font-serif text-xl font-semibold tracking-[0.16em] text-ink whitespace-nowrap shrink-0 sm:text-2xl"
        >
          BGS <span className="text-gold">PERFUME</span>
        </a>

        {/* Zone 2: 5 clean single-line text nav links (desktop) */}
        <nav
          aria-label="Main navigation"
          className="hidden items-center gap-6 text-sm font-medium md:flex"
        >
          <button
            type="button"
            onClick={() => handleNavClick('store')}
            className={`cursor-pointer whitespace-nowrap shrink-0 border-b-2 py-1 transition-colors duration-150 ${
              isStore
                ? 'border-gold text-ink'
                : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            Store
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('store', 'reviews')}
            className="cursor-pointer whitespace-nowrap shrink-0 border-b-2 border-transparent py-1 text-muted transition-colors duration-150 hover:text-ink"
          >
            Reviews
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('store', 'support')}
            className="cursor-pointer whitespace-nowrap shrink-0 border-b-2 border-transparent py-1 text-muted transition-colors duration-150 hover:text-ink"
          >
            Support
          </button>

          <button
            type="button"
            onClick={() =>
              handleNavClick(user?.role === 'customer' ? 'customer-dashboard' : 'customer-login')
            }
            className={`cursor-pointer whitespace-nowrap shrink-0 border-b-2 py-1 transition-colors duration-150 ${
              isCustomerArea
                ? 'border-gold text-ink'
                : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            {user?.role === 'customer' ? 'My Account' : 'Customer Login'}
          </button>

          <button
            type="button"
            onClick={() =>
              handleNavClick(user?.role === 'admin' ? 'admin-dashboard' : 'admin-login')
            }
            className={`cursor-pointer whitespace-nowrap shrink-0 border-b-2 py-1 transition-colors duration-150 ${
              isAdminArea
                ? 'border-gold text-ink'
                : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            {user?.role === 'admin' ? 'Admin Suite' : 'Admin Login'}
          </button>
        </nav>

        {/* Zone 3: Single primary action (desktop) + Mobile menu toggle */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handlePrimaryClick}
            className="hidden min-h-[40px] cursor-pointer whitespace-nowrap shrink-0 rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-paper transition-colors duration-150 hover:bg-gold md:inline-flex md:items-center"
          >
            {primaryLabel}
          </button>

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg border border-line bg-paper text-ink md:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-line bg-paper px-4 py-3 md:hidden"
        >
          <div className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() => handleNavClick('store')}
              className={`min-h-[44px] cursor-pointer rounded-lg px-3 py-2 text-left text-sm font-medium ${
                isStore ? 'bg-cream font-semibold text-ink' : 'text-muted'
              }`}
            >
              Store
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('store', 'reviews')}
              className="min-h-[44px] cursor-pointer rounded-lg px-3 py-2 text-left text-sm font-medium text-muted"
            >
              Reviews
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('store', 'support')}
              className="min-h-[44px] cursor-pointer rounded-lg px-3 py-2 text-left text-sm font-medium text-muted"
            >
              Support
            </button>
            <button
              type="button"
              onClick={() =>
                handleNavClick(user?.role === 'customer' ? 'customer-dashboard' : 'customer-login')
              }
              className={`min-h-[44px] cursor-pointer rounded-lg px-3 py-2 text-left text-sm font-medium ${
                isCustomerArea ? 'bg-cream font-semibold text-ink' : 'text-muted'
              }`}
            >
              {user?.role === 'customer' ? 'My Account' : 'Customer Login'}
            </button>
            <button
              type="button"
              onClick={() =>
                handleNavClick(user?.role === 'admin' ? 'admin-dashboard' : 'admin-login')
              }
              className={`min-h-[44px] cursor-pointer rounded-lg px-3 py-2 text-left text-sm font-medium ${
                isAdminArea ? 'bg-cream font-semibold text-ink' : 'text-muted'
              }`}
            >
              {user?.role === 'admin' ? 'Admin Suite' : 'Admin Login'}
            </button>
            <button
              type="button"
              onClick={handlePrimaryClick}
              className="mt-2 min-h-[44px] cursor-pointer rounded-lg bg-ink px-4 py-2.5 text-center text-sm font-semibold text-paper"
            >
              {primaryLabel}
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}

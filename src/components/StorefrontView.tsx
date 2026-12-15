import { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Heart,
  MessageSquare,
  Minus,
  Plus,
  Star,
} from 'lucide-react';
import type { AuthUser, PageView, Product, ProductReview } from '../types';
import { api, ApiError } from '../lib/api';
import {
  calculateOrderTotal,
  calculateReviewSummary,
  formatInr,
  formatShortDate,
  MAX_ORDER_QUANTITY,
  parseScentNotes,
} from '../utils/commerce';

const PRODUCT_PHOTO_IMG = '/assets/aistudio/1797364594975_2f13f571.png';

const STOREFRONT_FAQS = [
  {
    q: 'How does Pay on Delivery ordering work?',
    a: 'Create a customer account, confirm your bottle quantity and delivery address, and your order enters our fulfillment queue immediately. Payment is collected on delivery — no card entry is required online.',
  },
  {
    q: 'How long does BGS Chocomade Musk last on skin?',
    a: 'Crafted as a 100% alcohol-free concentrated perfume oil roll-on, BGS Chocomade Musk typically lasts 10 to 12 hours on pulse points and over 24 hours on natural fabrics without harsh evaporation.',
  },
  {
    q: 'How quickly do orders ship across India?',
    a: 'Orders placed before 2 PM IST are hand-packed and dispatched within 24 hours. Metro cities receive delivery in 2–3 business days; all other PIN codes in 3–5 business days.',
  },
  {
    q: 'What if my roll-on arrives damaged or I need gifting notes?',
    a: 'Open a support conversation from your Customer Account portal anytime. We replace transit-damaged bottles at zero cost and offer complimentary handwritten gift cards on request.',
  },
];

interface StorefrontViewProps {
  product: Product | null;
  reviews: ProductReview[];
  loading: boolean;
  user: AuthUser | null;
  token: string | null;
  selectedQuantity: number;
  onQuantityChange: (qty: number) => void;
  onOrderIntent: () => void;
  onToggleWishlist: () => void;
  onReviewCreated: (review: ProductReview) => void;
  onNotify: (message: string, isError?: boolean) => void;
  onNavigate: (view: PageView) => void;
  onOpenCustomerSupport: () => void;
}

function StarRow({ rating, size = 'sm' }: { rating: number; size?: 'sm' | 'md' }) {
  const cls = size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5';
  return (
    <span
      className="inline-flex items-center gap-0.5 text-gold"
      aria-label={`${rating} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`${cls} ${n <= Math.round(rating) ? 'fill-gold text-gold' : 'text-line'}`}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}

export function StorefrontView({
  product,
  reviews,
  loading,
  user,
  token,
  selectedQuantity,
  onQuantityChange,
  onOrderIntent,
  onToggleWishlist,
  onReviewCreated,
  onNotify,
  onNavigate,
  onOpenCustomerSupport,
}: StorefrontViewProps) {
  const [heroImgError, setHeroImgError] = useState(false);

  // Reviews filter & composer state
  const [ratingFilter, setRatingFilter] = useState<number | 'all'>('all');
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [reviewName, setReviewName] = useState(user?.name ?? '');
  const [reviewCity, setReviewCity] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewBody, setReviewBody] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // FAQ accordion state
  const [openFaqIndex, setOpenFaqIndex] = useState<number>(0);

  const notes = product ? parseScentNotes(product.scentNotes) : [];
  const maxSelectable = product
    ? Math.max(1, Math.min(MAX_ORDER_QUANTITY, product.stock || 1))
    : 1;
  const outOfStock = Boolean(product && product.stock <= 0);
  const totalInr = product ? calculateOrderTotal(product.priceInr, selectedQuantity) : 0;

  const reviewSummary = calculateReviewSummary(reviews);
  const visibleReviews =
    ratingFilter === 'all'
      ? reviews
      : reviews.filter((r) => r.rating === ratingFilter);

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingReview(true);
    try {
      const res = await api.createReview(
        {
          authorName: user?.name || reviewName,
          authorCity: reviewCity,
          rating: reviewRating,
          title: reviewTitle,
          body: reviewBody,
        },
        token,
      );
      onReviewCreated(res.review);
      setShowReviewForm(false);
      setReviewTitle('');
      setReviewBody('');
      setReviewCity('');
      setReviewRating(5);
      onNotify('Thank you — your review has been published.');
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Unable to submit review.',
        true,
      );
    } finally {
      setSubmittingReview(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1260px] px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      {/* Section 1: Luxury Split Hero (matches index.html structure) */}
      <section
        aria-label="Signature fragrance campaign"
        className="grid grid-cols-1 items-stretch overflow-hidden rounded-2xl border border-line bg-sand lg:grid-cols-12"
      >
        <div className="flex flex-col justify-center p-8 sm:p-12 lg:col-span-7 lg:p-16">
          <p className="text-xs font-semibold tracking-[0.22em] text-gold">
            A signature, bottled
          </p>
          <h1 className="mt-4 font-serif text-4xl font-semibold leading-[1.04] text-ink [text-wrap:balance] sm:text-5xl lg:text-6xl">
            Leave a lasting impression.
          </h1>
          <p className="mt-5 max-w-[46ch] text-base leading-relaxed text-muted">
            Discover <span className="font-medium text-ink">BGS Chocomade Musk</span> — our
            alcohol-free, long-lasting 6 ml perfume roll-on crafted in small batches for warm,
            enduring presence.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <a
              href="#collection"
              className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-lg bg-ink px-6 py-3 text-sm font-semibold text-paper transition-colors duration-150 hover:bg-gold"
            >
              Explore Fragrance
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
            {!user && (
              <button
                type="button"
                onClick={() => onNavigate('customer-login')}
                className="min-h-[44px] cursor-pointer whitespace-nowrap rounded-lg border border-ink/20 bg-transparent px-6 py-3 text-sm font-semibold text-ink transition-colors duration-150 hover:border-ink hover:bg-paper/60"
              >
                Customer Sign In
              </button>
            )}
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5 font-medium text-ink">
              <StarRow rating={reviewSummary.average || 5} />
              <span className="tabular-nums">
                {reviewSummary.average.toFixed(1)} ({reviewSummary.total} reviews)
              </span>
            </span>
            <span aria-hidden="true">·</span>
            <span>No Alcohol</span>
            <span aria-hidden="true">·</span>
            <span>6 ml Perfume Roll-On</span>
            <span aria-hidden="true">·</span>
            <span>Direct India fulfillment</span>
          </div>
        </div>

        <div className="relative flex min-h-[420px] items-center justify-center bg-[#1C120B] lg:col-span-5 lg:min-h-[540px]">
          {!heroImgError ? (
            <img
              src={PRODUCT_PHOTO_IMG}
              alt="BGS Chocomade Musk 6 ml alcohol-free perfume roll-on and packaging box with roasted cocoa beans and vanilla pod"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgError(true)}
              className="h-full max-h-[600px] w-full object-cover object-[50%_58%]"
            />
          ) : (
            <div className="flex h-full min-h-[360px] flex-col items-center justify-center bg-gradient-to-br from-[#342116] to-[#1A100A] p-10 text-center">
              <div className="flex h-60 w-40 flex-col items-center justify-center rounded-2xl border border-gold/40 bg-gradient-to-br from-[#8D683D] via-[#C69E67] to-[#6E4D29] shadow-xl">
                <span className="font-serif text-lg tracking-[0.2em] text-paper">BGS</span>
                <span className="mt-1 text-[10px] tracking-[0.22em] text-paper/85">
                  CHOCOMADE MUSK
                </span>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Section 2: The Collection — Contiguous Purchase Module */}
      <section
        id="collection"
        aria-labelledby="collection-heading"
        className="mt-16 scroll-mt-24 border-t border-line pt-12 sm:mt-20 sm:pt-16"
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold tracking-[0.22em] text-gold">The collection</p>
            <h2
              id="collection-heading"
              className="mt-2 font-serif text-3xl font-semibold text-ink sm:text-4xl"
            >
              One fragrance. Your signature.
            </h2>
          </div>
          <p className="text-sm text-muted">Edition 01 · Single-fragrance house</p>
        </div>

        {loading || !product ? (
          <div className="mt-8 grid grid-cols-1 gap-8 rounded-2xl border border-line bg-paper p-8 lg:grid-cols-12">
            <div className="h-72 animate-pulse rounded-xl bg-sand/70 lg:col-span-5" />
            <div className="space-y-4 lg:col-span-7">
              <div className="h-4 w-32 animate-pulse rounded bg-sand/70" />
              <div className="h-9 w-72 animate-pulse rounded bg-sand/70" />
              <div className="h-20 w-full animate-pulse rounded bg-sand/70" />
              <div className="h-12 w-48 animate-pulse rounded bg-sand/70" />
            </div>
          </div>
        ) : (
          <article className="mt-8 grid grid-cols-1 items-stretch overflow-hidden rounded-2xl border border-line bg-paper lg:grid-cols-12">
            <div className="relative flex items-center justify-center bg-[#1C120B] lg:col-span-5">
              {!heroImgError ? (
                <img
                  src={PRODUCT_PHOTO_IMG}
                  alt={`${product.name} ${product.volumeMl} ml perfume roll-on`}
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgError(true)}
                  className="aspect-[4/5] w-full object-cover object-[50%_58%] sm:aspect-[4/4] lg:aspect-auto lg:h-full"
                />
              ) : (
                <div className="flex h-full min-h-[280px] items-center justify-center bg-sand p-8">
                  <span className="font-serif text-2xl tracking-[0.2em] text-ink">
                    {product.name}
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-col justify-between p-6 sm:p-10 lg:col-span-7">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                    <span>{product.tagline}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{product.volumeMl} ml</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        outOfStock ? 'font-semibold text-crimson' : 'font-semibold text-sage'
                      }
                    >
                      {outOfStock ? 'Out of stock' : `In stock (${product.stock} available)`}
                    </span>
                  </div>

                  {user?.role === 'customer' && (
                    <button
                      type="button"
                      onClick={onToggleWishlist}
                      aria-label={user.wishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                      className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-line px-3 py-1 text-xs font-semibold text-ink transition-colors hover:bg-cream"
                    >
                      <Heart
                        className={`h-3.5 w-3.5 ${
                          user.wishlisted ? 'fill-crimson text-crimson' : 'text-muted'
                        }`}
                        aria-hidden="true"
                      />
                      {user.wishlisted ? 'Saved' : 'Wishlist'}
                    </button>
                  )}
                </div>

                <h3 className="mt-3 font-serif text-3xl font-semibold text-ink sm:text-4xl">
                  {product.name}
                </h3>

                <a
                  href="#reviews"
                  className="mt-2 inline-flex items-center gap-2 text-xs font-medium text-muted hover:text-ink"
                >
                  <StarRow rating={reviewSummary.average || 5} />
                  <span className="tabular-nums">
                    {reviewSummary.average.toFixed(1)} out of 5 · {reviewSummary.total} verified
                    reviews
                  </span>
                </a>

                <p className="mt-4 max-w-[60ch] text-sm leading-relaxed text-muted sm:text-base">
                  {product.description}
                </p>

                {notes.length > 0 && (
                  <div className="mt-6 border-t border-line pt-5">
                    <p className="text-xs font-semibold tracking-[0.16em] text-muted">
                      Key olfactory notes
                    </p>
                    <p className="mt-2 text-sm font-medium text-ink">{notes.join(' · ')}</p>
                  </div>
                )}
              </div>

              <div className="mt-8 border-t border-line pt-6">
                <div className="flex flex-wrap items-end justify-between gap-6">
                  <div>
                    <p className="text-xs text-muted">Price per bottle</p>
                    <p
                      data-testid="storefront-price"
                      className="mt-1 font-serif text-3xl font-semibold text-ink tabular-nums"
                    >
                      {formatInr(product.priceInr)}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      Pay on Delivery · Complimentary shipping across India
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <div className="flex items-center rounded-lg border border-line bg-cream">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        disabled={selectedQuantity <= 1 || outOfStock}
                        onClick={() => onQuantityChange(Math.max(1, selectedQuantity - 1))}
                        className="flex h-11 w-11 cursor-pointer items-center justify-center text-ink transition-colors hover:bg-sand disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Minus className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <span
                        data-testid="selected-quantity"
                        className="min-w-[2.5rem] text-center font-mono text-sm font-medium text-ink tabular-nums"
                      >
                        {selectedQuantity}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        disabled={selectedQuantity >= maxSelectable || outOfStock}
                        onClick={() =>
                          onQuantityChange(Math.min(maxSelectable, selectedQuantity + 1))
                        }
                        className="flex h-11 w-11 cursor-pointer items-center justify-center text-ink transition-colors hover:bg-sand disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={outOfStock}
                      onClick={onOrderIntent}
                      className="min-h-[44px] cursor-pointer whitespace-nowrap rounded-lg bg-gold px-6 py-3 text-sm font-semibold text-paper transition-colors duration-150 hover:bg-gold-hover disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {user?.role === 'customer'
                        ? `Order Now · ${formatInr(totalInr)}`
                        : `Sign In to Order · ${formatInr(totalInr)}`}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </article>
        )}
      </section>

      {/* Section 3: About BGS & Scent Architecture */}
      <section
        id="about"
        aria-labelledby="about-heading"
        className="mt-16 scroll-mt-24 border-t border-line pt-12 sm:mt-20 sm:pt-16"
      >
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <p className="text-xs font-semibold tracking-[0.22em] text-gold">About BGS Perfume</p>
            <h2
              id="about-heading"
              className="mt-2 font-serif text-3xl font-semibold text-ink sm:text-4xl"
            >
              Crafted for presence, never noise.
            </h2>
            <p className="mt-4 max-w-[56ch] text-sm leading-relaxed text-muted sm:text-base">
              Instead of releasing dozens of fleeting sprays, BGS focuses on perfecting a single
              alcohol-free oil composition. Every 6 ml frosted glass roll-on is compounded in small
              batches so its warm cocoa and musk accord blooms slowly on skin all day.
            </p>

            {/* Olfactory pyramid breakdown */}
            <dl className="mt-8 divide-y divide-line border-y border-line">
              <div className="grid grid-cols-1 gap-1 py-4 sm:grid-cols-3">
                <dt className="text-xs font-semibold tracking-[0.14em] text-gold">Top Opening</dt>
                <dd className="text-sm text-ink sm:col-span-2">
                  Roasted Cocoa Bean & warm toasted cacao nib
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-1 py-4 sm:grid-cols-3">
                <dt className="text-xs font-semibold tracking-[0.14em] text-gold">Heart Core</dt>
                <dd className="text-sm text-ink sm:col-span-2">
                  Madagascar Vanilla Pod & creamy tonka accord
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-1 py-4 sm:grid-cols-3">
                <dt className="text-xs font-semibold tracking-[0.14em] text-gold">Base Dry-Down</dt>
                <dd className="text-sm text-ink sm:col-span-2">
                  Velvety White Musk & golden resinous amber
                </dd>
              </div>
            </dl>

            <div className="mt-6 grid grid-cols-3 gap-4">
              <div>
                <p className="font-serif text-2xl font-semibold text-ink tabular-nums">0%</p>
                <p className="mt-0.5 text-xs text-muted">Alcohol-free oil formula</p>
              </div>
              <div>
                <p className="font-serif text-2xl font-semibold text-ink tabular-nums">6 ml</p>
                <p className="mt-0.5 text-xs text-muted">Frosted glass roll-on</p>
              </div>
              <div>
                <p className="font-serif text-2xl font-semibold text-ink tabular-nums">10–12 hr</p>
                <p className="mt-0.5 text-xs text-muted">Measured skin longevity</p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-paper p-7 sm:p-9 lg:col-span-6">
            <p className="text-xs font-semibold tracking-[0.2em] text-gold">
              Pure Roll-On Craft
            </p>
            <h3 className="mt-2 font-serif text-2xl font-semibold text-ink sm:text-3xl">
              Why alcohol-free oil wears better.
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Traditional alcohol sprays flash off quickly and can dry sensitive skin. Chocomade
              Musk uses a pure concentrated oil base that warms naturally with your body temperature
              for a smooth, intimate scent trail.
            </p>

            <div className="mt-7 space-y-5 border-t border-line pt-6">
              <div>
                <p className="text-xs font-semibold tracking-[0.14em] text-ink">
                  01 · Skin-friendly & No Alcohol
                </p>
                <p className="mt-1 text-sm text-muted">
                  Gentle on pulse points with zero sharp alcohol opening — ideal for daily office
                  wear, evenings, and travel.
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold tracking-[0.14em] text-ink">
                  02 · Precision 6 ml Roll-On
                </p>
                <p className="mt-1 text-sm text-muted">
                  Smooth rollerball glides cleanly over wrists, behind the ears, and collarbones
                  with zero wasted spray mist.
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold tracking-[0.14em] text-ink">
                  03 · Application Ritual
                </p>
                <p className="mt-1 text-sm text-muted">
                  Roll gently onto clean pulse points and let settle without rubbing — the cocoa and
                  vanilla heart unfolds within minutes.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Customer Reviews & Ratings */}
      <section
        id="reviews"
        aria-labelledby="reviews-heading"
        className="mt-16 scroll-mt-24 border-t border-line pt-12 sm:mt-20 sm:pt-16"
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold tracking-[0.22em] text-gold">Customer impressions</p>
            <h2
              id="reviews-heading"
              className="mt-2 font-serif text-3xl font-semibold text-ink sm:text-4xl"
            >
              Product reviews
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              if (user?.name && !reviewName) setReviewName(user.name);
              setShowReviewForm((prev) => !prev);
            }}
            className="min-h-[42px] cursor-pointer self-start whitespace-nowrap rounded-lg bg-ink px-5 py-2 text-sm font-semibold text-paper transition-colors hover:bg-gold sm:self-auto"
          >
            {showReviewForm ? 'Close Review Form' : 'Write a Review'}
          </button>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Rating distribution summary */}
          <div className="rounded-2xl border border-line bg-paper p-6 lg:col-span-4 lg:self-start">
            <p className="text-xs font-semibold text-muted">Overall rating</p>
            <div className="mt-2 flex items-baseline gap-3">
              <span
                data-testid="reviews-avg"
                className="font-serif text-5xl font-semibold text-ink tabular-nums"
              >
                {reviewSummary.average.toFixed(1)}
              </span>
              <div>
                <StarRow rating={reviewSummary.average} size="md" />
                <p
                  data-testid="reviews-count"
                  className="mt-1 text-xs text-muted tabular-nums"
                >
                  Based on {reviewSummary.total}{' '}
                  {reviewSummary.total === 1 ? 'review' : 'reviews'}
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-2.5">
              {reviewSummary.distribution.map((row) => (
                <button
                  key={row.stars}
                  type="button"
                  onClick={() =>
                    setRatingFilter((prev) => (prev === row.stars ? 'all' : row.stars))
                  }
                  className={`flex w-full cursor-pointer items-center gap-3 rounded-md px-1.5 py-1 text-left text-xs transition-colors ${
                    ratingFilter === row.stars ? 'bg-cream font-semibold text-ink' : 'text-muted hover:text-ink'
                  }`}
                >
                  <span className="w-12 shrink-0 tabular-nums">{row.stars} stars</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-cream">
                    <div
                      style={{ width: `${row.percentage}%` }}
                      className="h-full rounded-full bg-gold"
                    />
                  </div>
                  <span className="w-8 shrink-0 text-right font-mono tabular-nums">
                    {row.count}
                  </span>
                </button>
              ))}
            </div>

            {ratingFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setRatingFilter('all')}
                className="mt-4 cursor-pointer text-xs font-semibold text-gold hover:underline"
              >
                Show all ratings
              </button>
            )}
          </div>

          {/* Review composer + review list */}
          <div className="lg:col-span-8">
            {showReviewForm && (
              <form
                onSubmit={handleSubmitReview}
                className="mb-8 rounded-2xl border border-line bg-paper p-6 sm:p-8"
              >
                <h3 className="font-serif text-2xl font-semibold text-ink">
                  Share your experience
                </h3>
                <p className="mt-1 text-xs text-muted">
                  Tell fellow fragrance lovers how {product?.name || 'BGS Chocomade Musk'} wears on
                  you.
                </p>

                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="rev-name" className="block text-xs font-semibold text-ink">
                      Your name
                    </label>
                    <input
                      id="rev-name"
                      type="text"
                      required
                      minLength={2}
                      value={user?.name || reviewName}
                      disabled={Boolean(user)}
                      onChange={(e) => setReviewName(e.target.value)}
                      placeholder="e.g. Priya Kapoor"
                      className="mt-1.5 min-h-[44px] w-full rounded-lg border border-line bg-white px-3.5 py-2 text-sm text-ink disabled:bg-cream"
                    />
                  </div>
                  <div>
                    <label htmlFor="rev-city" className="block text-xs font-semibold text-ink">
                      City (optional)
                    </label>
                    <input
                      id="rev-city"
                      type="text"
                      value={reviewCity}
                      onChange={(e) => setReviewCity(e.target.value)}
                      placeholder="e.g. Mumbai"
                      className="mt-1.5 min-h-[44px] w-full rounded-lg border border-line bg-white px-3.5 py-2 text-sm text-ink"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <span className="block text-xs font-semibold text-ink">Your rating</span>
                    <div className="mt-2 flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          aria-label={`Rate ${star} stars`}
                          onClick={() => setReviewRating(star)}
                          className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-line bg-cream hover:bg-sand"
                        >
                          <Star
                            className={`h-5 w-5 ${
                              star <= reviewRating ? 'fill-gold text-gold' : 'text-muted/40'
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                      ))}
                      <span className="ml-2 text-xs font-medium text-muted tabular-nums">
                        {reviewRating} / 5
                      </span>
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="rev-title" className="block text-xs font-semibold text-ink">
                      Review headline
                    </label>
                    <input
                      id="rev-title"
                      type="text"
                      required
                      minLength={3}
                      value={reviewTitle}
                      onChange={(e) => setReviewTitle(e.target.value)}
                      placeholder="e.g. Balanced sandalwood that lasts all evening"
                      className="mt-1.5 min-h-[44px] w-full rounded-lg border border-line bg-white px-3.5 py-2 text-sm text-ink"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="rev-body" className="block text-xs font-semibold text-ink">
                      Your review
                    </label>
                    <textarea
                      id="rev-body"
                      required
                      minLength={10}
                      rows={3}
                      value={reviewBody}
                      onChange={(e) => setReviewBody(e.target.value)}
                      placeholder="Describe longevity, projection, and your overall impression..."
                      className="mt-1.5 w-full rounded-lg border border-line bg-white px-3.5 py-2.5 text-sm text-ink"
                    />
                  </div>
                </div>

                <div className="mt-5 flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="min-h-[42px] cursor-pointer rounded-lg bg-gold px-5 py-2 text-sm font-semibold text-paper hover:bg-gold-hover disabled:opacity-60"
                  >
                    {submittingReview ? 'Publishing...' : 'Publish Review'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowReviewForm(false)}
                    className="min-h-[42px] cursor-pointer rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-cream"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div className="rounded-2xl border border-line bg-paper px-6 sm:px-8">
              {visibleReviews.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted">
                  No reviews match that star rating yet.
                </p>
              ) : (
                <div className="divide-y divide-line">
                  {visibleReviews.map((review) => (
                    <article key={review.id} className="py-6">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <StarRow rating={review.rating} />
                          <h3 className="text-base font-semibold text-ink">{review.title}</h3>
                        </div>
                        <span className="text-xs text-muted tabular-nums">
                          {formatShortDate(review.createdAt)}
                        </span>
                      </div>
                      <p className="mt-2.5 text-sm leading-relaxed text-muted">{review.body}</p>
                      <p className="mt-3 text-xs text-muted">
                        <span className="font-semibold text-ink">{review.authorName}</span>
                        {review.authorCity ? ` · ${review.authorCity}` : ''}
                        {review.verifiedPurchase ? (
                          <>
                            {' · '}
                            <span className="font-semibold text-sage">Verified Buyer</span>
                          </>
                        ) : null}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Section 5: Customer Support & Concierge FAQ */}
      <section
        id="support"
        aria-labelledby="support-heading"
        className="mt-16 scroll-mt-24 border-t border-line pt-12 sm:mt-20 sm:pt-16"
      >
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold tracking-[0.22em] text-gold">Customer support</p>
            <h2
              id="support-heading"
              className="mt-2 font-serif text-3xl font-semibold text-ink sm:text-4xl"
            >
              Direct house concierge.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-muted sm:text-base">
              Need help tracking a shipment, requesting gift wrapping, or asking about scent
              notes? Open a direct conversation with our support team from your account portal.
            </p>

            <div className="mt-6 space-y-3 border-y border-line py-5 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted">Concierge Desk</span>
                <span className="font-medium text-ink">Mon – Sat, 10 AM – 7 PM IST</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Average Reply Time</span>
                <span className="font-medium text-sage">Under 4 hours</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Order & Gifting Care</span>
                <span className="font-mono text-xs text-ink">concierge@bgsperfume.local</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenCustomerSupport}
              className="mt-6 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg bg-gold px-6 py-3 text-sm font-semibold text-paper transition-colors hover:bg-gold-hover"
            >
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              {user?.role === 'customer'
                ? 'Open My Support Tickets'
                : 'Sign In to Contact Support'}
            </button>
          </div>

          <div className="rounded-2xl border border-line bg-paper px-6 sm:px-8 lg:col-span-7">
            <div className="divide-y divide-line">
              {STOREFRONT_FAQS.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div key={item.q} className="py-5">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                      className="flex w-full cursor-pointer items-center justify-between gap-4 text-left"
                    >
                      <span className="text-sm font-semibold text-ink sm:text-base">{item.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-muted transition-transform duration-150 ${
                          isOpen ? 'rotate-180 text-gold' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {isOpen && (
                      <p className="mt-3 pr-6 text-sm leading-relaxed text-muted">{item.a}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

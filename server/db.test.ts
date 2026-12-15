import test from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase, DomainError } from './db.ts';

test('customer auth, orders, addresses, wishlist, reviews, and multi-turn support threads', () => {
  const store = createDatabase(':memory:');
  try {
    const initialProduct = store.getProduct();
    assert.equal(initialProduct.name, 'BGS Chocomade Musk');
    const initialStock = initialProduct.stock;

    // Seeded reviews exist
    assert.ok(store.listReviews().length >= 4);

    // Register customer
    const reg = store.registerCustomer({
      name: 'Kabir Sharma',
      email: 'kabir@example.com',
      password: 'Password123!',
    });
    assert.equal(reg.user.role, 'customer');

    // Toggle wishlist
    const wishUser = store.toggleWishlist(reg.user.id);
    assert.equal(wishUser.wishlisted, true);

    // Save address
    const addr = store.createCustomerAddress(reg.user.id, {
      label: 'Office',
      recipientName: 'Kabir Sharma',
      phone: '+91 99887 76655',
      addressLine: '12 Linking Road, Bandra West, Mumbai 400050',
      isDefault: true,
    });
    assert.equal(addr.isDefault, true);
    assert.equal(store.listCustomerAddresses(reg.user.id).length, 1);

    // Place order & verify stock decrement
    const order = store.placeOrder(reg.user.id, {
      quantity: 2,
      shippingName: 'Kabir Sharma',
      shippingPhone: '+91 99887 76655',
      shippingAddress: addr.addressLine,
      notes: 'Ring bell twice',
    });
    assert.equal(order.totalInr, initialProduct.priceInr * 2);
    assert.equal(store.getProduct().stock, initialStock - 2);

    // Customer submits verified purchase review
    const review = store.createReview(reg.user, {
      authorName: reg.user.name,
      authorCity: 'Mumbai',
      rating: 5,
      title: 'Outstanding projection and warmth',
      body: 'Really impressed by the Mysore sandalwood dry-down and elegant packaging.',
    });
    assert.equal(review.verifiedPurchase, true);

    // Customer opens a support ticket & sends follow-up message
    const ticket = store.createTicket(reg.user.id, {
      subject: 'Gift packaging request',
      category: 'Gifting',
      priority: 'High',
      message: 'Can you include a handwritten card with my order?',
    });
    assert.equal(ticket.messages.length, 1);
    assert.equal(ticket.priority, 'High');

    // First-run admin claim locks itself after one claim
    assert.equal(store.getAdminAuthStatus({}).hasAdmin, false);
    const admin = store.claimFirstRunAdmin(
      {
        name: 'BGS Owner',
        email: 'admin@bgsperfume.local',
        password: 'AdminPassword123!',
      },
      {},
    );
    assert.equal(admin.user.role, 'admin');
    assert.throws(
      () =>
        store.claimFirstRunAdmin(
          {
            name: 'Second Admin',
            email: 'second@bgsperfume.local',
            password: 'AnotherPassword123!',
          },
          {},
        ),
      DomainError,
    );

    // Admin replies to ticket and updates metadata
    const replied = store.replyToTicket(ticket.id, admin.user.name, {
      reply: 'Yes Kabir, we have included a complimentary ivory note card.',
      status: 'In Progress',
      internalNote: 'Confirmed with packing team',
    });
    assert.equal(replied?.messages.length, 2);
    assert.equal(replied?.status, 'In Progress');

    // Customer submits a return request for their order; duplicate return blocked
    const ret = store.createReturnRequest(reg.user.id, {
      orderId: order.id,
      reason: 'Packaging damaged in transit',
      details: 'Outer carton corner crushed on delivery.',
    });
    assert.equal(ret.orderId, order.id);
    assert.equal(ret.status, 'Requested');
    assert.equal(ret.refundAmountInr, order.totalInr);
    assert.throws(
      () =>
        store.createReturnRequest(reg.user.id, {
          orderId: order.id,
          reason: 'Damaged or leaked bottle',
        }),
      DomainError,
    );

    // Admin approves & refunds the return
    const refunded = store.updateReturnStatus(ret.id, {
      status: 'Refunded',
      adminNote: 'Pickup verified and refund processed.',
    });
    assert.equal(refunded?.status, 'Refunded');
    assert.equal(store.getAdminOverview().refundedAmountInr, order.totalInr);
    assert.equal(replied?.internalNote, 'Confirmed with packing team');

    // Customer adds follow-up message on thread
    const followUp = store.addCustomerTicketMessage(
      reg.user.id,
      ticket.id,
      'Thank you so much!',
    );
    assert.equal(followUp?.messages.length, 3);

    // Admin overview includes status breakdown and review stats
    const overview = store.getAdminOverview();
    assert.ok(overview.totalSalesInr > 0);
    assert.ok(overview.avgRating >= 4);
    assert.equal(overview.statusBreakdown.length, 4);

    // Revoke session
    store.revokeSession(reg.token);
    assert.equal(store.getUserByToken(reg.token), null);
  } finally {
    store.close();
  }
});

test('claimed admin account authenticates with salted scrypt hash and rejects wrong passwords', () => {
  const store = createDatabase(':memory:');
  try {
    assert.equal(store.getAdminAuthStatus().hasAdmin, false);
    store.claimFirstRunAdmin({
      name: 'BGS Owner',
      email: 'owner@bgsperfume.in',
      password: 'OwnerPassword99!',
    });
    assert.equal(store.getAdminAuthStatus().hasAdmin, true);
    assert.equal(store.getAdminAuthStatus().defaultAdminEmail, 'owner@bgsperfume.in');
    assert.equal(store.loginAdmin({ email: 'owner@bgsperfume.in', password: 'wrong' }), null);
    const ok = store.loginAdmin({
      email: 'owner@bgsperfume.in',
      password: 'OwnerPassword99!',
    });
    assert.equal(ok?.user.role, 'admin');
  } finally {
    store.close();
  }
});

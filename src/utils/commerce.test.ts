import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailyRevenueSeries,
  buildStatusBreakdown,
  calculateOrderTotal,
  calculateReviewSummary,
  formatInr,
  isValidEmail,
  isValidOrderStatus,
  isValidTicketPriority,
  isValidTicketStatus,
  parseScentNotes,
  serializeOrdersCsv,
  validateOrderQuantity,
  validatePasswordStrength,
} from './commerce.ts';

test('formatInr formats Indian rupee amounts cleanly', () => {
  assert.equal(formatInr(2450), '₹2,450');
  assert.equal(formatInr(124500), '₹1,24,500');
  assert.equal(formatInr(0), '₹0');
  assert.equal(formatInr(-50), '₹0');
});

test('calculateOrderTotal computes exact subtotal and guards invalid inputs', () => {
  assert.equal(calculateOrderTotal(2450, 3), 7350);
  assert.equal(calculateOrderTotal(2450, 0), 0);
  assert.equal(calculateOrderTotal(-100, 2), 0);
  assert.equal(calculateOrderTotal(2450, 1.5), 0);
});

test('validateOrderQuantity enforces min, max, and stock limits', () => {
  assert.deepEqual(validateOrderQuantity(2, 10), { ok: true });
  assert.equal(validateOrderQuantity(0, 10).ok, false);
  assert.equal(validateOrderQuantity(11, 20).ok, false);
  assert.equal(validateOrderQuantity(1, 0).ok, false);
  assert.equal(validateOrderQuantity(5, 3).ok, false);
});

test('validators verify emails, passwords, order statuses, and ticket fields', () => {
  assert.equal(isValidEmail('priya@bgsperfume.in'), true);
  assert.equal(isValidEmail('invalid-email'), false);
  assert.equal(validatePasswordStrength('Secret123!').ok, true);
  assert.equal(validatePasswordStrength('short').ok, false);
  assert.equal(isValidOrderStatus('Processing'), true);
  assert.equal(isValidOrderStatus('Refunded'), false);
  assert.equal(isValidTicketStatus('In Progress'), true);
  assert.equal(isValidTicketPriority('High'), true);
});

test('calculateReviewSummary computes average and distribution accurately', () => {
  const summary = calculateReviewSummary([
    { rating: 5 },
    { rating: 5 },
    { rating: 4 },
    { rating: 5 },
  ]);
  assert.equal(summary.total, 4);
  assert.equal(summary.average, 4.8);
  assert.equal(summary.distribution[0].stars, 5);
  assert.equal(summary.distribution[0].count, 3);
  assert.equal(summary.distribution[0].percentage, 75);
});

test('buildStatusBreakdown calculates order status shares', () => {
  const breakdown = buildStatusBreakdown([
    { status: 'Delivered' },
    { status: 'Delivered' },
    { status: 'Shipped' },
    { status: 'Processing' },
  ]);
  assert.equal(breakdown.find((b) => b.status === 'Delivered')?.percentage, 50);
  assert.equal(breakdown.find((b) => b.status === 'Shipped')?.count, 1);
});

test('serializeOrdersCsv escapes commas and neutralizes formula cells', () => {
  const csv = serializeOrdersCsv([
    {
      id: 1,
      orderCode: 'BGS-1001',
      userId: 1,
      customerName: '=CMD()',
      customerEmail: 'test@example.com',
      productId: 1,
      productName: 'BGS Eau de Parfum',
      quantity: 2,
      unitPriceInr: 2450,
      totalInr: 4900,
      status: 'Delivered',
      paymentStatus: 'Unpaid',
      shippingName: 'Test',
      shippingPhone: '+91 9999999999',
      shippingAddress: 'Flat 4, Bandra West, Mumbai',
      notes: '',
      createdAt: '2026-12-15T10:00:00.000Z',
      updatedAt: '2026-12-15T10:00:00.000Z',
    },
  ]);
  assert.ok(csv.includes("'=CMD()"));
  assert.ok(csv.includes('"Flat 4, Bandra West, Mumbai"'));
});

test('parseScentNotes and buildDailyRevenueSeries work properly', () => {
  assert.deepEqual(
    parseScentNotes('Calabrian Bergamot · Mysore Sandalwood · Warm Amber'),
    ['Calabrian Bergamot', 'Mysore Sandalwood', 'Warm Amber'],
  );
  const fixedNow = new Date('2026-12-15T12:00:00.000Z');
  const series = buildDailyRevenueSeries(
    [
      { createdAt: '2026-12-15T08:00:00.000Z', totalInr: 4900, status: 'Processing' },
      { createdAt: '2026-12-15T09:00:00.000Z', totalInr: 2450, status: 'Cancelled' },
    ],
    fixedNow,
    7,
  );
  assert.equal(series.length, 7);
  assert.equal(series[6].revenueInr, 4900);
});

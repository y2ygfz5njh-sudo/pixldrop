// Transaction accounting. Integer cents only; every number shown to users comes from here.
// Mirrors purchase_artwork_mock / refund_order_mock / my_earnings in supabase/migrations/0001_init.sql.

export const FIRST_SALE_FEE_BP = { free: 1000, plus: 700, pro: 500, guild: 500 };
export const RESALE_FEE_BP = 500;
export const ROYALTY_BP = 500;
export const CHECKOUT_FEE = 49;
export const PENDING_MS = 3 * 86400000;
export const RESALE_HOLD_MS = 7 * 86400000;
export const MIN_PRICE = 100;

const pct = (cents, bp) => Math.round((cents * bp) / 10000);

/** Who gets what from one sale. */
export function splitSale({ price, sellerPlan, resale }) {
  if (!Number.isInteger(price) || price < MIN_PRICE) throw new Error('price_too_low');
  const feeBp = resale ? RESALE_FEE_BP : (FIRST_SALE_FEE_BP[sellerPlan] ?? 1000);
  const royaltyBp = resale ? ROYALTY_BP : 0;
  const platformFee = pct(price, feeBp);
  const royalty = pct(price, royaltyBp);
  return {
    price, checkoutFee: CHECKOUT_FEE, feeBp, royaltyBp, platformFee, royalty,
    buyerPays: price + CHECKOUT_FEE,
    sellerGets: price - platformFee - royalty,
    platformGets: platformFee + CHECKOUT_FEE
  };
}

/** Ledger rows for one paid order. accountId null = the platform. */
export function saleEntries(order, now) {
  const s = splitSale({ price: order.price, sellerPlan: order.sellerPlan, resale: order.kind === 'resale' });
  const later = now + PENDING_MS;
  const e = [
    { orderId: order.id, accountId: order.buyerId, type: 'purchase', amount: -s.buyerPays, availableAt: now },
    { orderId: order.id, accountId: order.sellerId, type: 'sale_proceeds', amount: s.price, availableAt: later },
    { orderId: order.id, accountId: order.sellerId, type: 'platform_fee', amount: -s.platformFee, availableAt: later },
    { orderId: order.id, accountId: null, type: 'platform_fee', amount: s.platformFee, availableAt: now },
    { orderId: order.id, accountId: null, type: 'checkout_fee', amount: s.checkoutFee, availableAt: now }
  ];
  if (s.royalty > 0) {
    e.push({ orderId: order.id, accountId: order.sellerId, type: 'royalty_paid', amount: -s.royalty, availableAt: later });
    e.push({ orderId: order.id, accountId: order.creatorId, type: 'royalty_received', amount: s.royalty, availableAt: later });
  }
  return e.map((x) => ({ ...x, createdAt: now }));
}

/** A refund reverses every earlier row of the order. */
export function refundEntries(orderId, entries, now) {
  return entries.filter((x) => x.orderId === orderId && x.type !== 'refund' && x.type !== 'purchase_refund')
    .map((x) => ({ orderId, accountId: x.accountId, type: x.type === 'purchase' ? 'purchase_refund' : 'refund', amount: -x.amount, availableAt: now, createdAt: now }));
}

/** The private earnings dashboard for one account. */
export function summarize(entries, accountId, now) {
  const mine = entries.filter((x) => x.accountId === accountId);
  const sum = (f) => mine.filter(f).reduce((a, x) => a + x.amount, 0);
  // Buyer-side rows (purchases and their refunds) live on the buyer's card, never in their balance.
  const buyerSide = (x) => x.type === 'purchase' || x.type === 'purchase_refund';
  return {
    purchases: -sum((x) => x.type === 'purchase'),
    grossProceeds: sum((x) => x.type === 'sale_proceeds'),
    fees: -sum((x) => x.type === 'platform_fee' || x.type === 'royalty_paid'),
    royalties: sum((x) => x.type === 'royalty_received'),
    refunds: sum((x) => x.type === 'refund' || x.type === 'purchase_refund'),
    payouts: -sum((x) => x.type === 'payout'),
    realizedNet: sum((x) => x.type !== 'payout'),
    pending: sum((x) => !buyerSide(x) && x.type !== 'payout' && x.availableAt > now),
    available: sum((x) => !buyerSide(x) && x.availableAt <= now)
  };
}

/** Public number: gross value of pieces this person sold (refunded orders excluded). Not earnings. */
export function totalSales(orders, userId) {
  return orders.filter((o) => o.sellerId === userId && o.status === 'paid').reduce((a, o) => a + o.price, 0);
}

export function money(cents) {
  const sign = cents < 0 ? '−' : '';
  return sign + '$' + (Math.abs(cents) / 100).toFixed(2);
}

export function parsePrice(text) {
  const t = String(text).trim().replace(/^\$/, '');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(parseFloat(t) * 100);
}

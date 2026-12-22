/**
 * Payments.
 *
 * Two providers behind one interface:
 *
 *   stripe — real Stripe Checkout in test mode. Needs STRIPE_SECRET_KEY
 *            (sk_test_...). The browser is sent to Stripe's hosted page with a
 *            Checkout Session created here; the card number never touches this
 *            app. A booking is confirmed either by the webhook or, when the
 *            customer returns, by retrieving the Checkout Session and checking
 *            `payment_status`.
 *
 *   demo   — the default while the project is in development. No money moves:
 *            the customer sees a clearly-labelled sandbox payment page inside
 *            the app and can approve or decline a simulated charge. Useful for
 *            testing the whole flow before Stripe keys exist.
 *
 * Money is stored in whole soʻm everywhere in this app (and the database), but
 * Stripe counts UZS in tiyin — 1/100 of a soʻm, even though tiyin coins are not
 * in circulation. `unit_amount` therefore carries the price × 100:
 * 40 000 soʻm → 4 000 000. Sending 40000 would silently charge 400 soʻm.
 */
import Stripe from 'stripe'

/** Multiplier from whole soʻm to Stripe's minor unit. UZS is two-decimal. */
export const UZS_MINOR_UNITS = 100

/** 40 000 soʻm → 4 000 000 tiyin, the integer Stripe expects for 'uzs'. */
export function toStripeAmount(uzs) {
  return Math.round(uzs * UZS_MINOR_UNITS)
}

export const AGE_LABELS = { under3: '3 yoshgacha', child: '3–7 yosh', adult: '8 yoshdan katta' }

export function paymentConfig(env = process.env) {
  const stripeKey = env.STRIPE_SECRET_KEY || ''
  const requested = (env.PAYMENT_PROVIDER || '').toLowerCase()
  const stripeReady = stripeKey.startsWith('sk_')
  const provider = requested === 'stripe' && stripeReady ? 'stripe' : 'demo'
  return {
    provider,
    demo: provider === 'demo',
    stripeReady,
    webhookSecret: env.STRIPE_WEBHOOK_SECRET || '',
    appUrl: (env.APP_URL || `http://localhost:${env.PORT || 8787}`).replace(/\/$/, ''),
    stripeKey,
  }
}

export function publicPaymentInfo(config) {
  return { provider: config.provider, demo: config.demo, stripeConfigured: config.stripeReady }
}

function stripes(config) {
  return new Stripe(config.stripeKey)
}

/** Creates a Stripe Checkout Session for a pending booking. Returns the session. */
export async function createStripeCheckout({ config, booking, lines, film, session }) {
  const stripe = stripes(config)
  const lineItems = lines.map((line) => ({
    quantity: 1,
    price_data: {
      currency: 'uzs',
      unit_amount: toStripeAmount(line.unitPriceUzs),
      product_data: {
        name: `${line.seatId} oʻrin — ${AGE_LABELS[line.category] ?? line.category}`,
        description: `${film.title} · ${session.date} ${session.time}`,
      },
    },
  }))

  return stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: lineItems,
    client_reference_id: booking.reference,
    metadata: { reference: booking.reference },
    payment_intent_data: { metadata: { reference: booking.reference } },
    success_url: `${config.appUrl}/?paid=${booking.reference}`,
    cancel_url: `${config.appUrl}/?cancelled=${booking.reference}`,
    locale: 'auto',
  })
}

/** Retrieves a Checkout Session and reports whether it is paid. */
export async function retrieveStripeCheckout(config, checkoutSessionId) {
  const stripe = stripes(config)
  const checkout = await stripe.checkout.sessions.retrieve(checkoutSessionId)
  return {
    paid: checkout.payment_status === 'paid',
    expired: checkout.status === 'expired',
    reference: checkout.metadata?.reference ?? checkout.client_reference_id ?? undefined,
    checkoutSessionId: checkout.id,
  }
}

export function constructStripeEvent(config, rawBody, signature) {
  if (!config.webhookSecret) throw new Error('STRIPE_WEBHOOK_SECRET is not set')
  const stripe = stripes(config)
  return stripe.webhooks.constructEvent(rawBody, signature, config.webhookSecret)
}

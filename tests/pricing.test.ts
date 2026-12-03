// Tests du calcul d'argent (codes promo + totaux commande) — node --test
import test from "node:test"
import assert from "node:assert/strict"
import { computeCouponDiscount, computeOrderTotals } from "../src/lib/kinshop.ts"

test("remise en pourcentage", () => {
  assert.equal(computeCouponDiscount({ type: "percent", value: 10, minTotalUSD: 0 }, 100), 10)
  assert.equal(computeCouponDiscount({ type: "percent", value: 33, minTotalUSD: 0 }, 10), 3.3)
})

test("remise fixe plafonnée au sous-total", () => {
  assert.equal(computeCouponDiscount({ type: "fixed", value: 5, minTotalUSD: 0 }, 20), 5)
  assert.equal(computeCouponDiscount({ type: "fixed", value: 50, minTotalUSD: 0 }, 20), 20)
})

test("panier minimum non atteint ⇒ aucune remise", () => {
  assert.equal(computeCouponDiscount({ type: "percent", value: 20, minTotalUSD: 30 }, 29.99), 0)
  assert.equal(computeCouponDiscount({ type: "fixed", value: 5, minTotalUSD: 30 }, 30), 5)
})

test("mauvais usage (valeurs négatives) ⇒ jamais de remise négative", () => {
  assert.equal(computeCouponDiscount({ type: "fixed", value: -5, minTotalUSD: 0 }, 20), 0)
})

test("totaux commande centrés FC : cohérence FC ⇄ USD", () => {
  const { totalFC, totalUSD } = computeOrderTotals({
    subtotalUSD: 10,
    discountUSD: 1,
    deliveryFeeFC: 5000,
    rate: 2400,
  })
  assert.equal(totalFC, 24000 - 2400 + 5000)
  assert.equal(totalUSD, Math.round((26600 / 2400) * 100) / 100)
})

test("totaux commande : jamais négatifs même avec remise excessive", () => {
  const { totalFC, totalUSD } = computeOrderTotals({
    subtotalUSD: 5,
    discountUSD: 999,
    deliveryFeeFC: 0,
    rate: 2400,
  })
  assert.equal(totalFC, 0)
  assert.equal(totalUSD, 0)
})

test("l'USD dérivé reconverti ne s'écarte pas du FC facturé", () => {
  const totals = computeOrderTotals({ subtotalUSD: 12.5, discountUSD: 2.5, deliveryFeeFC: 3000, rate: 2750 })
  const backToFC = Math.round(totals.totalUSD * 2750)
  // L'arrondi au centime USD vaut au plus 1/200 $ en FC.
  const tolerance = Math.ceil(2750 / 200)
  assert.ok(Math.abs(backToFC - totals.totalFC) <= tolerance, `${backToFC} vs ${totals.totalFC}`)
})

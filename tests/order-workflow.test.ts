// Tests des graphes de workflow (autorité serveur) — node --test
import test from "node:test"
import assert from "node:assert/strict"
import {
  ORDER_TRANSITIONS,
  ORDER_STATUSES,
  canTransitionOrder,
  DELIVERY_TRANSITIONS,
  canTransitionDelivery,
  PICKUP_KINDS,
  REFUND_STATUSES,
} from "../src/lib/order-workflow.ts"

test("aucune transition ne mène directement à refunded (fait d'argent réservé au module remboursement)", () => {
  for (const [from, tos] of Object.entries(ORDER_TRANSITIONS)) {
    assert.equal(
      (tos as string[]).includes("refunded"),
      false,
      `${from} ne doit pas permettre d'atteindre refunded par simple changement de statut`,
    )
  }
})

test("les statuts terminaux n'ont aucune sortie", () => {
  for (const terminal of ["cancelled", "returned", "refunded", "disputed"]) {
    assert.deepEqual(
      ORDER_TRANSITIONS[terminal as keyof typeof ORDER_TRANSITIONS],
      [],
      `${terminal} doit être terminal`,
    )
  }
})

test("parcours nominal livraison", () => {
  const path = ["new", "confirmed", "processing", "ready", "out_for_delivery", "delivered"]
  for (let i = 0; i < path.length - 1; i++) {
    assert.equal(canTransitionOrder(path[i], path[i + 1]), true, `${path[i]} → ${path[i + 1]}`)
  }
})

test("retrait en boutique : jamais de mise en livraison", () => {
  assert.equal(canTransitionOrder("ready", "ready_for_pickup"), true)
  assert.equal(canTransitionOrder("ready_for_pickup", "delivered"), true)
  assert.equal(canTransitionOrder("ready_for_pickup", "out_for_delivery"), false)
})

test("transitions interdites", () => {
  assert.equal(canTransitionOrder("delivered", "refunded"), false)
  assert.equal(canTransitionOrder("delivered", "cancelled"), false)
  assert.equal(canTransitionOrder("disputed", "cancelled"), false)
  assert.equal(canTransitionOrder("new", "delivered"), false)
  assert.equal(canTransitionOrder("cancelled", "confirmed"), false)
})

test("livraison : graphe monotone et terminal", () => {
  assert.equal(canTransitionDelivery("not_assigned", "assigned"), true)
  assert.equal(canTransitionDelivery("assigned", "picked_up"), true)
  assert.equal(canTransitionDelivery("in_transit", "delivered"), true)
  assert.equal(canTransitionDelivery("delivered", "failed"), false)
  assert.deepEqual(DELIVERY_TRANSITIONS.delivered, [])
  assert.deepEqual(DELIVERY_TRANSITIONS.returned, [])
})

test("le retrait est un mode de fulfillment dédié", () => {
  assert.deepEqual(PICKUP_KINDS, ["pickup"])
})

test("catalogue des statuts et remboursements stable", () => {
  assert.equal(new Set(ORDER_STATUSES).size, ORDER_STATUSES.length)
  assert.deepEqual([...REFUND_STATUSES], ["requested", "approved", "rejected", "executed"])
})

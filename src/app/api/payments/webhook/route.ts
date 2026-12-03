import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { isWebhookAuthorized } from "@/lib/mobile-money"
import { notifyOrderEvent } from "@/lib/notifier"

// POST /api/payments/webhook — Callback de l'agrégateur mobile money (pattern FlexPay)
// Payload type : { code: "0", reference: "KIN-XXXX", transactionRef: "...", ... }
// code === "0" → paiement réussi (le client a validé le push USSD avec son PIN).
export async function POST(req: NextRequest) {
  try {
    const raw = await req.text()
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      return NextResponse.json({ error: "JSON invalide." }, { status: 400 })
    }
    const body = (parsed && typeof parsed === "object" ? parsed : {}) as Record<string, unknown>

    // Authentification du callback (secret MOMO_CALLBACK_TOKEN OBLIGATOIRE :
    // fail-closed — sans secret, aucun callback n'est accepté).
    const tokenInBody = typeof body.callbackToken === "string" ? body.callbackToken : null
    const tokenInQuery = req.nextUrl.searchParams.get("token")
    const tokenInHeader = req.headers.get("x-kinshop-callback-token")
    if (!isWebhookAuthorized(tokenInBody, tokenInQuery, tokenInHeader)) {
      return NextResponse.json({ error: "Non autorisé." }, { status: 401 })
    }

    const code = String(body.code ?? "")
    const reference = String(body.reference ?? "").trim()
    const transactionRef = String(body.transactionRef ?? "").trim()
    if (!reference) return NextResponse.json({ error: "Référence manquante." }, { status: 400 })

    const order = await db.order.findUnique({
      where: { ref: reference },
      include: { store: { select: { name: true, whatsapp: true } } },
    })
    if (!order) return NextResponse.json({ error: "Commande introuvable." }, { status: 404 })

    // Idempotence : déjà traitée
    if (order.paymentStatus === "paid") {
      return NextResponse.json({ ok: true, duplicate: true })
    }
    // Une commande remboursée ne peut jamais redevenir « payée » via un rejeu.
    if (order.paymentStatus === "refunded" || order.status === "refunded") {
      return NextResponse.json({ error: "Commande déjà remboursée." }, { status: 409 })
    }

    if (code === "0") {
      // P0 — contrôle du montant : si l'agrégateur fournit un montant, il doit
      // correspondre au total FC recalculé serveur à la création. Un paiement
      // partiel ou d'un montant incohérent ne solde jamais la commande.
      const rawAmount = body.amount
      if (rawAmount !== undefined && rawAmount !== null && String(rawAmount).trim() !== "") {
        const amountFC = Number(rawAmount)
        if (!Number.isFinite(amountFC)) {
          return NextResponse.json({ error: "Montant invalide." }, { status: 400 })
        }
        if (Math.round(amountFC) !== Math.round(order.totalFC)) {
          console.error(
            `[webhook] montant incohérent ${order.ref}: reçu ${amountFC} FC, attendu ${order.totalFC} FC`,
          )
          return NextResponse.json({ error: "Montant reçu incohérent avec la commande." }, { status: 409 })
        }
      }

      // Paiement + trace historique dans la MÊME transaction : un encaissement
      // n'est jamais enregistré sans sa trace (et inversement).
      const updated = await db.$transaction(async (tx) => {
        const upd = await tx.order.update({
          where: { id: order.id },
          data: {
            paymentStatus: "paid",
            paidAt: new Date(),
            paymentRef: transactionRef || order.paymentRef,
            // Une commande payée en ligne est automatiquement marquée "paid" côté vendeur
            status: order.status === "new" ? "paid" : order.status,
          },
        })
        await tx.orderEvent.create({
          data: {
            orderId: order.id,
            type: "payment_confirmed",
            actorType: "system",
            actorLabel: "Agrégateur (webhook)",
            newValue: "paid",
            reason: transactionRef
              ? `Paiement mobile money confirmé — réf opérateur ${transactionRef}`
              : "Paiement mobile money confirmé (callback agrégateur)",
          },
        })
        return upd
      })
      // LOT 3 — §20 PAYMENT_CONFIRMED : l'acheteur apprend que son paiement est
      // accepté et le vendeur peut préparer la commande. L'idempotence du
      // webhook (paiement déjà payé ⇒ sortie anticipée) garantit l'unicité de
      // la notification. Jamais bloquant.
      await notifyOrderEvent("payment_confirmed", {
        storeId: order.storeId,
        storeName: order.store.name,
        storeWhatsapp: order.store.whatsapp,
        orderId: order.id,
        ref: order.ref,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        totalFC: order.totalFC,
        actorType: "system",
        reason: transactionRef || "",
      })
      return NextResponse.json({ ok: true, ref: updated.ref, paymentStatus: updated.paymentStatus })
    }

    // Tout autre code = échec du paiement
    await db.order.update({
      where: { id: order.id },
      data: { paymentStatus: "failed" },
    })
    // P3 — traçabilité : l'échec annoncé par l'agrégateur est historisé aussi.
    await db.orderEvent
      .create({
        data: {
          orderId: order.id,
          type: "payment_failed",
          actorType: "system",
          actorLabel: "Agrégateur (webhook)",
          newValue: "failed",
          reason: `Paiement mobile money échoué — code agrégateur ${code || "inconnu"}`,
        },
      })
      .catch((err) => console.error("orderEvent payment_failed (webhook)", err))
    return NextResponse.json({ ok: true, ref: order.ref, paymentStatus: "failed" })
  } catch (e) {
    console.error("POST /api/payments/webhook", e)
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 })
  }
}

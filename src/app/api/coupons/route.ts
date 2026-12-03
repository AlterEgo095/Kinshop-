import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import type { CouponType } from "@/lib/kinshop"
import { requireStoreOwner, forbidden, quotaExceeded } from "@/lib/auth"
import { planOf } from "@/lib/plans"
import { getPlanQuotas, isFeatureOn } from "@/lib/config-registry"
import { withStoreQuotaWrite } from "@/lib/quota-guard"

const CODE_RE = /^[A-Z0-9]{3,16}$/

// GET /api/coupons?slug=xxx — Codes promo d'une boutique (V8 : propriétaire uniquement)
export async function GET(req: NextRequest) {
  try {
    const slug = req.nextUrl.searchParams.get("slug")
    if (!slug) return NextResponse.json({ error: "Paramètre slug requis." }, { status: 400 })

    const guard = await requireStoreOwner(req, { slug })
    if (!guard.ok) return guard.response

    const coupons = await db.coupon.findMany({
      where: { storeId: guard.store.id },
      orderBy: { createdAt: "desc" },
    })
    return NextResponse.json({ coupons })
  } catch (e) {
    console.error("GET /api/coupons", e)
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 })
  }
}

// POST /api/coupons — Créer un code promo (V8 : propriétaire + quota du plan)
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const slug = String(body.slug || "")
    const code = String(body.code || "").trim().toUpperCase()
    const type = String(body.type || "percent") as CouponType

    if (!slug) return NextResponse.json({ error: "Paramètre slug requis." }, { status: 400 })
    if (!CODE_RE.test(code)) {
      return NextResponse.json(
        { error: "Code invalide : 3 à 16 caractères, lettres majuscules et chiffres uniquement." },
        { status: 400 },
      )
    }
    if (type !== "percent" && type !== "fixed") {
      return NextResponse.json({ error: "Type de remise invalide." }, { status: 400 })
    }

    const guard = await requireStoreOwner(req, { slug })
    if (!guard.ok) return guard.response
    const plan = planOf(guard.store)

    // ── Feature flag + quota codes promo (pré-check UX — vérification FAIS FOI atomique ci-dessous) ──
    if (!(await isFeatureOn("coupons"))) {
      return forbidden("Les codes promo sont momentanément désactivés sur la plateforme.")
    }
    const quotas = await getPlanQuotas(plan.id)
    const existingCount = await db.coupon.count({ where: { storeId: guard.store.id } })
    if (existingCount >= quotas.maxCoupons) {
      return quotaExceeded(
        plan.id === "free"
          ? `Limite du plan Free atteinte (${quotas.maxCoupons} codes promo). Passe Premium pour en créer davantage.`
          : `Limite de ${quotas.maxCoupons} codes promo atteinte.`,
      )
    }

    const value = Number(body.value)
    if (type === "percent" && (!Number.isFinite(value) || value < 1 || value > 90)) {
      return NextResponse.json({ error: "Pourcentage invalide (1 à 90 %)." }, { status: 400 })
    }
    if (type === "fixed" && (!Number.isFinite(value) || value < 0.1 || value > 1000)) {
      return NextResponse.json({ error: "Montant fixe invalide ($0.10 à $1000)." }, { status: 400 })
    }

    const minTotalUSD = Math.max(0, Number(body.minTotalUSD) || 0)
    const maxUses = Math.max(0, Math.floor(Number(body.maxUses) || 0))

    try {
      // F-07 (audit) — quota revérifié + création dans UNE transaction atomique
      // (mutex boutique + transaction Prisma) : pas de dépassement possible.
      const result = await withStoreQuotaWrite(guard.store.id, async (tx) => {
        const n = await tx.coupon.count({ where: { storeId: guard.store.id } })
        if (n >= quotas.maxCoupons) return { overQuota: true as const, coupon: null }
        const coupon = await tx.coupon.create({
          data: { storeId: guard.store.id, code, type, value, minTotalUSD, maxUses, active: true },
        })
        return { overQuota: false as const, coupon }
      })
      if (result.overQuota) {
        return quotaExceeded(
          plan.id === "free"
            ? `Limite du plan Free atteinte (${quotas.maxCoupons} codes promo). Passe Premium pour en créer davantage.`
            : `Limite de ${quotas.maxCoupons} codes promo atteinte.`,
        )
      }
      return NextResponse.json({ coupon: result.coupon }, { status: 201 })
    } catch {
      // viol de l'unicité @@unique([storeId, code])
      return NextResponse.json({ error: `Le code ${code} existe déjà pour cette boutique.` }, { status: 409 })
    }
  } catch (e) {
    console.error("POST /api/coupons", e)
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 })
  }
}

// PATCH /api/coupons — Modifier un code promo (V8 : propriétaire uniquement)
// P1 — édition complète : type, valeur, panier minimum et plafond d'utilisations,
// en plus de l'activation/désactivation historique.
export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json()
    const id = String(body.id || "")
    if (!id) return NextResponse.json({ error: "Paramètre id requis." }, { status: 400 })

    const existing = await db.coupon.findUnique({ where: { id } })
    if (!existing) return NextResponse.json({ error: "Code promo introuvable." }, { status: 404 })

    const guard = await requireStoreOwner(req, { id: existing.storeId })
    if (!guard.ok) return guard.response

    const data: { active?: boolean; type?: string; value?: number; minTotalUSD?: number; maxUses?: number } = {}
    if (typeof body.active === "boolean") data.active = body.active

    const type = body.type !== undefined ? String(body.type) : existing.type
    if (body.type !== undefined) {
      if (type !== "percent" && type !== "fixed") {
        return NextResponse.json({ error: "Type de remise invalide." }, { status: 400 })
      }
      data.type = type
    }
    if (body.value !== undefined) {
      const value = Number(body.value)
      if (type === "percent" && (!Number.isFinite(value) || value < 1 || value > 90)) {
        return NextResponse.json({ error: "Pourcentage invalide (1 à 90 %)." }, { status: 400 })
      }
      if (type === "fixed" && (!Number.isFinite(value) || value < 0.1 || value > 1000)) {
        return NextResponse.json({ error: "Montant fixe invalide ($0.10 à $1000)." }, { status: 400 })
      }
      data.value = value
    }
    if (body.minTotalUSD !== undefined) data.minTotalUSD = Math.max(0, Number(body.minTotalUSD) || 0)
    if (body.maxUses !== undefined) data.maxUses = Math.max(0, Math.floor(Number(body.maxUses) || 0))

    if (Object.keys(data).length === 0) data.active = !existing.active

    const coupon = await db.coupon.update({ where: { id }, data })
    return NextResponse.json({ coupon })
  } catch (e) {
    console.error("PATCH /api/coupons", e)
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 })
  }
}

// DELETE /api/coupons?id=xxx — Supprimer un code promo (V8 : propriétaire uniquement)
export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id")
    if (!id) return NextResponse.json({ error: "Paramètre id requis." }, { status: 400 })

    const existing = await db.coupon.findUnique({ where: { id } })
    if (!existing) return NextResponse.json({ error: "Code promo introuvable." }, { status: 404 })

    const guard = await requireStoreOwner(req, { id: existing.storeId })
    if (!guard.ok) return guard.response

    await db.coupon.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error("DELETE /api/coupons", e)
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 })
  }
}

import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requireStoreOwner } from "@/lib/auth"
import { normalizePhone } from "@/lib/kinshop"
import { logAudit } from "@/lib/audit"

// P1 CRM — clients d'une boutique (propriétaire uniquement).
// La fiche (notes, étiquettes, e-mail) est stockée dans Customer ; les agrégats
// (commandes, LTV, première/dernière commande) sont TOUJOURS recalculés depuis
// Order — aucune valeur financière n'est dupliquée ni ne peut dériver.

interface CustomerAgg {
  phone: string
  name: string
  email: string
  notes: string
  tags: string[]
  ordersCount: number
  spentUSD: number
  spentFC: number
  firstOrderAt: string | null
  lastOrderAt: string | null
}

const round2 = (n: number) => Math.round(n * 100) / 100

function parseTags(raw: string): string[] {
  return raw
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 10)
}

// GET /api/customers?slug= — liste CRM fusionnée (commandes + fiches enregistrées)
export async function GET(req: NextRequest) {
  try {
    const slug = req.nextUrl.searchParams.get("slug")
    if (!slug) return NextResponse.json({ error: "Paramètre slug requis." }, { status: 400 })

    const guard = await requireStoreOwner(req, { slug })
    if (!guard.ok) return guard.response
    const storeId = guard.store.id

    const [orders, saved] = await Promise.all([
      db.order.findMany({
        where: { storeId },
        select: {
          customerName: true,
          customerPhone: true,
          totalUSD: true,
          totalFC: true,
          status: true,
          createdAt: true,
        },
        orderBy: { createdAt: "asc" },
      }),
      db.customer.findMany({ where: { storeId } }),
    ])

    const map = new Map<string, CustomerAgg>()
    for (const o of orders) {
      const phone = normalizePhone(o.customerPhone)
      if (!phone) continue
      let c = map.get(phone)
      if (!c) {
        c = {
          phone,
          name: o.customerName,
          email: "",
          notes: "",
          tags: [],
          ordersCount: 0,
          spentUSD: 0,
          spentFC: 0,
          firstOrderAt: o.createdAt.toISOString(),
          lastOrderAt: o.createdAt.toISOString(),
        }
        map.set(phone, c)
      }
      c.ordersCount += 1
      c.lastOrderAt = o.createdAt.toISOString()
      // Le chiffre d'affaires exclut les commandes annulées (jamais encaissées).
      if (o.status !== "cancelled") {
        c.spentUSD += o.totalUSD
        c.spentFC += o.totalFC
      }
      if (o.customerName) c.name = o.customerName
    }

    // Les fiches sans commande restent visibles (client créé manuellement).
    for (const s of saved) {
      let c = map.get(s.phone)
      if (!c) {
        c = {
          phone: s.phone,
          name: s.name,
          email: s.email,
          notes: s.notes,
          tags: parseTags(s.tags),
          ordersCount: 0,
          spentUSD: 0,
          spentFC: 0,
          firstOrderAt: null,
          lastOrderAt: null,
        }
        map.set(s.phone, c)
      }
      if (s.name) c.name = s.name
      c.email = s.email
      c.notes = s.notes
      c.tags = parseTags(s.tags)
    }

    const q = String(req.nextUrl.searchParams.get("q") || "").trim().toLowerCase()
    let customers = [...map.values()].map((c) => ({
      ...c,
      spentUSD: round2(c.spentUSD),
      spentFC: round2(c.spentFC),
    }))
    if (q) {
      customers = customers.filter((c) =>
        [c.name, c.phone, c.email, c.tags.join(" ")].join(" ").toLowerCase().includes(q),
      )
    }
    customers.sort((a, b) => b.spentFC - a.spentFC || (a.name || "").localeCompare(b.name || ""))

    return NextResponse.json({ customers, total: customers.length })
  } catch (e) {
    console.error("GET /api/customers", e)
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 })
  }
}

// PATCH /api/customers — créer/mettre à jour la fiche d'un client (notes,
// étiquettes, e-mail, nom d'affichage). Jamais de montant : la LTV se calcule
// depuis les commandes.
export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json()
    const slug = String(body.slug || "")
    const phone = normalizePhone(String(body.phone || ""))
    if (!slug) return NextResponse.json({ error: "slug requis." }, { status: 400 })
    if (!phone) return NextResponse.json({ error: "Numéro de téléphone requis." }, { status: 400 })

    const guard = await requireStoreOwner(req, { slug })
    if (!guard.ok) return guard.response
    const storeId = guard.store.id

    const trim = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max)
    const data = {
      name: trim(body.name, 80),
      email: trim(body.email, 120),
      notes: trim(body.notes, 1000),
      tags: parseTags(trim(body.tags, 200)).join(", "),
    }

    const customer = await db.customer.upsert({
      where: { storeId_phone: { storeId, phone } },
      create: { storeId, phone, ...data },
      update: data,
    })

    await logAudit({
      action: "customer.updated",
      target: `customer:${phone}`,
      detail: `Fiche client ${customer.name || phone} mise à jour (${guard.store.name})`,
      actorType: "owner",
      actorId: guard.store.ownerId ?? "",
      entityType: "customer",
      entityId: customer.id,
    })

    return NextResponse.json({ customer })
  } catch (e) {
    console.error("PATCH /api/customers", e)
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 })
  }
}

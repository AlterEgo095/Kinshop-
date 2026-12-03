import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { normalizeImages, normalizeSpecs, slugify } from "@/lib/kinshop"
import { getPlatformSettings } from "@/lib/admin"
import { getUserFromRequest, requireStoreOwner, unauthorized } from "@/lib/auth"
import { getConfigValue } from "@/lib/config-registry"
import { rateLimit } from "@/lib/ratelimit"
import { parseStorePaymentSettings, DIRECT_PROVIDERS, defaultNetwork } from "@/lib/direct-payments"

// POST /api/stores — Créer une boutique (V8 : compte authentifié OBLIGATOIRE)
// Un utilisateur = une boutique (MAX_STORES_PER_USER). Le propriétaire est lié
// côté serveur à partir de la session — jamais depuis le corps de la requête.
export async function POST(req: NextRequest) {
  try {
    const user = await getUserFromRequest(req)
    if (!user) {
      return unauthorized("Crée un compte ou connecte-toi pour ouvrir ta boutique.")
    }

    // Anti-spam : 3 créations/jour/utilisateur (la règle « 1 boutique » plafonne déjà)
    if (!await rateLimit(`store-create:${user.id}`, 3, 24 * 60 * 60 * 1000)) {
      return NextResponse.json(
        { error: "Trop de créations de boutique. Réessaie demain." },
        { status: 429 },
      )
    }

    const ownedCount = await db.store.count({ where: { ownerId: user.id } })
    // Règle métier dynamique : boutiques max par compte (paramétrable côté admin)
    const maxStores = await getConfigValue<number>("business.maxStoresPerUser")
    if (ownedCount >= Math.max(1, maxStores)) {
      return NextResponse.json(
        { error: "Tu possèdes déjà ta boutique — un compte KinShop correspond à une boutique." },
        { status: 409 },
      )
    }

    const body = await req.json()
    const name = String(body.name || "").trim()
    const ownerName = String(body.ownerName || "").trim()
    const whatsapp = String(body.whatsapp || "").trim()

    if (!name || name.length < 2) {
      return NextResponse.json({ error: "Le nom de la boutique est requis (2 caractères min)." }, { status: 400 })
    }
    if (!ownerName) {
      return NextResponse.json({ error: "Le nom du propriétaire est requis." }, { status: 400 })
    }

    const digits = whatsapp.replace(/\D/g, "")
    if (digits.length < 9) {
      return NextResponse.json({ error: "Numéro WhatsApp invalide (ex : 0812345678)." }, { status: 400 })
    }

    // Slug : demandé par l'utilisateur ou dérivé du nom, garanti unique
    let base = slugify(String(body.slug || "")) || slugify(name) || "boutique"
    let slug = base
    let i = 1
    const exists = async (s: string) => (await db.store.findUnique({ where: { slug: s } })) !== null
    while (await exists(slug)) {
      i += 1
      slug = `${base}-${i}`
    }

    // Taux FC par défaut : paramétrable depuis la console admin (PlatformSetting)
    const settings = await getPlatformSettings()

    const store = await db.store.create({
      data: {
        slug,
        name,
        ownerName,
        whatsapp: digits,
        description: String(body.description || "").slice(0, 300),
        city: String(body.city || "Kinshasa"),
        logoEmoji: String(body.logoEmoji || "🛍️").slice(0, 8),
        rateFC: Number(body.rateFC) > 0 ? Number(body.rateFC) : settings.defaultRateFC,
        ownerId: user.id, // ← propriété liée côté serveur (session)
      },
    })

    return NextResponse.json({ store }, { status: 201 })
  } catch (e) {
    console.error("POST /api/stores", e)
    return NextResponse.json({ error: "Erreur serveur lors de la création de la boutique." }, { status: 500 })
  }
}

// GET /api/stores?slug=xxx — Boutique publique avec produits (aucune donnée sensible)
export async function GET(req: NextRequest) {
  try {
    const slug = req.nextUrl.searchParams.get("slug")
    if (!slug) return NextResponse.json({ error: "Paramètre slug requis." }, { status: 400 })

    const store = await db.store.findUnique({
      where: { slug },
      include: {
        products: { where: { archivedAt: null }, orderBy: { createdAt: "desc" } },
        // P2 — catégories structurées de la boutique (publiques : actives,
        // ordonnées, avec l'icône/nom de la catégorie globale rattachée).
        // Le champ legacy Product.category (texte libre) reste servi tel quel.
        storeCategories: {
          where: { active: true },
          orderBy: [{ order: "asc" }, { name: "asc" }],
          select: {
            id: true,
            name: true,
            slug: true,
            order: true,
            globalCategory: { select: { icon: true, name: true } },
          },
        },
      },
    })
    if (!store) return NextResponse.json({ error: "Boutique introuvable." }, { status: 404 })

    // LOT 1 — propriétaire de la boutique ? (session dérivée serveur, jamais le
    // client). Calculé après la lecture : le filtrage des produits se fait au
    // mapping (l'include Prisma est partagé par tous les appelants).
    const requester = await getUserFromRequest(req).catch(() => null)
    const isStoreOwner = Boolean(requester && store.ownerId && store.ownerId === requester.id)

    // F-04 (audit Task 19) : boutique SUSPENDUE → AUCUN contenu servi publiquement
    // (produits, premium, taux…). Squelette minimal uniquement : l'UI vitrine
    // affiche l'avis de suspension (store.status === "suspended"), le dashboard
    // propriétaire ne divulgue rien, et les écritures restent bloquées côté
    // requireStoreOwner. L'administration conserve l'accès via ses propres routes.
    if (store.status === "suspended") {
      return NextResponse.json(
        {
          store: {
            slug: store.slug,
            name: store.name,
            logoEmoji: store.logoEmoji,
            status: "suspended",
            products: [],
          },
        },
        { headers: { "Cache-Control": "no-store" } },
      )
    }

    // P1 — pause boutique : le public voit un avis « en pause » (pas le
    // catalogue), le propriétaire garde l'accès complet à son dashboard.
    if (store.status === "paused" && !isStoreOwner) {
      return NextResponse.json(
        {
          store: {
            slug: store.slug,
            name: store.name,
            logoEmoji: store.logoEmoji,
            whatsapp: store.whatsapp,
            status: "paused",
            products: [],
          },
        },
        { headers: { "Cache-Control": "no-store" } },
      )
    }

    // Réponse publique : masque les champs internes (Chariow, jeton de domaine, owner)
    // P1 (Phase C) : paymentSettings (coordonnées de collecte du vendeur) n'est
    // JAMAIS exposé publiquement — lecture réservée au propriétaire via
    // GET /api/stores/payment-settings, snapshot par commande via la commande.
    const { chariowEmail, chariowPhone, chariowSaleId, domainToken, domainVerified, ownerId, paymentSettings, ...publicStore } = store
    return NextResponse.json(
      {
        store: {
          ...publicStore,
          // P2 — catégories structurées publiques (forme StoreCategoryData)
          storeCategories: (publicStore.storeCategories ?? []).map((c) => ({
            id: c.id,
            name: c.name,
            slug: c.slug,
            order: c.order,
            globalIcon: c.globalCategory?.icon ?? null,
            globalName: c.globalCategory?.name ?? null,
          })),
          // V4 — galerie multi-photos normalisée (retombe sur imageUrl si vide)
          // Mission Premium — specs produit normalisées + description servies tels quels
          // (la description fait partie de la vitrine publique, champ Product.description)
          // LOT 1 — publication produit : le propriétaire voit TOUT son catalogue
          // (gestion) ; les visiteurs ne voient que les produits publiés.
          products: (isStoreOwner
            ? publicStore.products
            : publicStore.products.filter((p) => p.published)
          ).map((p) => ({
            ...p,
            images: normalizeImages(p.images, p.imageUrl),
            specs: normalizeSpecs(p.specs),
          })),
        },
      },
      // no-store : le taux FC/$ peut être modifié à tout moment par l'admin
      // (synchronisation temps réel) — jamais de réponse périmée côté client.
      { headers: { "Cache-Control": "no-store" } },
    )
  } catch (e) {
    console.error("GET /api/stores", e)
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 })
  }
}

// PATCH /api/stores — Mise à jour des réglages (V8 : propriétaire uniquement)
// P1 (Phase C) — gagne l'écriture validée des coordonnées de paiement direct
// (paymentSettings : liste JSON [{provider, accountName, accountNumber, network,
// instructions, active}]). La validation serveur autorise au maximum 3 entrées
// (une par moyen Mobile Money) et n'accepte que les champs connus.
export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json()
    const slug = String(body.slug || "")
    if (!slug) return NextResponse.json({ error: "Paramètre slug requis." }, { status: 400 })

    const guard = await requireStoreOwner(req, { slug })
    if (!guard.ok) return guard.response

    const data: Record<string, string | number> = {}
    if (typeof body.name === "string" && body.name.trim()) data.name = body.name.trim()
    if (typeof body.ownerName === "string" && body.ownerName.trim()) data.ownerName = body.ownerName.trim()
    if (typeof body.description === "string") data.description = body.description.slice(0, 300)
    if (typeof body.slogan === "string") data.slogan = body.slogan.slice(0, 120)
    if (typeof body.city === "string" && body.city.trim()) data.city = body.city.trim()
    if (typeof body.logoEmoji === "string" && body.logoEmoji) data.logoEmoji = body.logoEmoji.slice(0, 8)
    if (typeof body.whatsapp === "string") {
      const digits = body.whatsapp.replace(/\D/g, "")
      if (digits.length >= 9) data.whatsapp = digits
      // P1 — plus d'ignorance silencieuse : un numéro invalide est refusé,
      // le vendeur voit l'erreur au lieu d'un faux « enregistré ».
      else if (digits.length > 0) {
        return NextResponse.json(
          { error: "Numéro WhatsApp invalide : au moins 9 chiffres (ex. 0812345678)." },
          { status: 400 },
        )
      }
    }
    // P1 — thème de la vitrine (liste fermée, appliqué côté storefront)
    if (typeof body.colorTheme === "string") {
      if (!["emerald", "gold", "blue", "rose", "violet"].includes(body.colorTheme)) {
        return NextResponse.json({ error: "Thème de vitrine inconnu." }, { status: 400 })
      }
      data.colorTheme = body.colorTheme
    }
    // P1 — pause boutique décidée par le vendeur (active ↔ paused). La
    // suspension administrative reste protégée par requireStoreOwner.
    if (body.status !== undefined) {
      const next = String(body.status)
      if (!["active", "paused"].includes(next)) {
        return NextResponse.json({ error: "Statut de boutique invalide." }, { status: 400 })
      }
      data.status = next
    }
    if (Number(body.rateFC) > 0) {
      const rate = Number(body.rateFC)
      if (rate < 100 || rate > 100000) {
        return NextResponse.json({ error: "Taux FC/$ invalide (entre 100 et 100 000)." }, { status: 400 })
      }
      data.rateFC = rate
    }

    // P1 (Phase C) — coordonnées de paiement direct (validation stricte)
    if (body.paymentSettings !== undefined) {
      const raw: unknown = body.paymentSettings
      let list: unknown[] = []
      if (typeof raw === "string") {
        try {
          const parsed = JSON.parse(raw)
          if (Array.isArray(parsed)) list = parsed
        } catch {
          return NextResponse.json({ error: "Format des coordonnées de paiement invalide." }, { status: 400 })
        }
      } else if (Array.isArray(raw)) {
        list = raw
      } else {
        return NextResponse.json({ error: "Format des coordonnées de paiement invalide." }, { status: 400 })
      }
      if (list.length > DIRECT_PROVIDERS.length) {
        return NextResponse.json({ error: `Au maximum ${DIRECT_PROVIDERS.length} coordonnées (une par moyen Mobile Money).` }, { status: 400 })
      }
      const cleaned: Record<string, unknown>[] = []
      const seen = new Set<string>()
      for (const entry of list) {
        if (!entry || typeof entry !== "object") continue
        const e = entry as Record<string, unknown>
        const provider = String(e.provider || "")
        if (!(DIRECT_PROVIDERS as readonly string[]).includes(provider)) {
          return NextResponse.json({ error: `Moyen inconnu : ${provider}.` }, { status: 400 })
        }
        if (seen.has(provider)) {
          return NextResponse.json({ error: "Une seule entrée par moyen Mobile Money." }, { status: 400 })
        }
        seen.add(provider)
        const accountNumber = String(e.accountNumber || "").replace(/[^\d+]/g, "").slice(0, 20)
        if (accountNumber && accountNumber.replace(/\D/g, "").length < 9) {
          return NextResponse.json({ error: `Numéro ${provider} invalide (9 chiffres minimum).` }, { status: 400 })
        }
        cleaned.push({
          provider,
          accountName: String(e.accountName || "").slice(0, 60),
          accountNumber,
          network: String(e.network || "").slice(0, 20) || defaultNetwork(provider),
          instructions: String(e.instructions || "").slice(0, 200),
          active: e.active !== false,
        })
      }
      data.paymentSettings = JSON.stringify(cleaned)
    }

    const store = await db.store.update({ where: { slug }, data })
    return NextResponse.json({ store })
  } catch (e) {
    console.error("PATCH /api/stores", e)
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 })
  }
}

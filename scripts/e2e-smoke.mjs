// Test d'intégration « fumée » — serveur de PRODUCTION réel + SQLite réelle.
//
// Contrairement aux tests unitaires, ce script vérifie le comportement observé
// à travers HTTP : pages SEO (boutique, produit, sitemap), en-têtes de sécurité,
// et refus CSRF des écritures d'origine étrangère.
//
// Prérequis (orchestrés par le CI, ou à la main) :
//   DATABASE_URL="file:./ci.db" npx prisma db push --skip-generate
//   DATABASE_URL="file:./ci.db" npm run build
//   PORT=3100 DATABASE_URL="file:./ci.db" node .next/standalone/server.js &
//   BASE_URL=http://127.0.0.1:3100 node scripts/e2e-smoke.mjs
//
// Variables : BASE_URL (défaut http://127.0.0.1:3100).
// Sort en code 1 au premier échec (le CI échoue alors explicitement).

import { randomBytes, scryptSync } from "node:crypto"
import { PrismaClient } from "@prisma/client"

const BASE = (process.env.BASE_URL || "http://127.0.0.1:3100").replace(/\/$/, "")
const db = new PrismaClient()
const slug = `e2e-smoke-${Date.now().toString(36)}`
let adminUser = null

let checks = 0
function ok(cond, label) {
  if (!cond) throw new Error(`ÉCHEC : ${label}`)
  checks++
  console.log(`  ✓ ${label}`)
}

async function waitForServer(timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE}/api/platform`)
      if (res.ok) return
    } catch {
      // serveur pas encore prêt
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error(`Le serveur ${BASE} ne répond pas (${timeoutMs} ms).`)
}

async function main() {
  console.log(`E2E smoke → ${BASE}`)

  const store = await db.store.create({
    data: {
      slug,
      name: "Boutique Smoke E2E",
      ownerName: "Test CI",
      whatsapp: "+243810000000",
      status: "active",
      products: {
        create: {
          name: "Sac smoke test",
          priceUSD: 12.5,
          published: true,
        },
      },
    },
    include: { products: true },
  })
  const product = store.products[0]

  try {
    await waitForServer()

    // 1. Page d'accueil publique
    const home = await fetch(`${BASE}/`)
    ok(home.status === 200, "GET / → 200")
    const homeHtml = await home.text()
    ok(homeHtml.length > 1000, "GET / → HTML non vide")
    ok(
      home.headers.get("x-content-type-options") === "nosniff",
      "en-tête X-Content-Type-Options présent",
    )
    ok(
      home.headers.get("x-frame-options") === "SAMEORIGIN",
      "en-tête X-Frame-Options présent",
    )

    // 2. Vitrine boutique (page serveur, crawable)
    const storePage = await fetch(`${BASE}/boutique/${slug}`)
    ok(storePage.status === 200, "GET /boutique/[slug] → 200")
    ok((await storePage.text()).includes(store.name), "la vitrine affiche le nom de la boutique")

    // 3. Page produit SEO + JSON-LD
    const productPage = await fetch(`${BASE}/boutique/${slug}/produit/${product.id}`)
    ok(productPage.status === 200, "GET /boutique/[slug]/produit/[id] → 200")
    const productHtml = await productPage.text()
    ok(productHtml.includes(product.name), "la page produit affiche le nom du produit")
    ok(productHtml.includes('"@type":"Product"'), "JSON-LD Product présent")

    // 4. Produit inconnu → 404
    const missing = await fetch(`${BASE}/boutique/${slug}/produit/inexistant-${Date.now()}`)
    ok(missing.status === 404, "produit inconnu → 404")

    // 5. Sitemap : la boutique ET son produit y figurent
    const sitemap = await fetch(`${BASE}/sitemap.xml`)
    ok(sitemap.status === 200, "GET /sitemap.xml → 200")
    const sitemapXml = await sitemap.text()
    ok(sitemapXml.includes(`/boutique/${slug}`), "sitemap : boutique présente")
    ok(sitemapXml.includes(`/boutique/${slug}/produit/${product.id}`), "sitemap : produit présent")

    // 6. robots.txt publié
    const robots = await fetch(`${BASE}/robots.txt`)
    ok(robots.status === 200, "GET /robots.txt → 200")

    // 7. CSRF : une écriture d'origine étrangère est refusée avant la route
    const csrf = await fetch(`${BASE}/api/orders`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://evil.example" },
      body: JSON.stringify({ storeSlug: slug }),
    })
    ok(csrf.status === 403, "POST cross-origin → 403 (middleware CSRF)")

    // 8. Console admin : login réel + pagination serveur des listes
    const salt = randomBytes(16).toString("hex")
    const adminPassword = randomBytes(12).toString("hex")
    const adminEmail = `e2e-admin-${Date.now().toString(36)}@example.test`
    adminUser = await db.user.create({
      data: {
        email: adminEmail,
        name: "E2E Admin",
        passwordHash: `s1$${salt}$${scryptSync(adminPassword, salt, 64).toString("hex")}`,
        role: "admin",
      },
    })
    await db.order.createMany({
      data: [1, 2, 3].map((i) => ({
        ref: `E2E-${slug}-${i}`,
        storeId: store.id,
        customerName: `Client ${i}`,
        customerPhone: `+24381000000${i}`,
        totalUSD: 10,
        totalFC: 28500,
      })),
    })

    const login = await fetch(`${BASE}/api/admin/auth`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: adminEmail, password: adminPassword }),
    })
    ok(login.status === 200, "connexion admin → 200")
    const cookie = (login.headers.get("set-cookie") || "").split(";")[0]
    ok(cookie.startsWith("kinshop_session="), "cookie de session émis")

    const adminGet = async (path) => {
      const res = await fetch(`${BASE}${path}`, { headers: { cookie } })
      return { res, data: await res.json() }
    }

    const orders1 = await adminGet("/api/admin/orders?page=1&pageSize=2")
    ok(
      orders1.res.ok &&
        orders1.data.orders.length === 2 &&
        orders1.data.total >= 3 &&
        orders1.data.totalPages >= 2,
      "commandes : page 1 bornée à 2 lignes + total exact",
    )
    const orders2 = await adminGet("/api/admin/orders?page=2&pageSize=2")
    ok(orders2.res.ok && orders2.data.page === 2, "commandes : page 2 accessible")
    const ids = [...orders1.data.orders, ...orders2.data.orders].map((o) => o.id)
    ok(new Set(ids).size === ids.length, "commandes : aucune ligne répétée entre pages")
    ok(
      orders1.data.orders[0].store?.slug === slug,
      "commandes : la relation boutique est incluse",
    )

    const storesPage = await adminGet(
      `/api/admin/stores?page=1&pageSize=10&q=${encodeURIComponent("smoke e2e")}`,
    )
    ok(
      storesPage.res.ok && storesPage.data.total === 1 && storesPage.data.stores[0]?.slug === slug,
      "boutiques : recherche + pagination côté serveur",
    )

    const productsPage = await adminGet(
      `/api/admin/products?page=1&q=${encodeURIComponent("sac smoke")}`,
    )
    ok(
      productsPage.res.ok && productsPage.data.total === 1 && productsPage.data.products[0]?.id === product.id,
      "produits : recherche paginée",
    )

    const reviewsPage = await adminGet("/api/admin/reviews?page=1")
    ok(
      reviewsPage.res.ok &&
        Array.isArray(reviewsPage.data.reviews) &&
        typeof reviewsPage.data.totalPages === "number",
      "avis : réponse paginée",
    )

    const outOfRange = await adminGet("/api/admin/orders?page=999&pageSize=2")
    ok(
      outOfRange.res.ok && outOfRange.data.orders.length === 0,
      "page hors plage : liste vide sans erreur",
    )

    console.log(`\n${checks} vérifications E2E réussies.`)
  } finally {
    if (adminUser) await db.user.delete({ where: { id: adminUser.id } }).catch(() => {})
    await db.store.delete({ where: { id: store.id } }).catch(() => {})
    await db.$disconnect()
  }
}

main().catch((err) => {
  console.error(`\n${err.message}`)
  process.exitCode = 1
})

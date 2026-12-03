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

import { PrismaClient } from "@prisma/client"

const BASE = (process.env.BASE_URL || "http://127.0.0.1:3100").replace(/\/$/, "")
const db = new PrismaClient()
const slug = `e2e-smoke-${Date.now().toString(36)}`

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

    console.log(`\n${checks} vérifications E2E réussies.`)
  } finally {
    await db.store.delete({ where: { id: store.id } }).catch(() => {})
    await db.$disconnect()
  }
}

main().catch((err) => {
  console.error(`\n${err.message}`)
  process.exitCode = 1
})

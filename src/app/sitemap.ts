import type { MetadataRoute } from "next"
import { db } from "@/lib/db"

const SITE_URL = process.env.NEXT_PUBLIC_PLATFORM_DOMAIN
  ? `https://${process.env.NEXT_PUBLIC_PLATFORM_DOMAIN}`
  : "https://kinshop.store"

// P1 — les vitrines ont désormais des URLs propres : le sitemap les expose
// (boutiques actives uniquement ; une boutique en pause/suspendue n'est pas
// indexée comme destination commerciale).
export const dynamic = "force-dynamic"

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    {
      url: `${SITE_URL}/`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1,
    },
  ]

  try {
    const stores = await db.store.findMany({
      where: { status: "active" },
      select: { slug: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
      take: 5000,
    })
    for (const store of stores) {
      entries.push({
        url: `${SITE_URL}/boutique/${store.slug}`,
        lastModified: store.updatedAt,
        changeFrequency: "weekly",
        priority: 0.8,
      })
    }
  } catch {
    // base indisponible : le sitemap reste valide avec l'accueil
  }

  // P1 — fiches produit partageables (mêmes règles : produit publié d'une
  // boutique active uniquement).
  try {
    const products = await db.product.findMany({
      where: { published: true, archivedAt: null, store: { status: "active" } },
      select: { id: true, updatedAt: true, store: { select: { slug: true } } },
      orderBy: { updatedAt: "desc" },
      take: 5000,
    })
    for (const p of products) {
      entries.push({
        url: `${SITE_URL}/boutique/${p.store.slug}/produit/${p.id}`,
        lastModified: p.updatedAt,
        changeFrequency: "weekly",
        priority: 0.6,
      })
    }
  } catch {
    // base indisponible : on garde les entrées déjà construites
  }

  return entries
}

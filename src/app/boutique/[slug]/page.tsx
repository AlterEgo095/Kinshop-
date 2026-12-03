import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { db } from "@/lib/db"
import { StorePageClient } from "./store-page-client"

// P1 — vitrine premium : URL propre, crawable, avec OG + JSON-LD.
// La page serveur ne lit que des données publiques ; l'interactivité (panier,
// paiement, compte) reste dans la vitrine cliente existante.
export const dynamic = "force-dynamic"

const SITE_URL = process.env.NEXT_PUBLIC_PLATFORM_DOMAIN
  ? `https://${process.env.NEXT_PUBLIC_PLATFORM_DOMAIN}`
  : process.env.APP_URL || "https://kinshop.store"

const DEFAULT_OG = "/og/og-cover.jpg"

async function loadStore(slug: string) {
  try {
    return await db.store.findUnique({
      where: { slug },
      select: {
        slug: true,
        name: true,
        description: true,
        city: true,
        whatsapp: true,
        logoEmoji: true,
        status: true,
        updatedAt: true,
        products: {
          where: { published: true },
          orderBy: { createdAt: "desc" },
          select: { name: true, imageUrl: true, images: true, priceUSD: true, emoji: true },
          take: 20,
        },
      },
    })
  } catch {
    return null
  }
}

function pickHttpImage(images: string, imageUrl: string): string | null {
  if (imageUrl && /^https?:\/\//i.test(imageUrl)) return imageUrl
  try {
    const list = JSON.parse(images) as unknown
    if (Array.isArray(list)) {
      const found = list.find((u) => typeof u === "string" && /^https?:\/\//i.test(u))
      if (typeof found === "string") return found
    }
  } catch {
    // JSON invalide : on ignore
  }
  return null
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const store = await loadStore(slug)
  if (!store) return { title: "Boutique introuvable", robots: { index: false, follow: false } }

  const description =
    (store.description || "").trim().slice(0, 160) ||
    `Découvre ${store.name}${store.city ? ` à ${store.city}` : ""} sur KinShop — commande simple et livraison rapide.`
  const image = store.products.map((p) => pickHttpImage(p.images, p.imageUrl)).find(Boolean) || null
  const url = `/boutique/${store.slug}`

  return {
    title: `${store.name}${store.city ? ` — ${store.city}` : ""}`,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: store.name,
      description,
      url,
      siteName: "KinShop",
      type: "website",
      locale: "fr_CD",
      images: image
        ? [{ url: image, alt: store.name }]
        : [{ url: DEFAULT_OG, width: 1200, height: 630, alt: store.name }],
    },
    twitter: {
      card: "summary_large_image",
      title: store.name,
      description,
      images: [image || DEFAULT_OG],
    },
  }
}

export default async function StorePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const store = await loadStore(slug)
  if (!store) notFound()

  const image = store.products.map((p) => pickHttpImage(p.images, p.imageUrl)).find(Boolean)
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Store",
    name: store.name,
    description: (store.description || "").slice(0, 300),
    url: `${SITE_URL}/boutique/${store.slug}`,
    image: image || `${SITE_URL}${DEFAULT_OG}`,
    ...(store.whatsapp ? { telephone: `+${store.whatsapp}` } : {}),
    ...(store.city
      ? { address: { "@type": "PostalAddress", addressLocality: store.city, addressCountry: "CD" } }
      : {}),
    makesOffer: store.products.slice(0, 20).map((p) => ({
      "@type": "Offer",
      price: p.priceUSD,
      priceCurrency: "USD",
      itemOffered: { "@type": "Product", name: p.name },
    })),
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <StorePageClient slug={store.slug} />
    </>
  )
}

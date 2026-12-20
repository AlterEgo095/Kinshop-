import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { db } from "@/lib/db"
import { descriptionPlainText } from "@/lib/kinshop"
import { StorePageClient } from "../../store-page-client"

// P1 — fiche produit crawable : /boutique/[slug]/produit/[id]
// Données publiques : ISR 1 h puis régénération à la demande.
export const revalidate = 3600

const SITE_URL = process.env.NEXT_PUBLIC_PLATFORM_DOMAIN
  ? `https://${process.env.NEXT_PUBLIC_PLATFORM_DOMAIN}`
  : process.env.APP_URL || "https://kinshop.store"

const DEFAULT_OG = "/og/og-cover.jpg"

async function loadProduct(slug: string, id: string) {
  try {
    return await db.product.findFirst({
      where: { id, published: true, archivedAt: null, store: { slug } },
      select: {
        id: true,
        name: true,
        emoji: true,
        description: true,
        imageUrl: true,
        images: true,
        priceUSD: true,
        stock: true,
        store: { select: { slug: true, name: true, city: true, status: true } },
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

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; id: string }>
}): Promise<Metadata> {
  const { slug, id } = await params
  const product = await loadProduct(slug, id)
  if (!product) return { title: "Produit introuvable", robots: { index: false, follow: false } }

  const plain = descriptionPlainText(product.description || "").slice(0, 160)
  const description =
    plain || `${product.name} — ${product.priceUSD.toFixed(2)} $ chez ${product.store.name} sur KinShop.`
  const image = pickHttpImage(product.images, product.imageUrl)
  const url = `/boutique/${product.store.slug}/produit/${product.id}`

  return {
    title: `${product.name} — ${product.store.name}`,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: product.name,
      description,
      url,
      siteName: "KinShop",
      type: "website",
      locale: "fr_CD",
      images: image
        ? [{ url: image, alt: product.name }]
        : [{ url: DEFAULT_OG, width: 1200, height: 630, alt: product.name }],
    },
    twitter: {
      card: "summary_large_image",
      title: product.name,
      description,
      images: [image || DEFAULT_OG],
    },
  }
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params
  const product = await loadProduct(slug, id)
  if (!product) notFound()

  const image = pickHttpImage(product.images, product.imageUrl)
  const url = `${SITE_URL}/boutique/${product.store.slug}/produit/${product.id}`
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: descriptionPlainText(product.description || "").slice(0, 500),
    sku: product.id,
    image: image ? [image] : undefined,
    brand: { "@type": "Brand", name: product.store.name },
    offers: {
      "@type": "Offer",
      url,
      priceCurrency: "USD",
      price: product.priceUSD,
      availability: product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <StorePageClient slug={product.store.slug} initialProductId={product.id} />
    </>
  )
}

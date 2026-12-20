"use client"

import { motion } from "framer-motion"
import { Package, Sparkles } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { KinshipImage } from "@/components/ui/kinshop/kinship-image"
import { formatUSD } from "@/lib/kinshop"
import { cn } from "@/lib/utils"

interface ProductCardProps {
  id: string
  name: string
  emoji: string
  imageUrl: string
  priceUSD: number
  category: string
  description?: string
  storeName: string
  storeSlug: string
  onOpen: (slug: string) => void
  className?: string
}

/** Carte produit vitrine — image lazy + blur, prix, CTA boutique. */
export function ProductCard({
  id,
  name,
  emoji,
  imageUrl,
  priceUSD,
  category,
  description,
  storeName,
  storeSlug,
  onOpen,
  className,
}: ProductCardProps) {
  return (
    <motion.button
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.98 }}
      onClick={() => onOpen(storeSlug)}
      className={cn("text-left w-full group", className)}
      aria-label={`Voir ${name} chez ${storeName}`}
    >
      <Card className="h-full hover:shadow-md transition-shadow duration-300 border-border/50">
        <CardContent className="p-4 space-y-1.5">
          <div className="h-20 flex items-center justify-center text-3xl bg-muted/40 rounded-lg">
            {imageUrl ? (
              <KinshipImage
                src={imageUrl}
                alt={name}
                width={64}
                height={64}
                className="h-16 w-16 object-cover rounded-lg"
              />
            ) : (
              <Package className="w-6 h-6 text-muted-foreground/40" />
            )}
          </div>
          <p className="font-bold text-sm truncate">{name}</p>
          <p className="text-xs text-muted-foreground truncate">{storeName}</p>
          {description && (
            <p className="text-[11px] text-muted-foreground leading-snug line-clamp-2 min-h-[2em]">
              {description}
            </p>
          )}
          <div className="flex items-baseline gap-1 mt-1">
            <span className="text-sm font-extrabold text-primary">{formatUSD(priceUSD)}</span>
            <span className="text-xs text-muted-foreground">{category}</span>
          </div>
        </CardContent>
      </Card>
    </motion.button>
  )
}

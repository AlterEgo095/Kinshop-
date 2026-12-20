"use client"

import { motion } from "framer-motion"
import { ShieldCheck, Crown, Smartphone, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { KinshipImage } from "@/components/ui/kinshop/kinship-image"
import { cn } from "@/lib/utils"
import { useLang } from "@/components/kinshop/lang-context"

export type StoreCardVariant = "default" | "premium" | "verified" | "featured" | "compact"

interface StoreCardProps {
  emoji: string
  name: string
  city?: string
  description?: string
  badge?: React.ReactNode
  verified?: boolean
  isPremium?: boolean
  visitors30d?: number
  variant?: StoreCardVariant
  onOpen: () => void
  className?: string
}

/** Carte boutique vitrine — variantes : default | premium | verified | featured | compact. */
export function StoreCard({
  emoji,
  name,
  city,
  description,
  badge,
  verified = false,
  isPremium = false,
  visitors30d,
  variant = "default",
  onOpen,
  className,
}: StoreCardProps) {
  const { tr } = useLang()

  const isFeatured = variant === "featured"
  const isCompact = variant === "compact"
  const showVerifiedBadge = verified || variant === "verified"
  const showPremiumBadge = isPremium || variant === "premium"

  return (
    <motion.button
      whileHover={{ y: isCompact ? -2 : -4 }}
      whileTap={{ scale: 0.98 }}
      onClick={onOpen}
      className={cn("text-left w-full group", className)}
      aria-label={`Ouvrir la boutique ${name}`}
    >
      <Card
        className={cn(
          "h-full transition-shadow duration-300 border-border/50",
          isCompact
            ? "p-3 hover:shadow-sm"
            : isFeatured
              ? "p-6 hover:shadow-lg hover:border-primary/50"
              : "p-4 hover:shadow-md",
        )}
      >
        <CardContent className="p-0 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <span className={cn("text-2xl", isCompact ? "text-lg" : "text-3xl")} aria-hidden="true">
              {emoji}
            </span>
            {badge}
          </div>
          <p className={cn("font-bold truncate flex items-center gap-1", isCompact ? "text-sm" : "text-base")}>
            {name}
            {showVerifiedBadge && (
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-label="Boutique vérifiée" />
            )}
            {showPremiumBadge && (
              <Crown className="w-3.5 h-3.5 fill-gold-400 text-gold-400 shrink-0" aria-label="Boutique Premium" />
            )}
          </p>
          {city && (
            <p className={cn("text-xs text-muted-foreground", isCompact ? "leading-tight" : "")}>
              📍 {city}
            </p>
          )}
          {visitors30d !== undefined && !isCompact && (
            <p className="text-[10px] text-muted-foreground">{visitors30d} visiteurs</p>
          )}
          {description && !isCompact && (
            <p className="text-xs text-muted-foreground/80 line-clamp-2">{description}</p>
          )}
          {!isCompact && (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="w-auto mt-2 border-border/50 hover:border-primary/50 text-xs font-medium"
            >
              <a href="#" onClick={(e) => { e.preventDefault(); onOpen() }} rel="noopener noreferrer">
                {tr("vendor.viewShop")}
                <ChevronRight className="w-3 h-3 inline ml-1" />
              </a>
            </Button>
          )}
        </CardContent>
      </Card>
    </motion.button>
  )
}

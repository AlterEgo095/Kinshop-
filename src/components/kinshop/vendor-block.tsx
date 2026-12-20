"use client"

import { useState } from "react"
import { ChevronRight, Crown, ShieldCheck, Star, Store, Smartphone, ExternalLink } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { buildWhatsAppLink, formatPhoneDisplay } from "@/lib/kinshop"
import { cn } from "@/lib/utils"
import { useLang } from "@/components/kinshop/lang-context"

interface VendorBlockProps {
  name: string
  logoEmoji?: string
  city?: string
  description?: string
  whatsapp?: string
  verificationStatus?: "unverified" | "pending" | "verified" | "rejected"
  isPremium?: boolean
  reviewStats?: { avg: number; count: number } | null
  productCount?: number
  className?: string
}

/** Carte vendeur enrichie : identité, confiance (vérifié/premium/avis), CTA WhatsApp. */
export function VendorBlock({
  name,
  logoEmoji = "🛍️",
  city,
  description,
  whatsapp,
  verificationStatus = "unverified",
  isPremium = false,
  reviewStats = null,
  productCount = 0,
  className,
}: VendorBlockProps) {
  const { tr } = useLang()
  const [copied, setCopied] = useState(false)
  const [waConfirmOpen, setWaConfirmOpen] = useState(false)
  const waDigits = (whatsapp || "").replace(/\D/g, "")
  const waHref = waDigits ? buildWhatsAppLink(whatsapp || "", tr("vendor.waMsg")) : null

  return (
    <div
      className={cn(
        "group relative overflow-hidden rounded-[1.6rem] border border-primary/25 bg-[#0c0b09]/80 backdrop-blur-lg p-6 md:p-8 shadow-[0_20px_40px_-15px_rgba(217,169,40,0.15)]",
        className,
      )}
    >
      {/* Bande décorative haut à droite */}
      <div className="absolute top-0 right-0 w-24 h-24 bg-primary/[0.06] rounded-bl-[3rem] -translate-y-4 translate-x-4" aria-hidden="true" />

      <div className="relative z-10 flex flex-col lg:flex-row lg:items-start gap-6">
        {/* Identité */}
        <div className="flex flex-col items-center lg:items-start gap-4">
          <div className="w-20 h-20 rounded-[2rem] bg-primary/10 border border-primary/20 flex items-center justify-center text-5xl shadow-lg shadow-primary/20">
            {logoEmoji}
          </div>
          <div className="flex items-center gap-2">
            <h3 className="font-display text-xl font-semibold text-cream">{name}</h3>
            {verificationStatus === "verified" && (
              <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-300 gap-1" aria-label="Vendeur vérifié">
                <ShieldCheck className="w-3 h-3" />
                {tr("vendor.verified")}
              </Badge>
            )}
            {isPremium && (
              <Badge variant="outline" className="bg-card gap-1" aria-label="Boutique Premium">
                <Crown className="w-3 h-3 fill-gold-400 text-gold-400" />
                {tr("vendor.premium")}
              </Badge>
            )}
          </div>
          {city && (
            <p className="text-xs text-sand flex items-center gap-1">
              <Store className="w-3 h-3 shrink-0 text-gold-500" />
              {city}
            </p>
          )}
        </div>

        {/* Stats de confiance */}
        <div className="flex items-center gap-4 text-xs text-sand/80">
          {reviewStats && reviewStats.count > 0 && (
            <span className="flex items-center gap-1.5">
              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
              {reviewStats.avg.toFixed(1)} ({reviewStats.count})
            </span>
          )}
          {productCount > 0 && (
            <span className="flex items-center gap-1.5">
              <PackageIcon className="w-3 h-3 shrink-0" />
              {productCount}
            </span>
          )}
        </div>

        {/* Description */}
        {description && (
          <p className="text-sm text-sand leading-relaxed line-clamp-2">{description}</p>
        )}

        {/* CTA WhatsApp — surcouche de confirmation avant de quitter le site */}
        <div className="mt-4 lg:mt-0 lg:ml-auto flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
          {waHref ? (
            <Button
              onClick={() => setWaConfirmOpen(true)}
              className="inline-flex items-center gap-2 bg-primary text-white px-5 py-3 rounded-xl text-sm font-semibold shadow-lg shadow-primary/30 hover:bg-primary/90 transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              aria-label={`Contacter ${name} sur WhatsApp`}
            >
              <Smartphone className="w-4 h-4" />
              {copied ? "Numéro copié ✅" : tr("vendor.cta")}
              {copied && (
                <span className="ml-1 text-xs text-emerald-400">✅</span>
              )}
            </Button>
          ) : (
            <Button variant="outline" className="px-5 py-3 text-sm font-semibold" disabled>
              {tr("vendor.noContact")}
            </Button>
          )}
          <button
            type="button"
            onClick={() => {
              if (!waDigits) return
              navigator.clipboard.writeText(whatsapp || "")
              setCopied(true)
              setTimeout(() => setCopied(false), 1800)
            }}
            disabled={!waDigits}
            className="w-10 h-10 rounded-lg border border-primary/30 bg-primary/[0.08] text-primary flex items-center justify-center hover:bg-primary/20 transition-colors disabled:opacity-50"
            aria-label="Copier le numéro"
          >
            <CopyIcon className="w-4 h-4" />
          </button>
        </div>

        {/* Surcouche de confirmation WhatsApp */}
        <Dialog open={waConfirmOpen} onOpenChange={setWaConfirmOpen}>
          <DialogContent className="sm:max-w-md text-center space-y-4">
            <DialogHeader className="space-y-1">
              <DialogTitle className="text-lg font-bold">{tr("whatsapp.title")}</DialogTitle>
              <DialogDescription className="text-sm text-muted-foreground">
                {tr("whatsapp.message").replace("{name}", name)}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col sm:flex-row gap-2 justify-center w-full">
              <Button
                asChild
                className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <a href={waHref || undefined} target="_blank" rel="noopener noreferrer">
                  {tr("whatsapp.confirm")}
                  <ExternalLink className="w-4 h-4 ml-1" />
                </a>
              </Button>
              <Button variant="outline" size="sm" onClick={() => setWaConfirmOpen(false)}>
                {tr("whatsapp.cancel")}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <button
          type="button"
          className="mt-4 lg:mt-0 text-xs font-medium text-primary/80 hover:text-gold-400 transition-colors underline-offset-4"
          aria-label={`Voir la boutique de ${name}`}
        >
          {tr("vendor.viewShop")} <ChevronRight className="w-3 h-3 inline ml-1" />
        </button>
      </div>
    </div>
  )
}

function PackageIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M20 6h-8l-1 1H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2" />
      <polyline points="3.29 7 12 12 20.71 7" />
      <line x1="12" y1="17" x2="12" y2="13" />
    </svg>
  )
}

function CopyIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  )
}

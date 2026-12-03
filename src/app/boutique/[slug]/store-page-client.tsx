"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { StoreView } from "@/components/kinshop/store-view"
import { LangProvider } from "@/components/kinshop/lang-context"
import type { PublicConfig } from "@/lib/config-defaults"

interface AuthUser {
  id: string
  name: string
  email: string
  whatsapp: string
}

// P1 — vitrine servie sur une URL propre (/boutique/[slug]) : la page serveur
// porte les métadonnées SEO, ce composant charge la session et la config
// publique puis rend la vitrine interactive existante.
export function StorePageClient({ slug, initialProductId }: { slug: string; initialProductId?: string }) {
  const router = useRouter()
  const [authUser, setAuthUser] = useState<AuthUser | null>(null)
  const [config, setConfig] = useState<PublicConfig>({})
  const [defaultRateFC, setDefaultRateFC] = useState<number | undefined>(undefined)

  const refreshMe = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" })
      const data = (await res.json()) as { user: AuthUser | null }
      setAuthUser(data.user ?? null)
    } catch {
      // visiteur anonyme : la vitrine reste consultable
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      await Promise.all([
        refreshMe(),
        fetch("/api/platform", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (cancelled || !data) return
            if (typeof data.defaultRateFC === "number" && data.defaultRateFC > 0) {
              setDefaultRateFC(data.defaultRateFC)
            }
            if (data.config && typeof data.config === "object") setConfig(data.config)
          })
          .catch(() => {}),
      ])
    })()
    return () => {
      cancelled = true
    }
  }, [refreshMe])

  return (
    <LangProvider>
      <StoreView
        slug={slug}
        onBack={() => router.push("/")}
        platformRate={defaultRateFC}
        config={config}
        authUser={authUser}
        onAuthed={refreshMe}
        initialProductId={initialProductId}
      />
    </LangProvider>
  )
}

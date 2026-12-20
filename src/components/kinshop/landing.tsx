"use client"

import Image from "next/image"
import { motion } from "framer-motion"
import {
  Crown,
  ShoppingBag,
  MessageCircle,
  ArrowRight,
  Smartphone,
  Package,
  BarChart3,
  Share2,
  Coins,
  CheckCircle2,
  Store,
  MapPin,
  Sparkles,
  Eye,
  FileText,
  Receipt,
  LogIn,
  LogOut,
} from "lucide-react"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { configNum, configStr, type PublicConfig } from "@/lib/config-defaults"
import { MarketplaceHome } from "@/components/kinshop/marketplace-home"
import { VendorBlock } from "@/components/kinshop/vendor-block"
import { buildWhatsAppLink, formatPhoneDisplay } from "@/lib/kinshop"
import { LangProvider, LangSwitch, useLang } from "@/components/kinshop/lang-context"

interface LandingProps {
  /** Utilisateur connecté (session serveur) — null = visiteur */
  user: { id: string; name: string; email: string } | null
  /** Boutique de l'utilisateur connecté (null si visiteur ou compte sans boutique) */
  userStore: { slug: string; name: string; logoEmoji: string } | null
  onCreateStore: () => void
  onAuth: (mode: "login" | "register", next?: "create" | "dashboard") => void
  onLogout: () => void
  onDemo: () => void
  onOpenDashboard: (slug: string) => void
  onCvExpress: () => void
  /** V10 — Ouvrir une boutique du marketplace (optionnel : mode domaine) */
  onOpenStore?: (slug: string) => void
  /** Bandeau d'annonce globale défini dans la console d'administration (vide = aucun) */
  announcement?: string
  /** V9 — Configuration dynamique (feature flags, contenus, paiements, prix premium) */
  config?: PublicConfig
}

const reveal = {
  initial: { opacity: 0, y: 22 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" },
}

export function Landing(props: LandingProps) {
  // Vague 2 i18n : le choix FR/EN vit dans un contexte client (cookie kinshop_lang) ;
  // le rendu serveur initial reste en français (zéro mismatch d'hydratation).
  return (
    <LangProvider>
      <LandingInner {...props} />
    </LangProvider>
  )
}

function LandingInner({ user, userStore, onCreateStore, onAuth, onLogout, onDemo, onOpenDashboard, onCvExpress, onOpenStore, announcement = "", config = {} }: LandingProps) {
  const { tr } = useLang()
  // V9 — Feature flags & contenus administrables (fallbacks = valeurs par défaut)
  const cvEnabled = config["feature.cvExpress"] !== false
  const invoicesEnabled = config["feature.invoices"] !== false
  const demoEnabled = config["feature.demoStore"] !== false
  const footerTagline = configStr(config, "content.footerTagline")
  const supportWhatsapp = configStr(config, "general.supportWhatsapp")
  const premiumPrice = configNum(config, "plan.premium.priceUSD") || 3
  const activePayments = [
    { id: "mpesa", label: configStr(config, "payment.mpesa.label") || "M-Pesa", cls: "border-red-500/50 bg-red-500/10 text-red-300" },
    { id: "airtel", label: configStr(config, "payment.airtel.label") || "Airtel Money", cls: "border-red-600/50 bg-red-600/10 text-red-300" },
    { id: "orange", label: configStr(config, "payment.orange.label") || "Orange Money", cls: "border-orange-500/50 bg-orange-500/10 text-orange-300" },
    { id: "cash", label: configStr(config, "payment.cash.label") || tr("pay.cash"), cls: "border-primary/30 bg-primary/10 text-gold-200" },
  ].filter((p) => config[`payment.${p.id}.enabled`] !== false)

  return (
    <div className="brand-night min-h-screen flex flex-col">
      {/* Skip to content (a11y) */}
      <a
        href="#catalogue-anchor"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-primary focus:text-primary-foreground focus:rounded-lg"
      >
        Passer au contenu principal
      </a>
      {/* Bandeau d'annonce globale (console admin) */}
      {announcement && (
        <div className="bg-primary/10 border-b border-primary/25 text-gold-100 text-sm px-4 py-2.5 text-center font-medium">
          📣 {announcement}
        </div>
      )}

      {/* Header sticky */}
      <header className="sticky top-0 z-40 border-b border-primary/15 bg-[#0a0a0b]/80 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <a href="#top" className="flex items-center gap-2.5 group">
            <span className="crown-tile w-9 h-9 rounded-xl flex items-center justify-center">
              <Crown className="w-5 h-5" strokeWidth={1.8} />
            </span>
            <span className="font-display text-xl tracking-[0.14em] text-cream">
              KIN<span className="gold-text">SHOP</span>
            </span>
          </a>
          <nav className="hidden md:flex items-center gap-7 text-sm font-ui">
            <a href="#comment" className="text-sand hover:text-gold-200 transition-colors">{tr("nav.how")}</a>
            <a href="#fonctions" className="text-sand hover:text-gold-200 transition-colors">{tr("nav.features")}</a>
            <a href="#tarifs" className="text-sand hover:text-gold-200 transition-colors">{tr("nav.pricing")}</a>
          </nav>
          <div className="flex items-center gap-2 shrink-0">
            <LangSwitch />
            {user ? (
              <>
                {userStore && (
                  <button onClick={() => onOpenDashboard(userStore.slug)} aria-label={tr("hdr.dashboard")} className="btn-outline-gold px-3.5! py-2!">
                    <BarChart3 className="w-4 h-4" />
                    <span className="hidden sm:inline">{tr("hdr.dashboard")}</span>
                  </button>
                )}
                <button onClick={onLogout} aria-label={tr("hdr.logout")} className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-sand hover:text-gold-200 transition-colors">
                  <LogOut className="w-4 h-4" />
                  <span className="hidden sm:inline">{tr("hdr.logout")}</span>
                </button>
              </>
            ) : (
              <button onClick={() => onAuth("login", "dashboard")} className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sand hover:text-gold-200 transition-colors">
                <LogIn className="w-4 h-4" />
                <span className="hidden sm:inline">{tr("hdr.login")}</span>
              </button>
            )}
            <button onClick={userStore ? () => onOpenDashboard(userStore.slug) : onCreateStore} className="btn-gold px-4! py-2.5! text-[11px]!">
              {userStore ? (
                <>
                  <BarChart3 className="w-4 h-4" />
                  <span className="hidden sm:inline">{tr("hdr.myShop")}</span>
                </>
              ) : (
                <>
                  {tr("hdr.createShort")}<span className="hidden sm:inline">&nbsp;{tr("hdr.createLong")}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* HERO */}
        <section className="hero-shell overflow-hidden">
          <div className="hero-grid" aria-hidden="true" />
          <div className="hero-aura w-[420px] h-[420px] -top-32 -right-24" aria-hidden="true" />
          <div className="hero-aura w-[300px] h-[300px] bottom-0 -left-24 opacity-60" aria-hidden="true" />
          <Crown className="pointer-events-none absolute -right-10 top-24 w-[520px] h-[520px] text-primary/[0.04] hidden lg:block" aria-hidden="true" />

          <div className="max-w-6xl mx-auto px-4 py-14 md:py-24 grid lg:grid-cols-2 gap-12 items-center relative">
            <div className="space-y-7">
              <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }}>
                <span className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/[0.07] px-4 py-2">
                  <Sparkles className="w-3.5 h-3.5 text-gold-300" />
                  <span className="eyebrow-gold text-[0.6rem]! tracking-[0.24em]!">{tr("hero.badge")}</span>
                </span>
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.08 }}
                className="font-display text-4xl md:text-5xl lg:text-[3.6rem] font-semibold leading-[1.08] text-cream"
              >
                {tr("hero.h1a")}{" "}
                <span className="gold-text">{tr("hero.h1b")}</span>{" "}
                {tr("hero.h1c")}
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.16 }}
                className="text-lg text-sand max-w-xl leading-relaxed"
              >
                {tr("hero.p1")}
                <strong className="text-cream">M-Pesa</strong>{tr("hero.sep")}
                <strong className="text-cream">Airtel Money</strong>{tr("hero.or")}{" "}
                <strong className="text-cream">Orange Money</strong>
                {tr("hero.pEnd")}
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.24 }}
                className="flex flex-col sm:flex-row gap-3"
              >
                <button onClick={userStore ? () => onOpenDashboard(userStore.slug) : onCreateStore} className="btn-gold text-xs!">
                  <Store className="w-4 h-4" />
                  {userStore ? tr("cta.manage") : tr("cta.createFree")}
                </button>
                {demoEnabled && (
                  <button onClick={onDemo} className="btn-outline-gold text-xs!">
                    <Eye className="w-4 h-4" />
                    {tr("cta.demo")}
                  </button>
                )}
              </motion.div>

              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.55, delay: 0.36 }}
                className="flex flex-wrap gap-x-10 gap-y-4 pt-2"
              >
                {([
                  { v: "0 FC", k: "stat.create" },
                  { v: "5 min", k: "stat.online" },
                  { v: "3×", k: "stat.mm" },
                ] as const).map((s) => (
                  <div key={s.k}>
                    <p className="font-display text-2xl font-bold gold-text">{s.v}</p>
                    <p className="text-xs text-sand">{tr(s.k)}</p>
                  </div>
                ))}
              </motion.div>
            </div>

            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="relative"
            >
              <div className="absolute -inset-6 rounded-[2rem] bg-primary/10 blur-2xl" aria-hidden="true" />
              <div className="relative rounded-[1.6rem] overflow-hidden border border-primary/25 bg-ink-2 shadow-[0_40px_120px_-50px_rgba(217,169,40,0.55)]">
                <Image
                  src="/images/hero-kinshop.png"
                  alt={tr("hero.imgAlt")}
                  width={1344}
                  height={768}
                  priority
                  className="w-full h-auto object-cover [filter:sepia(.22)_saturate(.92)_contrast(1.04)]"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0a0a0b]/30 via-transparent to-primary/[0.05]" aria-hidden="true" />
              </div>
              <div className="float-soft absolute -bottom-5 -left-2 md:left-6 glass-card rounded-2xl! px-4 py-3 flex items-center gap-3">
                <div className="w-9 h-9 rounded-full gold-tile">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-cream">{tr("float.order")}</p>
                  <p className="text-xs text-sand">2 × Pagne wax • 68 400 FC</p>
                </div>
                <CheckCircle2 className="w-5 h-5 text-gold-300 ml-1" />
              </div>
            </motion.div>
          </div>
        </section>

        {/* Bandeau slogan — marquee */}
        <div className="border-y border-primary/15 bg-[#0b0a07] marquee">
          <div className="marquee-track py-3" aria-hidden="true">
            {[0, 1].map((dup) => (
              <div key={dup} className="flex shrink-0">
                {Array.from({ length: 6 }).map((_, i) => (
                  <span key={i} className="flex items-center gap-6 px-6 font-ui text-[0.7rem] font-semibold uppercase tracking-[0.42em] text-gold-500/80">
                    {tr("brand.tagline")}
                    <span className="text-gold-400/60">✦</span>
                    KinShop
                    <span className="text-gold-400/60">✦</span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* Paiements */}
        <section className="border-b border-primary/10 bg-[#0c0b09]">
          <div className="max-w-6xl mx-auto px-4 py-6 flex flex-wrap items-center justify-center gap-3">
            <span className="text-sm text-sand mr-2">{tr("pay.accept")}</span>
            {activePayments.map((p) => (
              <span key={p.id} className={`px-4 py-1.5 rounded-full text-sm font-ui font-medium border ${p.cls}`}>
                {p.label}
              </span>
            ))}
          </div>
        </section>

        {/* Problème → Solution */}
        <section className="max-w-6xl mx-auto px-4 py-16 md:py-24">
          <div className="text-center space-y-4 mb-12">
            <p className="eyebrow-gold">{tr("eyebrow.problem")}</p>
            <h2 className="font-display text-3xl md:text-4xl font-semibold text-cream">
              {tr("pb.title")}
            </h2>
            <p className="text-sand max-w-2xl mx-auto">{tr("pb.body")}</p>
          </div>
          <div className="grid md:grid-cols-3 gap-5">
            {[
              { before: tr("pb.b1"), after: tr("pb.a1"), icon: <Package className="w-6 h-6" /> },
              { before: tr("pb.b2"), after: tr("pb.a2"), icon: <ShoppingBag className="w-6 h-6" /> },
              { before: tr("pb.b3"), after: tr("pb.a3"), icon: <Coins className="w-6 h-6" /> },
            ].map((item, i) => (
              <motion.div key={i} {...reveal} transition={{ duration: 0.45, delay: i * 0.08 }}>
                <div className="glass-card h-full p-6 space-y-5">
                  <div className="w-12 h-12 gold-tile">{item.icon}</div>
                  <div className="space-y-2 text-sm">
                    <p className="text-sand/70 line-through decoration-red-500/60">{item.before}</p>
                    <p className="font-semibold text-cream flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-gold-300 mt-0.5 shrink-0" />
                      {item.after}
                    </p>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Comment ça marche */}
        <section id="comment" className="border-y border-primary/10 bg-[#0b0a08]">
          <div className="max-w-6xl mx-auto px-4 py-16 md:py-24">
            <div className="text-center space-y-4 mb-12">
              <span className="inline-flex items-center rounded-full border border-primary/30 bg-primary/[0.07] px-4 py-1.5 eyebrow-gold text-[0.64rem]!">
                {tr("how.badge")}
              </span>
              <h2 className="font-display text-3xl md:text-4xl font-semibold text-cream">{tr("how.title")}</h2>
            </div>
            <div className="grid md:grid-cols-3 gap-6">
              {[
                { step: 1, title: tr("how.s1t"), desc: tr("how.s1d"), icon: <Store className="w-7 h-7" /> },
                { step: 2, title: tr("how.s2t"), desc: tr("how.s2d"), icon: <Package className="w-7 h-7" /> },
                { step: 3, title: tr("how.s3t"), desc: tr("how.s3d"), icon: <Share2 className="w-7 h-7" /> },
              ].map((s, i) => (
                <motion.div key={s.step} {...reveal} transition={{ duration: 0.45, delay: i * 0.1 }}>
                  <div className="glass-card relative h-full p-7">
                    <span className="font-display absolute right-5 top-3 text-6xl font-extrabold gold-text opacity-25 select-none" aria-hidden="true">
                      0{s.step}
                    </span>
                    <div className="pt-2 space-y-4 relative">
                      <div className="w-14 h-14 gold-tile">{s.icon}</div>
                      <h3 className="font-display text-xl font-semibold text-cream">{s.title}</h3>
                      <p className="text-sm text-sand">{s.desc}</p>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Fonctionnalités */}
        <section id="fonctions" className="max-w-6xl mx-auto px-4 py-16 md:py-24">
          <div className="text-center space-y-4 mb-12">
            <p className="eyebrow-gold">{tr("eyebrow.features")}</p>
            <h2 className="font-display text-3xl md:text-4xl font-semibold text-cream">{tr("ft.title")}</h2>
            <p className="text-sand">{tr("ft.sub")}</p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              { icon: <Smartphone className="w-5 h-5" />, title: tr("ft.f1t"), desc: tr("ft.f1d") },
              { icon: <MessageCircle className="w-5 h-5" />, title: tr("ft.f2t"), desc: tr("ft.f2d") },
              { icon: <Coins className="w-5 h-5" />, title: tr("ft.f3t"), desc: tr("ft.f3d") },
              { icon: <ShoppingBag className="w-5 h-5" />, title: tr("ft.f4t"), desc: tr("ft.f4d") },
              { icon: <BarChart3 className="w-5 h-5" />, title: tr("ft.f5t"), desc: tr("ft.f5d") },
              { icon: <Share2 className="w-5 h-5" />, title: tr("ft.f6t"), desc: tr("ft.f6d") },
            ].map((f, i) => (
              <motion.div key={i} {...reveal} transition={{ duration: 0.4, delay: i * 0.06 }}>
                <div className="glass-card h-full p-5 flex gap-4">
                  <div className="w-10 h-10 shrink-0 gold-tile">{f.icon}</div>
                  <div>
                    <h3 className="font-semibold text-cream mb-1">{f.title}</h3>
                    <p className="text-sm text-sand">{f.desc}</p>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </section>

        {/* V10 — Marketplace : sponsorisés (Boost), populaires (visites réelles), nouveautés */}
        <MarketplaceHome onOpenStore={onOpenStore ?? (() => {})} />

        {/* Démo (masquée si fonctionnalité désactivée par l'admin) */}
        {demoEnabled && (
          <section className="max-w-6xl mx-auto px-4 pb-16 md:pb-24">
            <motion.div {...reveal} transition={{ duration: 0.45 }}>
              <div className="glass-card overflow-hidden p-8 md:p-10 flex flex-col md:flex-row items-center gap-8 !border-primary/30!">
                <div className="text-7xl">🥑</div>
                <div className="flex-1 text-center md:text-left space-y-2">
                  <h3 className="font-display text-2xl font-semibold text-cream">{tr("demo.title")}</h3>
                  <p className="text-sand">{tr("demo.body")}</p>
                </div>
                <button onClick={onDemo} className="btn-gold shrink-0 text-xs!">
                  {tr("demo.cta")}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          </section>
        )}

        {/* Outils gratuits (V3) */}
        <section className="max-w-6xl mx-auto px-4 pb-16 md:pb-24">
          <div className="text-center space-y-4 mb-10">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/[0.07] px-4 py-1.5">
              <Sparkles className="w-3.5 h-3.5 text-gold-300" />
              <span className="eyebrow-gold text-[0.64rem]!">{tr("tools.badge")}</span>
            </span>
            <h2 className="font-display text-3xl md:text-4xl font-semibold text-cream">{tr("tools.title")}</h2>
            <p className="text-sand max-w-2xl mx-auto">{tr("tools.body")}</p>
          </div>
          <div className="grid md:grid-cols-2 gap-5">
            {cvEnabled && (
              <motion.div {...reveal} transition={{ duration: 0.45 }}>
                <div className="glass-card h-full p-6 md:p-8 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="w-14 h-14 gold-tile">
                      <FileText className="w-7 h-7" />
                    </div>
                    <span className="rounded-full bg-primary/15 border border-primary/40 px-3 py-1 text-[11px] font-ui font-semibold uppercase tracking-wider text-gold-200">
                      {tr("cv.free")}
                    </span>
                  </div>
                  <h3 className="text-xl font-display font-semibold text-cream">CV Express RDC 🇨🇩</h3>
                  <p className="text-sm text-sand">{tr("cv.body")}</p>
                  <ul className="text-sm space-y-1.5 text-cream/90">
                    <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-gold-300 shrink-0" /> {tr("cv.li1")}</li>
                    <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-gold-300 shrink-0" /> {tr("cv.li2")}</li>
                    <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-gold-300 shrink-0" /> {tr("cv.li3")}</li>
                  </ul>
                  <button onClick={onCvExpress} className="btn-gold w-full sm:w-auto text-xs!">
                    <FileText className="w-4 h-4" />
                    {tr("cv.cta")}
                  </button>
                </div>
              </motion.div>
            )}
            {invoicesEnabled && (
              <motion.div {...reveal} transition={{ duration: 0.45, delay: 0.08 }}>
                <div className="glass-card h-full p-6 md:p-8 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="w-14 h-14 gold-tile">
                      <Receipt className="w-7 h-7" />
                    </div>
                    <span className="rounded-full bg-emerald-500/15 border border-emerald-500/40 px-3 py-1 text-[11px] font-ui font-semibold uppercase tracking-wider text-emerald-300">
                      {tr("kf.badge")}
                    </span>
                  </div>
                  <h3 className="text-xl font-display font-semibold text-cream">KinFacture 🧾</h3>
                  <p className="text-sm text-sand">{tr("kf.body")}</p>
                  <ul className="text-sm space-y-1.5 text-cream/90">
                    <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-gold-300 shrink-0" /> {tr("kf.li1")}</li>
                    <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-gold-300 shrink-0" /> {tr("kf.li2")}</li>
                    <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-gold-300 shrink-0" /> {tr("kf.li3")}</li>
                  </ul>
                  <button
                    onClick={() => (userStore ? onOpenDashboard(userStore.slug) : onCreateStore())}
                    className="btn-outline-gold w-full sm:w-auto text-xs!"
                  >
                    <Receipt className="w-4 h-4" />
                    {userStore ? tr("kf.ctaIn") : tr("kf.ctaCreate")}
                  </button>
                </div>
              </motion.div>
            )}
          </div>
        </section>

        {/* Témoignages */}
        <section className="border-y border-primary/10 bg-[#0b0a08]">
          <div className="max-w-6xl mx-auto px-4 py-16">
            <div className="grid md:grid-cols-3 gap-5">
              {[
                { name: "Maman Ngo", shop: "Boutique Maman Ngo, Gombe", text: tr("tm1") },
                { name: "Jean-Marc", shop: "JM Électronique, Limete", text: tr("tm2") },
                { name: "Chantal", shop: "Beauty Zen, Ngaliema", text: tr("tm3") },
              ].map((t, i) => (
                <motion.div key={i} {...reveal} transition={{ duration: 0.4, delay: i * 0.08 }}>
                  <div className="glass-card h-full p-6 space-y-4">
                    <div className="flex gap-1 text-gold-300 text-lg">★★★★★</div>
                    <p className="text-sm italic text-cream/90">{tr("tm.open")}{t.text}{tr("tm.close")}</p>
                    <div>
                      <p className="font-semibold text-sm text-cream">{t.name}</p>
                      <p className="text-xs text-sand flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> {t.shop}
                      </p>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Vendor en vedette (Lot C) */}
        <section className="max-w-6xl mx-auto px-4 py-16 md:py-24">
          <div className="text-center space-y-4 mb-12">
            <span className="inline-flex items-center rounded-full border border-primary/30 bg-primary/[0.07] px-4 py-1.5 eyebrow-gold text-[0.64rem]!">
              {tr("eyebrow.features")}
            </span>
            <h2 className="font-display text-3xl md:text-4xl font-semibold text-cream">
              Une boutique qui inspire confiance
            </h2>
            <p className="text-sand max-w-2xl mx-auto">
              Découvrez un exemple de vitrine KinShop : identité, badge de confiance, avis et contact WhatsApp en un clic.
            </p>
          </div>
          <div className="lg:max-w-3xl mx-auto">
            <VendorBlock
              name="Maman Ngo Boutique"
              logoEmoji="🛍️"
              city="Gombe, Kinshasa"
              description="Pagne wax, tissus africains et accessoires de mode pour femmes et enfants. Livraison rapide à Kinshasa et dans toute la RDC."
              whatsapp="+243810000000"
              verificationStatus="verified"
              isPremium={true}
              reviewStats={{ avg: 4.8, count: 32 }}
              productCount={14}
            />
          </div>
        </section>

        {/* Tarifs / FAQ */}
        <section id="tarifs" className="max-w-3xl mx-auto px-4 py-16 md:py-24">
          <div className="text-center space-y-4 mb-10">
            <p className="eyebrow-gold">{tr("eyebrow.faq")}</p>
            <h2 className="font-display text-3xl md:text-4xl font-semibold text-cream">{tr("faq.title")}</h2>
            <p className="text-sand">{tr("faq.sub")}</p>
          </div>
          <Accordion type="single" collapsible className="space-y-3">
            {[
              { q: tr("faq.q1"), a: tr("faq.a1").replace("{price}", String(premiumPrice)) },
              { q: tr("faq.q2"), a: tr("faq.a2") },
              { q: tr("faq.q3"), a: tr("faq.a3") },
              { q: tr("faq.q4"), a: tr("faq.a4") },
            ].map((f, i) => (
              <AccordionItem key={i} value={`item-${i}`} className="glass-card !border-primary/15 rounded-2xl px-5">
                <AccordionTrigger className="font-semibold text-base text-cream hover:no-underline">
                  {f.q}
                </AccordionTrigger>
                <AccordionContent className="text-sand pb-4">
                  {f.a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </section>

        {/* CTA final */}
        <section className="max-w-6xl mx-auto px-4 pb-16">
          <div className="cta-gold rounded-[1.75rem] p-10 md:p-14 text-center space-y-5 relative">
            <div className="absolute -top-10 -right-10 w-56 h-56 rounded-full bg-white/25 blur-3xl" aria-hidden="true" />
            <h2 className="font-display text-3xl md:text-4xl font-bold relative">{tr("ctaF.title")}</h2>
            <p className="text-[#3a2a08]/90 max-w-xl mx-auto relative font-medium">{tr("ctaF.body")}</p>
            <button
              onClick={onCreateStore}
              className="relative inline-flex items-center justify-center gap-2 rounded-full bg-[#141006] px-7 py-3.5 font-ui text-xs font-bold uppercase tracking-[0.12em] text-gold-200 shadow-xl transition-colors hover:bg-[#1e170a]"
            >
              <Store className="w-5 h-5" />
              {tr("ctaF.btn")}
            </button>
          </div>
        </section>
      </main>

      {/* Footer sticky (Lot C — enrichi) */}
      <footer className="mt-auto border-t border-primary/15 bg-[#080807]">
        <div className="max-w-6xl mx-auto px-4 py-12">
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-8 mb-8">
            <div className="col-span-2 lg:col-span-3">
              <div className="flex items-center gap-2.5 mb-3">
                <span className="crown-tile w-8 h-8 rounded-lg flex items-center justify-center">
                  <Crown className="w-4 h-4" strokeWidth={1.8} />
                </span>
                <span className="font-display tracking-[0.14em] text-cream">
                  KIN<span className="gold-text">SHOP</span>
                </span>
              </div>
              <p className="text-sm text-sand leading-relaxed">
                {footerTagline || tr("footer.tagline")}
              </p>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-primary/50 mb-3">
                Boutique
              </p>
              <ul className="space-y-2">
                <li>
                  <a href="#comment" className="text-sm text-sand/80 hover:text-gold-300 transition-colors">
                    {tr("footer.link.how")}
                  </a>
                </li>
                <li>
                  <a href="#tarifs" className="text-sm text-sand/80 hover:text-gold-300 transition-colors">
                    {tr("footer.link.pricing")}
                  </a>
                </li>
                <li>
                  <a href="#tarifs" className="text-sm text-sand/80 hover:text-gold-300 transition-colors">
                    {tr("footer.link.faq")}
                  </a>
                </li>
              </ul>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-primary/50 mb-3">
                Legal
              </p>
              <ul className="space-y-2">
                <li>
                  <a href="#" className="text-sm text-sand/80 hover:text-gold-300 transition-colors">
                    {tr("footer.link.terms")}
                  </a>
                </li>
                <li>
                  <a href="#" className="text-sm text-sand/80 hover:text-gold-300 transition-colors">
                    {tr("footer.link.privacy")}
                  </a>
                </li>
              </ul>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-primary/50 mb-3">
                Contact
              </p>
              <ul className="space-y-2">
                {supportWhatsapp && (
                  <li>
                    <a
                      href={buildWhatsAppLink(supportWhatsapp, tr("footer.waMsg"))}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 text-sm text-gold-300 hover:text-gold-100 transition-colors"
                    >
                      💬 {formatPhoneDisplay(supportWhatsapp)}
                    </a>
                  </li>
                )}
                <li>
                  <button
                    onClick={onCreateStore}
                    className="flex items-center gap-2 w-full text-sm text-gold-300 hover:text-gold-100 transition-colors"
                  >
                    <Store className="w-4 h-4" />
                    {tr("footer.createShop")}
                  </button>
                </li>
              </ul>
            </div>
          </div>
          <div className="border-t border-primary/15 pt-8 flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className="text-xs text-sand/70">{tr("footer.copy")}</p>
            <div className="flex items-center gap-4 text-xs text-sand/60">
              <span>🇨🇩</span>
              <span>RDC — Kinshasa</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}

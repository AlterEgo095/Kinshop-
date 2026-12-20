"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { motion } from "framer-motion"
import {
  ArrowLeft,
  BarChart3,
  Banknote,
  Bell,
  BellRing,
  CheckCircle2,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Images,
  Loader2,
  Lock,
  Megaphone,
  MessageCircle,
  Package,
  Percent,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
  Settings,
  Share2,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Star,
  Store,
  TicketPercent,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy,
  Truck,
  Users,
  UserCheck,
  XCircle,
  PackageCheck,
  LogOut,
} from "lucide-react"
import { toast } from "sonner"
import { OrderWorkflowControls, StoreCategoriesManager, BoostPanel } from "@/components/kinshop/dashboard-marketplace"
import { DashboardWallet } from "@/components/kinshop/dashboard-wallet"
import { Skeleton } from "@/components/ui/skeleton"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  PAYMENT_LABELS,
  STORE_EMOJIS,
  buildWhatsAppLink,
  couponCondition,
  formatFC,
  formatPhoneDisplay,
  formatUSD,
  normalizePhone,
  normalizeSpecs,
  timeAgo,
  usdToFC,
  type CouponData,
  type CouponType,
  type DeliveryZoneData,
  type NotificationData,
  type OrderData,
  type OrderItem,
  type OrderStatus,
  type PaymentMethod,
  type ProductData,
  type ProductSpec,
  type ReviewData,
  type StoreCategoryData,
  type StoreData,
  type VendorStats,
} from "@/lib/kinshop"
// LOT 2 — retrait différencié : le vendeur choisit le type de chaque option
// (livraison ou point de retrait) ; les libellés viennent du vocabulaire central.
import {
  DELIVERY_KINDS,
  DELIVERY_KIND_LABELS,
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  REFUND_METHOD_LABELS,
  REFUND_STATUS_LABELS,
} from "@/lib/order-workflow"
import { isPremiumActive, planOf, PLANS } from "@/lib/plans"
import { StatusStudio } from "@/components/kinshop/status-studio"
import { LangSwitch } from "@/components/kinshop/lang-context"
import { ProductImagesEditor } from "@/components/kinshop/product-images-editor"
import { ProductDescriptionEditor } from "@/components/kinshop/product-description-editor"
import {
  StorefrontCardPreview,
  StorefrontDetailPreview,
  type StorefrontPreviewData,
} from "@/components/kinshop/product-storefront-preview"
import {
  buildInvoiceMessage,
  INVOICE_STATUS_LABELS,
  type InvoiceData,
  type InvoiceItem,
  type InvoiceStatus,
} from "@/lib/kinfacture"
import { configList, type PublicConfig } from "@/lib/config-defaults"
import {
  InvoiceCanvas,
  downloadInvoicePNG,
  exportInvoicePDF,
  shareInvoiceCanvas,
} from "@/components/kinshop/invoice-canvas"

interface DashboardProps {
  slug: string
  onBack: () => void
  onViewStore: (slug: string) => void
  /** Taux FC/$ plateforme (polling root) — un changement déclenche une synchronisation silencieuse */
  platformRate?: number
  /** V8 — Déconnexion (session serveur) */
  onLogout?: () => void
  /** V9 — Configuration dynamique (catégories administrables, feature flags) */
  config?: PublicConfig
}

const STATUS_CONFIG: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline"; className: string }> = {
  new: { label: "Nouvelle", variant: "outline", className: "bg-amber-100 text-amber-800 border-amber-300" },
  paid: { label: "Payée en ligne", variant: "outline", className: "bg-emerald-50 text-emerald-700 border-emerald-400" },
  confirmed: { label: "Confirmée", variant: "outline", className: "bg-emerald-100 text-emerald-800 border-emerald-300" },
  processing: { label: "En préparation", variant: "outline", className: "bg-sky-100 text-sky-800 border-sky-300" },
  ready: { label: "Prête", variant: "outline", className: "bg-violet-100 text-violet-800 border-violet-300" },
  ready_for_pickup: { label: "Prête au retrait", variant: "outline", className: "bg-fuchsia-100 text-fuchsia-800 border-fuchsia-300" },
  out_for_delivery: { label: "En livraison", variant: "outline", className: "bg-indigo-100 text-indigo-800 border-indigo-300" },
  delivered: { label: "Livrée", variant: "default", className: "bg-emerald-600 text-white border-emerald-600" },
  cancelled: { label: "Annulée", variant: "destructive", className: "" },
  returned: { label: "Retournée", variant: "outline", className: "bg-orange-100 text-orange-800 border-orange-300" },
  refunded: { label: "Remboursée", variant: "outline", className: "bg-zinc-200 text-zinc-700 border-zinc-300" },
  disputed: { label: "En litige", variant: "destructive", className: "" },
}

interface RefundRow {
  id: string
  orderId: string
  amountUSD: number
  method: string
  reason: string
  status: string
  requestedByType: string
  reference?: string | null
  createdAt: string
  order?: {
    ref: string
    customerName: string
    status: string
    totalUSD: number
    totalFC: number
    paymentStatus: string
  }
}

interface OrdersSummary {
  count: number
  newCount: number
  revenueFC: number
  revenueUSD: number
  byStatus: Record<string, number>
}

interface CustomerRow {
  phone: string
  name: string
  email: string
  notes: string
  tags: string[]
  ordersCount: number
  spentUSD: number
  spentFC: number
  firstOrderAt: string | null
  lastOrderAt: string | null
}

export function Dashboard({ slug, onBack, onViewStore, platformRate, onLogout, config = {} }: DashboardProps) {
  // V9 — Catégories dynamiques (console admin → Configuration · Catalogue)
  const categories = useMemo(() => {
    const list = configList(config, "catalog.categories")
    return list.length > 0 ? list : ["Divers"]
  }, [config])

  const [store, setStore] = useState<StoreData | null>(null)
  const [products, setProducts] = useState<ProductData[]>([])
  const [orders, setOrders] = useState<OrderData[]>([])
  // B1 — pagination + KPI serveur (le CA ne dépend plus de la fenêtre chargée)
  const [ordersSummary, setOrdersSummary] = useState<OrdersSummary | null>(null)
  const [ordersTotal, setOrdersTotal] = useState(0)
  const [ordersPage, setOrdersPage] = useState(1)
  const [ordersLoadingMore, setOrdersLoadingMore] = useState(false)
  // P1 — recherche/filtre commandes (appliqués côté serveur, ref pour ne pas
  // recréer loadOrders à chaque frappe)
  const orderFiltersRef = useRef<{ status: string; q: string }>({ status: "all", q: "" })
  const [orderSearch, setOrderSearch] = useState("")
  const [orderStatus, setOrderStatus] = useState("all")
  // B2 — remboursements (demande vendeur → décision admin)
  const [refunds, setRefunds] = useState<RefundRow[]>([])
  const [refundTarget, setRefundTarget] = useState<OrderData | null>(null)
  const [refundReason, setRefundReason] = useState("")
  const [refundAmount, setRefundAmount] = useState("")
  const [refundMethod, setRefundMethod] = useState("mobile_money")
  const [refundBusy, setRefundBusy] = useState(false)
  // P1 CRM — clients (fiches + agrégats calculés serveur)
  const [customers, setCustomers] = useState<CustomerRow[]>([])
  const [customerSearch, setCustomerSearch] = useState("")
  const [customerTarget, setCustomerTarget] = useState<CustomerRow | null>(null)
  const [cName, setCName] = useState("")
  const [cEmail, setCEmail] = useState("")
  const [cTags, setCTags] = useState("")
  const [cNotes, setCNotes] = useState("")
  const [customerSaving, setCustomerSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  // P5 (F5-2) — demande de vérification
  const [verifyBusy, setVerifyBusy] = useState(false)

  // Dialogues
  const [addOpen, setAddOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<ProductData | null>(null)

  // Formulaire produit
  const [pName, setPName] = useState("")
  const [pEmoji, setPEmoji] = useState("📦")
  const [pPrice, setPPrice] = useState("")
  const [pCategory, setPCategory] = useState("Divers")
  // P2 — catégorie structurée de boutique (rattachement produit → navigation vitrine)
  const [storeCats, setStoreCats] = useState<StoreCategoryData[]>([])
  const [pStoreCatId, setPStoreCatId] = useState("")
  const [pImages, setPImages] = useState<string[]>([])
  // Mission Premium — présentation commerciale (description + caractéristiques)
  const [pDesc, setPDesc] = useState("")
  const [pSpecs, setPSpecs] = useState<ProductSpec[]>([])
  const [previewAdd, setPreviewAdd] = useState(false)
  const [adding, setAdding] = useState(false)

  // V4 — Édition produit (galerie multi-photos)
  const [editTarget, setEditTarget] = useState<ProductData | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [editName, setEditName] = useState("")
  const [editEmoji, setEditEmoji] = useState("📦")
  const [editPrice, setEditPrice] = useState("")
  const [editCategory, setEditCategory] = useState("Divers")
  const [editStoreCatId, setEditStoreCatId] = useState("")
  const [editStock, setEditStock] = useState("99")
  const [editImages, setEditImages] = useState<string[]>([])
  // Mission Premium — présentation commerciale (édition)
  const [editDesc, setEditDesc] = useState("")
  const [editSpecs, setEditSpecs] = useState<ProductSpec[]>([])
  const [previewEdit, setPreviewEdit] = useState(false)
  const [savingEdit, setSavingEdit] = useState(false)
  // LOT 1 — publication en cours (anti double-clic sur l'interrupteur vitrine)
  const [busyPublishId, setBusyPublishId] = useState("")

  // Réglages
  const [sName, setSName] = useState("")
  const [sDesc, setSDesc] = useState("")
  const [sSlogan, setSSlogan] = useState("")
  const [sPhone, setSPhone] = useState("")
  const [sCity, setSCity] = useState("")
  const [sEmoji, setSEmoji] = useState("🛍️")
  const [sTheme, setSTheme] = useState("emerald")
  const [sRate, setSRate] = useState("")
  const [savingSettings, setSavingSettings] = useState(false)
  const [pausing, setPausing] = useState(false)
  const [copied, setCopied] = useState(false)
  // P1 — erreurs de chargement visibles + « Réessayer » (plus de catch silencieux).
  // loadError stocke { status, message, detail } pour diagnostiquer précisément
  // (400/404/500/réseau) et distinguer un problème de slug, d'authentification,
  // de domaine personnalisé ou d'erreur serveur.
  const [loadError, setLoadError] = useState<{ status: number | null; message: string; detail?: string } | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  // Premium Chariow
  const [premiumOpen, setPremiumOpen] = useState(false)
  const [simOpen, setSimOpen] = useState(false)
  const [premEmail, setPremEmail] = useState("")
  const [premFirst, setPremFirst] = useState("")
  const [premLast, setPremLast] = useState("")
  const [premPhone, setPremPhone] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [simPaying, setSimPaying] = useState(false)

  // V2 — Statistiques avancées & Notifications SMS
  const [stats, setStats] = useState<VendorStats | null>(null)
  const [statsLoading, setStatsLoading] = useState(true)
  // P1 — horizon réel servi par le plan (Free 7 j, Premium 60 j) renvoyé par l'API
  const [statsDays, setStatsDays] = useState(14)
  const [notifications, setNotifications] = useState<NotificationData[]>([])
  const [notifUnread, setNotifUnread] = useState(0)
  const [activeTab, setActiveTab] = useState("produits")

  // ── Mission Premium — plan effectif de la boutique (calcul client pour l'UX ;
  // le serveur reste l'autorité finale sur TOUTE écriture via /api/products).
  // Les quotas affichés suivent la configuration dynamique admin (clés publiques
  // plan.*) avec repli sur les défauts de référence (src/lib/plans.ts).
  const premiumUnlocked = store ? isPremiumActive(store) : false
  // P2 — prix Premium depuis la configuration admin (plus de « 3 $ » codé en dur)
  const premiumPriceUSD = (() => {
    const n = Number(config["plan.premium.priceUSD"])
    return Number.isFinite(n) && n > 0 ? n : 3
  })()
  const planId: "free" | "premium" = premiumUnlocked ? "premium" : "free"
  const planQuotas = useMemo(() => {
    const ref = PLANS[planId]
    const num = (key: string, fallback: number) => {
      const v = config[key]
      const n = typeof v === "number" ? v : Number(v)
      return Number.isFinite(n) && n >= 0 ? n : fallback
    }
    return {
      maxImages: num(`plan.${planId}.maxProductImages`, ref.maxProductImages),
      maxDescriptionChars: num(`plan.${planId}.maxDescriptionChars`, ref.maxDescriptionChars),
      maxSpecs: num(`plan.${planId}.maxSpecs`, ref.maxSpecs),
    }
  }, [planId, config])

  // P1 — produits à réapprovisionner (seuil d'alerte : 3 unités)
  const lowStockProducts = useMemo(() => products.filter((p) => p.stock <= 3), [products])

  // Mission Premium — données des aperçus « avant publication » (rendu vitrine)
  const previewAddData: StorefrontPreviewData = {
    name: pName.trim() || "Nom du produit",
    emoji: pEmoji || "📦",
    images: pImages,
    priceUSD: Number(pPrice.replace(",", ".")) || 0,
    category: pCategory,
    description: pDesc,
    specs: pSpecs.filter((s) => s.label.trim() && s.value.trim()),
  }
  const previewEditData: StorefrontPreviewData = {
    name: editName.trim() || editTarget?.name || "Nom du produit",
    emoji: editEmoji || "📦",
    images: editImages,
    priceUSD: Number(editPrice.replace(",", ".")) || editTarget?.priceUSD || 0,
    category: editCategory,
    description: editDesc,
    specs: editSpecs.filter((s) => s.label.trim() && s.value.trim()),
  }

  // V3 — KinFacture
  const [invoices, setInvoices] = useState<InvoiceData[]>([])
  const [invOpen, setInvOpen] = useState(false)
  const [invPreview, setInvPreview] = useState<InvoiceData | null>(null)
  const [previewCanvas, setPreviewCanvas] = useState<HTMLCanvasElement | null>(null)
  const [invClientName, setInvClientName] = useState("")
  const [invClientPhone, setInvClientPhone] = useState("")
  const [invDueDate, setInvDueDate] = useState("")
  const [invNote, setInvNote] = useState("")
  const [invLines, setInvLines] = useState<InvoiceItem[]>([{ desc: "", qty: 1, unitFC: 0 }])
  const [invCreating, setInvCreating] = useState(false)
  // P4 — annulation tracée d'une facture émise (motif obligatoire, jamais de suppression)
  const [invCancel, setInvCancel] = useState<InvoiceData | null>(null)
  const [invCancelTo, setInvCancelTo] = useState<"cancelled" | "credited">("cancelled")
  const [invCancelReason, setInvCancelReason] = useState("")
  const [invCancelling, setInvCancelling] = useState(false)

  // V6 — Confiance & Croissance : zones de livraison, codes promo, avis
  const [zones, setZones] = useState<DeliveryZoneData[]>([])
  const [zName, setZName] = useState("")
  const [zFee, setZFee] = useState("")
  // LOT 2 — type de la prochaine zone/option (livraison ou point de retrait)
  const [zKind, setZKind] = useState("standard")
  const [zSaving, setZSaving] = useState(false)
  const [zoneEdit, setZoneEdit] = useState<DeliveryZoneData | null>(null)

  const [coupons, setCoupons] = useState<CouponData[]>([])
  const [cCode, setCCode] = useState("")
  const [cType, setCType] = useState<CouponType>("percent")
  const [cValue, setCValue] = useState("")
  const [cMin, setCMin] = useState("")
  const [cMaxUses, setCMaxUses] = useState("")
  const [cSaving, setCSaving] = useState(false)
  const [couponEdit, setCouponEdit] = useState<CouponData | null>(null)

  const [reviews, setReviews] = useState<ReviewData[]>([])
  const [replyTarget, setReplyTarget] = useState<ReviewData | null>(null)
  const [replyText, setReplyText] = useState("")
  const [replySaving, setReplySaving] = useState(false)
  const visibleReviews = useMemo(() => reviews.filter((r) => !r.hidden), [reviews])
  const reviewAvg =
    visibleReviews.length > 0
      ? Math.round((visibleReviews.reduce((s, r) => s + r.rating, 0) / visibleReviews.length) * 10) / 10
      : 0

  // V7 — Domaine personnalisé (Premium)
  interface DomainInfo {
    customDomain: string | null
    verified: boolean
    token: string
    platformDomain: string
    platformIPv4: string
    verifyHost: string
  }
  const [domInfo, setDomInfo] = useState<DomainInfo | null>(null)
  const [domLoading, setDomLoading] = useState(false)
  const [domInput, setDomInput] = useState("")
  const [domBusy, setDomBusy] = useState<"" | "claim" | "verify" | "remove">("")
  const [domRemoveOpen, setDomRemoveOpen] = useState(false)

  /* ─────────── P1 (Phase C) — Paiements directs (coordonnées Mobile Money) ─────────── */
  interface DirectPayRow {
    provider: "mpesa" | "airtel" | "orange"
    accountName: string
    accountNumber: string
    instructions: string
    active: boolean
  }
  const DIRECT_ROWS: DirectPayRow[] = [
    { provider: "mpesa", accountName: "", accountNumber: "", instructions: "", active: false },
    { provider: "airtel", accountName: "", accountNumber: "", instructions: "", active: false },
    { provider: "orange", accountName: "", accountNumber: "", instructions: "", active: false },
  ]
  const DIRECT_LABELS: Record<string, string> = {
    mpesa: "M-Pesa (Vodacom)",
    airtel: "Airtel Money",
    orange: "Orange Money",
  }
  const [directRows, setDirectRows] = useState<DirectPayRow[]>(DIRECT_ROWS)
  const [directLoading, setDirectLoading] = useState(false)
  const [directSaving, setDirectSaving] = useState(false)

  const loadDirectPayments = useCallback(async () => {
    setDirectLoading(true)
    try {
      const res = await fetch(`/api/stores/payment-settings?slug=${encodeURIComponent(slug)}`, { cache: "no-store" })
      const data = await res.json()
      if (res.ok && Array.isArray(data.settings)) {
        setDirectRows(
          DIRECT_ROWS.map((row) => {
            const found = data.settings.find((s: { provider: string }) => s.provider === row.provider)
            return found ? { ...row, ...found, active: found.active !== false } : row
          }),
        )
      }
    } catch {
      // silencieux
    } finally {
      setDirectLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug])

  const saveDirectPayments = async () => {
    setDirectSaving(true)
    try {
      const payload = directRows
        .filter((r) => r.active && r.accountNumber.replace(/\D/g, "").length >= 9)
        .map((r) => ({
          provider: r.provider,
          accountName: r.accountName.trim().slice(0, 60),
          accountNumber: r.accountNumber.replace(/[^\d+]/g, "").slice(0, 20),
          network: r.provider === "mpesa" ? "vodacom" : r.provider,
          instructions: r.instructions.trim().slice(0, 200),
          active: true,
        }))
      const res = await fetch("/api/stores", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, paymentSettings: payload }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Erreur lors de la sauvegarde.")
      toast.success("Coordonnées de paiement enregistrées ✅")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur inconnue")
    } finally {
      setDirectSaving(false)
    }
  }

  const loadOrders = useCallback(async (page = 1) => {
    try {
      const params = new URLSearchParams({
        slug,
        page: String(page),
        pageSize: "50",
      })
      const f = orderFiltersRef.current
      if (f.status !== "all") params.set("status", f.status)
      if (f.q) params.set("q", f.q)
      const res = await fetch(`/api/orders?${params.toString()}`)
      const data = await res.json()
      if (res.ok) {
        const list = (data.orders ?? []) as OrderData[]
        setOrders((prev) => (page === 1 ? list : [...prev, ...list]))
        setOrdersSummary((data.summary ?? null) as OrdersSummary | null)
        setOrdersTotal(Number(data.total) || 0)
        setOrdersPage(page)
      }
    } catch {
      // silencieux
    }
  }, [slug])

  const loadMoreOrders = async () => {
    setOrdersLoadingMore(true)
    await loadOrders(ordersPage + 1)
    setOrdersLoadingMore(false)
  }

  const applyOrderFilters = async () => {
    orderFiltersRef.current = { status: orderStatus, q: orderSearch.trim() }
    await loadOrders(1)
  }

  const resetOrderFilters = async () => {
    setOrderSearch("")
    setOrderStatus("all")
    orderFiltersRef.current = { status: "all", q: "" }
    await loadOrders(1)
  }

  const loadRefunds = useCallback(async () => {
    try {
      const res = await fetch(`/api/refunds?slug=${encodeURIComponent(slug)}`, { cache: "no-store" })
      const data = await res.json()
      if (res.ok) setRefunds(Array.isArray(data.refunds) ? data.refunds : [])
    } catch {
      // silencieux
    }
  }, [slug])

  const loadCustomers = useCallback(async () => {
    try {
      const res = await fetch(`/api/customers?slug=${encodeURIComponent(slug)}`, { cache: "no-store" })
      const data = await res.json()
      if (res.ok) setCustomers(Array.isArray(data.customers) ? data.customers : [])
    } catch {
      // silencieux
    }
  }, [slug])

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase()
    if (!q) return customers
    return customers.filter((c) =>
      [c.name, c.phone, c.email, c.tags.join(" ")].join(" ").toLowerCase().includes(q),
    )
  }, [customers, customerSearch])

  const openCustomer = (c: CustomerRow) => {
    setCustomerTarget(c)
    setCName(c.name)
    setCEmail(c.email)
    setCTags(c.tags.join(", "))
    setCNotes(c.notes)
  }

  const saveCustomer = async () => {
    if (!customerTarget) return
    setCustomerSaving(true)
    try {
      const res = await fetch("/api/customers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug,
          phone: customerTarget.phone,
          name: cName,
          email: cEmail,
          tags: cTags,
          notes: cNotes,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Enregistrement impossible.")
      toast.success("Fiche client enregistrée ✅")
      setCustomerTarget(null)
      await loadCustomers()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur inconnue")
    } finally {
      setCustomerSaving(false)
    }
  }

  // Export CSV des commandes affichées (mêmes conventions Excel FR que les clients).
  const exportOrdersCSV = () => {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`
    const header = [
      "Référence", "Date", "Client", "Téléphone", "Zone", "Mode", "Statut",
      "Paiement", "Statut paiement", "Articles", "Total FC", "Total USD",
      "Remise USD", "Livraison FC", "Code promo", "Note",
    ]
    const itemCount = (raw: string) => {
      try {
        const list = JSON.parse(raw) as { qty?: number }[]
        return Array.isArray(list) ? list.reduce((s, it) => s + (Number(it.qty) || 0), 0) : ""
      } catch {
        return ""
      }
    }
    const rows = orders.map((o) =>
      [
        o.ref,
        new Date(o.createdAt).toLocaleString("fr-FR"),
        o.customerName,
        formatPhoneDisplay(o.customerPhone),
        o.deliveryZone || o.zone,
        o.fulfillment === "pickup" ? "Retrait" : "Livraison",
        ORDER_STATUS_LABELS[o.status] ?? o.status,
        PAYMENT_LABELS[o.paymentMethod] ?? o.paymentMethod,
        o.paymentStatus,
        itemCount(o.items),
        o.totalFC,
        o.totalUSD.toFixed(2),
        o.discountUSD.toFixed(2),
        o.deliveryFeeFC,
        o.couponCode,
        o.note,
      ]
        .map(esc)
        .join(";"),
    )
    const csv = "\uFEFF" + [header.map(esc).join(";"), ...rows].join("\r\n")
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `commandes-${slug}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const exportCustomersCSV = () => {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`
    const header = [
      "Nom", "Téléphone", "Email", "Commandes", "Total FC", "Total USD",
      "Première commande", "Dernière commande", "Étiquettes", "Notes",
    ]
    const date = (v: string | null) => (v ? new Date(v).toLocaleDateString("fr-FR") : "")
    const rows = filteredCustomers.map((c) =>
      [
        c.name, formatPhoneDisplay(c.phone), c.email, c.ordersCount, Math.round(c.spentFC),
        c.spentUSD.toFixed(2), date(c.firstOrderAt), date(c.lastOrderAt), c.tags.join(" | "), c.notes,
      ]
        .map(esc)
        .join(";"),
    )
    const csv = "\uFEFF" + [header.map(esc).join(";"), ...rows].join("\r\n")
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `clients-${slug}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const submitRefund = async () => {
    if (!refundTarget) return
    if (!refundReason.trim()) {
      toast.error("Explique le motif de la demande.")
      return
    }
    setRefundBusy(true)
    try {
      const res = await fetch("/api/refunds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: refundTarget.id,
          reason: refundReason.trim(),
          amountUSD: Number(refundAmount) || refundTarget.totalUSD,
          method: refundMethod,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Demande impossible.")
      toast.success("Demande envoyée — l'équipe KinShop va l'examiner.")
      setRefundTarget(null)
      setRefundReason("")
      setRefundAmount("")
      await Promise.all([loadOrders(1), loadRefunds()])
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur inconnue")
    } finally {
      setRefundBusy(false)
    }
  }

  const loadStats = useCallback(async () => {
    setStatsLoading(true)
    try {
      // 730 j demandés : le serveur clampe à l'horizon autorisé du plan
      // (Free 7 j, Premium 60 j) et renvoie la valeur réellement appliquée.
      const res = await fetch(`/api/stats?slug=${encodeURIComponent(slug)}&days=730`)
      const data = await res.json()
      if (res.ok) {
        setStats(data.stats)
        if (typeof data.plan?.statsDays === "number") setStatsDays(data.plan.statsDays)
      }
    } catch {
      setStats(null)
    } finally {
      setStatsLoading(false)
    }
  }, [slug])

  const loadNotifications = useCallback(async () => {
    try {
      const res = await fetch(`/api/notifications?slug=${encodeURIComponent(slug)}`)
      const data = await res.json()
      if (res.ok) {
        setNotifications(data.notifications)
        let seen = 0
        try {
          seen = Number(localStorage.getItem(`ks_notif_seen_${slug}`) || 0)
        } catch {
          // silencieux
        }
        setNotifUnread(
          (data.notifications as NotificationData[]).filter((n) => new Date(n.createdAt).getTime() > seen).length,
        )
      }
    } catch {
      // silencieux
    }
  }, [slug])

  const loadInvoices = useCallback(async () => {
    try {
      const res = await fetch(`/api/invoices?slug=${encodeURIComponent(slug)}`)
      const data = await res.json()
      if (res.ok) setInvoices(data.invoices)
    } catch {
      // silencieux
    }
  }, [slug])

  /* ─────────── V6 — Confiance & Croissance ─────────── */

  const loadGrowth = useCallback(async () => {
    try {
      const [resZ, resC] = await Promise.all([
        fetch(`/api/delivery-zones?slug=${encodeURIComponent(slug)}`),
        fetch(`/api/coupons?slug=${encodeURIComponent(slug)}`),
      ])
      const [dz, dc] = await Promise.all([resZ.json(), resC.json()])
      if (resZ.ok && Array.isArray(dz.zones)) setZones(dz.zones)
      if (resC.ok && Array.isArray(dc.coupons)) setCoupons(dc.coupons)
    } catch {
      // silencieux
    }
  }, [slug])

  const loadReviews = useCallback(async () => {
    try {
      const res = await fetch(`/api/reviews?slug=${encodeURIComponent(slug)}&all=1`)
      const data = await res.json()
      if (res.ok && Array.isArray(data.reviews)) setReviews(data.reviews)
    } catch {
      // silencieux
    }
  }, [slug])

  // V7 — Domaine personnalisé
  const applyDomain = useCallback((d: DomainInfo) => {
    setDomInfo(d)
  }, [])

  const loadDomain = useCallback(async () => {
    setDomLoading(true)
    try {
      const res = await fetch(`/api/stores/domain?slug=${encodeURIComponent(slug)}`)
      const data = await res.json()
      if (res.ok && data.domain) applyDomain(data.domain)
    } catch {
      // silencieux
    } finally {
      setDomLoading(false)
    }
  }, [slug, applyDomain])

  const claimDomain = async () => {
    if (!domInput.trim()) return toast.error("Entre ton nom de domaine (ex. maboutique.cd).")
    setDomBusy("claim")
    try {
      const res = await fetch("/api/stores/domain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, action: "claim", domain: domInput.trim() }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Erreur lors de la réservation du domaine.")
      applyDomain(data.domain)
      setDomInput("")
      toast.success("Domaine réservé ! Configure maintenant tes DNS 🌍")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur inconnue")
    } finally {
      setDomBusy("")
    }
  }

  const verifyDomain = async () => {
    setDomBusy("verify")
    try {
      const res = await fetch("/api/stores/domain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, action: "verify" }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Vérification impossible pour le moment.")
      applyDomain(data.domain)
      toast.success(
        data.routing?.ok
          ? "Domaine vérifié et bien relié au serveur KinShop 🎉"
          : "Domaine vérifié ! Ton serveur n'est pas encore relié (enregistrement A), le HTTPS pourrait tarder.",
      )
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur inconnue")
    } finally {
      setDomBusy("")
    }
  }

  const removeDomain = async () => {
    setDomBusy("remove")
    try {
      const res = await fetch("/api/stores/domain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, action: "remove" }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || "Erreur lors du retrait du domaine.")
      }
      toast.success("Domaine retiré. Ta boutique reste disponible sur KinShop.")
      await loadDomain()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur inconnue")
    } finally {
      setDomBusy("")
      setDomRemoveOpen(false)
    }
  }

  const copyField = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(`${label} copié`)
    } catch {
      toast.error("Copie impossible — sélectionne le texte manuellement.")
    }
  }

  // Chargement paresseux des données V6/V7 quand l'onglet correspondant est ouvert
  useEffect(() => {
    if (activeTab === "croissance") loadGrowth()
    if (activeTab === "avis") loadReviews()
    if (activeTab === "domaine") loadDomain()
    // P1 (Phase C) — coordonnées de paiement direct chargées à l'ouverture des réglages
    if (activeTab === "reglages") loadDirectPayments()
  }, [activeTab, loadGrowth, loadReviews, loadDomain, loadDirectPayments])

  const addZone = async () => {
    if (zName.trim().length < 2) return toast.error("Le nom de la zone est requis (2 caractères min).")
    setZSaving(true)
    try {
      const res = await fetch("/api/delivery-zones", {
        method: zoneEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          zoneEdit
            ? { id: zoneEdit.id, name: zName.trim(), feeFC: Number(zFee) || 0, kind: zKind }
            : { slug, name: zName.trim(), feeFC: Number(zFee) || 0, kind: zKind },
        ),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Erreur lors de l'enregistrement de la zone.")
      toast.success(zoneEdit ? `Zone ${data.zone.name} mise à jour ✅` : `Zone ${data.zone.name} ajoutée ✅`)
      setZName("")
      setZFee("")
      setZoneEdit(null)
      await loadGrowth()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur inconnue")
    } finally {
      setZSaving(false)
    }
  }

  const editZone = (z: DeliveryZoneData) => {
    setZoneEdit(z)
    setZName(z.name)
    setZFee(String(z.feeFC))
    setZKind(z.kind || "standard")
  }

  const toggleZone = async (z: DeliveryZoneData) => {
    try {
      const res = await fetch("/api/delivery-zones", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: z.id, active: !z.active }),
      })
      if (!res.ok) throw new Error("Erreur lors de la mise à jour.")
      setZones((zs) => zs.map((x) => (x.id === z.id ? { ...x, active: !z.active } : x)))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur inconnue")
    }
  }

  const deleteZone = async (id: string) => {
    try {
      const res = await fetch(`/api/delivery-zones?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      if (!res.ok) throw new Error("Erreur lors de la suppression.")
      setZones((zs) => zs.filter((x) => x.id !== id))
      toast.success("Zone supprimée")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur inconnue")
    }
  }

  const addCoupon = async () => {
    const value = Number(cValue)
    if (!couponEdit && !/^[A-Z0-9]{3,16}$/.test(cCode.trim().toUpperCase())) {
      return toast.error("Code invalide : 3 à 16 caractères majuscules/chiffres.")
    }
    if (cType === "percent" && (!value || value < 1 || value > 90)) {
      return toast.error("Pourcentage invalide (1 à 90 %).")
    }
    if (cType === "fixed" && (!value || value < 0.1)) {
      return toast.error("Montant fixe invalide (minimum $0.10).")
    }
    setCSaving(true)
    try {
      const res = await fetch("/api/coupons", {
        method: couponEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          couponEdit
            ? {
                id: couponEdit.id,
                type: cType,
                value,
                minTotalUSD: Number(cMin) || 0,
                maxUses: Number(cMaxUses) || 0,
              }
            : {
                slug,
                code: cCode.trim().toUpperCase(),
                type: cType,
                value,
                minTotalUSD: Number(cMin) || 0,
                maxUses: Number(cMaxUses) || 0,
              },
        ),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Erreur lors de l'enregistrement du code.")
      toast.success(couponEdit ? `Code ${data.coupon.code} mis à jour ✅` : `Code ${data.coupon.code} créé ✅`)
      setCCode("")
      setCValue("")
      setCMin("")
      setCMaxUses("")
      setCouponEdit(null)
      await loadGrowth()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur inconnue")
    } finally {
      setCSaving(false)
    }
  }

  const editCoupon = (c: CouponData) => {
    setCouponEdit(c)
    setCCode(c.code)
    setCType(c.type)
    setCValue(String(c.value))
    setCMin(c.minTotalUSD > 0 ? String(c.minTotalUSD) : "")
    setCMaxUses(c.maxUses > 0 ? String(c.maxUses) : "")
  }

  const cancelCouponEdit = () => {
    setCouponEdit(null)
    setCCode("")
    setCValue("")
    setCMin("")
    setCMaxUses("")
  }

  const saveReply = async () => {
    if (!replyTarget) return
    setReplySaving(true)
    try {
      const res = await fetch("/api/reviews", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: replyTarget.id, reply: replyText.trim() }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Erreur lors de l'enregistrement de la réponse.")
      setReviews((rs) => rs.map((x) => (x.id === replyTarget.id ? data.review : x)))
      toast.success(replyText.trim() ? "Réponse publiée ✅" : "Réponse supprimée")
      setReplyTarget(null)
      setReplyText("")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur inconnue")
    } finally {
      setReplySaving(false)
    }
  }

  const toggleCoupon = async (c: CouponData) => {
    try {
      const res = await fetch("/api/coupons", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: c.id, active: !c.active }),
      })
      if (!res.ok) throw new Error("Erreur lors de la mise à jour.")
      setCoupons((cs) => cs.map((x) => (x.id === c.id ? { ...x, active: !c.active } : x)))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur inconnue")
    }
  }

  const deleteCoupon = async (id: string) => {
    try {
      const res = await fetch(`/api/coupons?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      if (!res.ok) throw new Error("Erreur lors de la suppression.")
      setCoupons((cs) => cs.filter((x) => x.id !== id))
      toast.success("Code promo supprimé")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur inconnue")
    }
  }

  const toggleReviewHidden = async (r: ReviewData) => {
    try {
      const res = await fetch("/api/reviews", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: r.id, hidden: !r.hidden }),
      })
      if (!res.ok) throw new Error("Erreur lors de la modération.")
      setReviews((rs) => rs.map((x) => (x.id === r.id ? { ...x, hidden: !r.hidden } : x)))
      toast.success(r.hidden ? "Avis restauré" : "Avis masqué")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur inconnue")
    }
  }

  const deleteReview = async (id: string) => {
    try {
      const res = await fetch(`/api/reviews?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      if (!res.ok) throw new Error("Erreur lors de la suppression.")
      setReviews((rs) => rs.filter((x) => x.id !== id))
      toast.success("Avis supprimé")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur inconnue")
    }
  }

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setLoadError(null)
    ;(async () => {
      try {
        // Guard : un slug manquant rend l'appel API inutile.
        if (!slug || slug.trim() === "") {
          if (!cancelled) setLoadError({ status: 400, message: "Slug de boutique manquant.", detail: "Le slug n'a pas été transmis au tableau de bord." })
          if (!cancelled) setLoading(false)
          return
        }
        const res = await fetch(`/api/stores?slug=${encodeURIComponent(slug)}`, { cache: "no-store" })
        const data = await res.json()
        if (cancelled) return
        if (!res.ok) {
          if (res.status === 404) setNotFound(true)
          else setLoadError({ status: res.status, message: data?.error || `Erreur serveur (HTTP ${res.status}).`, detail: typeof data === "string" ? data : undefined })
        } else {
          setStore(data.store)
          setProducts(data.store.products || [])
          setSName(data.store.name)
          setSDesc(data.store.description)
          setSSlogan(data.store.slogan || "")
          setSPhone(formatPhoneDisplay(data.store.whatsapp))
          setSCity(data.store.city)
          setSEmoji(data.store.logoEmoji)
          setSTheme(data.store.colorTheme || "emerald")
          setSRate(String(data.store.rateFC ?? ""))
          // P2 — catégories structurées de la boutique (sélecteur du formulaire produit)
          fetch(`/api/store-categories?slug=${encodeURIComponent(slug)}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
              if (!cancelled && d && Array.isArray(d.categories)) setStoreCats(d.categories)
            })
            .catch(() => {})
          await Promise.all([loadOrders(), loadStats(), loadNotifications(), loadInvoices(), loadRefunds(), loadCustomers()])
        }
      } catch {
        if (!cancelled) setLoadError({ status: null, message: "Connexion impossible. Vérifie ton réseau puis réessaie.", detail: "Erreur réseau lors de l'appel GET /api/stores." })
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [slug, reloadKey, loadOrders, loadStats, loadNotifications, loadInvoices, loadRefunds, loadCustomers])

  // Synchronisation temps réel du taux FC/$ : quand l'admin change le taux
  // plateforme (cascade serveur sur les boutiques alignées), on recharge la
  // boutique + produits silencieusement — sans toucher aux formulaires en cours.
  const lastRateRef = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (!platformRate || platformRate <= 0) return
    if (lastRateRef.current === undefined) {
      lastRateRef.current = platformRate
      return
    }
    if (lastRateRef.current === platformRate) return
    lastRateRef.current = platformRate
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch(`/api/stores?slug=${encodeURIComponent(slug)}`, { cache: "no-store" })
        const data = await res.json()
        if (cancelled || !res.ok || !data.store) return
        setStore(data.store)
        setProducts(data.store.products || [])
        // le formulaire Réglages suit le taux plateforme (évite d'écraser
        // la synchronisation admin avec une valeur périmée)
        setSRate(String(data.store.rateFC ?? ""))
      } catch {
        // silencieux : le polling suivant réessaiera
      }
    })()
    return () => {
      cancelled = true
    }
  }, [platformRate, slug])

  const storeLink = store ? `${window.location.origin}/boutique/${store.slug}` : ""

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(storeLink)
      setCopied(true)
      toast.success("Lien copié ! 🚀")
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error("Copie impossible")
    }
  }

  const addProduct = async () => {
    if (!store) return
    if (!pName.trim()) return toast.error("Le nom du produit est requis.")
    const price = Number(pPrice.replace(",", "."))
    if (!price || price <= 0) return toast.error("Indique un prix en dollars.")
    // Mission Premium — garde-fou client (le serveur revérifie et fait foi)
    const desc = pDesc.trim()
    if (desc && !premiumUnlocked) {
      return toast.error("La description détaillée nécessite l'abonnement Premium — débloque-la pour l'utiliser.")
    }
    setAdding(true)
    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId: store.id,
          name: pName.trim(),
          emoji: pEmoji || "📦",
          priceUSD: price,
          category: pCategory,
          // P2 — rattachement structuré optionnel (le serveur valide l'appartenance)
          ...(pStoreCatId ? { storeCategoryId: pStoreCatId } : {}),
          images: pImages,
          // Mission Premium — présentation commerciale (caractéristiques complètes uniquement)
          description: desc,
          specs: pSpecs.filter((s) => s.label.trim() && s.value.trim()),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setProducts((p) => [data.product, ...p])
      setPName("")
      setPPrice("")
      setPEmoji("📦")
      setPStoreCatId("")
      setPImages([])
      setPDesc("")
      setPSpecs([])
      setPreviewAdd(false)
      setAddOpen(false)
      toast.success("Produit ajouté ✅")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur")
    } finally {
      setAdding(false)
    }
  }

  // LOT 1 — publication vitrine : accessible quel que soit le plan (gouvernance
  // basique, jamais verrouillée Premium) ; le serveur trace le changement dans
  // l'audit et re-sert le produit normalisé.
  const togglePublish = async (p: ProductData) => {
    setBusyPublishId(p.id)
    try {
      const res = await fetch("/api/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: p.id, published: p.published === false }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setProducts((ps) => ps.map((x) => (x.id === p.id ? { ...x, published: data.product.published } : x)))
      toast.success(data.product.published ? `${p.name} est visible sur ta vitrine` : `${p.name} est masqué de ta vitrine`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Impossible de changer la publication.")
    } finally {
      setBusyPublishId("")
    }
  }

  // V4 — Ouvre le dialog d'édition produit
  const openEditProduct = (p: ProductData) => {
    setEditTarget(p)
    setEditName(p.name)
    setEditEmoji(p.emoji || "📦")
    setEditPrice(String(p.priceUSD))
    setEditCategory(p.category || "Divers")
    setEditStoreCatId(p.storeCategoryId ?? "")
    setEditStock(String(p.stock ?? 99))
    setEditImages(Array.isArray(p.images) ? [...p.images] : [])
    // Mission Premium — présentation commerciale (état existant, y compris legacy)
    setEditDesc(p.description || "")
    setEditSpecs(normalizeSpecs(p.specs))
    setPreviewEdit(false)
    setEditOpen(true)
  }

  const saveEditProduct = async () => {
    if (!store || !editTarget) return
    const price = Number(editPrice.replace(",", "."))
    if (!editName.trim()) return toast.error("Le nom du produit est requis.")
    if (!price || price <= 0) return toast.error("Indique un prix en dollars.")
    // Mission Premium — garde-fou client : toute MODIFICATION de description
    // (hors no-op) exige l'abonnement actif. Le serveur revérifie le plan réel.
    const desc = editDesc.trim()
    if (!premiumUnlocked && desc !== (editTarget.description || "").trim()) {
      return toast.error("Modifier la description nécessite l'abonnement Premium — réactive-le pour l'éditer.")
    }
    setSavingEdit(true)
    try {
      const res = await fetch("/api/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editTarget.id,
          storeId: store.id,
          name: editName.trim(),
          emoji: editEmoji || "📦",
          priceUSD: price,
          category: editCategory,
          // P2 — rattachement structuré ("" = détacher : le serveur accepte null)
          storeCategoryId: editStoreCatId || null,
          stock: Number(editStock) >= 0 ? Number(editStock) : 99,
          images: editImages,
          // Mission Premium — présentation commerciale (caractéristiques complètes uniquement)
          description: desc,
          specs: editSpecs.filter((s) => s.label.trim() && s.value.trim()),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setProducts((ps) => ps.map((x) => (x.id === editTarget.id ? data.product : x)))
      setEditOpen(false)
      setEditTarget(null)
      setPreviewEdit(false)
      toast.success("Produit mis à jour ✅")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur")
    } finally {
      setSavingEdit(false)
    }
  }

  const deleteProduct = async (product: ProductData) => {
    try {
      const res = await fetch(`/api/products?id=${product.id}`, { method: "DELETE" })
      if (!res.ok) throw new Error()
      setProducts((p) => p.filter((x) => x.id !== product.id))
      toast.success(`« ${product.name} » supprimé.`)
    } catch {
      toast.error("Suppression impossible.")
    }
    setDeleteTarget(null)
  }

  const updateOrderStatus = async (order: OrderData, status: OrderStatus) => {
    try {
      const res = await fetch("/api/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: order.id, status }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setOrders((os) => os.map((o) => (o.id === order.id ? data.order : o)))
      toast.success(`Commande ${order.ref} → ${STATUS_CONFIG[status].label}`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur")
    }
  }

  const saveSettings = async () => {
    if (!store) return
    const waDigits = sPhone.replace(/\D/g, "")
    if (waDigits.length < 9) {
      toast.error("Numéro WhatsApp invalide : indique au moins 9 chiffres (ex. 0812345678).")
      return
    }
    const rateNum = Number(String(sRate).replace(",", "."))
    if (!Number.isFinite(rateNum) || rateNum < 100 || rateNum > 100000) {
      toast.error("Taux FC/$ invalide (entre 100 et 100 000).")
      return
    }
    setSavingSettings(true)
    try {
      const res = await fetch("/api/stores", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: store.slug,
          name: sName,
          description: sDesc,
          slogan: sSlogan,
          whatsapp: sPhone,
          city: sCity,
          logoEmoji: sEmoji,
          colorTheme: sTheme,
          rateFC: rateNum,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setStore((s) => (s ? { ...s, ...data.store } : data.store))
      toast.success("Réglages enregistrés ✅")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur")
    } finally {
      setSavingSettings(false)
    }
  }

  // P1 — pause boutique : le vendeur peut fermer temporairement sa vitrine
  // (les commandes sont refusées côté serveur) ; une suspension administrative
  // reste hors de sa portée (403 serveur).
  const togglePause = async () => {
    if (!store || pausing) return
    const next = store.status === "paused" ? "active" : "paused"
    setPausing(true)
    try {
      const res = await fetch("/api/stores", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: store.slug, status: next }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setStore((s) => (s ? { ...s, ...data.store } : data.store))
      toast.success(next === "paused" ? "Boutique en pause — les commandes sont suspendues." : "Boutique réactivée ✅")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur")
    } finally {
      setPausing(false)
    }
  }

  const parseItems = (json: string): OrderItem[] => {
    try {
      return JSON.parse(json)
    } catch {
      return []
    }
  }

  const handleTabChange = (value: string) => {
    setActiveTab(value)
    if (value === "notifications") {
      try {
        localStorage.setItem(`ks_notif_seen_${slug}`, String(Date.now()))
      } catch {
        // silencieux
      }
      setNotifUnread(0)
    }
  }

  // P6 — markCashReceived supprimée : code mort au contrat obsolète (payload
  // paymentStatus ignoré par la route serveur). L'encaissement cash passe
  // exclusivement par OrderWorkflowControls (contrat confirmCash V10).

  const refreshStore = useCallback(async () => {
    try {
      const res = await fetch(`/api/stores?slug=${encodeURIComponent(slug)}`)
      const data = await res.json()
      if (res.ok) setStore(data.store)
    } catch {
      // silencieux
    }
  }, [slug])

  const openPremiumDialog = (open: boolean) => {
    setPremiumOpen(open)
    if (open && store) {
      // Pré-remplissage avec les infos de la boutique
      if (!premFirst) {
        const parts = store.ownerName.trim().split(/\s+/)
        setPremFirst(parts[0] || "")
        setPremLast(parts.slice(1).join(" "))
      }
      if (!premPhone) setPremPhone(formatPhoneDisplay(store.whatsapp))
    }
  }

  const startPremiumCheckout = async () => {
    if (!store) return
    if (!premEmail.trim()) return toast.error("Ton email est requis.")
    if (!premFirst.trim()) return toast.error("Ton prénom est requis.")
    setSubmitting(true)
    try {
      const res = await fetch("/api/premium/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: store.slug,
          email: premEmail,
          firstName: premFirst,
          lastName: premLast,
          phone: premPhone,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      if (data.mode === "already_paid") {
        // Vente Chariow déjà payée détectée (ex : popup fermée avant la page de
        // retour) → Premium activé sans nouvelle session de paiement.
        setPremiumOpen(false)
        await refreshStore()
        toast.success("Paiement confirmé — Premium activé ! ✨", {
          description: data.premiumUntil
            ? `Actif jusqu'au ${new Date(data.premiumUntil).toLocaleDateString("fr-FR")}`
            : undefined,
        })
      } else if (data.mode === "live" && data.url) {
        // Paiement réel Chariow (mobile money) — POPUP : l'utilisateur reste
        // sur son tableau de bord KinShop pendant le paiement.
        try {
          if (data.saleId) localStorage.setItem(`kinshop_prem_sale_${store.slug}`, String(data.saleId))
          else localStorage.removeItem(`kinshop_prem_sale_${store.slug}`)
        } catch {
          // localStorage indisponible → la vérification par email reste possible
        }
        setPremiumOpen(false)
        const popup = window.open(
          data.url,
          "kinshop_chariow_checkout",
          "popup=yes,width=480,height=760,left=80,top=80,scrollbars=yes",
        )
        if (popup) {
          startPremiumWatch()
          toast.message("Fenêtre de paiement ouverte", {
            description: "Termine ton paiement mobile money — ta boutique passera Premium automatiquement.",
            icon: "💳",
          })
        } else {
          // Popup bloquée par le navigateur → redirection classique (retour via /#/premium/succes)
          window.location.href = data.url
        }
      } else {
        // Mode simulation
        setPremiumOpen(false)
        setSimOpen(true)
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur")
    } finally {
      setSubmitting(false)
    }
  }

  const confirmSim = async () => {
    if (!store) return
    setSimPaying(true)
    try {
      const res = await fetch("/api/premium/simulate-confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: store.slug }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setSimOpen(false)
      await refreshStore()
      toast.success("Premium activé ! ✨ (paiement simulé)")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur")
    } finally {
      setSimPaying(false)
    }
  }

  // ─── Paiement réel Chariow : surveillance du popup de paiement ───
  // L'utilisateur paie dans une fenêtre séparée SANS quitter KinShop : dès que
  // le webhook Chariow active le Premium, le polling détecte le changement et
  // l'interface se met à jour automatiquement (aucune navigation nécessaire).
  const premiumWatchRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const stopPremiumWatch = useCallback(() => {
    if (premiumWatchRef.current) {
      clearInterval(premiumWatchRef.current)
      premiumWatchRef.current = null
    }
  }, [])

  const startPremiumWatch = useCallback(() => {
    if (!slug || premiumWatchRef.current) return
    let checks = 0
    const verify = async () => {
      checks += 1
      if (checks > 150) {
        // ~15 min : le popup est peut-être encore ouvert, on arrête la surveillance
        stopPremiumWatch()
        return
      }
      try {
        const res = await fetch(`/api/stores?slug=${encodeURIComponent(slug)}`)
        const data = await res.json()
        if (res.ok && data.store?.isPremium && data.store?.premiumUntil &&
            new Date(data.store.premiumUntil).getTime() > Date.now()) {
          stopPremiumWatch()
          setStore(data.store)
          toast.success("Paiement confirmé — Premium activé ! ✨", {
            description: `Actif jusqu'au ${new Date(data.store.premiumUntil).toLocaleDateString("fr-FR")}`,
          })
        }
      } catch {
        // silencieux — prochain tick
      }
    }
    premiumWatchRef.current = setInterval(() => void verify(), 4000)
  }, [slug, stopPremiumWatch])

  // Message du popup de retour (premium-success) → vérification immédiate
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return
      if (e.data?.type === "kinshop:premium_paid") {
        stopPremiumWatch()
        startPremiumWatch()
      }
    }
    window.addEventListener("message", onMessage)
    return () => {
      window.removeEventListener("message", onMessage)
      stopPremiumWatch()
    }
  }, [startPremiumWatch, stopPremiumWatch])

  const contactClient = (order: OrderData) => {
    const msg = `Bonjour ${order.customerName} 👋\nC'est ${store?.name ?? "la boutique"} (KinShop).\nTa commande ${order.ref} d'un montant de ${formatFC(order.totalFC)} a bien été reçue !\nNous revenons vers toi très vite pour la livraison. 🚚`
    window.open(buildWhatsAppLink(order.customerPhone, msg), "_blank")
  }

  /* ─────── V3 — KinFacture ─────── */

  const parseInvItems = (json: string): InvoiceItem[] => {
    try {
      const a = JSON.parse(json)
      return Array.isArray(a) ? a : []
    } catch {
      return []
    }
  }

  const openInvoiceDialog = () => {
    setInvClientName("")
    setInvClientPhone("")
    setInvDueDate("")
    setInvNote("")
    setInvLines([{ desc: "", qty: 1, unitFC: 0 }])
    setInvOpen(true)
  }

  const addCatalogLine = (productId: string) => {
    const p = products.find((x) => x.id === productId)
    if (!p || !store) return
    setInvLines((ls) => [...ls, { desc: p.name, qty: 1, unitFC: usdToFC(p.priceUSD, store.rateFC) }])
  }

  const invTotal = invLines.reduce(
    (s, l) => s + Math.round(l.unitFC) * Math.max(1, Math.min(999, l.qty || 1)),
    0,
  )

  const createInvoice = async () => {
    if (!store) return
    if (!invClientName.trim()) return toast.error("Le nom du client est requis.")
    const items = invLines.filter((l) => l.desc.trim() && l.unitFC > 0).map((l) => ({ desc: l.desc.trim().slice(0, 120), qty: Math.max(1, Math.min(999, Math.round(l.qty) || 1)), unitFC: Math.round(l.unitFC) }))
    if (items.length === 0) return toast.error("Ajoute au moins une ligne avec une description et un prix.")
    setInvCreating(true)
    try {
      const res = await fetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: store.slug,
          clientName: invClientName,
          clientPhone: invClientPhone,
          dueDate: invDueDate,
          note: invNote,
          items,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setInvoices((iv) => [data.invoice, ...iv])
      setInvOpen(false)
      toast.success(`Facture ${data.invoice.number} créée 🧾`)
      setInvPreview(data.invoice)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur")
    } finally {
      setInvCreating(false)
    }
  }

  const updateInvoiceStatus = async (inv: InvoiceData, status: InvoiceStatus, reason?: string) => {
    try {
      const res = await fetch("/api/invoices", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: inv.id, status, reason }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setInvoices((iv) => iv.map((x) => (x.id === inv.id ? data.invoice : x)))
      setInvPreview((p) => (p && p.id === inv.id ? data.invoice : p))
      toast.success(
        status === "paid"
          ? `Facture ${inv.number} payée ✅`
          : status === "cancelled"
            ? `Facture ${inv.number} annulée (tracée) 🚫`
            : status === "credited"
              ? `Avoir émis pour la facture ${inv.number} 🧾`
              : `Facture ${inv.number} marquée envoyée 📤`,
      )
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur")
    }
  }

  const cancelInvoice = async () => {
    if (!invCancel) return
    if (invCancelReason.trim().length < 4) return toast.error("Un motif d'au moins 4 caractères est requis (traçabilité).")
    setInvCancelling(true)
    try {
      await updateInvoiceStatus(invCancel, invCancelTo, invCancelReason.trim())
      setInvCancel(null)
      setInvCancelReason("")
    } finally {
      setInvCancelling(false)
    }
  }

  const deleteInvoice = async (inv: InvoiceData) => {
    try {
      const res = await fetch(`/api/invoices?id=${inv.id}`, { method: "DELETE" })
      if (!res.ok) throw new Error()
      setInvoices((iv) => iv.filter((x) => x.id !== inv.id))
      setInvPreview(null)
      toast.success(`Facture ${inv.number} supprimée.`)
    } catch {
      toast.error("Suppression impossible.")
    }
  }

  const sendInvoiceWhatsApp = (inv: InvoiceData) => {
    if (!store) return
    const publicUrl = `${window.location.origin}/#/facture/${inv.number}`
    const msg = buildInvoiceMessage({
      storeName: store.name,
      number: inv.number,
      clientName: inv.clientName,
      items: parseInvItems(inv.items),
      totalFC: inv.totalFC,
      totalUSD: inv.totalUSD,
      dueDate: inv.dueDate,
      publicUrl,
    })
    window.open(buildWhatsAppLink(inv.clientPhone || store.whatsapp, msg), "_blank")
    if (inv.status === "draft") updateInvoiceStatus(inv, "sent")
  }

  const exportPreview = async (kind: "png" | "pdf" | "share") => {
    if (!invPreview || !previewCanvas) return toast.error("Aperçu pas encore prêt — patiente une seconde.")
    if (kind === "png") {
      const ok = await downloadInvoicePNG(previewCanvas, invPreview)
      if (ok) toast.success("Facture PNG téléchargée ! 🖼️")
      else toast.error("Échec du téléchargement.")
    } else if (kind === "pdf") {
      const ok = await exportInvoicePDF(previewCanvas, invPreview)
      if (ok) toast.success("Facture PDF téléchargée ! 📄")
      else toast.error("Échec de l'export PDF.")
    } else {
      const r = await shareInvoiceCanvas(previewCanvas, invPreview)
      if (r === "shared") toast.success("Facture partagée ! 🚀")
      else if (r === "downloaded") toast.info("Partage non supporté ici — facture téléchargée en PNG.")
    }
  }

  const INVOICE_STATUS_STYLE: Record<InvoiceStatus, string> = {
    draft: "bg-stone-100 text-stone-700 border-stone-200",
    sent: "bg-amber-50 text-amber-800 border-amber-200",
    paid: "bg-emerald-50 text-emerald-800 border-emerald-300",
    cancelled: "bg-red-50 text-red-800 border-red-200",
    credited: "bg-purple-50 text-purple-800 border-purple-200",
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Chargement de ta boutique…</p>
        </div>
      </div>
    )
  }

  if (loadError && !store) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="text-center space-y-4 max-w-sm">
          <p className="text-5xl">📡</p>
          <h1 className="text-xl font-bold">Chargement impossible</h1>
          <p className="text-sm text-muted-foreground">{loadError.message}</p>
          {loadError.status != null && (
            <p className="text-xs text-muted-foreground">Statut serveur : {loadError.status}</p>
          )}
          {loadError.detail && (
            <p className="text-xs text-muted-foreground break-all">{loadError.detail}</p>
          )}
          <Button onClick={() => setReloadKey((k) => k + 1)}>Réessayer</Button>
        </div>
      </div>
    )
  }

  if (notFound || !store) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="text-center space-y-4">
          <p className="text-5xl">🤷</p>
          <h1 className="text-xl font-bold">Boutique introuvable</h1>
          <Button onClick={onBack}>Retour à l&apos;accueil</Button>
        </div>
      </div>
    )
  }

  const newOrders = ordersSummary?.newCount ?? orders.filter((o) => o.status === "new").length
  const revenueFC =
    ordersSummary?.revenueFC ??
    orders.filter((o) => o.status !== "cancelled").reduce((sum, o) => sum + o.totalFC, 0)
  const totalOrders = ordersSummary?.count ?? orders.length
  const openRefunds = refunds.filter((r) => ["requested", "approved"].includes(r.status)).length
  const orderFiltersActive = orderSearch.trim() !== "" || orderStatus !== "all"

  return (
    <div className="min-h-screen flex flex-col bg-muted/30">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Button variant="ghost" size="icon" onClick={onBack} aria-label="Retour">
              <ArrowLeft className="w-4 h-4" />
            </Button>
            <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center text-lg shrink-0">
              {store.logoEmoji}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="font-bold truncate leading-tight">{store.name}</p>
                {store.verificationStatus === "verified" && (
                  <Badge className="shrink-0 bg-emerald-100 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 h-5 px-1.5 text-[10px] gap-0.5">
                    <ShieldCheck className="w-3 h-3" />
                    Vérifiée
                  </Badge>
                )}
                {premiumUnlocked && (
                  <Badge className="shrink-0 bg-amber-400 hover:bg-amber-400 text-amber-950 border-0 h-5 px-1.5 text-[10px] gap-0.5">
                    <Crown className="w-3 h-3" />
                    Premium
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground truncate">kinshop.cd/{store.slug}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onLogout && (
              <Button variant="ghost" size="sm" onClick={onLogout} aria-label="Déconnexion" className="px-2 text-muted-foreground hover:text-foreground">
                <LogOut className="w-4 h-4" />
                <span className="hidden md:inline ml-1 text-sm">Déconnexion</span>
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => setShareOpen(true)} className="hidden sm:inline-flex">
              <Share2 className="w-4 h-4 mr-1" />
              Partager
            </Button>
            <LangSwitch />
            <Button size="sm" onClick={() => onViewStore(store.slug)}>
              <ExternalLink className="w-4 h-4 mr-1" />
              Voir ma boutique
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6 md:py-8">
        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-6">
          {[
            { label: "Produits", value: String(products.length), icon: <Package className="w-4 h-4" /> },
            { label: "Nouvelles commandes", value: String(newOrders), icon: <ShoppingCart className="w-4 h-4" />, highlight: newOrders > 0 },
            { label: "Commandes totales", value: String(totalOrders), icon: <PackageCheck className="w-4 h-4" /> },
            { label: "Volume des ventes", value: formatFC(revenueFC), icon: <CheckCircle2 className="w-4 h-4" /> },
          ].map((s, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
              <Card className={s.highlight ? "border-amber-300 bg-amber-50" : ""}>
                <CardContent className="p-4 flex items-center gap-3">
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${s.highlight ? "bg-amber-200 text-amber-800" : "bg-primary/10 text-primary"}`}>
                    {s.icon}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground truncate">{s.label}</p>
                    <p className="font-bold truncate">{s.value}</p>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>

        {/* P5 (F5-2) — Bandeau vérification de la boutique */}
        {store.verificationStatus !== "verified" && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 }}
            className="mb-6"
          >
            <div
              className={`rounded-2xl border p-4 md:p-5 flex flex-col sm:flex-row sm:items-center gap-4 ${
                store.verificationStatus === "pending"
                  ? "border-amber-300 bg-amber-50"
                  : store.verificationStatus === "rejected"
                    ? "border-rose-300 bg-rose-50"
                    : "border-emerald-300 bg-emerald-50"
              }`}
            >
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  store.verificationStatus === "pending"
                    ? "bg-amber-200 text-amber-800"
                    : store.verificationStatus === "rejected"
                      ? "bg-rose-200 text-rose-800"
                      : "bg-emerald-200 text-emerald-800"
                }`}
              >
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-extrabold">
                  {store.verificationStatus === "pending"
                    ? "Vérification en cours d'examen"
                    : store.verificationStatus === "rejected"
                      ? "Demande de vérification refusée"
                      : "Fais vérifier ta boutique par KinShop"}
                </p>
                <p className="text-sm text-muted-foreground">
                  {store.verificationStatus === "pending"
                    ? "L'équipe KinShop examine ta demande — tu recevras le badge « Vérifiée » après validation."
                    : store.verificationStatus === "rejected"
                      ? "Ta dernière demande n'a pas été acceptée. Contacte le support KinShop ou représente une demande plus tard."
                      : "Le badge « Vérifiée » rassure tes clients : identité contrôlée par l'administration KinShop."}
                </p>
              </div>
              {store.verificationStatus !== "pending" && (
                <Button
                  size="sm"
                  variant={store.verificationStatus === "rejected" ? "outline" : "default"}
                  disabled={verifyBusy}
                  onClick={async () => {
                    setVerifyBusy(true)
                    try {
                      const res = await fetch("/api/stores/verify-request", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ slug: store.slug }),
                      })
                      const data = await res.json()
                      if (!res.ok) throw new Error(data.error)
                      toast.success("Demande envoyée — l'équipe KinShop va l'examiner ✅")
                      setStore((s) =>
                        s
                          ? {
                              ...s,
                              verificationStatus: "pending",
                              verificationRequestedAt: data.verificationRequestedAt ?? new Date().toISOString(),
                            }
                          : s,
                      )
                    } catch (e) {
                      toast.error(e instanceof Error ? e.message : "Erreur")
                    } finally {
                      setVerifyBusy(false)
                    }
                  }}
                >
                  {verifyBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                  {store.verificationStatus === "rejected" ? "Représenter une demande" : "Demander la vérification"}
                </Button>
              )}
            </div>
          </motion.div>
        )}

        {/* Bandeau Premium Chariow */}
        {!premiumUnlocked ? (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="mb-6"
          >
            <div className="rounded-2xl border border-amber-400/40 bg-gradient-to-r from-amber-500/10 via-card to-emerald-500/10 p-4 md:p-5 flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-400 flex items-center justify-center shrink-0 shadow-md shadow-amber-200">
                <Crown className="w-6 h-6 text-amber-950" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold">
                  Passe en Premium — {premiumPriceUSD} $/mois{" "}
                  <Badge className="ml-1 bg-emerald-600 hover:bg-emerald-600 text-[10px]">Paiement mobile money via Chariow</Badge>
                </p>
                <p className="text-sm text-muted-foreground mt-0.5">
                  Badge vérifié ✨ mise en avant de ta boutique, priorité support WhatsApp et plus.
                </p>
              </div>
              <Button onClick={() => openPremiumDialog(true)} className="shrink-0 bg-amber-500 hover:bg-amber-600 text-amber-950 font-bold">
                <Crown className="w-4 h-4 mr-1" />
                Activer Premium
              </Button>
            </div>
          </motion.div>
        ) : (
          <div className="mb-6 rounded-2xl border border-emerald-400/40 bg-emerald-500/10 p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-400 flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5 text-amber-950" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-emerald-300 flex items-center gap-2">
                Premium actif ✨
                {store.premiumUntil && (
                  <span className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5">
                    jusqu&apos;au{" "}
                    {new Date(store.premiumUntil).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}
                  </span>
                )}
              </p>
              <p className="text-xs text-muted-foreground">Paiements sécurisés via Chariow — merci de soutenir KinShop ! 💚</p>
            </div>
          </div>
        )}

        <Tabs value={activeTab} onValueChange={handleTabChange}>
          <TabsList className="mb-5 h-11 max-w-full justify-start overflow-x-auto scrollbar-thin">
            <TabsTrigger value="produits" className="px-4">
              <Package className="w-4 h-4 mr-1.5" />
              Produits
            </TabsTrigger>
            <TabsTrigger value="commandes" className="px-4">
              <ShoppingCart className="w-4 h-4 mr-1.5" />
              Commandes
              {newOrders > 0 && (
                <Badge className="ml-2 h-5 px-1.5 bg-amber-500 hover:bg-amber-500">{newOrders}</Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="clients" className="px-4">
              <Users className="w-4 h-4 mr-1.5" />
              Clients
              {customers.length > 0 && (
                <Badge variant="outline" className="ml-2 h-5 px-1.5">{customers.length}</Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="remboursements" className="px-4">
              <RotateCcw className="w-4 h-4 mr-1.5" />
              Remboursements
              {openRefunds > 0 && (
                <Badge className="ml-2 h-5 px-1.5 bg-amber-500 hover:bg-amber-500">{openRefunds}</Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="factures" className="px-4">
              <Receipt className="w-4 h-4 mr-1.5" />
              Factures
            </TabsTrigger>
            <TabsTrigger value="stats" className="px-4">
              <BarChart3 className="w-4 h-4 mr-1.5" />
              Stats
            </TabsTrigger>
            <TabsTrigger value="croissance" className="px-4">
              <Megaphone className="w-4 h-4 mr-1.5" />
              Croissance
            </TabsTrigger>
            <TabsTrigger value="avis" className="px-4">
              <Star className="w-4 h-4 mr-1.5" />
              Avis
            </TabsTrigger>
            <TabsTrigger value="notifications" className="px-4">
              {notifUnread > 0 ? <BellRing className="w-4 h-4 mr-1.5 text-amber-500" /> : <Bell className="w-4 h-4 mr-1.5" />}
              Alertes
              {notifUnread > 0 && (
                <Badge className="ml-2 h-5 px-1.5 bg-amber-500 hover:bg-amber-500">{notifUnread}</Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="statut" className="px-4">
              <Sparkles className="w-4 h-4 mr-1.5 text-amber-500" />
              Statut
            </TabsTrigger>
            <TabsTrigger value="domaine" className="px-4">
              <Globe className="w-4 h-4 mr-1.5" />
              Domaine
            </TabsTrigger>
            <TabsTrigger value="reglages" className="px-4">
              <Settings className="w-4 h-4 mr-1.5" />
              Réglages
            </TabsTrigger>
            <TabsTrigger value="solde" className="px-4">
              <Banknote className="w-4 h-4 mr-1.5" />
              Solde
            </TabsTrigger>
          </TabsList>

          {/* ─── PRODUITS ─── */}
          <TabsContent value="produits" className="space-y-4">
            {/* P1 — alerte stock bas (≤ 3 unités) visible dès l'onglet Produits */}
            {lowStockProducts.length > 0 && (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm">
                <p className="font-semibold text-amber-900">
                  ⚠️ {lowStockProducts.length} produit(s) en stock bas ou en rupture
                </p>
                <p className="text-amber-800 mt-0.5">
                  {lowStockProducts
                    .slice(0, 4)
                    .map((p) => `${p.name} (${p.stock})`)
                    .join(" · ")}
                  {lowStockProducts.length > 4 ? ` · +${lowStockProducts.length - 4}` : ""}
                </p>
              </div>
            )}
            {/* V10 — Catégories de la boutique (globales + locales) */}
            <StoreCategoriesManager slug={slug} onChanged={loadOrders} />
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">{products.length} produit(s) en vente</p>
              <Button onClick={() => setAddOpen(true)}>
                <Plus className="w-4 h-4 mr-1" />
                Ajouter un produit
              </Button>
            </div>

            {products.length === 0 ? (
              <Card>
                <CardContent className="p-10 text-center space-y-3">
                  <p className="text-5xl">📦</p>
                  <p className="font-semibold">Aucun produit pour le moment</p>
                  <p className="text-sm text-muted-foreground">Ajoute ton premier produit pour commencer à vendre.</p>
                  <Button onClick={() => setAddOpen(true)}>
                    <Plus className="w-4 h-4 mr-1" />
                    Ajouter un produit
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-4">
                {products.map((p) => (
                  <Card key={p.id} className="group relative overflow-hidden">
                    <CardContent className="p-4">
                      {(p.images?.[0] || p.imageUrl) ? (
                        <img
                          src={p.images?.[0] || p.imageUrl}
                          alt={p.name}
                          className="w-full h-28 object-cover rounded-lg mb-3"
                        />
                      ) : (
                        <div className="w-full h-28 rounded-lg bg-emerald-50 flex items-center justify-center text-5xl mb-3">
                          {p.emoji}
                        </div>
                      )}
                      {p.images && p.images.length > 1 && (
                        <span className="absolute top-2 left-2 bg-black/60 text-white rounded-full px-2 py-0.5 text-[10px] font-bold flex items-center gap-1">
                          <Images className="w-3 h-3" />
                          {p.images.length}
                        </span>
                      )}
                      <p className="font-semibold text-sm truncate">{p.name}</p>
                      <p className="text-xs text-muted-foreground mb-1">
                        {p.storeCategoryId
                          ? storeCats.find((c) => c.id === p.storeCategoryId)?.name ?? p.category
                          : p.category}
                      </p>
                      {/* Mission Premium — indicateur de fiche enrichie */}
                      {(p.description?.trim() || (p.specs?.length ?? 0) > 0) && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-1.5 py-0.5 mb-1">
                          <FileText className="w-2.5 h-2.5" />
                          Fiche complétée
                        </span>
                      )}
                      {/* LOT 1 — état de publication vitrine + disponibilité du stock */}
                      {p.published === false && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-slate-600 bg-slate-100 border border-slate-200 rounded-full px-1.5 py-0.5 mb-1">
                          <EyeOff className="w-2.5 h-2.5" />
                          Masqué de la vitrine
                        </span>
                      )}
                      {p.stock <= 0 ? (
                        <p className="text-[10px] font-semibold text-red-600">Rupture — commandes refusées</p>
                      ) : p.stock <= 3 ? (
                        <p className="text-[10px] text-amber-600">Stock faible : {p.stock} restant(s)</p>
                      ) : null}
                      <p className="font-bold text-primary">{formatFC(p.priceUSD * store.rateFC)}</p>
                      <p className="text-xs text-muted-foreground">{formatUSD(p.priceUSD)}</p>
                      {/* Gestion de l'article — actions TOUJOURS visibles (mobile d'abord :
                          l'ancien survol group-hover était inutilisable au tactile).
                          Mission abonnement : modifier / supprimer exige un abonnement
                          Premium actif — un plan Free voit un cadenas et est orienté
                          vers le dialogue d'abonnement (le serveur revérifie : 402). */}
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => (premiumUnlocked ? openEditProduct(p) : openPremiumDialog(true))}
                          className="h-9 inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 active:bg-emerald-200"
                          aria-label={premiumUnlocked ? `Modifier ${p.name}` : `Modifier ${p.name} — Premium requis`}
                        >
                          {premiumUnlocked ? <Pencil className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                          Modifier
                        </button>
                        <button
                          type="button"
                          onClick={() => (premiumUnlocked ? setDeleteTarget(p) : openPremiumDialog(true))}
                          className="h-9 inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50 text-xs font-semibold text-red-600 transition-colors hover:bg-red-100 active:bg-red-200"
                          aria-label={premiumUnlocked ? `Supprimer ${p.name}` : `Supprimer ${p.name} — Premium requis`}
                        >
                          {premiumUnlocked ? <Trash2 className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                          Supprimer
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => togglePublish(p)}
                        disabled={busyPublishId === p.id}
                        className={`mt-2 h-9 w-full inline-flex items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                          p.published === false
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                        } disabled:opacity-50`}
                        aria-label={p.published === false ? `Publier ${p.name} sur la vitrine` : `Masquer ${p.name} de la vitrine`}
                      >
                        {busyPublishId === p.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : p.published === false ? (
                          <Eye className="w-3.5 h-3.5" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                        {p.published === false ? "Publier sur la vitrine" : "Masquer de la vitrine"}
                      </button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* ─── COMMANDES ─── */}
          <TabsContent value="commandes" className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <Input
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") applyOrderFilters()
                }}
                placeholder="Rechercher (réf, client, téléphone…)"
                className="sm:flex-1"
              />
              <Select value={orderStatus} onValueChange={setOrderStatus}>
                <SelectTrigger className="sm:w-52">
                  <SelectValue placeholder="Tous les statuts" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les statuts</SelectItem>
                  {ORDER_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {ORDER_STATUS_LABELS[s] ?? s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button variant="outline" onClick={applyOrderFilters}>
                Filtrer
              </Button>
              <Button variant="outline" onClick={exportOrdersCSV} aria-label="Exporter les commandes affichées en CSV">
                <Download className="w-4 h-4 mr-1" />
                CSV
              </Button>
              {orderFiltersActive && (
                <Button variant="ghost" onClick={resetOrderFilters}>
                  Réinitialiser
                </Button>
              )}
            </div>
            {orders.length === 0 ? (
              <Card>
                <CardContent className="p-10 text-center space-y-3">
                  <p className="text-5xl">🛒</p>
                  <p className="font-semibold">
                    {orderFiltersActive ? "Aucune commande ne correspond" : "Pas encore de commande"}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {orderFiltersActive
                      ? "Essaie un autre statut ou efface la recherche."
                      : "Partage ton lien dans ton statut WhatsApp — les commandes arriveront ici."}
                  </p>
                  {orderFiltersActive ? (
                    <Button variant="outline" onClick={resetOrderFilters}>
                      Réinitialiser les filtres
                    </Button>
                  ) : (
                    <Button onClick={() => setShareOpen(true)}>
                      <Share2 className="w-4 h-4 mr-1" />
                      Partager ma boutique
                    </Button>
                  )}
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3 max-h-[70vh] overflow-y-auto scrollbar-thin pr-1">
                {orders.map((order) => {
                  const cfg = STATUS_CONFIG[order.status]
                  return (
                    <Card key={order.id}>
                      <CardContent className="p-4 md:p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-sm font-bold">{order.ref}</span>
                            <Badge variant={cfg.variant} className={cfg.className}>
                              {cfg.label}
                            </Badge>
                            <Badge variant="outline" className="text-xs">
                              {order.paymentMethod === "mpesa" ? "M-Pesa" : order.paymentMethod === "airtel" ? "Airtel Money" : order.paymentMethod === "orange" ? "Orange Money" : "Espèces"}
                            </Badge>
                            {/* V2 — Statut du paiement */}
                            {order.paymentStatus === "paid" && (
                              <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white text-xs">✅ Payée</Badge>
                            )}
                            {/* P1 (Phase C) — paiement déclaré par l'acheteur, à confirmer */}
                            {order.paymentStatus === "declared" && (
                              <Badge className="bg-amber-500 hover:bg-amber-500 text-amber-950 text-xs font-bold">🟠 Paiement déclaré — à confirmer</Badge>
                            )}
                            {order.paymentStatus === "pending" && (
                              <Badge variant="outline" className="text-xs border-amber-400 text-amber-700 bg-amber-50">⏳ Paiement en cours</Badge>
                            )}
                            {order.paymentStatus === "failed" && (
                              <Badge variant="destructive" className="text-xs">Paiement échoué</Badge>
                            )}
                            {order.paymentMethod === "cash" && order.paymentStatus !== "paid" && (
                              <Badge variant="outline" className="text-xs">💵 À la livraison</Badge>
                            )}
                            {order.paymentMethod !== "cash" && order.paymentStatus === "unpaid" && (
                              <Badge variant="outline" className="text-xs text-muted-foreground">Non payée</Badge>
                            )}
                          </div>
                          <span className="text-xs text-muted-foreground">{timeAgo(order.createdAt)}</span>
                        </div>

                        <div className="grid sm:grid-cols-2 gap-2 text-sm">
                          <p><span className="text-muted-foreground">👤 Client :</span> <strong>{order.customerName}</strong></p>
                          <p><span className="text-muted-foreground">📞 Tél :</span> {formatPhoneDisplay(order.customerPhone)}</p>
                          {order.zone && <p><span className="text-muted-foreground">📍 Zone :</span> {order.zone}</p>}
                          <p className="font-bold text-primary text-base">
                            💰 {formatFC(order.totalFC)} <span className="text-xs font-normal text-muted-foreground">({formatUSD(order.totalUSD)})</span>
                          </p>
                        </div>

                        <div className="rounded-xl bg-muted/60 p-3 text-sm space-y-1">
                          {parseItems(order.items).map((it, i) => (
                            <p key={i}>
                              {it.emoji} <strong>{it.qty} ×</strong> {it.name}{" "}
                              <span className="text-muted-foreground">— {formatUSD(it.priceUSD * it.qty)}</span>
                            </p>
                          ))}
                          {order.note && (
                            <p className="text-muted-foreground italic pt-1 border-t border-border/60 mt-2">📝 {order.note}</p>
                          )}
                        </div>

                        {/* V10 — Workflow complet validé serveur (transitions + livraison + encaissement + historique) */}
                        <OrderWorkflowControls
                          orderId={order.id}
                          ref={order.ref}
                          status={order.status}
                          paymentMethod={order.paymentMethod}
                          paymentStatus={order.paymentStatus}
                          paymentRef={order.paymentRef}
                          fulfillment={(order as OrderData & { fulfillment?: string }).fulfillment ?? "delivery"}
                          deliveryStatus={(order as OrderData & { deliveryStatus?: string }).deliveryStatus ?? "not_assigned"}
                          deliveryAttempts={(order as OrderData & { deliveryAttempts?: number }).deliveryAttempts ?? 0}
                          onChanged={loadOrders}
                        />
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" variant="outline" onClick={() => contactClient(order)}>
                            <MessageCircle className="w-4 h-4 mr-1 text-emerald-600" />
                            Contacter sur WhatsApp
                          </Button>
                          {/* B2 — Remboursement : une DEMANDE (jamais un changement de
                              statut direct). L'équipe KinShop approuve puis exécute ;
                              le statut « Remboursée » n'est posé qu'à l'exécution. */}
                          {order.paymentStatus === "paid" &&
                            ["paid", "delivered", "returned", "disputed"].includes(order.status) &&
                            !refunds.some(
                              (r) =>
                                r.orderId === order.id &&
                                ["requested", "approved"].includes(r.status),
                            ) && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setRefundTarget(order)
                                  setRefundAmount(String(order.totalUSD))
                                  setRefundReason("")
                                }}
                              >
                                <RotateCcw className="w-4 h-4 mr-1" />
                                Demander un remboursement
                              </Button>
                            )}
                        </div>
                      </CardContent>
                    </Card>
                  )
                })}
                {orders.length < ordersTotal && (
                  <div className="text-center pt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={loadMoreOrders}
                      disabled={ordersLoadingMore}
                    >
                      {ordersLoadingMore && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}
                      Charger plus ({orders.length}/{ordersTotal})
                    </Button>
                  </div>
                )}
              </div>
            )}
          </TabsContent>

          {/* ─── FACTURES (V3 — KinFacture) ─── */}
          <TabsContent value="factures" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                {invoices.length} facture(s) — professionnelles, avec QR de paiement mobile money.
              </p>
              <Button onClick={openInvoiceDialog}>
                <Plus className="w-4 h-4 mr-1" />
                Nouvelle facture
              </Button>
            </div>

            {invoices.length === 0 ? (
              <Card>
                <CardContent className="p-10 text-center space-y-3">
                  <p className="text-5xl">🧾</p>
                  <p className="font-semibold">Aucune facture pour le moment</p>
                  <p className="text-sm text-muted-foreground max-w-md mx-auto">
                    Crée une facture pro pour un client ou une entreprise : lignes détaillées, total en FC,
                    QR de paiement mobile money et lien de partage WhatsApp.
                  </p>
                  <Button onClick={openInvoiceDialog}>
                    <Plus className="w-4 h-4 mr-1" />
                    Créer ma première facture
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="grid md:grid-cols-2 gap-3 max-h-[70vh] overflow-y-auto scrollbar-thin pr-1">
                {invoices.map((inv) => {
                  const st = (inv.status as InvoiceStatus) || "draft"
                  return (
                    <Card key={inv.id} className="overflow-hidden">
                      <CardContent className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-mono font-bold text-sm">{inv.number}</p>
                            <p className="text-sm truncate">👤 {inv.clientName}</p>
                          </div>
                          <Badge variant="outline" className={`text-xs font-bold shrink-0 ${INVOICE_STATUS_STYLE[st]}`}>
                            {INVOICE_STATUS_LABELS[st]}
                          </Badge>
                        </div>
                        <p className="font-bold text-primary text-lg">
                          {formatFC(inv.totalFC)}
                          <span className="ml-1 text-xs font-normal text-muted-foreground">({formatUSD(inv.totalUSD)})</span>
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {parseInvItems(inv.items).length} ligne(s) · créée {timeAgo(inv.createdAt)}
                          {inv.dueDate ? ` · échéance ${inv.dueDate}` : ""}
                        </p>
                        <div className="flex flex-wrap gap-2 pt-1">
                          <Button size="sm" variant="outline" onClick={() => setInvPreview(inv)}>
                            👁️ Aperçu
                          </Button>
                          <Button size="sm" onClick={() => sendInvoiceWhatsApp(inv)}>
                            <MessageCircle className="w-4 h-4 mr-1 text-emerald-100" />
                            WhatsApp
                          </Button>
                          {(st === "draft" || st === "sent") && (
                            <Button size="sm" variant="outline" onClick={() => updateInvoiceStatus(inv, "paid")}>
                              ✅ Payée
                            </Button>
                          )}
                          {st === "draft" ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-destructive hover:text-destructive ml-auto"
                              onClick={() => deleteInvoice(inv)}
                              aria-label={`Supprimer le brouillon ${inv.number}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          ) : (
                            (st === "sent" || st === "paid") && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-red-600 hover:text-red-700 ml-auto"
                                onClick={() => {
                                  setInvCancel(inv)
                                  setInvCancelReason("")
                                }}
                                aria-label={`Annuler la facture ${inv.number}`}
                              >
                                🚫 Annuler
                              </Button>
                            )
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  )
                })}
              </div>
            )}
          </TabsContent>

          {/* ─── STATISTIQUES (V2) ─── */}
          <TabsContent value="stats" className="space-y-4">
            {statsLoading ? (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-24 rounded-2xl" />
                ))}
              </div>
            ) : !stats ? (
              <Card>
                <CardContent className="p-10 text-center space-y-3">
                  <p className="text-5xl">📊</p>
                  <p className="font-semibold">Statistiques indisponibles</p>
                  <p className="text-sm text-muted-foreground">La connexion a échoué. Tes données sont intactes.</p>
                  <Button variant="outline" onClick={loadStats}>
                    Réessayer
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <>
                {/* KPIs */}
                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
                  <Card>
                    <CardContent className="p-4 space-y-1">
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <Eye className="w-3.5 h-3.5" /> Vues ({statsDays} j)
                      </p>
                      <p className="text-2xl font-extrabold">{stats.views.period}</p>
                      <p
                        className={`text-xs font-medium flex items-center gap-1 ${
                          stats.trendPct >= 0 ? "text-emerald-600" : "text-red-600"
                        }`}
                      >
                        {stats.trendPct >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                        {stats.trendPct >= 0 ? "+" : ""}
                        {stats.trendPct}% vs 7 j précédents
                      </p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-4 space-y-1">
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <UserCheck className="w-3.5 h-3.5" /> Visiteurs uniques ({statsDays} j)
                      </p>
                      <p className="text-2xl font-extrabold">{stats.views.uniques?.period ?? 0}</p>
                      <p className="text-xs text-muted-foreground">{stats.views.uniques?.total ?? 0} sur l&apos;horizon du plan</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-4 space-y-1">
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <ShoppingCart className="w-3.5 h-3.5" /> Commandes ({statsDays} j)
                      </p>
                      <p className="text-2xl font-extrabold">{stats.orders.period}</p>
                      <p className="text-xs text-muted-foreground">{stats.orders.total} au total</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-4 space-y-1">
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <Percent className="w-3.5 h-3.5" /> Conversion
                      </p>
                      <p className="text-2xl font-extrabold">{stats.conversionPct}%</p>
                      <p className="text-xs text-muted-foreground">vues → commandes</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-4 space-y-1">
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" /> Fidélité
                      </p>
                      <p className="text-2xl font-extrabold">{stats.repeatCustomers}</p>
                      <p className="text-xs text-muted-foreground">clients à 2+ commandes</p>
                    </CardContent>
                  </Card>
                </div>

                {/* Graphique vues vs commandes */}
                <Card>
                  <CardContent className="p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-sm">Vues &amp; commandes — 14 derniers jours</p>
                      <div className="flex gap-3 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-sm bg-primary inline-block" /> Vues
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-sm bg-amber-400 inline-block" /> Commandes
                        </span>
                      </div>
                    </div>
                    <div className="flex items-end gap-1.5">
                      {stats.views.series.map((pt, i) => {
                        const maxV = Math.max(...stats.views.series.map((p) => p.count), 1)
                        const ordersCount = stats.orders.series[i]?.count ?? 0
                        const maxO = Math.max(...stats.orders.series.map((p) => p.count), 1)
                        const vh = Math.max((pt.count / maxV) * 100, pt.count > 0 ? 8 : 2)
                        const oh = Math.max((ordersCount / maxO) * 100, ordersCount > 0 ? 8 : 2)
                        const d = new Date(pt.day + "T00:00:00Z")
                        const label = `${d.getUTCDate()}/${d.getUTCMonth() + 1}`
                        return (
                          <div
                            key={pt.day}
                            className="flex-1 flex flex-col items-center gap-1 min-w-0"
                            title={`${label} — ${pt.count} vue(s), ${ordersCount} commande(s)`}
                          >
                            <div className="w-full flex items-end justify-center gap-0.5 h-32">
                              <div className="w-1/2 max-w-[14px] bg-primary/80 rounded-t" style={{ height: `${vh}%` }} />
                              <div className="w-1/2 max-w-[14px] bg-amber-400 rounded-t" style={{ height: `${oh}%` }} />
                            </div>
                            <span className="text-[9px] text-muted-foreground whitespace-nowrap">
                              {i % 2 === 0 ? label : ""}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </CardContent>
                </Card>

                {/* Top produits + suivi */}
                <div className="grid md:grid-cols-2 gap-4">
                  <Card>
                    <CardContent className="p-5 space-y-3">
                      <p className="font-semibold text-sm flex items-center gap-1.5">
                        <Trophy className="w-4 h-4 text-amber-500" /> Produits stars
                      </p>
                      {stats.topProducts.length === 0 ? (
                        <p className="text-sm text-muted-foreground">Aucune vente sur la période.</p>
                      ) : (
                        <div className="space-y-2.5">
                          {stats.topProducts.map((tp, i) => (
                            <div key={tp.productId || tp.name} className="flex items-center gap-3 text-sm">
                              <span className="w-6 h-6 rounded-lg bg-muted flex items-center justify-center text-xs font-bold">
                                {i + 1}
                              </span>
                              <span className="text-lg">{tp.emoji}</span>
                              <div className="flex-1 min-w-0">
                                <p className="font-medium truncate">{tp.name}</p>
                                <p className="text-xs text-muted-foreground">
                                  {tp.qty} vendu(s) · {tp.orders} commande(s)
                                </p>
                              </div>
                              <span className="font-bold text-primary text-sm">{formatUSD(tp.revenueUSD)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardContent className="p-5 space-y-3">
                      <p className="font-semibold text-sm">Suivi des commandes ({statsDays} j)</p>
                      <div className="space-y-2">
                        {ORDER_STATUSES.map((k) => {
                          const v = stats.statusFunnel[k] ?? 0
                          const max = Math.max(...Object.values(stats.statusFunnel), 1)
                          const terminal = ["cancelled", "returned", "refunded", "disputed"].includes(k)
                          const bar = terminal
                            ? "bg-red-300"
                            : k === "paid" || k === "delivered"
                              ? "bg-emerald-500"
                              : k === "out_for_delivery"
                                ? "bg-sky-400"
                                : k === "new"
                                  ? "bg-amber-400"
                                  : "bg-emerald-400/70"
                          return (
                            <div key={k} className="flex items-center gap-2 text-sm">
                              <span className="w-32 text-xs text-muted-foreground shrink-0 truncate">
                                {ORDER_STATUS_LABELS[k] ?? k}
                              </span>
                              <div className="flex-1 h-5 bg-muted rounded-md overflow-hidden">
                                <div
                                  className={`h-full rounded-md ${bar}`}
                                  style={{ width: `${(v / max) * 100}%` }}
                                />
                              </div>
                              <span className="w-6 text-right font-bold text-xs">{v}</span>
                            </div>
                          )
                        })}
                      </div>
                      <div className="pt-2 border-t flex flex-wrap gap-1.5">
                        {(
                          [
                            ["mpesa", "M-Pesa"],
                            ["airtel", "Airtel"],
                            ["orange", "Orange"],
                            ["cash", "Espèces"],
                          ] as const
                        ).map(([k, label]) => (
                          <Badge key={k} variant="outline" className="text-xs">
                            {label} : {stats.payments[k] ?? 0}
                          </Badge>
                        ))}
                      </div>
                      <p className="text-xs text-muted-foreground">Panier moyen : {formatUSD(stats.avgBasketUSD)}</p>
                    </CardContent>
                  </Card>
                </div>
              </>
            )}
          </TabsContent>

          {/* ─── ALERTES SMS (V2) ─── */}
          {/* ─── V6 CROISSANCE : livraison + codes promo + BOOST V10 ─── */}
          <TabsContent value="croissance" className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4 items-start">
              {/* V10 — Promotion payante (indépendante de Premium) */}
              <BoostPanel slug={slug} />
              {/* Zones de livraison */}
              <Card>
                <CardContent className="p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-xl bg-emerald-100 flex items-center justify-center">
                      <Truck className="w-5 h-5 text-emerald-700" />
                    </div>
                    <div>
                      <p className="font-bold leading-tight">Livraison & retrait</p>
                      <p className="text-xs text-muted-foreground">Frais ajoutés au checkout · retrait sans adresse</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Ex : Gombe"
                      value={zName}
                      onChange={(e) => setZName(e.target.value)}
                      maxLength={60}
                      className="flex-1"
                      aria-label="Nom de la zone"
                    />
                    <Input
                      type="number"
                      placeholder="Frais FC"
                      value={zFee}
                      onChange={(e) => setZFee(e.target.value)}
                      min={0}
                      className="w-28 shrink-0"
                      aria-label="Frais de livraison en FC"
                    />
                    <Button onClick={addZone} disabled={zSaving || zName.trim().length < 2} aria-label="Ajouter la zone">
                      {zSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                    </Button>
                  </div>
                  {/* LOT 2 — type d'option : livraison OU point de retrait en boutique */}
                  <div className="flex items-center gap-2">
                    <Label className="text-xs text-muted-foreground shrink-0">Type</Label>
                    <Select value={zKind} onValueChange={setZKind}>
                      <SelectTrigger className="h-9 flex-1" aria-label="Type d'option (livraison ou retrait)">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {DELIVERY_KINDS.map((k) => (
                          <SelectItem key={k} value={k}>
                            {DELIVERY_KIND_LABELS[k]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {zoneEdit && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
                      <span className="truncate">
                        Modification de <strong>{zoneEdit.name}</strong>
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setZoneEdit(null)
                          setZName("")
                          setZFee("")
                          setZKind("standard")
                        }}
                      >
                        Annuler
                      </Button>
                    </div>
                  )}
                  {zones.length === 0 ? (                    <p className="text-sm text-muted-foreground text-center py-4 border border-dashed rounded-xl">
                      Aucune zone — tes clients tapent librement leur commune (0 FC de frais).
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-72 overflow-y-auto scrollbar-thin pr-1">
                      {zones.map((z) => (
                        <div
                          key={z.id}
                          className={`rounded-xl border p-3 flex items-center gap-2 ${z.active ? "bg-card" : "bg-muted/40 opacity-70"}`}
                        >
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-sm truncate flex items-center gap-1.5">
                              {z.kind === "pickup" ? (
                                <Store className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                              ) : (
                                <Truck className="w-3.5 h-3.5 text-primary shrink-0" />
                              )}
                              {z.name}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {z.feeFC > 0 ? `${formatFC(z.feeFC)} de frais` : z.kind === "pickup" ? "Retrait gratuit" : "Livraison gratuite"}
                              {z.kind === "pickup" ? " · point de retrait" : ""}
                              {!z.active && " · masquée"}
                            </p>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 shrink-0"
                            onClick={() => editZone(z)}
                            aria-label={`Modifier la zone ${z.name}`}
                          >
                            <Pencil className="w-4 h-4" />
                          </Button>
                          <Button variant="outline" size="sm" className="shrink-0" onClick={() => toggleZone(z)}>
                            {z.active ? "Masquer" : "Activer"}
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 shrink-0 text-destructive"
                            onClick={() => deleteZone(z.id)}
                            aria-label={`Supprimer la zone ${z.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Codes promo */}
              <Card>
                <CardContent className="p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-xl bg-amber-100 flex items-center justify-center">
                      <TicketPercent className="w-5 h-5 text-amber-700" />
                    </div>
                    <div>
                      <p className="font-bold leading-tight">Codes promo</p>
                      <p className="text-xs text-muted-foreground">Remises validées automatiquement au checkout</p>
                    </div>
                  </div>
                  <div className="space-y-2 rounded-xl border bg-muted/30 p-3">
                    <div className="flex gap-2">
                      <Input
                        placeholder="CODE (ex : BIENVENUE10)"
                        value={cCode}
                        onChange={(e) => setCCode(e.target.value.toUpperCase())}
                        maxLength={16}
                        className="flex-1 font-mono"
                        aria-label="Code promo"
                        disabled={!!couponEdit}
                      />
                      <Select value={cType} onValueChange={(v) => setCType(v as CouponType)}>
                        <SelectTrigger className="w-32 shrink-0" aria-label="Type de remise">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="percent">% de remise</SelectItem>
                          <SelectItem value="fixed">Montant fixe $</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex gap-2">
                      <Input
                        type="number"
                        placeholder={cType === "percent" ? "Valeur % (1-90)" : "Valeur $ (ex : 2)"}
                        value={cValue}
                        onChange={(e) => setCValue(e.target.value)}
                        min={0}
                        className="flex-1"
                        aria-label="Valeur de la remise"
                      />
                      <Input
                        type="number"
                        placeholder="Panier min $ (0)"
                        value={cMin}
                        onChange={(e) => setCMin(e.target.value)}
                        min={0}
                        className="flex-1"
                        aria-label="Panier minimum en dollars"
                      />
                      <Input
                        type="number"
                        placeholder="Max uses (0 = ∞)"
                        value={cMaxUses}
                        onChange={(e) => setCMaxUses(e.target.value)}
                        min={0}
                        className="flex-1"
                        aria-label="Nombre maximum d'utilisations"
                      />
                    </div>
                    {couponEdit && (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
                        <span className="truncate">
                          Modification de <strong className="font-mono">{couponEdit.code}</strong>
                        </span>
                        <Button variant="ghost" size="sm" onClick={cancelCouponEdit}>
                          Annuler
                        </Button>
                      </div>
                    )}
                    <Button onClick={addCoupon} disabled={cSaving || !cCode.trim() || !cValue} className="w-full">
                      {cSaving ? (
                        <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                      ) : (
                        <TicketPercent className="w-4 h-4 mr-1" />
                      )}
                      {couponEdit ? "Enregistrer les modifications" : "Créer le code promo"}
                    </Button>
                  </div>
                  {coupons.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-4 border border-dashed rounded-xl">
                      Aucun code promo — crée-en un pour booster tes ventes !
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-72 overflow-y-auto scrollbar-thin pr-1">
                      {coupons.map((c) => (
                        <div
                          key={c.id}
                          className={`rounded-xl border p-3 flex items-center gap-2 ${c.active ? "bg-card" : "bg-muted/40 opacity-70"}`}
                        >
                          <div className="flex-1 min-w-0">
                            <p className="font-mono font-bold text-sm truncate">{c.code}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              {couponCondition(c.type as CouponType, c.value, c.minTotalUSD)}
                              {c.maxUses > 0 ? ` · ${c.uses}/${c.maxUses} utilisations` : ` · ${c.uses} utilisation(s)`}
                              {!c.active && " · désactivé"}
                            </p>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 shrink-0"
                            onClick={() => editCoupon(c)}
                            aria-label={`Modifier le code ${c.code}`}
                          >
                            <Pencil className="w-4 h-4" />
                          </Button>
                          <Button variant="outline" size="sm" className="shrink-0" onClick={() => toggleCoupon(c)}>
                            {c.active ? "Désactiver" : "Activer"}
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 shrink-0 text-destructive"
                            onClick={() => deleteCoupon(c.id)}
                            aria-label={`Supprimer le code ${c.code}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* ─── V6 AVIS CLIENTS ─── */}
          <TabsContent value="avis" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">
                {visibleReviews.length > 0 ? (
                  <>
                    <span className="font-bold text-foreground inline-flex items-center gap-1">
                      <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                      {reviewAvg}/5
                    </span>{" "}
                    — {visibleReviews.length} avis visible(s) sur la boutique
                  </>
                ) : (
                  "Aucun avis visible — encourage tes clients à en laisser !"
                )}
              </p>
              <Button variant="outline" size="sm" onClick={loadReviews}>
                <RotateCcw className="w-4 h-4 mr-1" />
                Rafraîchir
              </Button>
            </div>

            {reviews.length === 0 ? (
              <Card>
                <CardContent className="p-10 text-center space-y-3">
                  <p className="text-5xl">⭐</p>
                  <p className="font-semibold">Aucun avis pour le moment</p>
                  <p className="text-sm text-muted-foreground">
                    Tes clients peuvent laisser un avis depuis ta boutique — avec le badge « Commande vérifiée »
                    s'ils renseignent leur référence.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {reviews.map((r) => (
                  <div key={r.id} className={`rounded-xl border p-4 ${r.hidden ? "bg-muted/40 opacity-70" : "bg-card"}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm flex items-center gap-1.5 flex-wrap">
                          {r.authorName}
                          {r.orderId && (
                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-1.5 py-0.5 flex items-center gap-0.5">
                              <CheckCircle2 className="w-3 h-3" />
                              Commande vérifiée
                            </span>
                          )}
                          {r.hidden && (
                            <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-1.5 py-0.5 flex items-center gap-0.5">
                              <EyeOff className="w-3 h-3" />
                              Masqué
                            </span>
                          )}
                        </p>
                        <div className="mt-1">
                          {[1, 2, 3, 4, 5].map((i) => (
                            <Star
                              key={i}
                              className={`w-3.5 h-3.5 inline-block ${
                                i <= r.rating ? "fill-amber-400 text-amber-400" : "fill-muted text-muted-foreground/30"
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                      <span className="text-[11px] text-muted-foreground shrink-0">{timeAgo(r.createdAt)}</span>
                    </div>
                    {r.comment && <p className="text-sm text-muted-foreground mt-2 whitespace-pre-line">{r.comment}</p>}
                    {r.reply && (
                      <div className="mt-2 rounded-lg bg-muted px-3 py-2">
                        <p className="text-[11px] font-bold">Ta réponse</p>
                        <p className="text-sm text-muted-foreground whitespace-pre-line">{r.reply}</p>
                      </div>
                    )}
                    <div className="flex gap-2 mt-3">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setReplyTarget(r)
                          setReplyText(r.reply || "")
                        }}
                      >
                        <Pencil className="w-3.5 h-3.5 mr-1" />
                        {r.reply ? "Modifier la réponse" : "Répondre"}
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => toggleReviewHidden(r)}>
                        {r.hidden ? (
                          <>
                            <Eye className="w-3.5 h-3.5 mr-1" />
                            Restaurer
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3.5 h-3.5 mr-1" />
                            Masquer
                          </>
                        )}
                      </Button>
                      <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => deleteReview(r.id)}>
                        <Trash2 className="w-3.5 h-3.5 mr-1" />
                        Supprimer
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="notifications" className="space-y-3">
            {notifications.length === 0 ? (
              <Card>
                <CardContent className="p-10 text-center space-y-3">
                  <p className="text-5xl">🔔</p>
                  <p className="font-semibold">Aucune notification</p>
                  <p className="text-sm text-muted-foreground">
                    Les alertes SMS de tes commandes apparaîtront ici (vendeur + client).
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-2 max-h-[70vh] overflow-y-auto scrollbar-thin pr-1">
                {notifications.map((n) => (
                  <Card key={n.id}>
                    <CardContent className="p-4 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="text-xs">
                          {n.audience === "vendor" ? "🏪 Vendeur" : "👤 Client"}
                        </Badge>
                        <Badge
                          variant={n.status === "sent" ? "default" : n.status === "failed" ? "destructive" : "secondary"}
                          className="text-xs"
                        >
                          {n.status === "sent" ? "Envoyé" : n.status === "failed" ? "Échec" : "Simulé"}
                        </Badge>
                        <span className="text-xs text-muted-foreground">{n.to}</span>
                        <span className="ml-auto text-xs text-muted-foreground">{timeAgo(n.createdAt)}</span>
                      </div>
                      <p className="text-sm whitespace-pre-line bg-muted/50 rounded-lg p-3">{n.body}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* ─── STATUT (image WhatsApp) ─── */}
          <TabsContent value="statut">
            <StatusStudio store={store} storeLink={storeLink} />
          </TabsContent>

          {/* ─── DOMAINE PERSONNALISÉ (V7 — Premium) ─── */}
          <TabsContent value="domaine" className="space-y-4">
            {!premiumUnlocked ? (
              <Card className="max-w-2xl">
                <CardContent className="p-6 text-center space-y-4">
                  <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto">
                    <Globe className="w-7 h-7 text-primary" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-lg font-bold">Ton propre nom de domaine</h3>
                    <p className="text-sm text-muted-foreground max-w-md mx-auto">
                      Avec l&apos;offre Premium, relie ton domaine (ex. <span className="font-mono">maboutique.cd</span>) :
                      ta boutique devient accessible directement sur ton adresse, avec HTTPS automatique. 🔒
                    </p>
                  </div>
                  <Button onClick={() => setPremiumOpen(true)} className="bg-amber-500 hover:bg-amber-600 text-white">
                    <Crown className="w-4 h-4 mr-1.5" />
                    Passer Premium pour débloquer
                  </Button>
                </CardContent>
              </Card>
            ) : domLoading ? (
              <div className="max-w-2xl space-y-3">
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-40 w-full" />
              </div>
            ) : !domInfo?.customDomain ? (
              <Card className="max-w-2xl">
                <CardContent className="p-6 space-y-5">
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                      <Globe className="w-5.5 h-5.5 text-primary" />
                    </div>
                    <div>
                      <h3 className="font-bold">Relie ton nom de domaine</h3>
                      <p className="text-sm text-muted-foreground">
                        Ta boutique sera accessible sur <span className="font-medium text-foreground">https://ton-domaine.cd</span> en
                        plus de ton lien KinShop habituel.
                      </p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="domain-input">Nom de domaine</Label>
                    <div className="flex gap-2">
                      <Input
                        id="domain-input"
                        placeholder="maboutique.cd"
                        value={domInput}
                        onChange={(e) => setDomInput(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && claimDomain()}
                        className="font-mono"
                        maxLength={253}
                      />
                      <Button onClick={claimDomain} disabled={domBusy === "claim"}>
                        {domBusy === "claim" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4 mr-1" />}
                        Réserver
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Tu dois posséder ce domaine (acheté chez un registrar comme Namecheap, OVH, Cloudflare…). Tu pourras le
                      retirer à tout moment.
                    </p>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="max-w-2xl space-y-4">
                {/* Statut du domaine */}
                <Card>
                  <CardContent className="p-6 space-y-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                        <Globe className="w-5.5 h-5.5 text-primary" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-bold font-mono truncate">{domInfo.customDomain}</p>
                        {domInfo.verified ? (
                          <Badge variant="outline" className="mt-1 bg-emerald-50 text-emerald-700 border-emerald-200">
                            <CheckCircle2 className="w-3 h-3 mr-1" /> Actif
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="mt-1 bg-amber-100 text-amber-800 border-amber-200">
                            En attente de vérification DNS
                          </Badge>
                        )}
                      </div>
                      {domInfo.verified && (
                        <Button variant="outline" size="sm" onClick={() => window.open(`https://${domInfo.customDomain}`, "_blank")}>
                          <ExternalLink className="w-4 h-4 mr-1" />
                          Ouvrir
                        </Button>
                      )}
                    </div>
                    {domInfo.verified && (
                      <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800">
                        🎉 Ta boutique est aussi disponible sur{" "}
                        <span className="font-semibold font-mono">https://{domInfo.customDomain}</span>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {!domInfo.verified && (
                  <Card>
                    <CardContent className="p-6 space-y-5">
                      <h3 className="font-bold">Configuration DNS chez ton registrar</h3>
                      <p className="text-sm text-muted-foreground -mt-3">
                        Dans la gestion DNS de <span className="font-mono">{domInfo.customDomain}</span>, ajoute ces 2
                        enregistrements :
                      </p>

                      {/* Étape 1 — TXT propriété */}
                      <div className="rounded-lg border p-4 space-y-2.5">
                        <p className="text-sm font-semibold">
                          Étape 1 — Prouver que le domaine t&apos;appartient <span className="text-rose-600">*</span>
                        </p>
                        <div className="grid gap-2 sm:grid-cols-[auto_1fr_auto] sm:items-center text-sm">
                          <span className="text-muted-foreground">Type</span>
                          <span className="font-mono">TXT</span>
                          <span />
                          <span className="text-muted-foreground">Nom / Host</span>
                          <span className="font-mono break-all">{domInfo.verifyHost}</span>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => copyField(domInfo.verifyHost, "Nom TXT")}
                            aria-label="Copier le nom TXT"
                          >
                            <Copy className="w-4 h-4" />
                          </Button>
                          <span className="text-muted-foreground">Valeur</span>
                          <span className="font-mono break-all">kinshop-verify={domInfo.token}</span>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => copyField(`kinshop-verify=${domInfo.token}`, "Valeur TXT")}
                            aria-label="Copier la valeur TXT"
                          >
                            <Copy className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>

                      {/* Étape 2 — A / CNAME routage */}
                      <div className="rounded-lg border p-4 space-y-2.5">
                        <p className="text-sm font-semibold">Étape 2 — Relier le domaine au serveur KinShop</p>
                        <div className="grid gap-2 text-sm">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="outline" className="font-mono">A</Badge>
                            <span className="text-muted-foreground">si domaine racine :</span>
                            <span className="font-mono">@ → {domInfo.platformIPv4}</span>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => copyField(domInfo.platformIPv4, "Adresse IP")}
                              aria-label="Copier l'adresse IP"
                            >
                              <Copy className="w-4 h-4" />
                            </Button>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="outline" className="font-mono">CNAME</Badge>
                            <span className="text-muted-foreground">si sous-domaine (www…) :</span>
                            <span className="font-mono">www → {domInfo.platformDomain}</span>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => copyField(domInfo.platformDomain, "CNAME")}
                              aria-label="Copier le CNAME"
                            >
                              <Copy className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                      </div>

                      <Button onClick={verifyDomain} disabled={domBusy === "verify"} className="w-full sm:w-auto">
                        {domBusy === "verify" ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> Vérification DNS…
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-4 h-4 mr-1.5" /> Vérifier maintenant
                          </>
                        )}
                      </Button>
                    </CardContent>
                  </Card>
                )}

                <div className="flex justify-end">
                  <Button variant="outline" size="sm" onClick={() => setDomRemoveOpen(true)} className="text-rose-600 hover:text-rose-700">
                    <Trash2 className="w-4 h-4 mr-1.5" /> Retirer ce domaine
                  </Button>
                </div>
              </div>
            )}
          </TabsContent>

          {/* ─── RÉGLAGES ─── */}
          <TabsContent value="solde" className="space-y-4">
            <DashboardWallet slug={slug} />
          </TabsContent>

          <TabsContent value="reglages">
            <div className="max-w-2xl space-y-5">
            <Card>
              <CardContent className="p-6 space-y-5">
                <div className="space-y-2">
                  <Label>Nom de la boutique</Label>
                  <Input value={sName} onChange={(e) => setSName(e.target.value)} maxLength={60} />
                </div>

                <div className="space-y-2">
                  <Label>Logo (emoji)</Label>
                  <div className="flex flex-wrap gap-2">
                    {STORE_EMOJIS.map((e) => (
                      <button
                        key={e}
                        type="button"
                        onClick={() => setSEmoji(e)}
                        className={`w-10 h-10 rounded-xl text-xl flex items-center justify-center border-2 transition-all ${
                          sEmoji === e ? "border-primary bg-primary/10" : "border-border hover:border-primary/40"
                        }`}
                        aria-label={`Logo ${e}`}
                      >
                        {e}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Numéro WhatsApp</Label>
                    <Input value={sPhone} onChange={(e) => setSPhone(e.target.value)} maxLength={20} />
                  </div>
                  <div className="space-y-2">
                    <Label>Ville</Label>
                    <Input value={sCity} onChange={(e) => setSCity(e.target.value)} maxLength={40} />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Accroche (slogan)</Label>
                  <Input
                    value={sSlogan}
                    onChange={(e) => setSSlogan(e.target.value)}
                    maxLength={120}
                    placeholder="Ex : Livraison à Kinshasa en 24 h ✨"
                  />
                </div>

                <div className="space-y-2">
                  <Label>Description</Label>
                  <Textarea value={sDesc} onChange={(e) => setSDesc(e.target.value)} rows={3} maxLength={300} />
                </div>

                {/* P1 — thème de la vitrine : appliqué à la boutique publique */}
                <div className="space-y-2">
                  <Label>Couleur de la vitrine</Label>
                  <div className="flex flex-wrap gap-2">
                    {[
                      ["emerald", "Émeraude", "bg-emerald-500"],
                      ["gold", "Or KinShop", "bg-amber-500"],
                      ["blue", "Bleu", "bg-blue-500"],
                      ["rose", "Rose", "bg-rose-500"],
                      ["violet", "Violet", "bg-violet-500"],
                    ].map(([value, label, cls]) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setSTheme(value)}
                        className={`flex items-center gap-2 rounded-xl border-2 px-3 py-2 text-sm transition-all ${
                          sTheme === value ? "border-primary bg-primary/10 font-semibold" : "border-border hover:border-primary/40"
                        }`}
                      >
                        <span className={`w-4 h-4 rounded-full ${cls}`} />
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Taux FC/$ (1 $ en FC)</Label>
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={100}
                      max={100000}
                      value={sRate}
                      onChange={(e) => setSRate(e.target.value)}
                    />
                  </div>
                  <div className="rounded-xl bg-muted p-4 text-sm text-muted-foreground self-end">
                    💡 Taux actuel : <strong className="text-foreground">{formatFC(store.rateFC)}</strong> pour 1 $. Il sert à afficher
                    tous les prix en FC.
                  </div>
                </div>

                <Button onClick={saveSettings} disabled={savingSettings}>
                  {savingSettings ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                  Enregistrer les modifications
                </Button>
              </CardContent>
            </Card>

            {/* P1 — pause boutique : fermeture temporaire par le vendeur.
                Les visiteurs voient « Boutique en pause » et les commandes sont
                refusées serveur ; une suspension admin n'est pas réversible ici. */}
            <Card>
              <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="flex-1">
                  <p className="font-bold flex items-center gap-2">
                    {store.status === "paused" ? "⏸️ Boutique en pause" : "Boutique ouverte"}
                    <Badge variant={store.status === "paused" ? "destructive" : "secondary"} className="text-xs">
                      {store.status === "paused" ? "Pause" : "En ligne"}
                    </Badge>
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">
                    En pause, ta vitrine reste visible mais les commandes sont refusées. Tu peux rouvrir à tout moment.
                  </p>
                </div>
                <Button
                  variant="outline"
                  onClick={togglePause}
                  disabled={pausing || store.status === "suspended"}
                  className="shrink-0"
                >
                  {pausing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                  {store.status === "paused" ? "Réouvrir la boutique" : "Mettre en pause"}
                </Button>
              </CardContent>
            </Card>

            {/* P1 (Phase C) — Paiements directs : coordonnées d'encaissement Mobile Money.
                Ces coordonnées sont figées dans chaque commande au moment de sa création
                (snapshot immuable) — l'acheteur paie sur ton numéro puis déclare son
                paiement, et tu confirmes après vérification dans ton compte opérateur. */}
            <Card>
              <CardContent className="p-6 space-y-4">
                <div>
                  <p className="font-bold flex items-center gap-2">📲 Paiements directs (Mobile Money)</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Renseigne tes numéros d&apos;encaissement : l&apos;acheteur verra ces coordonnées figées dans sa
                    commande, y paiera lui-même, puis déclarera son paiement. Tu confirmeras après vérification
                    dans ton compte opérateur. Coordonnées jamais visibles publiquement (acheteur de la commande uniquement).
                  </p>
                </div>

                {directLoading ? (
                  <div className="flex items-center justify-center py-6">
                    <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                  </div>
                ) : (
                  <div className="space-y-3">
                    {directRows.map((row, idx) => (
                      <div key={row.provider} className="rounded-xl border p-3 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <p className="font-semibold text-sm">{DIRECT_LABELS[row.provider]}</p>
                          <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                            <input
                              type="checkbox"
                              checked={row.active}
                              onChange={(e) =>
                                setDirectRows((rows) =>
                                  rows.map((r, i) => (i === idx ? { ...r, active: e.target.checked } : r)),
                                )
                              }
                              className="w-4 h-4 accent-emerald-600"
                            />
                            Actif
                          </label>
                        </div>
                        {row.active && (
                          <div className="space-y-2">
                            <div className="grid sm:grid-cols-2 gap-2">
                              <Input
                                placeholder="Nom du titulaire (ex : MAMA NGO)"
                                value={row.accountName}
                                onChange={(e) =>
                                  setDirectRows((rows) =>
                                    rows.map((r, i) => (i === idx ? { ...r, accountName: e.target.value } : r)),
                                  )
                                }
                                maxLength={60}
                              />
                              <Input
                                type="tel"
                                placeholder="Numéro (ex : 0812345678)"
                                value={row.accountNumber}
                                onChange={(e) =>
                                  setDirectRows((rows) =>
                                    rows.map((r, i) => (i === idx ? { ...r, accountNumber: e.target.value } : r)),
                                  )
                                }
                                maxLength={20}
                              />
                            </div>
                            <Input
                              placeholder="Instructions (optionnel — ex : envoi en FC uniquement)"
                              value={row.instructions}
                              onChange={(e) =>
                                setDirectRows((rows) =>
                                  rows.map((r, i) => (i === idx ? { ...r, instructions: e.target.value } : r)),
                                )
                              }
                              maxLength={200}
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <Button onClick={saveDirectPayments} disabled={directSaving || directLoading}>
                  {directSaving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                  Enregistrer les coordonnées
                </Button>
                <p className="text-[11px] text-muted-foreground">
                  ⚠ Les commandes déjà créées conservent les coordonnées utilisées au moment de leur création
                  (snapshot immuable) — modifier ces champs n&apos;affecte que les nouvelles commandes.
                </p>
              </CardContent>
            </Card>
            </div>
          </TabsContent>

          {/* ─── CLIENTS (CRM minimal : fiches + LTV calculée serveur) ─── */}
          <TabsContent value="clients" className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:justify-between">
              <Input
                placeholder="Rechercher (nom, téléphone, e-mail, étiquette…)"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                className="sm:max-w-xs"
              />
              <div className="flex items-center gap-2">
                <p className="text-sm text-muted-foreground">{filteredCustomers.length} client(s)</p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportCustomersCSV}
                  disabled={filteredCustomers.length === 0}
                >
                  <FileText className="w-4 h-4 mr-1" />
                  Exporter CSV
                </Button>
              </div>
            </div>

            {filteredCustomers.length === 0 ? (
              <Card>
                <CardContent className="p-10 text-center space-y-2">
                  <p className="text-5xl">👥</p>
                  <p className="font-semibold">Aucun client pour le moment</p>
                  <p className="text-sm text-muted-foreground">
                    Les clients apparaissent automatiquement dès leur première commande.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-2 max-h-[70vh] overflow-y-auto scrollbar-thin pr-1">
                {filteredCustomers.map((c) => (
                  <Card key={c.phone}>
                    <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold shrink-0">
                        {(c.name || "?").slice(0, 1).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold truncate">{c.name || "Client sans nom"}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatPhoneDisplay(c.phone)}
                          {c.email ? ` · ${c.email}` : ""}
                        </p>
                        {c.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {c.tags.map((t) => (
                              <Badge key={t} variant="outline" className="text-[10px]">{t}</Badge>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="sm:text-right shrink-0">
                        <p className="font-bold text-primary text-sm">{formatFC(c.spentFC)}</p>
                        <p className="text-xs text-muted-foreground">
                          {c.ordersCount} commande(s)
                          {c.lastOrderAt ? ` · ${timeAgo(c.lastOrderAt)}` : " · jamais commandé"}
                        </p>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => openCustomer(c)}>
                        Fiche
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* ─── REMBOURSEMENTS (demande vendeur → décision admin) ─── */}
          <TabsContent value="remboursements" className="space-y-3">
            <div className="rounded-2xl border bg-card p-4 text-sm text-muted-foreground">
              Les demandes sont examinées par l’équipe KinShop. Un remboursement n’est « exécuté »
              qu’après validation : la commande passe alors en « Remboursée » et le client est crédité.
            </div>
            {refunds.length === 0 ? (
              <Card>
                <CardContent className="p-10 text-center space-y-2">
                  <p className="text-5xl">↩️</p>
                  <p className="font-semibold">Aucun remboursement</p>
                  <p className="text-sm text-muted-foreground">
                    Ouvre une commande payée (onglet Commandes) puis « Demander un remboursement ».
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3 max-h-[70vh] overflow-y-auto scrollbar-thin pr-1">
                {refunds.map((r) => (
                  <Card key={r.id}>
                    <CardContent className="p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-sm font-bold">
                            {r.order?.ref ?? r.orderId.slice(0, 8)}
                          </span>
                          <Badge
                            variant="outline"
                            className={`text-xs ${
                              r.status === "executed"
                                ? "bg-zinc-200 text-zinc-700 border-zinc-300"
                                : r.status === "approved"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                                  : r.status === "rejected"
                                    ? "bg-red-50 text-red-700 border-red-300"
                                    : "bg-amber-50 text-amber-700 border-amber-300"
                            }`}
                          >
                            {REFUND_STATUS_LABELS[r.status] ?? r.status}
                          </Badge>
                          <Badge variant="outline" className="text-xs">
                            {REFUND_METHOD_LABELS[r.method] ?? r.method}
                          </Badge>
                        </div>
                        <span className="text-xs text-muted-foreground">{timeAgo(r.createdAt)}</span>
                      </div>
                      <p className="text-sm">
                        <span className="text-muted-foreground">Client :</span>{" "}
                        <strong>{r.order?.customerName ?? "—"}</strong>{" "}
                        <span className="text-muted-foreground">· Montant demandé :</span>{" "}
                        <strong className="text-primary">{formatUSD(r.amountUSD)}</strong>
                      </p>
                      <p className="text-sm text-muted-foreground italic">Motif : {r.reason}</p>
                      {r.reference && (
                        <p className="text-xs text-muted-foreground">Réf. remboursement : {r.reference}</p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {r.requestedByType === "owner" ? "Demandé par la boutique" : "Demandé par le client"}
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>

        {/* Dialog : demande de remboursement */}
        <Dialog open={!!refundTarget} onOpenChange={(o) => !o && setRefundTarget(null)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Demander un remboursement</DialogTitle>
              <DialogDescription>
                Commande {refundTarget?.ref} — {refundTarget ? formatUSD(refundTarget.totalUSD) : ""}. La
                demande sera examinée par l’équipe KinShop ; la commande passera « En litige » le temps de
                l’analyse.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label htmlFor="refund-amount">Montant à rembourser (USD)</Label>
                <Input
                  id="refund-amount"
                  type="number"
                  min={0}
                  max={refundTarget?.totalUSD ?? 0}
                  step="0.01"
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                />
              </div>
              <div>
                <Label>Moyen de remboursement</Label>
                <Select value={refundMethod} onValueChange={setRefundMethod}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mobile_money">Mobile Money</SelectItem>
                    <SelectItem value="cash">Espèces</SelectItem>
                    <SelectItem value="other">Autre</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="refund-reason">Motif (obligatoire)</Label>
                <Textarea
                  id="refund-reason"
                  rows={3}
                  maxLength={300}
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="Ex : produit non conforme reçu par le client…"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setRefundTarget(null)} disabled={refundBusy}>
                Annuler
              </Button>
              <Button onClick={submitRefund} disabled={refundBusy}>
                {refundBusy && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}
                Envoyer la demande
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Dialog : fiche client (CRM minimal) */}
        <Dialog open={!!customerTarget} onOpenChange={(o) => !o && setCustomerTarget(null)}>
          <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto scrollbar-thin">
            <DialogHeader>
              <DialogTitle>Fiche client</DialogTitle>
              <DialogDescription>
                {customerTarget ? formatPhoneDisplay(customerTarget.phone) : ""} ·{" "}
                {customerTarget?.ordersCount ?? 0} commande(s) · LTV{" "}
                {customerTarget ? formatFC(customerTarget.spentFC) : ""}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label htmlFor="c-name">Nom</Label>
                <Input id="c-name" value={cName} maxLength={80} onChange={(e) => setCName(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="c-email">E-mail</Label>
                <Input
                  id="c-email"
                  type="email"
                  value={cEmail}
                  maxLength={120}
                  onChange={(e) => setCEmail(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="c-tags">Étiquettes (séparées par des virgules)</Label>
                <Input
                  id="c-tags"
                  value={cTags}
                  maxLength={200}
                  placeholder="VIP, Grossiste, À relancer…"
                  onChange={(e) => setCTags(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="c-notes">Notes internes (jamais publiques)</Label>
                <Textarea
                  id="c-notes"
                  rows={3}
                  maxLength={1000}
                  value={cNotes}
                  onChange={(e) => setCNotes(e.target.value)}
                />
              </div>
              {customerTarget && (
                <div className="rounded-xl bg-muted/60 p-3 space-y-1">
                  <p className="text-xs font-semibold text-muted-foreground">Dernières commandes</p>
                  {orders
                    .filter((o) => normalizePhone(o.customerPhone) === customerTarget.phone)
                    .slice(0, 8)
                    .map((o) => (
                      <p key={o.id} className="text-xs">
                        <span className="font-mono">{o.ref}</span> · {formatFC(o.totalFC)} ·{" "}
                        {timeAgo(o.createdAt)}
                      </p>
                    ))}
                  {orders.filter((o) => normalizePhone(o.customerPhone) === customerTarget.phone).length === 0 && (
                    <p className="text-xs text-muted-foreground">Aucune commande chargée pour ce client.</p>
                  )}
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCustomerTarget(null)} disabled={customerSaving}>
                Annuler
              </Button>
              <Button onClick={saveCustomer} disabled={customerSaving}>
                {customerSaving && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}
                Enregistrer
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Dialog : réponse publique à un avis */}
        <Dialog
          open={!!replyTarget}
          onOpenChange={(o) => {
            if (!o) {
              setReplyTarget(null)
              setReplyText("")
            }
          }}
        >
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Répondre à l&apos;avis</DialogTitle>
              <DialogDescription>
                {replyTarget ? `${replyTarget.authorName} · ${replyTarget.rating}/5` : ""} — ta réponse est publique sous
                l&apos;avis, sur la vitrine.
              </DialogDescription>
            </DialogHeader>
            <Textarea
              rows={4}
              maxLength={500}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Merci pour ton retour ! Nous t'attendons pour ta prochaine commande…"
            />
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setReplyTarget(null)
                  setReplyText("")
                }}
                disabled={replySaving}
              >
                Annuler
              </Button>
              <Button onClick={saveReply} disabled={replySaving}>
                {replySaving && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}
                Publier
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </main>

      {/* Dialog : ajout produit */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto scrollbar-thin">
          <DialogHeader>
            <DialogTitle>Nouveau produit</DialogTitle>
            <DialogDescription>Ajoute un article à ton catalogue, avec ses photos.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-[70px_1fr] gap-3">
              <div className="space-y-2">
                <Label>Emoji</Label>
                <Input className="text-center text-xl" value={pEmoji} onChange={(e) => setPEmoji(e.target.value)} maxLength={4} />
              </div>
              <div className="space-y-2">
                <Label>Nom du produit *</Label>
                <Input placeholder="Ex : Chaussures Nike 42" value={pName} onChange={(e) => setPName(e.target.value)} maxLength={80} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Prix ($) *</Label>
                <Input type="number" min="0" step="0.5" placeholder="12" value={pPrice} onChange={(e) => setPPrice(e.target.value)} />
                <p className="text-xs text-muted-foreground">
                  {pPrice && Number(pPrice) > 0 ? `≈ ${formatFC(Number(pPrice) * store.rateFC)}` : " "}
                </p>
              </div>
              <div className="space-y-2">
                <Label>Catégorie</Label>
                <Select value={pCategory} onValueChange={setPCategory}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {/* P2 — catégorie structurée (affichée en navigation vitrine) */}
            {storeCats.length > 0 && (
              <div className="space-y-2">
                <Label>
                  Rayon de la vitrine{" "}
                  <span className="text-xs text-muted-foreground">(optionnel — classe le produit dans tes catégories)</span>
                </Label>
                <Select
                  value={pStoreCatId || "— Aucun rayon —"}
                  onValueChange={(v) => setPStoreCatId(v === "— Aucun rayon —" ? "" : v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="— Aucun rayon —" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="— Aucun rayon —">— Aucun rayon —</SelectItem>
                    {storeCats.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* V4 → Mission Premium — galerie (quota plan + optimisation serveur) */}
            <ProductImagesEditor
              images={pImages}
              onChange={setPImages}
              maxImages={planQuotas.maxImages}
              premiumUnlocked={premiumUnlocked}
              optimizeStoreId={store.id}
              onUpgrade={() => openPremiumDialog(true)}
            />

            {/* Mission Premium — présentation commerciale (description + caractéristiques) */}
            <ProductDescriptionEditor
              description={pDesc}
              onDescriptionChange={setPDesc}
              specs={pSpecs}
              onSpecsChange={setPSpecs}
              maxDescriptionChars={planQuotas.maxDescriptionChars}
              maxSpecs={planQuotas.maxSpecs}
              premiumUnlocked={premiumUnlocked}
              onUpgrade={() => openPremiumDialog(true)}
            />

            {/* Mission Premium — aperçu avant publication (rendu vitrine réel) */}
            <div className="rounded-xl border border-dashed border-primary/40 p-3 space-y-2 bg-emerald-50/30">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full text-primary"
                onClick={() => setPreviewAdd((v) => !v)}
                aria-expanded={previewAdd}
              >
                <Eye className="w-4 h-4 mr-1.5" />
                {previewAdd ? "Masquer l'aperçu boutique" : "Voir l'aperçu boutique"}
              </Button>
              {previewAdd && (
                <div className="flex flex-col sm:flex-row gap-4 justify-center items-start pt-1">
                  <StorefrontCardPreview p={previewAddData} rate={store.rateFC} />
                  <StorefrontDetailPreview p={previewAddData} rate={store.rateFC} />
                </div>
              )}
              <p className="text-[11px] text-center text-muted-foreground">
                Aperçu identique au rendu mobile et desktop de ta vitrine publique.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>Annuler</Button>
            <Button onClick={addProduct} disabled={adding}>
              {adding ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Plus className="w-4 h-4 mr-1" />}
              Ajouter
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog : édition produit (V4) */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto scrollbar-thin">
          <DialogHeader>
            <DialogTitle>Modifier le produit</DialogTitle>
            <DialogDescription>Mets à jour les infos et les photos de ton article.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-[70px_1fr] gap-3">
              <div className="space-y-2">
                <Label>Emoji</Label>
                <Input className="text-center text-xl" value={editEmoji} onChange={(e) => setEditEmoji(e.target.value)} maxLength={4} />
              </div>
              <div className="space-y-2">
                <Label>Nom du produit *</Label>
                <Input value={editName} onChange={(e) => setEditName(e.target.value)} maxLength={80} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Prix ($) *</Label>
                <Input type="number" min="0" step="0.5" value={editPrice} onChange={(e) => setEditPrice(e.target.value)} />
                <p className="text-xs text-muted-foreground">
                  {editPrice && Number(editPrice) > 0 ? `≈ ${formatFC(Number(editPrice) * store.rateFC)}` : " "}
                </p>
              </div>
              <div className="space-y-2">
                <Label>Stock</Label>
                <Input type="number" min="0" value={editStock} onChange={(e) => setEditStock(e.target.value)} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Catégorie</Label>
              <Select value={editCategory} onValueChange={setEditCategory}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {/* P2 — catégorie structurée (affichée en navigation vitrine) */}
            {storeCats.length > 0 && (
              <div className="space-y-2">
                <Label>
                  Rayon de la vitrine{" "}
                  <span className="text-xs text-muted-foreground">(optionnel — classe le produit dans tes catégories)</span>
                </Label>
                <Select
                  value={editStoreCatId || "— Aucun rayon —"}
                  onValueChange={(v) => setEditStoreCatId(v === "— Aucun rayon —" ? "" : v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="— Aucun rayon —" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="— Aucun rayon —">— Aucun rayon —</SelectItem>
                    {storeCats.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Mission Premium — galerie (quota plan + optimisation serveur) */}
            <ProductImagesEditor
              images={editImages}
              onChange={setEditImages}
              maxImages={planQuotas.maxImages}
              premiumUnlocked={premiumUnlocked}
              optimizeStoreId={store.id}
              onUpgrade={() => openPremiumDialog(true)}
            />

            {/* Mission Premium — présentation commerciale (description + caractéristiques) */}
            <ProductDescriptionEditor
              description={editDesc}
              onDescriptionChange={setEditDesc}
              specs={editSpecs}
              onSpecsChange={setEditSpecs}
              maxDescriptionChars={planQuotas.maxDescriptionChars}
              maxSpecs={planQuotas.maxSpecs}
              premiumUnlocked={premiumUnlocked}
              onUpgrade={() => openPremiumDialog(true)}
            />

            {/* Mission Premium — aperçu avant publication (rendu vitrine réel) */}
            <div className="rounded-xl border border-dashed border-primary/40 p-3 space-y-2 bg-emerald-50/30">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full text-primary"
                onClick={() => setPreviewEdit((v) => !v)}
                aria-expanded={previewEdit}
              >
                <Eye className="w-4 h-4 mr-1.5" />
                {previewEdit ? "Masquer l'aperçu boutique" : "Voir l'aperçu boutique"}
              </Button>
              {previewEdit && (
                <div className="flex flex-col sm:flex-row gap-4 justify-center items-start pt-1">
                  <StorefrontCardPreview p={previewEditData} rate={store.rateFC} />
                  <StorefrontDetailPreview p={previewEditData} rate={store.rateFC} />
                </div>
              )}
              <p className="text-[11px] text-center text-muted-foreground">
                Aperçu identique au rendu mobile et desktop de ta vitrine publique.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>Annuler</Button>
            <Button onClick={saveEditProduct} disabled={savingEdit}>
              {savingEdit ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <CheckCircle2 className="w-4 h-4 mr-1" />}
              Enregistrer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog : partage */}
      <Dialog open={shareOpen} onOpenChange={setShareOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Partage ta boutique 🚀</DialogTitle>
            <DialogDescription>Colle ce lien dans ton statut WhatsApp, tes messages ou ta page Facebook.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex gap-2">
              <Input readOnly value={storeLink} className="font-mono text-sm" />
              <Button onClick={copyLink} className="shrink-0">
                {copied ? <CheckCircle2 className="w-4 h-4" /> : <Copy className="w-4 h-4 mr-1" />}
                {copied ? "Copié" : "Copier"}
              </Button>
            </div>
            <div className="rounded-xl bg-muted p-4 text-sm">
              <p className="font-semibold mb-1">Message prêt à publier :</p>
              <p className="text-muted-foreground">
                « 🛍️ Ma boutique est en ligne ! Passe commande en 2 clics 👉 {storeLink} »
              </p>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog : formulaire Premium */}
      <Dialog open={premiumOpen} onOpenChange={openPremiumDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Crown className="w-5 h-5 text-amber-500" />
              Passer Premium — {premiumPriceUSD} $/mois
            </DialogTitle>
            <DialogDescription>
              Paiement sécurisé par mobile money via Chariow (M-Pesa, Airtel Money, Orange Money).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Email *</Label>
              <Input
                type="email"
                placeholder="toi@exemple.com"
                value={premEmail}
                onChange={(e) => setPremEmail(e.target.value)}
                maxLength={120}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Prénom *</Label>
                <Input value={premFirst} onChange={(e) => setPremFirst(e.target.value)} maxLength={50} />
              </div>
              <div className="space-y-2">
                <Label>Nom</Label>
                <Input value={premLast} onChange={(e) => setPremLast(e.target.value)} maxLength={50} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Téléphone (mobile money) *</Label>
              <Input placeholder="0812345678" value={premPhone} onChange={(e) => setPremPhone(e.target.value)} maxLength={20} />
            </div>
            <div className="rounded-xl bg-amber-500/10 border border-amber-400/40 p-3 text-xs text-muted-foreground">
              Tu recevras une notification sur ton téléphone pour valider le paiement avec ton code PIN.
              Ton Premium s&apos;active automatiquement dès confirmation.
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPremiumOpen(false)}>
              Annuler
            </Button>
            <Button onClick={startPremiumCheckout} disabled={submitting} className="bg-amber-500 hover:bg-amber-600 text-amber-950 font-bold">
              {submitting ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Crown className="w-4 h-4 mr-1" />}
              Payer {premiumPriceUSD} $/mois
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog : paiement simulé (mode démo sans clés Chariow) */}
      <Dialog open={simOpen} onOpenChange={setSimOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-500" />
              Paiement Chariow (démo)
            </DialogTitle>
            <DialogDescription>
              Les clés Chariow ne sont pas encore configurées — on simule l&apos;étape de paiement mobile
              money pour tester le parcours complet.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-2xl border bg-muted/50 p-4 space-y-3 text-center">
            <p className="text-4xl">📱</p>
            <p className="text-sm">
              Sur ton téléphone, une notification <strong>M-Pesa / Airtel / Orange</strong> te demanderait
              de valider <strong>{premiumPriceUSD} $</strong> avec ton code PIN.
            </p>
          </div>
          <DialogFooter className="flex-col gap-2 sm:flex-col">
            <Button onClick={confirmSim} disabled={simPaying} className="w-full">
              {simPaying ? (
                <Loader2 className="w-4 h-4 mr-1 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4 mr-1" />
              )}
              Simuler la validation du paiement
            </Button>
            <Button variant="ghost" className="w-full" onClick={() => setSimOpen(false)}>
              Annuler
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog : création facture (KinFacture) */}
      <Dialog open={invOpen} onOpenChange={setInvOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Nouvelle facture 🧾</DialogTitle>
            <DialogDescription>
              Une facture pro avec QR de paiement mobile money, partageable par WhatsApp.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 max-h-[60vh] overflow-y-auto scrollbar-thin pr-1">
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Client *</Label>
                <Input placeholder="Nom du client ou entreprise" value={invClientName} onChange={(e) => setInvClientName(e.target.value)} maxLength={80} />
              </div>
              <div className="space-y-2">
                <Label>Téléphone client (WhatsApp)</Label>
                <Input placeholder="0812345678" value={invClientPhone} onChange={(e) => setInvClientPhone(e.target.value)} maxLength={20} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Échéance (optionnel)</Label>
              <Input type="date" value={invDueDate} onChange={(e) => setInvDueDate(e.target.value)} />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Lignes de la facture *</Label>
                {products.length > 0 && (
                  <Select value="" onValueChange={addCatalogLine}>
                    <SelectTrigger className="h-8 w-[190px] text-xs">
                      <SelectValue placeholder="＋ Importer du catalogue" />
                    </SelectTrigger>
                    <SelectContent>
                      {products.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.emoji} {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
              {invLines.map((line, idx) => (
                <div key={idx} className="grid grid-cols-[1fr_64px_110px_36px] gap-2 items-start">
                  <Input
                    placeholder="Description"
                    value={line.desc}
                    onChange={(e) => setInvLines((ls) => ls.map((l, i) => (i === idx ? { ...l, desc: e.target.value } : l)))}
                    maxLength={120}
                    aria-label={`Description ligne ${idx + 1}`}
                  />
                  <Input
                    type="number"
                    min="1"
                    value={line.qty}
                    onChange={(e) => setInvLines((ls) => ls.map((l, i) => (i === idx ? { ...l, qty: Number(e.target.value) } : l)))}
                    aria-label={`Quantité ligne ${idx + 1}`}
                  />
                  <Input
                    type="number"
                    min="0"
                    placeholder="Prix FC"
                    value={line.unitFC || ""}
                    onChange={(e) => setInvLines((ls) => ls.map((l, i) => (i === idx ? { ...l, unitFC: Number(e.target.value) } : l)))}
                    aria-label={`Prix unitaire FC ligne ${idx + 1}`}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9 text-destructive hover:text-destructive"
                    onClick={() => setInvLines((ls) => (ls.length > 1 ? ls.filter((_, i) => i !== idx) : [{ desc: "", qty: 1, unitFC: 0 }]))}
                    aria-label={`Supprimer la ligne ${idx + 1}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              ))}
              <Button variant="outline" size="sm" onClick={() => setInvLines((ls) => [...ls, { desc: "", qty: 1, unitFC: 0 }])}>
                <Plus className="w-4 h-4 mr-1" />
                Ajouter une ligne
              </Button>
            </div>

            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-emerald-900">Total</span>
              <span className="font-extrabold text-emerald-800">
                {formatFC(invTotal)}
                {store && invTotal > 0 && (
                  <span className="ml-1 text-xs font-normal text-muted-foreground">≈ {formatUSD(Math.round((invTotal / store.rateFC) * 100) / 100)}</span>
                )}
              </span>
            </div>

            <div className="space-y-2">
              <Label>Note (optionnel)</Label>
              <Textarea placeholder="Ex : Merci pour votre commande — livraison Gombe offerte." rows={2} value={invNote} onChange={(e) => setInvNote(e.target.value)} maxLength={300} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setInvOpen(false)}>Annuler</Button>
            <Button onClick={createInvoice} disabled={invCreating}>
              {invCreating ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Receipt className="w-4 h-4 mr-1" />}
              Créer la facture
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* P4/P2 — Dialog : annulation ou avoir tracé d'une facture émise (motif obligatoire) */}
      <Dialog open={!!invCancel} onOpenChange={(o) => !o && setInvCancel(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {invCancelTo === "credited"
                ? `Émettre un avoir sur la facture ${invCancel?.number} ?`
                : `Annuler la facture ${invCancel?.number} ?`}
            </DialogTitle>
            <DialogDescription>
              {invCancelTo === "credited"
                ? "L'avoir constate la rectification d'une facture déjà payée. Il reste tracé dans l'historique et la facture d'origine est conservée."
                : "Une facture émise n'est jamais supprimée : elle est marquée ANNULÉE avec votre motif (traçabilité comptable). Émettez ensuite une nouvelle facture si nécessaire."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="inv-cancel-reason">
              {invCancelTo === "credited" ? "Motif de l'avoir (obligatoire)" : "Motif d'annulation (obligatoire)"}
            </Label>
            <Textarea
              id="inv-cancel-reason"
              value={invCancelReason}
              onChange={(e) => setInvCancelReason(e.target.value)}
              placeholder={
                invCancelTo === "credited"
                  ? "Ex : retour marchandise, erreur de facturation remboursée au client…"
                  : "Ex : erreur de saisie du montant, client a annulé la commande…"
              }
              rows={3}
              maxLength={200}
            />
            <p className="text-xs text-muted-foreground">Le motif est consigné dans le journal d&apos;audit de la plateforme.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setInvCancel(null)}>
              Retour
            </Button>
            <Button
              variant={invCancelTo === "credited" ? "default" : "destructive"}
              className={invCancelTo === "credited" ? "bg-purple-600 hover:bg-purple-700" : undefined}
              onClick={cancelInvoice}
              disabled={invCancelling || invCancelReason.trim().length < 4}
            >
              {invCancelling
                ? invCancelTo === "credited"
                  ? "Émission…"
                  : "Annulation…"
                : invCancelTo === "credited"
                  ? "Émettre l'avoir"
                  : "Annuler la facture"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog : aperçu facture (KinFacture) */}
      <Dialog open={!!invPreview} onOpenChange={(o) => !o && setInvPreview(null)}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Facture {invPreview?.number}</DialogTitle>
            <DialogDescription>
              Envoie-la au client : lien WhatsApp, PDF A4 ou image — le QR de paiement est inclus.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto scrollbar-thin pr-1">
            {invPreview && store && (
              <InvoiceCanvas
                invoice={invPreview}
                store={{ name: store.name, logoEmoji: store.logoEmoji, whatsapp: store.whatsapp, city: store.city }}
                onRendered={setPreviewCanvas}
              />
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {invPreview && invPreview.status !== "paid" && (
              <Button size="sm" onClick={() => sendInvoiceWhatsApp(invPreview)}>
                <MessageCircle className="w-4 h-4 mr-1" />
                Envoyer par WhatsApp
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => exportPreview("pdf")}>📄 PDF</Button>
            <Button size="sm" variant="outline" onClick={() => exportPreview("png")}>🖼️ PNG</Button>
            <Button size="sm" variant="outline" onClick={() => exportPreview("share")} aria-label="Partager la facture">
              <Share2 className="w-4 h-4" />
            </Button>
            {invPreview && invPreview.status === "draft" && (
              <Button size="sm" variant="outline" onClick={() => updateInvoiceStatus(invPreview, "sent")}>
                📤 Marquer envoyée
              </Button>
            )}
            {invPreview && (invPreview.status === "draft" || invPreview.status === "sent") && (
              <Button size="sm" variant="outline" className="border-emerald-300 text-emerald-700 hover:bg-emerald-50" onClick={() => updateInvoiceStatus(invPreview, "paid")}>
                ✅ Marquer payée
              </Button>
            )}
            {invPreview && (invPreview.status === "sent" || invPreview.status === "paid") && (
              <Button
                size="sm"
                variant="outline"
                className="border-red-300 text-red-700 hover:bg-red-50"
                onClick={() => {
                  setInvCancelTo("cancelled")
                  setInvCancel(invPreview)
                  setInvCancelReason("")
                }}
              >
                🚫 Annuler (motif requis)
              </Button>
            )}
            {invPreview && invPreview.status === "paid" && (
              <Button
                size="sm"
                variant="outline"
                className="border-purple-300 text-purple-700 hover:bg-purple-50"
                onClick={() => {
                  setInvCancelTo("credited")
                  setInvCancel(invPreview)
                  setInvCancelReason("")
                }}
              >
                🧾 Émettre un avoir
              </Button>
            )}
            {invPreview && (invPreview.status === "paid" || invPreview.status === "cancelled" || invPreview.status === "credited") && (
              <Badge
                variant="outline"
                className={`ml-auto font-bold ${invPreview.status === "paid" ? "bg-emerald-50 text-emerald-800 border-emerald-300" : invPreview.status === "cancelled" ? "bg-red-50 text-red-800 border-red-300" : "bg-purple-50 text-purple-800 border-purple-300"}`}
              >
                {invPreview.status === "paid" ? "✅ Payée" : invPreview.status === "cancelled" ? "🚫 Annulée" : "Avoir"}
              </Badge>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirmation retrait du domaine personnalisé (V7) */}
      <AlertDialog open={domRemoveOpen} onOpenChange={setDomRemoveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Retirer « {domInfo?.customDomain} » ?</AlertDialogTitle>
            <AlertDialogDescription>
              Ta boutique ne sera plus accessible sur ce domaine. Elle reste disponible sur ton lien KinShop habituel. Tu
              pourras relier un autre domaine à tout moment.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={removeDomain}
              disabled={domBusy === "remove"}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {domBusy === "remove" ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Trash2 className="w-4 h-4 mr-1" />}
              Retirer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirmation suppression produit */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer « {deleteTarget?.name} » ?</AlertDialogTitle>
            <AlertDialogDescription>
              Cette action est définitive. Le produit ne sera plus visible dans ta boutique.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteTarget && deleteProduct(deleteTarget)} className="bg-destructive text-white hover:bg-destructive/90">
              <Trash2 className="w-4 h-4 mr-1" />
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

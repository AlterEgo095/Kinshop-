"use client"

import { useCallback, useEffect, useState } from "react"
import { motion } from "framer-motion"
import {
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  Circle,
  Clock,
  Loader2,
  MapPin,
  MessageCircle,
  Package,
  Search,
  Truck,
  XCircle,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  PAYMENT_LABELS,
  buildWhatsAppLink,
  formatFC,
  formatUSD,
  type TrackOrderData,
} from "@/lib/kinshop"
import { useLang } from "@/components/kinshop/lang-context"
import type { DictKey } from "@/lib/i18n"


interface TrackOrderViewProps {
  initialRef: string
  onHome: () => void
}

const STATUS_BADGE_CLASS: Record<string, string> = {
  new: "bg-amber-100 text-amber-800 border-amber-300",
  paid: "bg-emerald-50 text-emerald-700 border-emerald-400",
  confirmed: "bg-emerald-100 text-emerald-800 border-emerald-300",
  ready_for_pickup: "bg-fuchsia-100 text-fuchsia-800 border-fuchsia-300",
  delivered: "bg-emerald-600 text-white border-emerald-600",
  cancelled: "bg-red-100 text-red-700 border-red-300",
}

const STATUS_BADGE_KEY: Record<string, DictKey> = {
  new: "trk.b.new",
  paid: "trk.b.paid",
  confirmed: "trk.b.confirmed",
  ready_for_pickup: "trk.b.ready",
  delivered: "trk.b.delivered",
  cancelled: "trk.b.cancelled",
}

// Historique public : traduction des valeurs de statut et des types d'événement.
const ORDER_STATUS_KEY: Record<string, DictKey> = {
  new: "trk.os.new",
  paid: "trk.os.paid",
  confirmed: "trk.os.confirmed",
  processing: "trk.os.processing",
  ready: "trk.os.ready",
  ready_for_pickup: "trk.os.ready_for_pickup",
  out_for_delivery: "trk.os.out_for_delivery",
  delivered: "trk.os.delivered",
  cancelled: "trk.os.cancelled",
  returned: "trk.os.returned",
  refunded: "trk.os.refunded",
  disputed: "trk.os.disputed",
}

const DELIVERY_STATUS_KEY: Record<string, DictKey> = {
  not_assigned: "trk.ds.not_assigned",
  assigned: "trk.ds.assigned",
  picked_up: "trk.ds.picked_up",
  in_transit: "trk.ds.in_transit",
  out_for_delivery: "trk.ds.out_for_delivery",
  delivered: "trk.ds.delivered",
  failed: "trk.ds.failed",
  returned: "trk.ds.returned",
}

const EVENT_KEY: Record<string, DictKey> = {
  created: "trk.ev.created",
  status_changed: "trk.ev.status_changed",
  payment_selected: "trk.ev.payment_selected",
  payment_declared: "trk.ev.payment_declared",
  payment_proof: "trk.ev.payment_proof",
  payment_confirmed: "trk.ev.payment_confirmed",
  payment_failed: "trk.ev.payment_failed",
  delivery_updated: "trk.ev.delivery_updated",
  delivery_failed: "trk.ev.delivery_failed",
  delivery_retry: "trk.ev.delivery_retry",
  delivery_returned: "trk.ev.delivery_returned",
  refund_requested: "trk.ev.refund_requested",
  refund_approved: "trk.ev.refund_approved",
  refund_rejected: "trk.ev.refund_rejected",
  refund_executed: "trk.ev.refund_executed",
  invoice_generated: "trk.ev.invoice_generated",
  invoice_cancelled: "trk.ev.invoice_cancelled",
  note: "trk.ev.note",
  stock_restored: "trk.ev.stock_restored",
}

export function TrackOrderView({ initialRef, onHome }: TrackOrderViewProps) {
  const { tr, lang } = useLang()
  const locale = lang === "fr" ? "fr-FR" : "en-US"
  const [refInput, setRefInput] = useState(initialRef)
  const [loading, setLoading] = useState(false)
  const [order, setOrder] = useState<TrackOrderData | null>(null)
  const [error, setError] = useState("")
  // V10 — Frise d'événements publique (types sûrs uniquement, sans données internes)
  const [events, setEvents] = useState<{ type: string; newValue?: string; reason?: string; at: string }[]>([])

  const lookup = useCallback(
    async (ref: string) => {
      const clean = ref.trim().toUpperCase()
      if (!clean) {
        setError(tr("trk.errEmpty"))
        return
      }
      setLoading(true)
      setError("")
      setOrder(null)
      setEvents([])
      try {
        const res = await fetch(`/api/orders/track?ref=${encodeURIComponent(clean)}`)
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || tr("trk.errNotFound"))
        setOrder(data.order)
        if (Array.isArray(data.events)) setEvents(data.events)
      } catch (e) {
        setError(e instanceof Error ? e.message : tr("trk.errUnknown"))
      } finally {
        setLoading(false)
      }
    },
    [tr],
  )

  // Recherche automatique si une référence est fournie dans le lien (#/suivi/KIN-XXXX)
  useEffect(() => {
    if (initialRef.trim()) {
      lookup(initialRef)
    }
  }, [initialRef, lookup])

  // LOT 2 — la frise s'adapte au mode de réception (retrait ≠ livraison).
  const steps =
    order?.fulfillment === "pickup"
      ? [
          { status: "new", label: tr("trk.st.new"), desc: tr("trk.st.new.d"), emoji: "📦" },
          { status: "confirmed", label: tr("trk.st.conf"), desc: tr("trk.st.conf.pickup.d"), emoji: "✅" },
          { status: "ready_for_pickup", label: tr("trk.st.pickup"), desc: tr("trk.st.pickup.d"), emoji: "🏪" },
          { status: "delivered", label: tr("trk.st.handover"), desc: tr("trk.st.handover.d"), emoji: "🎉" },
        ]
      : [
          { status: "new", label: tr("trk.st.new"), desc: tr("trk.st.new.d"), emoji: "📦" },
          { status: "confirmed", label: tr("trk.st.conf"), desc: tr("trk.st.conf.d"), emoji: "✅" },
          { status: "delivered", label: tr("trk.st.deliv"), desc: tr("trk.st.deliv.d"), emoji: "🎉" },
        ]
  const stepIndex = order ? steps.findIndex((s) => s.status === order.status) : -1
  const statusBadge = (status: string) => {
    const key = STATUS_BADGE_KEY[status]
    return key ? tr(key) : status
  }
  const eventStatusLabel = (status: string): string | null => {
    const key = ORDER_STATUS_KEY[status] ?? DELIVERY_STATUS_KEY[status]
    return key ? tr(key) : null
  }
  const paymentLabel =
    order?.paymentMethod === "cash" ? tr("trk.pm.cash") : order ? PAYMENT_LABELS[order.paymentMethod] : ""

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-gold-400/10 to-background">
      <header className="border-b bg-background/80 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <Button variant="ghost" size="sm" onClick={onHome}>
            <ArrowLeft className="w-4 h-4 mr-1" />
            KinShop
          </Button>
          <Badge variant="outline" className="text-xs">
            {tr("trk.badge")}
          </Badge>
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-8 space-y-6">
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="text-center space-y-2"
        >
          <p className="text-5xl">🔎</p>
          <h1 className="text-2xl font-extrabold tracking-tight">{tr("trk.h1")}</h1>
          <p className="text-sm text-muted-foreground">
            {tr("trk.hintA")} <span className="font-mono font-semibold">KIN-XXXX</span>
            {tr("trk.hintB")}
          </p>
        </motion.section>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            lookup(refInput)
          }}
          className="flex gap-2"
        >
          <Input
            value={refInput}
            onChange={(e) => setRefInput(e.target.value.toUpperCase())}
            placeholder="KIN-XXXX"
            maxLength={12}
            className="flex-1 h-12 font-mono text-base uppercase"
            aria-label={tr("trk.refAria")}
          />
          <Button type="submit" size="lg" className="h-12 px-5" disabled={loading}>
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Search className="w-5 h-5 mr-1" />}
            {tr("trk.search")}
          </Button>
        </form>

        {error && (
          <Card className="border-red-200 bg-red-50/60">
            <CardContent className="p-4 text-sm text-red-700 flex items-center gap-2">
              <XCircle className="w-4 h-4 shrink-0" />
              {error}
            </CardContent>
          </Card>
        )}

        {order && (
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="space-y-4"
          >
            {/* En-tête commande */}
            <Card>
              <CardContent className="p-5 space-y-1">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <p className="font-mono font-extrabold text-lg">{order.ref}</p>
                    <p className="text-sm text-muted-foreground flex items-center gap-1.5 mt-0.5">
                      <span>{order.store.logoEmoji}</span>
                      {order.store.name}
                    </p>
                  </div>
                  <Badge variant="outline" className={STATUS_BADGE_CLASS[order.status] || ""}>
                    {statusBadge(order.status)}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground pt-1">
                  {tr("trk.placedOn")}{" "}
                  {new Date(order.createdAt).toLocaleDateString(locale, {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </p>
              </CardContent>
            </Card>

            {/* Timeline de statut */}
            {order.status === "cancelled" ? (
              <Card className="border-red-200 bg-red-50/60">
                <CardContent className="p-5 text-center space-y-1.5">
                  <XCircle className="w-8 h-8 text-red-600 mx-auto" />
                  <p className="font-bold text-red-700">{tr("trk.cancelledTitle")}</p>
                  <p className="text-sm text-red-600/80">{tr("trk.cancelledBody")}</p>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardContent className="p-5">
                  <ol className="space-y-0">
                    {steps.map((step, i) => {
                      const done = stepIndex >= i
                      const current = stepIndex === i
                      return (
                        <li key={step.status} className="flex gap-3">
                          <div className="flex flex-col items-center">
                            {done ? (
                              <CheckCircle2
                                className={`w-6 h-6 ${current ? "text-emerald-600" : "text-emerald-500"}`}
                              />
                            ) : (
                              <Circle className="w-6 h-6 text-muted-foreground/30" />
                            )}
                            {i < steps.length - 1 && (
                              <span
                                className={`w-0.5 flex-1 min-h-8 my-1 rounded ${stepIndex > i ? "bg-emerald-500" : "bg-border"}`}
                              />
                            )}
                          </div>
                          <div className="pb-6">
                            <p className={`font-semibold text-sm ${done ? "text-foreground" : "text-muted-foreground"}`}>
                              {step.emoji} {step.label}
                              {current && (
                                <span className="ml-2 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-1.5 py-0.5 uppercase tracking-wide">
                                  {tr("trk.current")}
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-muted-foreground">{step.desc}</p>
                          </div>
                        </li>
                      )
                    })}
                  </ol>
                  {order.paymentStatus === "paid" && (
                    <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800">
                      <BadgeCheck className="w-4 h-4 shrink-0" />
                      {tr("trk.mmConfirmed")}
                    </div>
                  )}
                  {/* P1 (Phase C) — état intermédiaire « déclaré » visible publiquement (badge seul :
                      la référence déclarée et les notes ne sont jamais exposées au suivi public) */}
                  {order.paymentStatus === "declared" && (
                    <div className="flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-300 p-3 text-sm text-amber-800">
                      <Clock className="w-4 h-4 shrink-0" />
                      {tr("trk.declared")}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* V10 — Historique détaillé (frise publique, immuable) */}
            {events.length > 0 && (
              <Card>
                <CardContent className="p-5">
                  <p className="font-bold text-sm mb-3 flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-primary" /> {tr("trk.history")}
                  </p>
                  <ol className="relative border-l-2 border-primary/20 ml-2 space-y-4">
                    {events.map((ev, i) => {
                      const eventKey = EVENT_KEY[ev.type]
                      const newValue = ev.newValue ? eventStatusLabel(ev.newValue) : null
                      return (
                        <li key={`${ev.type}-${ev.at}-${i}`} className="ml-4">
                          <span className="absolute -left-[7px] w-3 h-3 rounded-full bg-primary/70" aria-hidden="true" />
                          <p className="text-sm font-semibold">
                            {eventKey ? tr(eventKey) : ev.type}
                            {newValue ? ` · ${newValue}` : ""}
                          </p>
                          {ev.reason && <p className="text-xs text-muted-foreground">{ev.reason}</p>}
                          <p className="text-[11px] text-muted-foreground/70">
                            {new Date(ev.at).toLocaleString(locale)}
                          </p>
                        </li>
                      )
                    })}
                  </ol>
                </CardContent>
              </Card>
            )}

            {/* Détail de la commande */}
            <Card>
              <CardContent className="p-5 space-y-3">
                <p className="font-bold text-sm flex items-center gap-1.5">
                  <Package className="w-4 h-4 text-primary" />
                  {tr("trk.detail")}
                </p>
                <div className="space-y-1.5">
                  {order.items.map((it) => (
                    <div key={it.productId} className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">
                        {it.emoji} {it.qty} × {it.name}
                      </span>
                      <span className="font-medium">{formatUSD(it.priceUSD * it.qty)}</span>
                    </div>
                  ))}
                </div>
                <div className="border-t pt-2.5 space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{tr("trk.subtotal")}</span>
                    <span>{formatUSD(order.subtotalUSD)}</span>
                  </div>
                  {order.discountUSD > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>🏷️ Code {order.couponCode}</span>
                      <span>−{formatUSD(order.discountUSD)}</span>
                    </div>
                  )}
                  {order.deliveryFeeFC > 0 && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground flex items-center gap-1">
                        <Truck className="w-3.5 h-3.5" />
                        {tr("trk.delivery")} {order.deliveryZone && `— ${order.deliveryZone}`}
                      </span>
                      <span>{formatFC(order.deliveryFeeFC)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-extrabold text-base pt-1">
                    <span>{tr("trk.total")}</span>
                    <span className="text-primary">
                      {formatFC(order.totalFC)}{" "}
                      <span className="text-xs font-medium text-muted-foreground">({formatUSD(order.totalUSD)})</span>
                    </span>
                  </div>
                </div>
                <div className="border-t pt-2.5 grid gap-1.5 text-sm">
                  <p className="flex items-center gap-1.5 text-muted-foreground">
                    <BadgeCheck className="w-3.5 h-3.5" />
                    {tr("trk.payment")} : {paymentLabel}
                  </p>
                  {order.zone && (
                    <p className="flex items-center gap-1.5 text-muted-foreground">
                      <MapPin className="w-3.5 h-3.5" />
                      {tr("trk.zone")} : {order.zone}
                    </p>
                  )}
                  <p className="text-muted-foreground">
                    {tr("trk.client")} : {order.customerName}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Button size="lg" variant="outline" className="w-full" asChild>
              <a
                href={buildWhatsAppLink(
                  order.store.whatsapp,
                  `${tr("trk.msgGreeting")} ${order.store.name}, ${tr("trk.msgBody")} ${order.ref} 🙏`,
                )}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle className="w-5 h-5 mr-2" />
                {tr("trk.contact")}
              </a>
            </Button>
          </motion.section>
        )}
      </main>
    </div>
  )
}

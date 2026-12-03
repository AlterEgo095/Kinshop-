// KinShop — Limitation de débit (V8, P2 multi-instance)
// Par défaut : compteurs en mémoire (mono-instance PM2).
// Distant : si UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN sont définis,
// les compteurs vivent dans Redis (via l'API REST, sans dépendance npm) et sont
// donc partagés par toutes les instances. En cas d'erreur réseau Redis, on
// retombe sur le compteur local (dégradation sûre, jamais de blocage total).

import type { NextRequest } from "next/server"

interface Bucket {
  count: number
  resetAt: number
}

const buckets = new Map<string, Bucket>()

/** Compteur local (mono-instance) — synchrone, toujours disponible. */
function localRateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now()

  // Nettoyage opportuniste (évite une croissance mémoire infinie)
  if (buckets.size > 10_000) {
    for (const [k, v] of buckets) {
      if (v.resetAt < now) buckets.delete(k)
    }
  }

  const bucket = buckets.get(key)
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return true
  }
  if (bucket.count >= max) return false
  bucket.count += 1
  return true
}

function redisConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim()
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
  if (!url || !token) return null
  return { url: url.replace(/\/$/, ""), token }
}

/** Compteur Redis partagé (INCR + PEXPIRE NX atomiques dans un pipeline). */
async function remoteRateLimit(url: string, token: string, key: string, max: number, windowMs: number): Promise<boolean | null> {
  try {
    const res = await fetch(`${url}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify([
        ["INCR", `rl:${key}`],
        ["PEXPIRE", `rl:${key}`, windowMs, "NX"],
      ]),
      cache: "no-store",
    })
    if (!res.ok) return null
    const data = (await res.json()) as { result?: number }[]
    const count = Number(data?.[0]?.result)
    if (!Number.isFinite(count) || count <= 0) return null
    return count <= max
  } catch {
    return null
  }
}

/** Renvoie true si l'action est autorisée, false si la limite est atteinte. */
export async function rateLimit(key: string, max: number, windowMs: number): Promise<boolean> {
  const cfg = redisConfig()
  if (cfg) {
    const remote = await remoteRateLimit(cfg.url, cfg.token, key, max, windowMs)
    if (remote !== null) return remote
  }
  return localRateLimit(key, max, windowMs)
}

/** IP cliente — ordre de confiance décroissant (C2 vague 1) :
 *  1. cf-connecting-ip : posé par Cloudflare, non falsifiable derrière CF ;
 *  2. x-real-ip : écrasé par nginx avec $remote_addr (real_ip plages CF) ;
 *  3. DERNIER élément de x-forwarded-for : ajouté par nginx (XFF écrasé côté nginx).
 *  Le premier élément de XFF n'est plus utilisé : il était falsifiable par l'appelant. */
export function clientIp(req: NextRequest): string {
  const cf = req.headers.get("cf-connecting-ip")?.trim()
  if (cf) return cf
  const real = req.headers.get("x-real-ip")?.trim()
  if (real) return real
  const xff = req.headers.get("x-forwarded-for")?.trim()
  if (xff) {
    const parts = xff
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
    if (parts.length > 0) return parts[parts.length - 1]
  }
  return "local"
}

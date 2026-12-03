// P2 — vérification d'origine des écritures (CSRF / cross-site).
// Pure et testable : aucune API Node, utilisable dans le middleware Edge.

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"])

function normalizeHost(host: string | null): string {
  if (!host) return ""
  const first = host.split(",")[0].trim().toLowerCase()
  return first.replace(/:(80|443)$/, "")
}

/**
 * Une écriture (POST/PUT/PATCH/DELETE) est acceptée si :
 * - l'en-tête Origin est absent ET la requête n'est pas marquée cross-site
 *   (clients API, webhooks, curl) ; ou
 * - Origin correspond exactement à l'hôte de la requête.
 * Origin présent mais étranger → refus ; Origin « null » → refus.
 */
export function isTrustedWriteRequest(params: {
  method: string
  origin: string | null
  secFetchSite: string | null
  host: string | null
}): boolean {
  if (SAFE_METHODS.has(params.method.toUpperCase())) return true

  const host = normalizeHost(params.host)
  if (params.origin) {
    let originHost = ""
    try {
      originHost = normalizeHost(new URL(params.origin).host)
    } catch {
      return false
    }
    return originHost !== "" && originHost === host
  }
  return params.secFetchSite !== "cross-site"
}

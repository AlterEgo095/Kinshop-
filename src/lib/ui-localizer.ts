// KinShop — localisation DOM des écrans historiques (tableau de bord, vitrine).
// Les composants de ces écrans portent leurs textes en français : quand la
// langue vaut « en », on traduit les nœuds texte via UI_EN/UI_PATTERNS et on
// traduit les attributs courants (placeholder, title, aria-label…).
// Le rendu serveur reste FR (marché historique) ; la bascule suit LangProvider.
// Retour à « fr » : chaque texte/attribut traduit est restauré à l'identique.

import { translatePhrase, normalizePhrase, lookupPhrase } from "./ui-phrases"

const SKIP_SELECTOR = "script,style,noscript,textarea,[contenteditable],[data-no-i18n]"
const ATTRS = ["placeholder", "title", "aria-label", "aria-description"] as const

export function installUiLocalizer(root: HTMLElement = document.body): () => void {
  const textOriginals = new Map<Text, string>()
  const textWritten = new Map<Text, string>()
  const attrOriginals = new WeakMap<Element, Map<string, string>>()
  const attrWritten = new WeakMap<Element, Map<string, string>>()
  const attrElements = new Set<Element>()
  let frame = 0

  const localizeText = (node: Text) => {
    const parent = node.parentElement
    if (!parent || parent.closest(SKIP_SELECTOR)) return
    const raw = node.data
    const translated = translatePhrase(raw)
    if (translated === null || translated === raw) return
    textOriginals.set(node, raw)
    textWritten.set(node, translated)
    node.data = translated
  }

  const localizeAttrs = (el: Element) => {
    for (const attr of ATTRS) {
      const raw = el.getAttribute(attr)
      if (!raw) continue
      const core = normalizePhrase(raw)
      const translated = lookupPhrase(core)
      if (translated === null) continue
      const lead = raw.match(/^\s*/)?.[0] ?? ""
      const trail = raw.match(/\s*$/)?.[0] ?? ""
      const value = lead + translated + trail
      if (value === raw) continue
      let originals = attrOriginals.get(el)
      if (!originals) {
        originals = new Map()
        attrOriginals.set(el, originals)
      }
      originals.set(attr, raw)
      let written = attrWritten.get(el)
      if (!written) {
        written = new Map()
        attrWritten.set(el, written)
      }
      written.set(attr, value)
      attrElements.add(el)
      el.setAttribute(attr, value)
    }
  }

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      localizeText(node as Text)
      return
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return
    const el = node as Element
    if (el.matches(SKIP_SELECTOR)) return
    localizeAttrs(el)
    for (const child of Array.from(el.childNodes)) walk(child)
  }

  for (const child of Array.from(root.childNodes)) walk(child)

  const observer = new MutationObserver((records) => {
    const texts: Text[] = []
    const added: Node[] = []
    const attrEls: Element[] = []
    for (const record of records) {
      if (record.type === "characterData" && record.target.nodeType === Node.TEXT_NODE) {
        texts.push(record.target as Text)
      } else if (record.type === "attributes" && record.target.nodeType === Node.ELEMENT_NODE) {
        attrEls.push(record.target as Element)
      } else if (record.type === "childList") {
        record.addedNodes.forEach((n) => added.push(n))
      }
    }
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      texts.forEach(localizeText)
      attrEls.forEach(localizeAttrs)
      added.forEach(walk)
    })
  })
  observer.observe(root, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: [...ATTRS],
  })

  return () => {
    observer.disconnect()
    cancelAnimationFrame(frame)
    for (const [node, original] of textOriginals) {
      if (node.isConnected && textWritten.get(node) === node.data) node.data = original
    }
    for (const el of attrElements) {
      const originals = attrOriginals.get(el)
      const written = attrWritten.get(el)
      if (!originals || !written) continue
      for (const [attr, original] of originals) {
        if (el.getAttribute(attr) === written.get(attr)) el.setAttribute(attr, original)
      }
    }
    textOriginals.clear()
    textWritten.clear()
    attrElements.clear()
  }
}

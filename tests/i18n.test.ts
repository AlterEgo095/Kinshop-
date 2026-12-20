import { test } from "node:test"
import assert from "node:assert/strict"
import { DICT, langFromCookieValue, normalizeLangTag } from "../src/lib/i18n.ts"

test("dictionnaire FR/EN : chaque clé a les deux langues, non vides", () => {
  const entries = Object.entries(DICT)
  assert.ok(entries.length >= 200, `clés attendues ≥ 200, trouvées ${entries.length}`)
  for (const [key, value] of entries) {
    assert.ok(value.fr.trim().length > 0, `traduction fr vide : ${key}`)
    assert.ok(value.en.trim().length > 0, `traduction en vide : ${key}`)
  }
})

test("dictionnaire : les valeurs EN diffèrent du FR (hors chaînes universelles)", () => {
  // Quelques valeurs sont identiques par nature (sigles, monnaies, ponctuation).
  const allowed = new Set(["hero.sep", "ft.f3t", "trk.hintB", "trk.total", "trk.ev.note", "vendor.premium", "footer.link.faq"])
  for (const [key, value] of Object.entries(DICT)) {
    if (allowed.has(key)) continue
    assert.ok(value.en !== value.fr, `traduction en identique au fr : ${key}`)
  }
})

test("langFromCookieValue : seul 'en' active l'anglais", () => {
  assert.equal(langFromCookieValue("en"), "en")
  assert.equal(langFromCookieValue("EN"), "fr")
  assert.equal(langFromCookieValue("fr"), "fr")
  assert.equal(langFromCookieValue(undefined), "fr")
})

test("normalizeLangTag : détection navigateur", () => {
  assert.equal(normalizeLangTag("en-US"), "en")
  assert.equal(normalizeLangTag("EN"), "en")
  assert.equal(normalizeLangTag("fr-CD"), "fr")
  assert.equal(normalizeLangTag(null), "fr")
})

import test from "node:test"
import assert from "node:assert/strict"
import {
  UI_EN,
  UI_PATTERNS,
  lookupPhrase,
  normalizePhrase,
  translatePhrase,
} from "../src/lib/ui-phrases.ts"

test("normalizePhrase décode les entités JSX et compacte les espaces", () => {
  assert.equal(normalizePhrase("  l&apos;instant&nbsp;présent\n test "), "l'instant présent test")
  assert.equal(normalizePhrase("Vues &amp; commandes"), "Vues & commandes")
})

test("le dictionnaire couvre les écrans historiques", () => {
  const entries = Object.entries(UI_EN)
  assert.ok(entries.length >= 500, `seulement ${entries.length} entrées`)
  for (const [fr, en] of entries) {
    assert.ok(fr.trim().length > 0, "clé vide")
    assert.ok(en.trim().length > 0, `traduction vide pour « ${fr} »`)
  }
})

test("translatePhrase traduit et préserve les espaces autour", () => {
  assert.equal(translatePhrase("Commandes"), "Orders")
  assert.equal(translatePhrase("  Vérifiée "), "  Verified ")
  assert.equal(translatePhrase(" Pas encore de compte ? "), null)
})

test("translatePhrase ne modifie pas le contenu utilisateur inconnu", () => {
  assert.equal(translatePhrase("Pagne wax premium 2 m"), null)
  assert.equal(translatePhrase("KIN-2026-000123"), null)
  assert.equal(translatePhrase("   "), null)
})

test("les gabarits interpolés sont traduits avec leurs valeurs", () => {
  assert.equal(translatePhrase("Commande KIN-42 envoyée ! ✅"), "Order KIN-42 sent! ✅")
  assert.equal(translatePhrase("Facture FA-2026-01 créée 🧾"), "Invoice FA-2026-01 created 🧾")
  assert.equal(translatePhrase("Lien copié ! 🚀"), "Link copied! 🚀")
  assert.equal(
    translatePhrase("Stock maximum atteint pour Chargeur (2 disponible(s))."),
    "Maximum stock reached for Chargeur (2 available).",
  )
})

test("les gabarits génériques Voir/Modifier/Supprimer restent hors du texte libre", () => {
  // Attributs (aria-label, title) : traduits.
  assert.equal(lookupPhrase("Voir Pagne wax"), "View Pagne wax")
  assert.equal(lookupPhrase("Modifier Pagne wax — Premium requis"), "Edit Pagne wax — Premium required")
  // Texte libre (nom/description produit) : jamais réécrit.
  assert.equal(translatePhrase("Voir Pagne wax"), null)
  assert.equal(translatePhrase("Supprimer l'ancien modèle"), null)
})

test("lookupPhrase renvoie null pour une phrase absente", () => {
  assert.equal(lookupPhrase("Un libellé totalement inconnu"), null)
  assert.equal(lookupPhrase("Commandes"), "Orders")
})

test("chaque gabarit compile et produit une chaîne", () => {
  for (const [re] of UI_PATTERNS) {
    assert.ok(re instanceof RegExp)
    assert.ok(re.test("") === false)
  }
})

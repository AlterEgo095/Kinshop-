import test from "node:test"
import assert from "node:assert/strict"
import { isTrustedWriteRequest } from "../src/lib/csrf.ts"

const base = { method: "POST", origin: null, secFetchSite: null, host: "kinshop.store" }

test("les lectures passent sans contrôle d'origine", () => {
  assert.equal(isTrustedWriteRequest({ ...base, method: "GET", origin: "https://evil.test" }), true)
  assert.equal(isTrustedWriteRequest({ ...base, method: "OPTIONS", origin: "https://evil.test" }), true)
})

test("une écriture depuis la même origine est acceptée", () => {
  assert.equal(isTrustedWriteRequest({ ...base, origin: "https://kinshop.store" }), true)
  assert.equal(isTrustedWriteRequest({ ...base, origin: "https://KINSHOP.store", host: "kinshop.store:443" }), true)
})

test("une origine étrangère est refusée", () => {
  assert.equal(isTrustedWriteRequest({ ...base, origin: "https://evil.test" }), false)
  assert.equal(isTrustedWriteRequest({ ...base, origin: "null" }), false)
  assert.equal(isTrustedWriteRequest({ ...base, origin: "https://kinshop.store.evil.test" }), false)
})

test("sans Origin : accepté sauf marquage cross-site explicite", () => {
  assert.equal(isTrustedWriteRequest(base), true)
  assert.equal(isTrustedWriteRequest({ ...base, secFetchSite: "same-origin" }), true)
  assert.equal(isTrustedWriteRequest({ ...base, secFetchSite: "cross-site" }), false)
})

test("x-forwarded-host multi-valeurs : seule la première compte", () => {
  assert.equal(
    isTrustedWriteRequest({ ...base, origin: "https://kinshop.store", host: "kinshop.store, proxy.internal" }),
    true,
  )
})

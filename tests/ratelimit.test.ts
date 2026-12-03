import test from "node:test"
import assert from "node:assert/strict"
import { rateLimit } from "../src/lib/ratelimit.ts"

test("rateLimit autorise jusqu'au plafond puis refuse", async () => {
  const key = `test-${Date.now()}-a`
  assert.equal(await rateLimit(key, 2, 60_000), true)
  assert.equal(await rateLimit(key, 2, 60_000), true)
  assert.equal(await rateLimit(key, 2, 60_000), false)
})

test("les clés sont indépendantes", async () => {
  const a = `test-${Date.now()}-b`
  const b = `test-${Date.now()}-c`
  assert.equal(await rateLimit(a, 1, 60_000), true)
  assert.equal(await rateLimit(a, 1, 60_000), false)
  assert.equal(await rateLimit(b, 1, 60_000), true)
})

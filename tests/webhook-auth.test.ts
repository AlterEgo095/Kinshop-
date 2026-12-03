// Tests de l'authentification du webhook paiement — fail-closed par conception
import test from "node:test"
import assert from "node:assert/strict"
import { isWebhookAuthorized } from "../src/lib/mobile-money.ts"

function withToken<T>(token: string | undefined, fn: () => T): T {
  const prev = process.env.MOMO_CALLBACK_TOKEN
  if (token === undefined) delete process.env.MOMO_CALLBACK_TOKEN
  else process.env.MOMO_CALLBACK_TOKEN = token
  try {
    return fn()
  } finally {
    if (prev === undefined) delete process.env.MOMO_CALLBACK_TOKEN
    else process.env.MOMO_CALLBACK_TOKEN = prev
  }
}

test("sans secret configuré, tout callback est refusé (fail-closed)", () => {
  withToken(undefined, () => {
    assert.equal(isWebhookAuthorized(null, null), false)
    assert.equal(isWebhookAuthorized("anything", null), false)
    assert.equal(isWebhookAuthorized(null, "anything"), false)
    assert.equal(isWebhookAuthorized("", "", null), false)
  })
})

test("le secret est accepté en corps, en en-tête ou en query", () => {
  withToken("s3cret", () => {
    assert.equal(isWebhookAuthorized("s3cret", null, null), true)
    assert.equal(isWebhookAuthorized(null, "s3cret", null), true)
    assert.equal(isWebhookAuthorized(null, null, "s3cret"), true)
  })
})

test("mauvais secret, mauvaise longueur ou espace parasite refusés", () => {
  withToken("s3cret", () => {
    assert.equal(isWebhookAuthorized("bad", null, null), false)
    assert.equal(isWebhookAuthorized("s3cre", null, null), false)
    assert.equal(isWebhookAuthorized("s3cret ", null, null), false)
    assert.equal(isWebhookAuthorized(null, null, "S3CRET"), false)
  })
})

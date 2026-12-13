import assert from "node:assert/strict";
import test from "node:test";
import {
  keyedDigest,
  makeOtp,
  matchesDigest,
  normalizeEmail,
  otpDigest,
} from "./customer-auth.security";

process.env.JWT_SECRET = "test-only-customer-auth-secret-with-at-least-32-characters";

test("generates six digit codes including leading zeroes", () => {
  for (let index = 0; index < 100; index += 1) {
    assert.match(makeOtp(), /^\d{6}$/);
  }
});

test("normalizes email and rejects malformed addresses", () => {
  assert.equal(normalizeEmail("  SHOPPER@Example.COM "), "shopper@example.com");
  assert.throws(() => normalizeEmail("not-an-email"), { message: "Ingresa un correo válido." });
});

test("OTP digests are bound to account and purpose and compared safely", () => {
  const digest = otpDigest(12, "verify_email", "004219");
  assert.equal(matchesDigest(digest, otpDigest(12, "verify_email", "004219")), true);
  assert.equal(matchesDigest(digest, otpDigest(13, "verify_email", "004219")), false);
  assert.equal(matchesDigest(digest, otpDigest(12, "other-purpose", "004219")), false);
  assert.equal(matchesDigest(digest, "malformed"), false);
});

test("rate-limit keys are keyed and scoped rather than storing raw identifiers", () => {
  assert.notEqual(keyedDigest("signup-ip", "127.0.0.1"), "127.0.0.1");
  assert.notEqual(keyedDigest("signup-ip", "127.0.0.1"), keyedDigest("login-ip", "127.0.0.1"));
});

import { createHmac, timingSafeEqual } from "node:crypto";

export const STUDENT_SESSION_SECONDS = 60 * 24 * 60 * 60;

type Payload = { y: string; c: string; v: number; t: number };

// The "student:" prefix keeps these signatures from ever validating as a
// teacher cookie, which is signed with the same secret.
function sign(body: string, secret: string) {
  return createHmac("sha256", secret).update(`student:${body}`).digest("base64url");
}

export function createStudentToken(input: { schoolYear: string; code: string; pinVersion: number }, secret: string, now = Date.now()) {
  if (!secret) throw new Error("AUTH_SECRET is not configured");
  const payload: Payload = { y: input.schoolYear, c: input.code, v: input.pinVersion, t: Math.floor(now / 1000) };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body, secret)}`;
}

export function readStudentToken(token: string, secret: string, now = Date.now()) {
  if (!secret || token.length > 600) return null;
  const [body, signature, extra] = token.split(".");
  if (!body || !signature || extra !== undefined) return null;
  const given = Buffer.from(signature);
  const expected = Buffer.from(sign(body, secret));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Payload;
    const age = Math.floor(now / 1000) - payload.t;
    if (typeof payload.c !== "string" || typeof payload.y !== "string" || !Number.isInteger(payload.v) || !(age >= -60 && age <= STUDENT_SESSION_SECONDS)) return null;
    return { schoolYear: payload.y, code: payload.c, pinVersion: payload.v };
  } catch {
    return null;
  }
}

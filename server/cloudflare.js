// Wires server/core.js to Neon (database, JWT keys) and Neon Object Storage for Cloudflare Pages Functions.
import { neon } from "@neondatabase/serverless";
import { AwsClient } from "aws4fetch";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { storage } from "./core.js";

let jwks = null, jwksUrl = "";
export function deps(env) {
  const sql = neon(env.DATABASE_URL);
  const aws = new AwsClient({ accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY, service: "s3", region: env.S3_REGION || "us-east-1" });
  const authOrigin = new URL(env.NEON_AUTH_URL).origin;
  const keysAt = `${String(env.NEON_AUTH_URL).replace(/\/$/, "")}/.well-known/jwks.json`;
  if (jwksUrl !== keysAt) { jwks = createRemoteJWKSet(new URL(keysAt)); jwksUrl = keysAt; }
  return {
    query: (text, params) => sql.query(text, params),
    store: storage(env, aws),
    verify: async token => (await jwtVerify(token, jwks, { issuer: authOrigin, audience: authOrigin })).payload,
    newId: () => crypto.randomUUID()
  };
}

// Wires server/core.js to Neon (database, JWT keys) and Neon Object Storage for the Cloudflare Worker.
import { neon } from "@neondatabase/serverless";
import { AwsClient } from "aws4fetch";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { storage } from "./core.js";

let jwks = null, jwksUrl = "";
export function deps(env) {
  let sql = null;   // made on first use, so requests that need no database work without it
  let aws = null;
  const awsClient = () => aws ??= new AwsClient({ accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY, service: "s3", region: env.S3_REGION || "us-east-1" });
  const authOrigin = new URL(env.NEON_AUTH_URL).origin;
  const keysAt = `${String(env.NEON_AUTH_URL).replace(/\/$/, "")}/.well-known/jwks.json`;
  if (jwksUrl !== keysAt) { jwks = createRemoteJWKSet(new URL(keysAt)); jwksUrl = keysAt; }
  return {
    query: (text, params) => (sql ??= neon(env.DATABASE_URL)).query(text, params),
    store: storage(env, { sign: (...a) => awsClient().sign(...a), fetch: (...a) => awsClient().fetch(...a) }),
    verify: async token => (await jwtVerify(token, jwks, { issuer: authOrigin, audience: authOrigin })).payload,
    newId: () => crypto.randomUUID()
  };
}

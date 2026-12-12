import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import type { ApiEnv } from "../../config/env";
import { AppError } from "../errors";

const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

function getJwks(supabaseUrl: string) {
  const key = `${supabaseUrl}/auth/v1/.well-known/jwks.json`;
  const cached = jwksCache.get(key);
  if (cached) return cached;
  const jwks = createRemoteJWKSet(new URL(key));
  jwksCache.set(key, jwks);
  return jwks;
}

export async function verifySupabaseToken(token: string, env: ApiEnv): Promise<JWTPayload> {
  const attempts: Array<{ key: Uint8Array | ReturnType<typeof createRemoteJWKSet>; algorithms: Array<"HS256" | "RS256" | "ES256" | "PS256"> }> = [];

  if (env.SUPABASE_JWT_SECRET) {
    attempts.push({ key: new TextEncoder().encode(env.SUPABASE_JWT_SECRET), algorithms: ["HS256"] });
  }
  if (env.SUPABASE_URL) {
    attempts.push({ key: getJwks(env.SUPABASE_URL), algorithms: ["RS256", "ES256", "PS256"] });
  }

  let lastError: unknown;
  for (const attempt of attempts) {
    try {
      const { payload } = await jwtVerify(token, attempt.key, {
        algorithms: attempt.algorithms,
        issuer: env.SUPABASE_JWT_ISSUER,
        audience: env.SUPABASE_JWT_AUDIENCE,
        clockTolerance: 5,
      });
      if (!payload.sub) throw new AppError("TOKEN_INVALID", "Token tidak memiliki identitas pengguna.", 401);
      return payload;
    } catch (error) {
      lastError = error;
    }
  }

  throw new AppError(
    "TOKEN_INVALID",
    "Token tidak valid, kedaluwarsa, atau bukan token Supabase.",
    401,
  );
}

export function bearerToken(request: { headers: Record<string, unknown> }): string | null {
  const header = request.headers.authorization;
  if (typeof header !== "string") return null;
  const [scheme, value] = header.split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !value) return null;
  return value;
}

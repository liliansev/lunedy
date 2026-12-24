import "server-only";
import { headers } from "next/headers";

// IP : X-Real-IP, posée par le proxy de Coolify (Traefik), sinon la dernière de X-Forwarded-For, ajoutée par le proxy (les
// premières peuvent venir du navigateur et se falsifier). Bornée à 100 caractères.
export function ipDe(h: Headers): string | null {
  const ip = h.get("x-real-ip")?.trim() || h.get("x-forwarded-for")?.split(",").at(-1)?.trim() || null;
  return ip?.slice(0, 100) ?? null;
}

// Adresse IP et navigateur de la requête en cours, pour les signatures (copie de `origine()` de
// app/(eleve)/parcours/actions.ts, laissée en place). Bornées comme à l'émargement (100 et 500 caractères).
export async function origineRequete(): Promise<{ ip: string | null; userAgent: string | null }> {
  const h = await headers();
  return { ip: ipDe(h), userAgent: h.get("user-agent")?.slice(0, 500) ?? null };
}

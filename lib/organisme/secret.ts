import "server-only";
import { createHmac } from "node:crypto";
import { env } from "@/lib/env";
import { organismeCourant } from "@/lib/organisme/contexte";
import type { Organisme } from "@/lib/organisme/registre";

// Secret d'un organisme (Better-Auth, jetons de désabonnement, confirmation d'adresse) : celui de l'environnement pour
// l'organisme unique ; pour un organisme du registre, `services.secret` (installation existante inscrite au registre,
// pour que ses sessions et les liens déjà envoyés restent valides), sinon dérivé du secret principal et de son
// identifiant (jamais le secret principal lui-même).
export function secretOrganisme(org: Organisme = organismeCourant()) {
  if (org.unique) return env.BETTER_AUTH_SECRET;
  return org.services.secret ?? createHmac("sha256", env.BETTER_AUTH_SECRET).update(`better-auth:${org.id}`).digest("base64url");
}

import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { cumulerBilans } from "@/lib/validations/automatisations";
import { z } from "zod";
import { ErreurAcces, ouvrirAcces, retirerAcces } from "@/lib/acces";
import { refusAppel } from "@/lib/debit-api";
import { env } from "@/lib/env";
import { poserEtiquettesParNoms } from "@/lib/etiquettes";
import { organismeCourant } from "@/lib/organisme/contexte";
import { ouvrirAccesSchema, retirerAccesSchema } from "@/lib/validations/acces";

// API appelée par l'automatisation de vente (Make ou n8n) : ouvre ou retire un accès. `tag` est la clé du groupe
// d'accès ; `tags` (facultatif, POST) nomme les tags de segmentation à poser sur l'élève (lib/etiquettes.ts).

// Clé de l'organisme qui sert l'hôte appelé : AUTOMATION_API_KEY pour l'organisme unique ; pour un organisme du
// registre, l'empreinte de sa propre clé (`services.automatisation`), comparée sans garder la clé en clair. Sans clé
// réglée, tout appel est refusé.
function autorise(request: Request) {
  const brut = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const org = organismeCourant();
  if (org.unique) {
    const recu = Buffer.from(brut);
    const attendu = Buffer.from(env.AUTOMATION_API_KEY);
    return recu.length === attendu.length && timingSafeEqual(recu, attendu);
  }
  const empreinte = org.services.automatisation?.empreinte;
  if (!empreinte || !brut) return false;
  return timingSafeEqual(createHash("sha256").update(brut).digest(), Buffer.from(empreinte, "hex"));
}

async function lireCorps<T>(request: Request, schema: z.ZodType<T>) {
  const brut = await request.json().catch(() => undefined);
  return schema.safeParse(brut);
}

function erreurValidation(error: z.ZodError) {
  return NextResponse.json({ erreur: "corps_invalide", details: z.flattenError(error).fieldErrors }, { status: 400 });
}

function erreurMetier(erreur: unknown) {
  if (erreur instanceof ErreurAcces) {
    return NextResponse.json({ erreur: erreur.code, message: erreur.message }, { status: 404 });
  }
  console.error("[api/v1/acces]", erreur);
  return NextResponse.json({ erreur: "erreur_interne" }, { status: 500 });
}

export async function POST(request: Request) {
  const refus = refusAppel(request, "acces", autorise(request));
  if (refus) return refus;
  const corps = await lireCorps(request, ouvrirAccesSchema);
  if (!corps.success) return erreurValidation(corps.error);
  let resultat: Awaited<ReturnType<typeof ouvrirAcces>>;
  try {
    resultat = await ouvrirAcces(corps.data);
  } catch (erreur) {
    return erreurMetier(erreur);
  }
  const statut = resultat.statut === "cree" ? 201 : 200;
  if (!corps.data.tags?.length) return NextResponse.json(resultat, { status: statut });

  // Tags posés aussi quand l'accès existait déjà (« deja ») : la pose est idempotente, et un appel répété après un échec
  // d'écriture les pose enfin. Leurs automatisations sont durables (rejouées par le tour en cas d'échec) ; sans e-mail
  // d'accès si l'appel n'en voulait pas. Un nom inconnu crée le tag (rendu dans `crees`, noté sur la fiche). Un échec
  // d'écriture répond 500 pour que l'automatisation de vente réessaie ; l'accès, lui, est ouvert.
  try {
    const { poses, deja, crees, automatisations } = await poserEtiquettesParNoms(resultat.userId, corps.data.tags, { silencieux: !corps.data.envoyerEmail });
    // Bilan commun : automatisations du groupe d'accès donné, puis celles des tags posés
    return NextResponse.json(
      { ...resultat, tags: { poses, deja, crees }, automatisations: cumulerBilans(resultat.automatisations, automatisations) },
      { status: statut },
    );
  } catch (erreur) {
    console.error("[api/v1/acces] tags non posés", resultat.userId, erreur);
    return NextResponse.json(
      {
        erreur: "tags_non_poses",
        message: "L’accès est ouvert, mais les tags n’ont pas été posés. Renvoyez le même appel : rien ne sera doublé.",
        acces: resultat,
      },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  const refus = refusAppel(request, "acces", autorise(request));
  if (refus) return refus;
  const corps = await lireCorps(request, retirerAccesSchema);
  if (!corps.success) return erreurValidation(corps.error);
  try {
    return NextResponse.json(await retirerAcces(corps.data));
  } catch (erreur) {
    return erreurMetier(erreur);
  }
}

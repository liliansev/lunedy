import "server-only";
import { NextResponse } from "next/server";
import { organismeCourant } from "@/lib/organisme/contexte";
import { ipDe } from "@/lib/origine-requete";

// Limite d'appels des deux API à clé : /api/v1/acces (automatisation de vente) et /api/v1/assistant/* (agent du chat
// d'aide). Deux compteurs, sur une minute :
// - clé fausse ou absente : 10 par adresse IP. Au-delà, 429 au lieu de 401 ; une bonne clé passe toujours, même depuis
//   la même adresse (une vieille clé oubliée dans un workflow ne doit pas couper les autres) ;
// - bonne clé : un plafond par API, qui borne une boucle partie en vrille ou une clé volée. Large exprès pour les accès :
//   un achat refusé coûte plus cher qu'une rafale, et un import de plusieurs centaines d'élèves doit passer.
// Tenus en mémoire : l'application tourne sur un seul serveur, et un redémarrage qui les remet à zéro ne gêne pas.
const FENETRE_MS = 60_000;
const CLES_FAUSSES_PAR_IP = 10;
const APPELS = { acces: 300, assistant: 120 } as const;

const g = globalThis as unknown as { __debitApi?: Map<string, { debut: number; nombre: number }> };
const compteurs = (g.__debitApi ??= new Map());

// Secondes à attendre si ce compteur a dépassé son maximum, null sinon.
function attente(cle: string, maximum: number): number | null {
  const maintenant = Date.now();
  if (compteurs.size > 1000) for (const [c, { debut }] of compteurs) if (maintenant - debut >= FENETRE_MS) compteurs.delete(c);
  const lu = compteurs.get(cle);
  const compteur = lu && maintenant - lu.debut < FENETRE_MS ? lu : { debut: maintenant, nombre: 0 };
  compteur.nombre += 1;
  compteurs.set(cle, compteur);
  if (compteur.nombre <= maximum) return null;
  // Une ligne au journal par minute et par compteur, pas une par appel refusé
  if (compteur.nombre === maximum + 1) console.warn(`[api] limite d'appels atteinte : ${cle} (${maximum} par minute)`);
  return Math.max(1, Math.ceil((compteur.debut + FENETRE_MS - maintenant) / 1000));
}

// Essais manqués d'une page publique (lien d'émargement) : seuls les échecs comptent, une salle entière partage souvent la
// même adresse IP. `bloque` se lit avant l'essai, `noter` après un échec.
const ECHECS_PAR_MINUTE = 20;
export const echecs = {
  bloque(cle: string) {
    const lu = compteurs.get(cle);
    return !!lu && Date.now() - lu.debut < FENETRE_MS && lu.nombre >= ECHECS_PAR_MINUTE;
  },
  noter(cle: string) {
    attente(cle, ECHECS_PAR_MINUTE);
  },
};

// Réponse à rendre tout de suite (401 ou 429), ou null si l'appel peut continuer. En première ligne de chaque route.
export function refusAppel(request: Request, api: keyof typeof APPELS, cleValide: boolean): NextResponse | null {
  const secondes = cleValide
    ? attente(`${api}:${organismeCourant().id}`, APPELS[api])
    : attente(`${api}:clé fausse:${ipDe(request.headers) ?? "inconnue"}`, CLES_FAUSSES_PAR_IP);
  if (secondes !== null) return NextResponse.json({ erreur: "trop_d_appels" }, { status: 429, headers: { "Retry-After": String(secondes) } });
  return cleValide ? null : NextResponse.json({ erreur: "non_autorise" }, { status: 401 });
}

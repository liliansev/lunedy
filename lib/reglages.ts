import "server-only";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/db";
import { FONCTIONS_PAR_DEFAUT, type Fonctions, lireFonctionsJson } from "@/lib/fonctions-base";
import { marqueCourante } from "@/lib/marque";
import { avecOrganismeId, idOrganisme } from "@/lib/organisme/contexte";

export type ReglagesSite = {
  contact: string;
  // Null : l'expéditeur de EMAIL_FROM
  expediteur: { nom: string | null; email: string } | null;
  aideMd: string | null;
  // Fonctions allumées ou coupées depuis l'admin (lib/fonctions-base.ts, lues par lib/fonctions.ts)
  fonctions: Fonctions;
};

// Contact par défaut : celui de la marque de l'organisme courant (lib/marque.ts)
export const reglagesParDefaut = (): ReglagesSite => ({ contact: marqueCourante().contact, expediteur: null, aideMd: null, fonctions: FONCTIONS_PAR_DEFAUT });

// Étiquette du cache des réglages, propre à chaque organisme (updateTag après un enregistrement)
export const etiquetteReglages = (organisme = idOrganisme()) => `reglages:${organisme}`;

// Durée courte, mais encore prérendue dans la coquille de la page : `revalidate` à 0 ou `expire` sous 5 minutes en
// feraient un trou dynamique, ce qui casserait la construction (le layout racine n'a pas de <Suspense>). `stale` de
// 5 minutes la garde dans la coquille (node_modules/next/dist/docs, cacheLife, « Prerendering behavior »).
const DUREE_COURTE = { stale: 300, revalidate: 60, expire: 600 };

// Réglages du site (/admin/reglages), mis en cache jusqu'à leur prochaine modification (updateTag), « days » au plus.
// Pendant la construction de l'image, la base est injoignable : les valeurs par défaut sont mémorisées dans un cache
// court, pour que les pages prérendues avec elles se régénèrent dans la minute qui suit le déploiement. Avec « days »,
// une page prérendue garderait l'adresse par défaut jusqu'à un jour après le déploiement si le contact a été changé.
// L'organisme entre dans la clé du cache : la lecture pose son contexte.
export const lireReglages = (): Promise<ReglagesSite> => reglagesEnCache(idOrganisme());

// Construction sans base : le cas de l'image Docker. La démo locale compile à côté de sa base et pose
// REGLAGES_LUS_A_LA_CONSTRUCTION=1 : ses pages prérendues portent alors ses vrais réglages (lives allumés) dès la
// première visite, au lieu des valeurs par défaut jusqu'à leur régénération.
const constructionSansBase = () => process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD && process.env.REGLAGES_LUS_A_LA_CONSTRUCTION !== "1";

async function reglagesEnCache(organisme: string): Promise<ReglagesSite> {
  "use cache";
  cacheTag(etiquetteReglages(organisme));
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) {
    cacheLife(DUREE_COURTE);
    if (constructionSansBase()) return reglagesParDefaut();
    return avecOrganismeId(organisme, lireReglagesEnBase);
  }
  cacheLife("days");
  // Une erreur de lecture remonte à l'appelant et n'est pas mise en cache : la requête suivante relit la base.
  return avecOrganismeId(organisme, lireReglagesEnBase);
}

// Repli du layout racine quand la base ne répond pas : l'adresse par défaut, dans un cache court, pour que la page
// rendue avec elle soit régénérée dans les minutes qui suivent au lieu d'être gardée des jours.
export const contactDeRepli = (): Promise<string> => contactDeRepliEnCache(marqueCourante().contact);

async function contactDeRepliEnCache(contact: string): Promise<string> {
  "use cache";
  cacheLife(DUREE_COURTE);
  return contact;
}

// Lecture directe, sans cache : « use cache » ne fonctionne que pendant une requête. Sert à l'envoi des e-mails, qui
// part aussi des tours lancés par instrumentation.ts (rappels des lives, messages de fin). Lève si la base ne répond pas :
// chaque appelant choisit son repli (lib/email.ts : valeurs par défaut).
export async function lireReglagesEnBase(): Promise<ReglagesSite> {
  if (constructionSansBase()) return reglagesParDefaut();
  const r = await prisma.reglages.findUnique({ where: { id: "unique" } });
  return {
    contact: r?.contact || marqueCourante().contact,
    expediteur: r?.expediteurEmail ? { nom: r.expediteurNom || null, email: r.expediteurEmail } : null,
    aideMd: r?.aideMd || null,
    fonctions: lireFonctionsJson(r?.fonctions),
  };
}

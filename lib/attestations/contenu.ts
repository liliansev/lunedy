import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { AccesFormation, FormationEleve, LeconsRestantes } from "@/lib/catalogue";
import { prisma } from "@/lib/db";
import { fournisseurDe, montantDu, paiementCreem } from "@/lib/documents-eleve";
import type { Organisme } from "@/lib/validations/qualiopi";
import { INSECABLE, typographie } from "@/lib/typographie";

// Contenu d'une attestation que l'élève édite lui-même (onglet Attestations de Mon compte) : tout ce que le PDF
// imprime, figé au moment de l'édition (AttestationEleve.contenu). Les dates sont en ISO, relues par le PDF et la page
// de vérification. Deux éditions au contenu identique (même nom, même progression, même programme…) rendent la même
// attestation, avec son numéro et sa date d'origine : le numéro imprimé reste valable. Un seul modèle pour
// l'inscription et la fin de formation : le type ne change que le titre et quelques lignes. Le programme est celui qui
// est en ligne le jour de l'édition, rien d'autre : modules qui ont au moins une leçon publiée, leurs leçons publiées,
// durée des vidéos publiées. Rien « à venir » ni « en préparation », ni la durée de la fiche de la formation, qui vaut
// pour le programme entier : la durée estimée se calcule sur les vidéos en ligne (FACTEUR_DUREE), comme le modèle des
// attestations faites à la main (/mnt/project-files/attestations-n8n/modele-unique/, dossier du projet). Un module
// optionnel (bonus, 2026-12-13) n'y figure que si l'élève l'a terminé : la fin de formation se délivre sans lui
// (lib/lecons-comptees.ts), et l'attestation ne dit pas suivi ce qui ne l'a pas été. L'organisme qui atteste est celui
// des réglages (« organisme » de /admin/reglages). Une attestation ne le dit jamais organisme de formation : seul le
// numéro de déclaration d'activité, quand il est réglé, l'établit (pied du PDF).

export type TypeAttestation = "INSCRIPTION" | "FIN";

export type ModuleEnLigne = {
  // Numéro tiré du titre (« Module 3 · … ») ou, à défaut, rang parmi les modules en ligne, sur deux chiffres
  numero: string;
  titre: string;
  // Titres des leçons publiées, jalons exclus, dans l'ordre du module
  lecons: string[];
  dureeVideoSecondes: number;
};

export type ContenuAttestation = {
  version: 2;
  type: TypeAttestation;
  eleve: { nom: string; societe: string | null; adresse: string | null };
  formation: {
    titre: string;
    // Programme en ligne : modules dont au moins une leçon est publiée, dans l'ordre du programme
    modules: ModuleEnLigne[];
    lecons: number;
    videos: number;
    dureeVideoSecondes: number;
    // Vidéos en ligne x FACTEUR_DUREE (vidéo et exercices), arrondi à l'heure ; null sans vidéo
    dureeEstimeeHeures: number | null;
  };
  inscriptionLe: string;
  acces: { etat: "a_vie" } | { etat: "abonnement" } | { etat: "jusquau"; fin: string } | { etat: "termine"; le: string | null };
  // Achat qui a ouvert l'accès. `creem` : encaissé par Creem, revendeur officiel,
  // qui émet la facture. Montant inconnu (Creem injoignable, achat d'avant les offres) : seule la date.
  paiement: { le: string; montant: { centimes: number; devise: string } | null; creem: boolean } | null;
  // Attestation de fin : date de la dernière leçon terminée et nombre de leçons. `bonusPasses` : modules optionnels en
  // ligne que l'élève n'a pas faits (le PDF dit alors « toutes les leçons obligatoires »), absent quand il n'y en a pas.
  fin: { le: string; lecons: number; bonusPasses?: number } | null;
  organisme: Pick<
    Organisme,
    "raisonSociale" | "siret" | "nda" | "adresse" | "codePostal" | "ville" | "representantNom" | "representantQualite" | "email" | "certificatQualiopi"
  >;
};

// Durée estimée d'une formation en ligne : temps des vidéos publiées, multiplié pour les exercices pratiques
export const FACTEUR_DUREE = 2.5;
const dureeEstimee = (secondes: number) => (secondes >= 60 ? Math.max(1, Math.round((secondes / 3600) * FACTEUR_DUREE)) : null);

export type Saisie = { societe: string | null; adresse: string | null };

// Ce que l'élève peut éditer pour une formation : l'inscription tant qu'un accès est ouvert ; la fin, une fois toutes
// les leçons terminées, sauf si le dernier accès a été retiré (remboursement).
export function attestationsPossibles(f: Pick<FormationEleve, "acces" | "termineeLe">) {
  return {
    inscription: f.acces.etat !== "termine",
    fin: f.termineeLe !== null && !(f.acces.etat === "termine" && f.acces.retire),
  };
}

// Ce qui reste avant l'attestation de fin, en clair : « 8 vidéos, 3 exercices et 1 leçon écrite ». Null s'il ne reste
// rien (formation terminée ou sans leçon comptée).
export function resteAFaire(r: LeconsRestantes): string | null {
  const parts = (
    [
      [r.videos, "vidéo", "vidéos"],
      [r.exercices, "exercice", "exercices"],
      [r.textes, "leçon écrite", "leçons écrites"],
    ] as const
  )
    .filter(([n]) => n > 0)
    .map(([n, un, plusieurs]) => `${n}${INSECABLE}${n > 1 ? plusieurs : un}`);
  if (!parts.length) return null;
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} et ${parts.at(-1)}`;
}

const iso = (d: Date) => d.toISOString();

function accesFige(a: AccesFormation): ContenuAttestation["acces"] {
  if (a.etat === "jusquau") return { etat: "jusquau", fin: iso(a.fin) };
  if (a.etat === "termine") return { etat: "termine", le: a.le ? iso(a.le) : null };
  return { etat: a.etat };
}

// La police du PDF n'a pas d'émoji : un titre qui en commence un (« 🚀 Démarrer ») le perd
export const sansEmoji = (texte: string) =>
  texte
    .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}\u{20E3}]/gu, "")
    .replace(/\s{2,}/g, " ")
    .trim();

// Une attestation ne dit jamais qu'un contenu est en cours ou à venir : un titre qui le porte entre parenthèses (« n8n
// (en cours) », titre de la formation en ligne ce jour-là) le perd sur le document
const MENTION_PROVISOIRE = /\s*[([]\s*(?:en cours|à venir|a venir|bientôt|bientot|en construction|en préparation|en preparation|bêta|beta)\b[^)\]]*[)\]]/giu;
export const nettoyerTitre = (brut: string) => sansEmoji(typographie(brut.replace(MENTION_PROVISOIRE, "")));

// « Module 3 · Les nœuds », « 3. Les nœuds », « Module 3 : … » : le numéro va dans sa colonne, le titre reste. Un module
// sans numéro suit le précédent (« Module 1 », puis « Data Transformation » : 02), le premier prend 01 ; si un autre
// module porte déjà ce numéro dans son titre (« Introduction » glissée avant « Module 7 »), il reste sans numéro plutôt
// que d'en doubler un (constats sur les attestations en ligne du 2026-12-10)
const NUMERO_DU_TITRE = /^(?:(?:module|chapitre|partie)\s*(\d{1,2})\s*(?:[·.:–—-]\s*|\s+)|(\d{1,2})\s*[·.:]\s+)(.+)$/i;
export function numeroter(titres: string[]) {
  const lus = titres.map((brut) => {
    const titre = nettoyerTitre(brut);
    const m = NUMERO_DU_TITRE.exec(titre);
    const lu = m?.[1] ?? m?.[2];
    return m && lu ? { lu: Number(lu), titre: m[3].trim() } : { lu: null, titre };
  });
  const pris = new Set(lus.flatMap((l) => (l.lu === null ? [] : [l.lu])));
  let precedent = 0;
  return lus.map(({ lu, titre }) => {
    const numero = lu ?? (pris.has(precedent + 1) ? null : precedent + 1);
    if (numero !== null) precedent = numero;
    return { numero: numero === null ? "" : String(numero).padStart(2, "0"), titre };
  });
}

// Programme en ligne de la formation, comme l'élève le voit : un module sans leçon publiée n'existe pas pour lui. Un
// module optionnel (bonus) seulement si l'élève en a terminé toutes les leçons (jalons exclus).
async function programme(formationId: string, userId: string) {
  const f = await prisma.formation.findUniqueOrThrow({
    where: { id: formationId },
    select: {
      titre: true,
      modules: {
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: {
          titre: true,
          optionnel: true,
          lecons: {
            where: { statut: "PUBLIEE" },
            orderBy: [{ position: "asc" }, { createdAt: "asc" }],
            select: { titre: true, type: true, dureeSecondes: true, progressions: { where: { userId, statut: "TERMINEE" }, select: { leconId: true } } },
          },
        },
      },
    },
  });
  const enLigne = f.modules.filter((m) => m.lecons.length);
  const bonusFait = (m: (typeof enLigne)[number]) => m.lecons.every((l) => l.type === "JALON" || l.progressions.length > 0);
  const publies = enLigne.filter((m) => !m.optionnel || bonusFait(m));
  const numeros = numeroter(publies.map((m) => m.titre));
  const modules = publies.map((m, rang) => {
    const videos = m.lecons.filter((l) => l.type === "VIDEO");
    return {
      ...numeros[rang],
      lecons: m.lecons.filter((l) => l.type !== "JALON").map((l) => nettoyerTitre(l.titre)),
      dureeVideoSecondes: videos.reduce((total, l) => total + (l.dureeSecondes ?? 0), 0),
    };
  });
  const toutes = publies.flatMap((m) => m.lecons);
  const dureeVideoSecondes = modules.reduce((total, m) => total + m.dureeVideoSecondes, 0);
  return {
    formation: {
      titre: nettoyerTitre(f.titre),
      modules,
      lecons: toutes.filter((l) => l.type !== "JALON").length,
      videos: toutes.filter((l) => l.type === "VIDEO").length,
      dureeVideoSecondes,
      dureeEstimeeHeures: dureeEstimee(dureeVideoSecondes),
    },
    bonusPasses: enLigne.length - publies.length,
  };
}

// Achat le plus récent qui a ouvert un accès à cette formation, encore ouvert
async function paiementDeLaFormation(userId: string, formationId: string): Promise<ContenuAttestation["paiement"]> {
  const achat = await prisma.acces.findFirst({
    where: { userId, origine: "ACHAT", reference: { not: null }, retireLe: null, tag: { formations: { some: { id: formationId } } } },
    orderBy: { debut: "desc" },
    select: { reference: true, debut: true, offre: { select: { creemTest: true } } },
  });
  if (!achat?.reference) return null;
  const creem = fournisseurDe(achat.reference) === "creem";
  const montant = creem ? montantDu(await paiementCreem(achat.reference, achat.offre?.creemTest ?? false)) : null;
  return { le: iso(achat.debut), montant, creem };
}

export async function contenuAttestation(args: {
  type: TypeAttestation;
  userId: string;
  nom: string;
  formation: FormationEleve;
  inscriptionLe: Date;
  saisie: Saisie;
  organisme: Organisme;
}): Promise<ContenuAttestation> {
  const { type, userId, nom, formation, inscriptionLe, saisie, organisme } = args;
  const [{ formation: p, bonusPasses }, paiement] = await Promise.all([programme(formation.id, userId), paiementDeLaFormation(userId, formation.id)]);
  return {
    version: 2,
    type,
    eleve: { nom, societe: saisie.societe, adresse: saisie.adresse },
    formation: p,
    inscriptionLe: iso(inscriptionLe),
    acces: accesFige(formation.acces),
    paiement,
    // Toutes les leçons du programme imprimé sont terminées : les obligatoires, et les bonus faits. Sans bonus passé,
    // le contenu reste celui d'avant (même empreinte, même numéro).
    fin:
      type === "FIN" && formation.termineeLe
        ? { le: iso(formation.termineeLe), lecons: p.lecons, ...(bonusPasses > 0 ? { bonusPasses } : {}) }
        : null,
    organisme: {
      raisonSociale: organisme.raisonSociale,
      siret: organisme.siret ?? null,
      nda: organisme.nda ?? null,
      adresse: organisme.adresse ?? null,
      codePostal: organisme.codePostal ?? null,
      ville: organisme.ville ?? null,
      representantNom: organisme.representantNom ?? null,
      representantQualite: organisme.representantQualite ?? null,
      email: organisme.email ?? null,
      certificatQualiopi: organisme.certificatQualiopi ?? null,
    },
  };
}

// Empreinte du contenu : deux éditions identiques partagent la même attestation
export const empreinteDe = (contenu: ContenuAttestation) => createHash("sha256").update(JSON.stringify(contenu)).digest("hex");

// Numéro imprimé et adresse de vérification : 10 signes de l'alphabet de Crockford (sans I, L, O, U), « 7K2QM-X9D4R »
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export function nouveauCode() {
  const octets = randomBytes(10);
  const signes = [...octets].map((o) => ALPHABET[o % 32]).join("");
  return `${signes.slice(0, 5)}-${signes.slice(5)}`;
}

// Saisie de l'adresse de vérification : minuscules, espaces, sans tiret, O pour 0, I ou L pour 1
export function normaliserCode(brut: string) {
  const signes = brut.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  if (!/^[0-9A-HJKMNP-TV-Z]{10}$/.test(signes)) return null;
  return `${signes.slice(0, 5)}-${signes.slice(5)}`;
}

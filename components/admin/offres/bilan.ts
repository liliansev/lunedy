import { periodeProgramme } from "@/components/admin/offres/affichage";
import { type CleEtape, type CleVue, ETAPES, type EtatEtape, type InfoEtape } from "@/components/admin/offres/etapes-definition";
import type { TonEtat } from "@/components/etat";
import { FINE, formaterNombre, guillemets, INSECABLE } from "@/lib/typographie";
import { finDesInscriptions, libellePrix } from "@/lib/validations/offres";
import { ACCROCHE_MAX } from "@/lib/validations/vitrines";
import type { OffreDetail, OffreListee } from "@/lib/vitrines";

// Bilan d'une offre, étape par étape (page /admin/offres/<id>) : l'état de chaque étape et un résumé pour la
// navigation, ce qui est rempli ou manque pour le récapitulatif de l'étape Publication, ce qui bloque la vente, et
// l'étape à ouvrir quand l'adresse n'en dit rien. Calculé à chaque rendu depuis la base : après un enregistrement,
// l'actualisation de la page remet les états à jour.

// Une ligne du récapitulatif : fait, manque (facultatif ou à remplir), ou à corriger (bloque ou trompe l'élève).
export type LigneBilan = { ton: "fait" | "manque" | "corriger"; texte: string };
export type BilanEtape = InfoEtape & { lignes: LigneBilan[] };
// Ce qui empêche un achat, et l'étape où le régler ; `partiel` : seulement une partie des formules (d'autres liens
// acceptent encore les achats) ; `terminee` : la fin normale des inscriptions, à leur date (ni erreur ni alerte).
export type Blocage = { cle: CleEtape; texte: string; partiel?: boolean; terminee?: boolean };

const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) => `${formaterNombre(n)}${INSECABLE}${n > 1 ? motPluriel : mot}`;
const JOUR_COURT = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short" });

export function bilanOffre(offre: OffreDetail, { venteDisponible }: { venteDisponible: boolean }) {
  const archivee = offre.archiveeLe !== null;
  const { ventes } = offre;
  const blocages: Blocage[] = [];
  const etapes = new Map<CleEtape, Omit<BilanEtape, "cle" | "titre">>();

  // 1. Accès : les groupes donnés, ce qu'ils ouvrent ; un groupe archivé reste donné, à retirer ou à désarchiver.
  {
    const lignes: LigneBilan[] = [];
    const archives = offre.tags.filter((t) => t.archiveLe);
    const brouillons = offre.formations.filter((f) => f.statut !== "PUBLIEE").length;
    if (offre.tags.length) {
      lignes.push({ ton: "fait", texte: `${pluriel(offre.tags.length, "groupe")} d’accès${FINE}: ${offre.tags.map((t) => t.nom).join(", ")}` });
      if (offre.formations.length) {
        const dont = brouillons ? `, dont ${formaterNombre(brouillons)} en brouillon (les élèves ne ${brouillons > 1 ? "les" : "la"} voient pas encore)` : "";
        lignes.push({ ton: "fait", texte: `Ouvre ${pluriel(offre.formations.length, "formation")}${dont}` });
      } else lignes.push({ ton: "manque", texte: "Ses groupes n’ouvrent aucune formation (lives et réglages seulement)" });
    } else {
      lignes.push({ ton: "corriger", texte: `Aucun groupe d’accès${FINE}: un acheteur n’aurait accès à rien` });
      blocages.push({ cle: "acces", texte: `Aucun groupe d’accès${FINE}: un acheteur n’aurait accès à rien.` });
    }
    for (const t of archives) lignes.push({ ton: "corriger", texte: `Le groupe ${guillemets(t.nom)} est archivé, mais toujours donné à chaque achat` });
    etapes.set("acces", {
      etat: !offre.tags.length ? "a-faire" : archives.length ? "a-corriger" : "faite",
      resume: !offre.tags.length
        ? "Aucun groupe"
        : archives.length
          ? archives.length > 1
            ? "Groupes archivés"
            : "Groupe archivé"
          : `${pluriel(offre.tags.length, "groupe")} · ${pluriel(offre.formations.length, "formation")}`,
      facultative: false,
      lignes,
    });
  }

  // 2. Formules : au moins une en vente, et chaque lien dans l'état voulu chez Stripe.
  {
    const lignes: LigneBilan[] = [];
    const enVente = offre.formules.filter((f) => f.enVente);
    const voulu = (f: (typeof offre.formules)[number]) => f.enVente && ventes.ouvertes && !archivee;
    const ecarts = offre.formules.filter((f) => f.lienActif !== null && f.lienActif !== voulu(f));
    const libelle = (f: (typeof offre.formules)[number]) => libellePrix(f.prixCentimes, f.mode, f.nbEcheances, f.essaiJours);
    if (enVente.length)
      lignes.push({
        ton: "fait",
        texte: `${formaterNombre(enVente.length)} ${venteDisponible ? "en vente" : enVente.length > 1 ? "prêtes" : "prête"}${FINE}: ${enVente.map(libelle).join(`${FINE}; `)}`,
      });
    else if (offre.formules.length) lignes.push({ ton: "corriger", texte: "Toutes les formules sont retirées de la vente" });
    else lignes.push({ ton: "manque", texte: "Aucune formule, ni prix ni lien de paiement" });
    const retirees = offre.formules.length - enVente.length;
    if (enVente.length && retirees)
      lignes.push({ ton: "fait", texte: `${pluriel(retirees, "formule retirée", "formules retirées")}, leurs abonnés gardent leur prix` });
    if (ecarts.length) lignes.push({ ton: "corriger", texte: `${pluriel(ecarts.length, "lien")} de paiement à réaligner` });
    if (!venteDisponible) lignes.push({ ton: "corriger", texte: "Aucun moyen de paiement relié" });
    if (!enVente.length) blocages.push({ cle: "formules", texte: offre.formules.length ? "Aucune formule en vente." : "Aucune formule de paiement." });
    if (!venteDisponible) blocages.push({ cle: "formules", texte: "Aucun moyen de paiement relié." });
    // Un lien voulu actif (formule en vente, offre ouverte) mais éteint chez Stripe (réactivation refusée, lien changé à
    // la main) n'accepte aucun achat : l'offre ne se dit pas « en vente » tant qu'il n'est pas réaligné.
    const eteints = offre.formules.filter((f) => voulu(f) && f.lienActif === false);
    if (eteints.length)
      blocages.push({
        cle: "formules",
        partiel: eteints.length < enVente.length,
        texte: `${eteints.length > 1 ? `${formaterNombre(eteints.length)} liens de paiement éteints` : "Lien de paiement éteint"} alors que l’offre est ouverte${FINE}: réalignez-${eteints.length > 1 ? "les" : "le"} (Réaligner, sous la formule).`,
      });
    // Inscriptions fermées : les formules restent en vente mais leurs liens sont en pause ; le résumé ne dit plus « en vente »
    // (l'en-tête dit l'état de l'offre une fois, 2026-11-13).
    etapes.set("formules", {
      etat: !offre.formules.length && venteDisponible ? "a-faire" : !enVente.length || ecarts.length || !venteDisponible ? "a-corriger" : "faite",
      resume: !offre.formules.length
        ? "Aucune formule"
        : !enVente.length
          ? "Aucune en vente"
          : ecarts.length
            ? "Lien à réaligner"
            : ventes.ouvertes || archivee
              ? venteDisponible
                ? `${formaterNombre(enVente.length)} en vente`
                : "Paiement à relier"
              : pluriel(enVente.length, "formule"),
      facultative: false,
      lignes,
    });
  }

  // 3. Inscriptions : facultatives (ouvertes sans limite par défaut) ; complètes, elles bloquent la vente et sont à
  // corriger. Closes à leur date, c'est la fin normale de l'offre (décision du 2026-11-13) : l'étape reste faite,
  // l'en-tête dit « Terminée » une fois, rien n'est « à corriger ».
  {
    const lignes: LigneBilan[] = [];
    const places = ventes.placesMax === null ? null : pluriel(ventes.placesMax, "place");
    if (archivee) {
      // Une offre archivée compte comme fermée (lib/ventes.ts) : ni date ni places restantes à annoncer.
      lignes.push({ ton: "manque", texte: "Fermées (offre archivée)" });
    } else if (ventes.raison === "terminees") {
      lignes.push({ ton: "fait", texte: `Closes le ${ventes.fin ? finDesInscriptions(ventes.fin) : ""}` });
      blocages.push({ cle: "inscriptions", texte: "Inscriptions closes.", terminee: true });
    } else if (ventes.raison === "complet") {
      lignes.push({ ton: "corriger", texte: `Complet${FINE}: ${pluriel(ventes.inscrits, "inscrit")} sur ${places}` });
      blocages.push({ cle: "inscriptions", texte: `Inscriptions complètes${FINE}: plus aucune place.` });
    } else {
      lignes.push({ ton: "fait", texte: ventes.fin ? `Ouvertes jusqu’au ${finDesInscriptions(ventes.fin)}` : "Ouvertes, sans date de fin" });
      lignes.push({
        ton: "fait",
        texte: places ? `${places}, ${pluriel(ventes.placesRestantes ?? 0, "restante")}` : "Places illimitées",
      });
    }
    etapes.set("inscriptions", {
      etat: ventes.ouvertes || ventes.raison === "terminees" ? "faite" : "a-corriger",
      resume: archivee
        ? "Fermées"
        : ventes.raison === "terminees"
          ? `Closes le ${ventes.fin ? JOUR_COURT.format(ventes.fin) : ""}`
          : ventes.raison === "complet"
            ? "Complet"
            : `${ventes.fin ? `Jusqu’au ${JOUR_COURT.format(ventes.fin)}` : "Ouvertes"}${places ? ` · ${places}` : ""}`,
      facultative: true,
      lignes,
    });
  }

  // 4. Vitrine : accroche et présentation à écrire ; les dates du programme sont facultatives.
  {
    const lignes: LigneBilan[] = [{ ton: "fait", texte: `Adresse /offres/${offre.slug}` }];
    const periode = periodeProgramme(offre.debut, offre.fin);
    const accroche = Boolean(offre.accroche?.trim());
    const presentation = Boolean(offre.presentation?.trim());
    // Une accroche saisie avant le plafond (ACCROCHE_MAX) ne s'enregistrerait plus telle quelle : l'étape est à corriger,
    // pas faite (le schéma de la vitrine la refuserait au prochain enregistrement).
    const longueurAccroche = offre.accroche?.trim().length ?? 0;
    const accrocheLongue = longueurAccroche > ACCROCHE_MAX;
    lignes.push(
      accrocheLongue
        ? { ton: "corriger", texte: `Accroche trop longue${FINE}: ${formaterNombre(longueurAccroche)} caractères sur ${formaterNombre(ACCROCHE_MAX)}` }
        : accroche
          ? { ton: "fait", texte: "Accroche" }
          : { ton: "manque", texte: "Accroche à écrire" },
    );
    lignes.push(
      presentation
        ? { ton: "fait", texte: `Présentation (${pluriel(offre.presentation?.length ?? 0, "caractère")})` }
        : { ton: "manque", texte: "Présentation à écrire" },
    );
    lignes.push(periode ? { ton: "fait", texte: `Programme${FINE}: ${periode}` } : { ton: "manque", texte: "Dates du programme (facultatives)" });
    etapes.set("vitrine", {
      etat: accrocheLongue ? "a-corriger" : accroche && presentation ? "faite" : "a-faire",
      resume: accrocheLongue
        ? // « À corriger · Accroche » tient dans la navigation ; archivée, le résumé s'affiche seul
          archivee
          ? "Accroche trop longue"
          : "Accroche"
        : accroche && presentation
          ? (periode ?? "Accroche et présentation")
          : !accroche && !presentation
            ? "Textes à écrire"
            : !accroche
              ? "Accroche à écrire"
              : "Présentation à écrire",
      facultative: false,
      lignes,
    });
  }

  // 5. Après l'achat : facultatif ; vide, la page de bienvenue et l'e-mail restent ceux de toujours (état « facultative » :
  // rien n'y manque, l'offre complète atteint « tout fait » sans lui).
  {
    const message = Boolean(offre.merciMessage?.trim());
    const bouton = Boolean(offre.merciBoutonLibelle);
    etapes.set("apres-achat", {
      etat: message || bouton ? "faite" : "facultative",
      resume: message && bouton ? "Message et bouton" : message ? "Message" : bouton ? "Bouton" : "Aucun message",
      facultative: true,
      lignes: [
        message ? { ton: "fait", texte: "Message de remerciement" } : { ton: "manque", texte: "Aucun message (facultatif)" },
        bouton && offre.merciBoutonLibelle
          ? { ton: "fait", texte: `Bouton ${guillemets(offre.merciBoutonLibelle)}` }
          : { ton: "manque", texte: "Aucun bouton (facultatif)" },
      ],
    });
  }

  // 6. Publication : la vitrine dans le catalogue des élèves.
  etapes.set("publication", {
    etat: offre.publiee ? "faite" : "a-faire",
    resume: archivee ? "Archivée" : offre.publiee ? "Vitrine publiée" : "Vitrine en brouillon",
    facultative: false,
    lignes: [offre.publiee ? { ton: "fait", texte: "Vitrine publiée dans le catalogue" } : { ton: "manque", texte: "Vitrine en brouillon" }],
  });

  const liste: BilanEtape[] = ETAPES.map(({ cle, titre }) => {
    const e = etapes.get(cle);
    if (!e) throw new Error(`Étape sans bilan : ${cle}`);
    // Archivée : tout se lit, rien n'est à faire ni à corriger (ses formules sont retirées, ses inscriptions fermées).
    if (archivee)
      return { cle, titre, ...e, etat: "lecture" as EtatEtape, lignes: e.lignes.map((l) => (l.ton === "corriger" ? { ...l, ton: "manque" as const } : l)) };
    return { cle, titre, ...e };
  });

  // Sans ?etape : la première étape à faire ou à corriger (les facultatives vides ne retiennent pas), sinon Publication.
  const parDefaut: CleVue = archivee
    ? "publication"
    : (liste.find((e) => e.etat === "a-corriger" || (e.etat === "a-faire" && !e.facultative))?.cle ?? "publication");

  const vendable = !archivee && blocages.length === 0;
  return {
    etapes: liste,
    blocages: archivee ? [] : blocages,
    // Un achat est possible par les liens de paiement (vitrine publiée ou non)
    vendable,
    parDefaut,
    verdict: verdictOffre({ archivee, publiee: offre.publiee, vendable, blocages }),
  };
}

export type BilanOffre = ReturnType<typeof bilanOffre>;

// L'état de vente de l'offre en un point et quelques mots, pour l'en-tête de sa page : peut-on l'acheter (par ses liens
// de paiement, que la vitrine soit publiée ou non), et sinon quelle étape le règle. Une offre « Brouillon » dont les liens
// encaissent ne se lit plus comme hors de vente.
export function verdictOffre({ archivee, publiee, vendable, blocages }: { archivee: boolean; publiee: boolean; vendable: boolean; blocages: Blocage[] }): {
  ton: TonEtat;
  libelle: string;
  detail?: string;
} {
  // Archivée : le mot suffit (l'onglet « Archivées » et le bandeau de la page disent le reste)
  if (archivee) return { ton: "neutre", libelle: "Archivée" };
  // Inscriptions closes à leur date : l'offre est terminée, état neutre dit une fois (2026-11-13), quoi qu'il reste à
  // régler ailleurs (l'étape Publication le liste).
  if (blocages.some((b) => b.terminee)) return { ton: "neutre", libelle: "Terminée" };
  if (vendable)
    return publiee
      ? { ton: "succes", libelle: "En vente", detail: "vitrine publiée" }
      : { ton: "succes", libelle: "En vente par lien", detail: "vitrine en brouillon" };
  if (blocages.every((b) => b.partiel)) return { ton: "attention", libelle: "En vente", detail: "un lien de paiement éteint" };
  const etapes = [...new Set(blocages.map((b) => ETAPES.find((e) => e.cle === b.cle)?.titre ?? ""))].filter(Boolean);
  return { ton: publiee ? "attention" : "neutre", libelle: "Pas en vente", detail: `à régler${FINE}: ${etapes.join(", ")}` };
}

// Verdict d'une ligne de la liste des offres (/admin/offres) : les mêmes causes que bilanOffre (aucun groupe, aucune
// formule en vente, pas de clé Stripe, inscriptions closes ou complètes), la même phrase que l'en-tête de la page de
// l'offre (une seule source, 2026-11-13), y compris un lien éteint chez Stripe alors que l'offre est ouverte
// (Formule.lienActif, compté par listeOffresAdmin).
export function verdictListe(offre: OffreListee, { venteDisponible }: { venteDisponible: boolean }) {
  const blocages: Blocage[] = [];
  if (!offre.tags.length) blocages.push({ cle: "acces", texte: "Aucun groupe d’accès." });
  if (!offre.formulesEnVente) blocages.push({ cle: "formules", texte: "Aucune formule en vente." });
  if (!venteDisponible) blocages.push({ cle: "formules", texte: "Vente indisponible." });
  const ouverte = offre.archiveeLe === null && offre.ventes.ouvertes;
  if (ouverte && offre.formulesEteintes)
    blocages.push({ cle: "formules", partiel: offre.formulesEteintes < offre.formulesEnVente, texte: "Lien de paiement éteint." });
  if (offre.ventes.raison === "terminees") blocages.push({ cle: "inscriptions", texte: "Inscriptions closes.", terminee: true });
  else if (offre.ventes.raison === "complet") blocages.push({ cle: "inscriptions", texte: "Inscriptions complètes." });
  const archivee = offre.archiveeLe !== null;
  return verdictOffre({ archivee, publiee: offre.publiee, vendable: !archivee && blocages.length === 0, blocages });
}

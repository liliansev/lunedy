"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { toast } from "@ui-sdk/react/toast";
import { useEnregistrement } from "@/components/admin/constructeur/enregistrement";
import type { DonneesToast } from "@/components/ui/toast";
import { identifiantCourt } from "@/lib/identifiant";
import { FINE } from "@/lib/typographie";
import { versionCanonique } from "@/lib/version-contenu";

// `conflit` : le serveur a refusé d'écrire, la base a changé depuis la version d'où part l'éditeur (lib/version-contenu.ts).
// `donnees.version` : la nouvelle version en base après un enregistrement réussi.
type Resultat = { ok: true; donnees: unknown } | { ok: false; erreur: string; conflit?: true };

const DELAI = 900;
const RELANCES_MAX = 8;

function lireBrouillon(cle: string) {
  try {
    return sessionStorage.getItem(cle);
  } catch {
    return null;
  }
}
function ecrireBrouillon(cle: string, valeur: string | null) {
  try {
    if (valeur === null) sessionStorage.removeItem(cle);
    else sessionStorage.setItem(cle, valeur);
  } catch {
    // Stockage indisponible (navigation privée stricte) : le brouillon n'est simplement pas gardé.
  }
}

// Brouillon de modification d'une leçon publiée, gardé dans le navigateur (localStorage, survit à la fermeture de
// l'onglet) avec la version en base d'où il part (`base`, forme canonique de lib/version-contenu.ts), l'onglet qui l'a
// écrit et sa date. Au retour : repris s'il part de la version en ligne ; sinon jamais jeté sans un mot (voir
// `restaurer`). Les brouillons de plus de 30 jours (leçon supprimée, abandonnés) sont purgés.
type BrouillonGarde<T> = { base: string; valeur: T; onglet?: string; date?: number };
const PREFIXE_DIFFERE = "brouillon-publiee:";
// Annonce, d'un onglet aux autres (événement `storage`), qu'un contenu vient d'être publié.
const PREFIXE_PUBLICATION = "publication:";
const DUREE_BROUILLON_MS = 30 * 86_400_000;
const cleDifferee = (cle: string) => `${PREFIXE_DIFFERE}${cle}`;
function lireDiffere<T>(cle: string): BrouillonGarde<T> | null {
  try {
    const brut = localStorage.getItem(cleDifferee(cle));
    return brut ? (JSON.parse(brut) as BrouillonGarde<T>) : null;
  } catch {
    return null;
  }
}
// Rend faux si le navigateur refuse d'écrire (stockage plein ou bloqué) : la modification n'est alors gardée nulle part.
function ecrireDiffere<T>(cle: string, garde: BrouillonGarde<T> | null) {
  try {
    if (garde) localStorage.setItem(cleDifferee(cle), JSON.stringify({ ...garde, date: Date.now() }));
    else localStorage.removeItem(cleDifferee(cle));
    return true;
  } catch (erreur) {
    console.error("[constructeur] brouillon non gardé dans le navigateur", erreur);
    return false;
  }
}
let purge = false;
function purgerAnciens() {
  if (purge) return;
  purge = true;
  try {
    const limite = Date.now() - DUREE_BROUILLON_MS;
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const cle = localStorage.key(i);
      if (!cle?.startsWith(PREFIXE_DIFFERE) && !cle?.startsWith(PREFIXE_PUBLICATION)) continue;
      let date = 0;
      try {
        date = Number((JSON.parse(localStorage.getItem(cle) ?? "{}") as { date?: number }).date ?? 0);
      } catch {
        // Illisible : purgé comme un brouillon ancien.
      }
      if (date < limite) localStorage.removeItem(cle);
    }
  } catch {
    // Stockage indisponible : rien à purger.
  }
}

// Enregistrement d'un contenu du constructeur (texte, questions, étapes, consigne, compétences, chapitres).
// - Contrôle de version : chaque envoi porte la version en base d'où part l'éditeur (`version`, tenue à jour après chaque
//   enregistrement réussi) ; si la base a changé entre-temps (autre onglet, autre administrateur), le serveur refuse au
//   lieu d'écraser, l'éditeur s'arrête d'envoyer et dit de recharger, la saisie reste gardée.
// - Leçon publiée (`differe` du suivi) : rien ne part à la frappe ; la modification est gardée dans le navigateur et
//   attend « Publier les changements » (ou « Annuler les modifications ») de l'en-tête. Repassée en brouillon pendant
//   l'édition, la leçon reprend l'enregistrement automatique et ce qui attendait part aussitôt.
// - La dernière valeur part après une pause de frappe, en quittant le champ ou la page, un envoi à la fois.
// - Une valeur incomplète (`valider` renvoie un message) n'est pas envoyée : elle reste « en attente », et si l'on
//   quitte l'éditeur, elle est gardée dans l'onglet (sessionStorage) puis rendue au retour.
// - Seule une coupure réseau est relancée, de plus en plus espacée (5 s, 10 s… 1 min), 8 fois au plus ;
//   un refus ou une erreur du serveur reste affiché jusqu'à la modification suivante.
// - Fermer l'onglet avec une modification qui serait perdue demande une confirmation au navigateur.
// - Un autre onglet ouvert sur le même contenu (événement `storage`) : averti une fois quand il y garde un brouillon ou
//   y publie.
export function useSauvegardeAuto<T>({
  cle,
  nom,
  initial,
  version: versionInitiale,
  envoyer,
  valider,
  apresEnregistrement,
  versServeur,
}: {
  cle: string;
  // Ce que c'est, pour dire ce qui est parti ou non à la publication (« les questions », « la description »)
  nom: string;
  initial: T;
  // Valeur en base d'où part l'éditeur, telle que reçue (texte ou `Lecon.donnees`) ; absente, pas de contrôle
  version?: unknown;
  envoyer: (valeur: T, version: unknown) => Promise<Resultat>;
  valider?: (valeur: T) => string | null;
  apresEnregistrement?: (valeur: T) => void;
  // Forme normalisée d'une valeur, telle que le serveur la garde (sans clés locales ni espaces en trop) : elle dit si un
  // brouillon ne diffère en rien de la version en ligne. Sans elle, la valeur telle quelle.
  versServeur?: (valeur: T) => unknown;
}) {
  const { suivre, signalerAttente, differe, inscrire, signalerProbleme, signalerNonGarde } = useEnregistrement();
  const forme = (v: T) => JSON.stringify(versServeur ? versServeur(v) : v);
  const [valeur, setValeur] = useState(initial);
  const enDiffere = useRef(differe);
  useLayoutEffect(() => {
    enDiffere.current = differe;
  }, [differe]);
  // Dernière valeur confirmée par le serveur, telle quelle : « Annuler les modifications » y revient.
  const confirmee = useRef(initial);
  // Version en base d'où part l'éditeur (contrôle de version), et conflit constaté (plus d'envoi jusqu'au rechargement)
  const version = useRef<unknown>(versionInitiale);
  const conflit = useRef(false);
  // Identifiant de cet onglet pour ce contenu : un brouillon écrit par un autre onglet n'est ni effacé ni pris pour le sien.
  const [onglet] = useState(() => identifiantCourt());
  const minuterie = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Dernière modification, dernière valeur confirmée par le serveur (sérialisée), envoi en cours
  const courant = useRef(initial);
  const enregistre = useRef(JSON.stringify(initial));
  const enVol = useRef(false);
  const relancer = useRef(false);
  const echecs = useRef(0);
  // Le navigateur a refusé de garder le brouillon : averti une seule fois par éditeur.
  const averti = useRef(false);
  const nonGarde = useRef(false);
  // Éditeur affiché : une relance réseau ne part plus une fois qu'on l'a quitté.
  const actif = useRef(true);
  const cleBrouillon = `brouillon:${cle}`;

  const nonEnregistre = () => JSON.stringify(courant.current) !== enregistre.current;

  // `publication` : envoi demandé par « Publier les changements » (seul envoi permis en différé). Rend vrai si la
  // valeur est en ligne à la fin.
  function enregistrer({ publication = false }: { publication?: boolean } = {}): Promise<boolean> {
    clearTimeout(minuterie.current);
    if (enDiffere.current && !publication) return Promise.resolve(!nonEnregistre());
    if (conflit.current) {
      if (publication) toast.error(`Pas publié (${nom})${FINE}: le contenu a été modifié ailleurs entre-temps. Rechargez la page.`);
      return Promise.resolve(false);
    }
    if (enVol.current) {
      relancer.current = true;
      return Promise.resolve(false);
    }
    const aEnvoyer = courant.current;
    const serialise = JSON.stringify(aEnvoyer);
    if (serialise === enregistre.current) return Promise.resolve(true);
    if (valider?.(aEnvoyer)) return Promise.resolve(false);
    enVol.current = true;
    let coupure = false;
    return suivre(
      async () => {
        try {
          return await envoyer(aEnvoyer, version.current);
        } catch (erreur) {
          // fetch lève une TypeError quand le réseau manque ; une erreur du serveur arrive autrement.
          coupure = erreur instanceof TypeError;
          throw erreur;
        }
      },
      { rafraichir: false, cle },
    ).then((r) => {
      enVol.current = false;
      if (r?.ok) {
        enregistre.current = serialise;
        confirmee.current = aEnvoyer;
        const rendu = r.donnees as { version?: unknown } | null;
        if (rendu && "version" in rendu) version.current = rendu.version;
        echecs.current = 0;
        ecrireBrouillon(cleBrouillon, null);
        if (serialise === JSON.stringify(courant.current)) {
          // N'efface que le brouillon de cet onglet : un autre onglet a pu en écrire un depuis.
          const garde = lireDiffere<T>(cle);
          if (!garde || garde.onglet === onglet || forme(garde.valeur) === forme(aEnvoyer)) ecrireDiffere(cle, null);
          nonGarde.current = false;
          signalerNonGarde(cle, false);
        }
        if (publication) annoncerPublication();
        apresEnregistrement?.(aEnvoyer);
      } else if (r && !r.ok && r.conflit) {
        // Base modifiée ailleurs : plus d'envoi (chaque pause de frappe le redirait), la saisie reste gardée ici et dans
        // le navigateur ; recharger repart de la version en ligne et propose de reprendre le brouillon.
        conflit.current = true;
        if (!enDiffere.current) garder(aEnvoyer);
      } else if (!r && coupure && actif.current && !enDiffere.current && echecs.current < RELANCES_MAX) {
        echecs.current += 1;
        minuterie.current = setTimeout(() => void enregistrer(), Math.min(5000 * 2 ** (echecs.current - 1), 60_000));
      }
      signalerAttente(cle, nonEnregistre());
      if (relancer.current) {
        relancer.current = false;
        void enregistrer({ publication });
      }
      return Boolean(r?.ok);
    });
  }

  function changer(suivante: T | ((avant: T) => T)) {
    const nouvelle = typeof suivante === "function" ? (suivante as (avant: T) => T)(courant.current) : suivante;
    courant.current = nouvelle;
    echecs.current = 0;
    setValeur(nouvelle);
    signalerAttente(cle, nonEnregistre());
    clearTimeout(minuterie.current);
    if (enDiffere.current || conflit.current) {
      garder(nouvelle);
      return;
    }
    minuterie.current = setTimeout(() => void enregistrer(), DELAI);
  }

  // Garde le brouillon de modification dans le navigateur, avec la version d'où il part. Un refus (stockage plein ou
  // bloqué) : un avertissement, une fois par éditeur, et la navigation interne est retenue tant que la modification
  // n'est ni publiée ni gardée.
  function garder(valeurAGarder: T) {
    const aGarder = nonEnregistre();
    const garde = ecrireDiffere(cle, aGarder ? { base: versionCanonique(version.current), valeur: valeurAGarder, onglet } : null);
    nonGarde.current = aGarder && !garde;
    signalerNonGarde(cle, nonGarde.current);
    if (nonGarde.current && !averti.current) {
      averti.current = true;
      toast.warning("Votre navigateur ne garde pas ce brouillon.", {
        description: "Son stockage est plein ou bloqué. Publiez ou annulez vos modifications avant de quitter la leçon : sinon elles seront perdues.",
        duration: 15_000,
        data: { fermeture: true } satisfies DonneesToast,
      });
    }
  }

  // Dit aux autres onglets ouverts sur ce contenu qu'il vient d'être publié d'ici.
  function annoncerPublication() {
    try {
      localStorage.setItem(`${PREFIXE_PUBLICATION}${cle}`, JSON.stringify({ onglet, date: Date.now(), version: versionCanonique(version.current) }));
    } catch {
      // Stockage indisponible : les autres onglets l'apprendront par le refus du serveur.
    }
  }

  // « Annuler les modifications » : la version en ligne revient.
  function abandonner() {
    clearTimeout(minuterie.current);
    courant.current = confirmee.current;
    setValeur(confirmee.current);
    ecrireDiffere(cle, null);
    nonGarde.current = false;
    signalerNonGarde(cle, false);
    signalerAttente(cle, false);
  }

  // Le brouillon en texte, pour « Copier » : le Markdown tel quel, sinon sa forme normalisée lisible.
  function enTexte(v: T) {
    return typeof v === "string" ? v : JSON.stringify(versServeur ? versServeur(v) : v, null, 2);
  }

  // En quittant : ce qui est complet part, ce qui est incomplet est gardé dans l'onglet. En différé (ou après un conflit),
  // rien ne part : le brouillon est déjà gardé dans le navigateur.
  const vider = useEffectEvent(() => {
    if (enDiffere.current || conflit.current) return;
    void enregistrer();
    const incomplet = nonEnregistre() && Boolean(valider?.(courant.current));
    ecrireBrouillon(cleBrouillon, incomplet ? JSON.stringify(courant.current) : null);
  });
  // Fermer l'onglet demande confirmation si la modification serait perdue : non enregistrée et pas gardée ailleurs.
  const aPerdre = useEffectEvent(() => nonEnregistre() && (!(enDiffere.current || conflit.current) || nonGarde.current));

  // Au retour dans l'éditeur, quel que soit le statut de la leçon (elle a pu repasser en brouillon depuis le constructeur) :
  // - un brouillon identique à la version en ligne est effacé (rien n'est perdu) ;
  // - un brouillon parti de la version en ligne (même version canonique) est repris : en publication différée, il
  //   attend « Publier les changements » ; leçon en brouillon, il part à l'enregistrement automatique ; un toast le dit ;
  // - un brouillon parti d'une autre version (contenu modifié ailleurs entre-temps) n'est ni repris ni jeté en silence :
  //   un avertissement propose « Reprendre quand même » ou « Copier », puis l'efface.
  const restaurer = useEffectEvent(() => {
    purgerAnciens();
    const garde = lireDiffere<T>(cle);
    if (garde) {
      if (forme(garde.valeur) === forme(confirmee.current)) {
        ecrireDiffere(cle, null);
      } else if (versionInitiale !== undefined && garde.base === versionCanonique(versionInitiale)) {
        changer(garde.valeur);
        toast(
          enDiffere.current
            ? "Vos modifications non publiées ont été reprises."
            : `Vos modifications non publiées ont été reprises${FINE}: la leçon est en brouillon, elles s’enregistrent maintenant.`,
          { id: `brouillon-repris:${cle}` },
        );
      } else {
        // Un identifiant par contenu : en développement, l'effet d'arrivée passe deux fois (mode strict de React).
        toast.warning(`Un brouillon non publié n’a pas été repris (${nom}).`, {
          id: `brouillon-ancien:${cle}`,
          description: `Il part d’une version plus ancienne que celle en ligne, modifiée depuis. Reprenez-le quand même (il remplacera la version en ligne), ou copiez-le.`,
          duration: Infinity,
          data: { fermeture: true } satisfies DonneesToast,
          action: {
            label: "Reprendre quand même",
            onAction: () => {
              ecrireDiffere(cle, null);
              changer(garde.valeur);
            },
          },
          cancel: {
            label: "Copier",
            onCancel: () => {
              navigator.clipboard
                .writeText(enTexte(garde.valeur))
                .then(() => {
                  ecrireDiffere(cle, null);
                  toast.success("Brouillon copié dans le presse-papiers.");
                })
                .catch((erreur: unknown) => {
                  console.error("[constructeur] copie du brouillon impossible", erreur);
                  toast.error(`Le brouillon n’a pas pu être copié${FINE}: il reste gardé et vous sera reproposé au prochain passage.`);
                });
            },
          },
          // Fermé par la croix, Échap ou un glissé : le brouillon est oublié (pas après « Reprendre » ni « Copier »).
          onDismiss: ({ reason }) => {
            if (reason !== "timeout" && reason !== "action") ecrireDiffere(cle, null);
          },
        });
      }
      return;
    }
    const brut = lireBrouillon(cleBrouillon);
    if (!brut || brut === JSON.stringify(courant.current)) return;
    ecrireBrouillon(cleBrouillon, null);
    try {
      changer(JSON.parse(brut) as T);
      toast("Votre saisie non enregistrée a été remise. Complétez-la pour qu’elle s’enregistre.");
    } catch (erreur) {
      console.error("[constructeur] brouillon illisible", erreur);
    }
  });

  // Un autre onglet sur le même contenu : il y garde un brouillon, ou il vient d'y publier. Averti une fois chacun.
  const autreOnglet = useRef({ brouillon: false, publication: false });
  const surStockage = useEffectEvent((e: StorageEvent) => {
    if (!e.newValue) return;
    let auteur: string | undefined;
    try {
      auteur = (JSON.parse(e.newValue) as { onglet?: string }).onglet;
    } catch {
      return;
    }
    if (auteur === onglet) return;
    if (e.key === cleDifferee(cle) && !autreOnglet.current.brouillon) {
      autreOnglet.current.brouillon = true;
      toast.warning(`Ce contenu (${nom}) est aussi modifié dans un autre onglet.`, {
        description: "Le premier qui publie l’emporte ; l’autre devra recharger la page. Gardez de préférence un seul onglet ouvert sur cette leçon.",
        duration: 15_000,
        data: { fermeture: true } satisfies DonneesToast,
      });
    } else if (e.key === `${PREFIXE_PUBLICATION}${cle}` && !autreOnglet.current.publication) {
      autreOnglet.current.publication = true;
      toast.warning(`Une nouvelle version (${nom}) vient d’être publiée depuis un autre onglet.`, {
        description: "Rechargez cette page avant d’y modifier quoi que ce soit : ce qui part d’ici serait refusé.",
        duration: 15_000,
        data: { fermeture: true } satisfies DonneesToast,
      });
    }
  });

  // La modification en attente part dès qu'on quitte : navigation dans l'application, onglet masqué, fermeture.
  useEffect(() => {
    actif.current = true;
    restaurer();
    const prevenir = (e: BeforeUnloadEvent) => {
      if (aPerdre()) e.preventDefault();
    };
    const masquer = () => {
      if (document.visibilityState === "hidden") vider();
    };
    const quitter = () => vider();
    const stockage = (e: StorageEvent) => surStockage(e);
    window.addEventListener("beforeunload", prevenir);
    window.addEventListener("pagehide", quitter);
    window.addEventListener("storage", stockage);
    document.addEventListener("visibilitychange", masquer);
    return () => {
      window.removeEventListener("beforeunload", prevenir);
      window.removeEventListener("pagehide", quitter);
      window.removeEventListener("storage", stockage);
      document.removeEventListener("visibilitychange", masquer);
      vider();
      actif.current = false;
    };
  }, []);

  // Inscription au brouillon de modification de la leçon : l'en-tête publie (un éditeur après l'autre) ou abandonne tous
  // les éditeurs (appelés depuis un clic, par des références tenues à jour après chaque rendu).
  const actions = useRef({ publier: () => Promise.resolve(false), abandonner: () => {} });
  useLayoutEffect(() => {
    actions.current = { publier: () => enregistrer({ publication: true }), abandonner };
  });
  useEffect(() => inscrire(cle, { nom, publier: () => actions.current.publier(), abandonner: () => actions.current.abandonner() }), [cle, nom, inscrire]);
  // Une saisie incomplète bloque « Publier les changements », et l'en-tête dit pourquoi.
  const incomplet = valider?.(valeur) ?? null;
  useEffect(() => signalerProbleme(cle, differe ? incomplet : null), [cle, differe, incomplet, signalerProbleme]);

  // Repassée en brouillon pendant l'édition : l'enregistrement automatique reprend, ce qui attendait part (le brouillon
  // gardé s'efface une fois l'envoi réussi). Seulement au passage, pas à l'ouverture de l'éditeur.
  const reprendre = useEffectEvent(() => {
    if (nonEnregistre()) void enregistrer();
  });
  const differeAvant = useRef(differe);
  useEffect(() => {
    if (differeAvant.current && !differe) reprendre();
    differeAvant.current = differe;
  }, [differe]);

  return { valeur, changer, enregistrer: () => void enregistrer(), probleme: incomplet };
}

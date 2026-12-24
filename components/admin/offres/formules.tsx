"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, CircleAlert, CircleSlash, CreditCard, ExternalLink, MoreHorizontal, Plus, TicketPercent, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import {
  ajouterFormuleAOffre,
  realignerLiensAction,
  reglerOffreDeTest,
  remettreFormuleEnVenteAction,
  retirerFormuleDeLaVente,
} from "@/app/(admin)/admin/offres/actions";
import { Button, Input } from "@/components/admin/controles";
import { BoutonCopier } from "@/components/admin/copier";
import { type EffetEnregistrement, LienVersEtape, soumettre, useFormulaireEtape, useOccupationEtape } from "@/components/admin/offres/etapes";
import { ControleSegmente } from "@/components/controle-segmente";
import { Etat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Field, FieldLabel } from "@/components/ui/field";
import { LIBELLE } from "@/components/ui/label";
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { NumberInput, NumberInputControl, NumberInputGroup } from "@/components/ui/number-input";
import { Switch } from "@/components/ui/switch";
import { echecAction } from "@/lib/action-echouee";
import { FINE, guillemets, INSECABLE, nomCite } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import {
  avecEssai,
  centimesDuPrix,
  CODE_PROMO_MAX,
  codePromoSchema,
  ECHEANCES_MAX,
  ECHEANCES_MIN,
  ESSAI_MAX,
  formaterPrix,
  formulaireVenteSchema,
  type FormulaireVenteInput,
  formuleDe,
  joursDEssai,
  LIBELLE_MODE,
  lienAvecCode,
  libellePrix,
  type ModeVenteChoisi,
  montantEcheance,
  nombreDEcheances,
  ESSAI_MIN,
  PRIX_MAX_CENTIMES,
  PRIX_MIN_CENTIMES,
} from "@/lib/validations/offres";
import type { EtatVentes } from "@/lib/ventes";

// Une formule de paiement (lib/offres.ts, modèle Formule) : mode, prix (le total en plusieurs fois), jours d'essai d'un
// abonnement, son lien de paiement, en vente ou retirée, et l'état de ce lien chez Stripe tel que le serveur l'a lu ou
// écrit en dernier (null : pas encore relu).
export type FormuleOffre = {
  id: string;
  mode: ModeVenteChoisi;
  prixCentimes: number;
  nbEcheances: number | null;
  essaiJours: number | null;
  lienPaiement: string;
  enVente: boolean;
  lienActif: boolean | null;
  // Prestataire qui encaisse cette formule (Stripe avant le 2026-12-05, Creem depuis, lib/creem.ts)
  fournisseur: "STRIPE" | "CREEM";
};
const nomFournisseur = (f: { fournisseur: "STRIPE" | "CREEM" }) => (f.fournisseur === "CREEM" ? "Creem" : "Stripe");
const libelleFormule = (f: FormuleOffre) => libellePrix(f.prixCentimes, f.mode, f.nbEcheances, f.essaiJours);

const MODES: { valeur: ModeVenteChoisi; libelle: string }[] = [
  { valeur: "UNIQUE", libelle: "Unique" },
  { valeur: "MENSUEL", libelle: "Mensuel" },
  { valeur: "ANNUEL", libelle: "Annuel" },
  { valeur: "ECHEANCES", libelle: "En plusieurs fois" },
];
const ECHEANCES_PAR_DEFAUT = "3";
const AJOUT_VIDE: FormulaireVenteInput = { prix: "", mode: "UNIQUE", echeances: ECHEANCES_PAR_DEFAUT, essai: "" };

// Où s'affiche la réponse d'une action : sous une formule (son identifiant) ou sous l'ajout.
type Message = { ou: string; ton: "erreur" | "attention"; texte: string };

function Reponse({ message, ou }: { message: Message | null; ou: string }) {
  // Une réponse de Stripe arrive sous le bouton, parfois hors de la vue : on l'y amène.
  const zone = useRef<HTMLDivElement>(null);
  const visible = message?.ou === ou ? message : null;
  useEffect(() => {
    if (visible) zone.current?.scrollIntoView({ block: "nearest" });
  }, [visible]);
  return (
    <div ref={zone} className="grid empty:hidden">
      {visible ? (
        <Alert variant={visible.ton}>
          {visible.ton === "erreur" ? <CircleAlert strokeWidth={1.75} aria-hidden="true" /> : <TriangleAlert strokeWidth={1.75} aria-hidden="true" />}
          <AlertDescription>{visible.texte}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}

// Formules de l'offre (étape Formules de sa page) : une ligne par formule dans le panneau (pas de cartes dans la carte),
// les formules retirées repliées sous « Retirées », puis « Ajouter une formule ». Inscriptions fermées : une seule ligne
// en tête (« Liens en pause »), pas un état par formule (2026-11-13). Les codes promo s'expliquent dans « Copier le lien
// avec un code » du menu de chaque formule, plus en pied. Chaque bouton agit tout de suite dans Stripe ; une action à la fois, sa réponse (erreur comprise) s'affiche
// sous la formule ou l'ajout concernés. `disponible` : une clé Stripe est configurée ; `tagsDonnes` : sans tag, l'offre
// n'a rien à vendre ; `lectureSeule` : offre archivée, les formules se lisent sans action.
export function FormulesOffre({
  offre,
  formules,
  inscriptions,
  disponible,
  tagsDonnes,
  lectureSeule = false,
  prestataire = "STRIPE",
  test = false,
  testDisponible = false,
}: {
  offre: { id: string; nom: string };
  formules: FormuleOffre[];
  inscriptions: EtatVentes;
  disponible: boolean;
  tagsDonnes: number;
  lectureSeule?: boolean;
  // Qui encaisse les nouvelles formules : Creem dès qu'une clé Creem est configurée (lib/creem.ts)
  prestataire?: "STRIPE" | "CREEM";
  // Offre de test (Offre.creemTest) : vendue par le mode test de Creem ; `testDisponible` : une clé de test est réglée
  test?: boolean;
  testDisponible?: boolean;
}) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const [action, setAction] = useState<string | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [aRetirer, setARetirer] = useState<string | null>(null);
  // Sans formule, le formulaire est ouvert d'emblée ; ensuite, derrière « Ajouter une formule ».
  const [ajout, setAjout] = useState(false);
  const formulaireOuvert = ajout || !formules.length;
  const vendable = disponible && tagsDonnes > 0;
  // Le mode test se règle avant la première formule (une formule vit dans le mode où elle est née).
  const testReglable = !lectureSeule && !formules.length && (testDisponible || test);

  function basculerTest(valeur: boolean) {
    void agir("test", async () => {
      const r = await reglerOffreDeTest({ offreId: offre.id, test: valeur });
      if (!r.ok) return erreur("test", r.erreur);
      toast.success(
        valeur ? `Offre de test${FINE}: ses paiements passeront par le mode test de Creem.` : `Offre réelle${FINE}: ses paiements seront encaissés.`,
      );
      router.refresh();
    });
  }
  const enVente = formules.filter((f) => f.enVente);
  const retirees = formules.filter((f) => !f.enVente);
  const formuleARetirer = formules.find((f) => f.id === aRetirer && f.enVente) ?? null;
  // État que chaque lien devrait avoir chez Stripe (lib/offres.ts, synchroniserLiens) : actif si la formule est en vente,
  // les inscriptions ouvertes et l'offre non archivée.
  const voulu = (f: FormuleOffre) => f.enVente && inscriptions.ouvertes && !lectureSeule;
  // Tant qu'une action tourne chez Stripe, on ne quitte pas l'étape : sa réponse s'affiche ici.
  useOccupationEtape(enCours);

  // Une erreur s'affiche sous la formule concernée, et en toast : elle ne reste pas cachée si l'étape n'est plus affichée.
  function erreur(ou: string, texte: string) {
    setMessage({ ou, ton: "erreur", texte });
    toast.error(texte);
    return false as const;
  }

  // Une action à la fois ; la promesse rend vrai si elle a réussi (`faire` rend faux, ou lève, sinon).
  function agir(ou: string, faire: () => Promise<boolean | void>) {
    setMessage(null);
    setAction(ou);
    return new Promise<boolean>((fin) => {
      demarrer(async () => {
        try {
          fin((await faire()) !== false);
        } catch (e) {
          erreur(ou, echecAction("offres, formules", e));
          fin(false);
        } finally {
          setAction(null);
        }
      });
    });
  }

  function retirer(formule: FormuleOffre) {
    void agir(formule.id, async () => {
      const r = await retirerFormuleDeLaVente({ formuleId: formule.id });
      if (!r.ok) return erreur(formule.id, r.erreur);
      setARetirer(null);
      if (r.donnees.avertissement) {
        setMessage({ ou: formule.id, ton: "attention", texte: r.donnees.avertissement });
        toast.success(`Formule ${guillemets(libelleFormule(formule))} retirée de la vente.`);
      } else toast.success(`Formule ${guillemets(libelleFormule(formule))} retirée. Son lien de paiement est désactivé.`);
      router.refresh();
    });
  }

  // Tous les liens de l'offre relus et remis dans l'état voulu, depuis l'écart signalé sous une formule.
  function realigner(formule: FormuleOffre) {
    void agir(formule.id, async () => {
      const r = await realignerLiensAction({ offreId: offre.id });
      if (!r.ok) return erreur(formule.id, r.erreur);
      const n = r.donnees.eteints + r.donnees.rallumes;
      toast.success(n ? `${n} lien${n > 1 ? "s" : ""} de paiement réaligné${n > 1 ? "s" : ""}.` : "Les liens de paiement étaient déjà alignés.");
      router.refresh();
    });
  }

  const ecart = (f: FormuleOffre) => (
    <EcartLien formule={f} voulu={voulu(f)} disponible={disponible} occupe={enCours} charge={action === f.id} onRealigner={() => realigner(f)} />
  );

  function remettre(formule: FormuleOffre) {
    void agir(formule.id, async () => {
      const r = await remettreFormuleEnVenteAction({ formuleId: formule.id });
      if (!r.ok) return erreur(formule.id, r.erreur);
      if (r.donnees.avertissement) setMessage({ ou: formule.id, ton: "attention", texte: r.donnees.avertissement });
      toast.success(`Formule ${guillemets(libelleFormule(formule))} de nouveau en vente, avec son lien d’origine.`);
      router.refresh();
    });
  }

  // Vrai si la formule est en vente (Continuer passe alors à l'étape suivante).
  function ajouter(valeurs: FormulaireVenteInput, apres: () => void): Promise<boolean> {
    const prixCentimes = centimesDuPrix(valeurs.prix);
    const nbEcheances = valeurs.mode === "ECHEANCES" ? nombreDEcheances(valeurs.echeances) : null;
    const essaiJours = avecEssai(valeurs.mode) ? (joursDEssai(valeurs.essai) ?? null) : null;
    if (prixCentimes === null || (valeurs.mode === "ECHEANCES" && nbEcheances === null)) return Promise.resolve(false);
    const premiere = !formules.some((f) => f.enVente);
    return agir("ajout", async () => {
      const r = await ajouterFormuleAOffre({ offreId: offre.id, prixCentimes, mode: valeurs.mode, nbEcheances, essaiJours });
      if (!r.ok) {
        erreur("ajout", r.erreur);
        return false;
      }
      apres();
      setAjout(false);
      if (r.donnees.avertissement) {
        setMessage({ ou: "ajout", ton: "attention", texte: r.donnees.avertissement });
        // Aussi en toast : « Continuer » quitte l'étape, et le message avec elle.
        toast.warning(r.donnees.avertissement, { duration: 12_000 });
      }
      const libelle = guillemets(libellePrix(prixCentimes, valeurs.mode, nbEcheances, essaiJours));
      if (r.donnees.issue === "inchange") toast.info("Cette formule est déjà en vente.");
      else if (r.donnees.issue === "reactive") toast.success(`Formule ${libelle} de nouveau en vente, avec son lien d’origine.`);
      else if (premiere) toast.success(`Offre ${guillemets(offre.nom)} en vente. Copiez le lien pour votre page de vente.`);
      else toast.success(`Formule ${libelle} ajoutée. Copiez son lien pour votre page de vente.`);
      router.refresh();
    });
  }

  // Rien à vendre ni pour encaisser : une seule chose à faire, pas de formulaire éteint dessous
  if (!disponible && !lectureSeule && !formules.length && !testReglable)
    return (
      <EtatVide
        Icone={CreditCard}
        titre="Aucun paiement relié"
        className="py-8"
        action={
          <Link href="/admin/reglages#reglages-paiements" className={buttonVariants()}>
            Relier un paiement
          </Link>
        }
      >
        Les formules s’ajoutent ensuite
      </EtatVide>
    );

  const ligne = (f: FormuleOffre) => (
    <LigneFormule
      key={f.id}
      formule={f}
      inscriptions={inscriptions}
      disponible={disponible && !lectureSeule}
      lectureSeule={lectureSeule}
      occupe={enCours}
      charge={action === f.id}
      onRetirer={() => {
        setMessage(null);
        setARetirer(f.id);
      }}
      onRemettre={() => remettre(f)}
      ecart={ecart(f)}
      reponse={<Reponse message={message} ou={f.id} />}
    />
  );

  return (
    <div className="grid min-w-0">
      {!tagsDonnes && !lectureSeule ? (
        <div className="border-b border-line px-4 py-3">
          <Alert variant="attention">
            <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>
              Cette offre ne donne encore aucun groupe d’accès{FINE}: un acheteur n’aurait accès à rien. Choisissez ses groupes à l’étape{" "}
              <LienVersEtape vers="acces" className="lien">
                Accès
              </LienVersEtape>{" "}
              avant de la mettre en vente.
            </AlertDescription>
          </Alert>
        </div>
      ) : null}
      {disponible || lectureSeule ? null : (
        <div className="border-b border-line px-4 py-3">
          <Alert variant="attention">
            <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>
              Aucun moyen de paiement n’est relié. Vos formules sont gardées, elles se vendront dès qu’il le sera.{" "}
              <Link href="/admin/reglages#reglages-paiements" className="lien">
                Relier un paiement
              </Link>
            </AlertDescription>
          </Alert>
        </div>
      )}

      {test ? (
        <div className="border-b border-line px-4 py-3">
          <Alert variant="info">
            <CreditCard strokeWidth={1.75} aria-hidden="true" />
            {/* Le titre ne répète pas « Offre de test », libellé de l'interrupteur juste dessous (repasse du 2026-12-05) */}
            <AlertTitle>Mode test de Creem</AlertTitle>
            <AlertDescription>
              Carte 4242{INSECABLE}4242{INSECABLE}4242{INSECABLE}4242, aucun argent encaissé. La vitrine de cette offre ne se publie pas.
            </AlertDescription>
          </Alert>
        </div>
      ) : null}
      {testReglable ? (
        <div className="grid gap-1.5 border-b border-line px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <span id="offre-de-test" className="text-sm text-ink">
              Offre de test
            </span>
            <Switch checked={test} disabled={enCours} onCheckedChange={basculerTest} aria-labelledby="offre-de-test" />
          </div>
          <p className="texte-meta text-ink-3">Pour des achats d’essai, sans encaisser. Se règle avant la première formule.</p>
          <Reponse message={message} ou="test" />
        </div>
      ) : null}

      {/* Une fois pour toutes les formules : leurs liens suivent les inscriptions (lib/offres.ts, synchroniserLiens) */}
      {!lectureSeule && enVente.length && !inscriptions.ouvertes ? (
        <p className="texte-meta flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-line px-4 py-3 text-ink-3">
          <Etat ton={inscriptions.raison === "complet" ? "attention" : "neutre"} detail={inscriptions.raison === "complet" ? "complet" : "inscriptions closes"}>
            Liens en pause
          </Etat>
          <LienVersEtape vers="inscriptions" className="lien relative cible-tactile">
            Rouvrir
          </LienVersEtape>
        </p>
      ) : null}

      {lectureSeule ? (
        formules.length ? (
          <ul className="grid" aria-label={`Formules de ${offre.nom}`}>
            {formules.map(ligne)}
          </ul>
        ) : (
          <p className="texte-meta px-4 py-3.5 text-ink-3">Aucune formule.</p>
        )
      ) : (
        <>
          {formules.length ? null : <p className="texte-meta px-4 py-3.5 text-ink-3">Aucune formule{FINE}: ajoutez-en une pour vendre l’offre</p>}
          {enVente.length ? (
            <ul className="grid" aria-label={`Formules en vente de ${offre.nom}`}>
              {enVente.map(ligne)}
            </ul>
          ) : null}
          {retirees.length ? (
            // Repliées derrière celles en vente ; ouvertes d'emblée quand il n'y en a plus aucune en vente (elles sont le sujet)
            <Collapsible className="border-b border-line" defaultOpen={!enVente.length}>
              <CollapsibleTrigger className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm text-ink-2 hover:bg-hover">
                <span>
                  {/* Même nœud de texte que le compte : le nom accessible garde l'espace */}
                  {`Retirées de la vente `}
                  <span className="donnee text-xs text-ink-3">{retirees.length}</span>
                </span>
                <ChevronDown data-chevron className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
              </CollapsibleTrigger>
              <CollapsiblePanel>
                <ul className="grid border-t border-line bg-surface-2/60" aria-label={`Formules retirées de ${offre.nom}`}>
                  {retirees.map(ligne)}
                </ul>
              </CollapsiblePanel>
            </Collapsible>
          ) : null}
          <div className="grid gap-3 px-4 py-4">
            {formulaireOuvert ? (
              <AjoutFormule
                offreId={offre.id}
                formules={formules}
                inscriptions={inscriptions}
                disponible={vendable}
                prestataire={prestataire}
                occupe={enCours}
                charge={action === "ajout"}
                onAjouter={ajouter}
                onAnnuler={formules.length ? () => setAjout(false) : null}
                effacerMessage={() => setMessage(null)}
              />
            ) : (
              <div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!vendable || enCours}
                  onClick={() => {
                    setMessage(null);
                    setAjout(true);
                  }}
                >
                  <Plus strokeWidth={1.75} aria-hidden="true" />
                  Ajouter une formule
                </Button>
              </div>
            )}
            <Reponse message={message} ou="ajout" />
          </div>
        </>
      )}

      <AlertDialog
        open={formuleARetirer !== null}
        onOpenChange={(ouvert, details) => {
          if (ouvert) return;
          if (enCours) return details.cancel();
          setARetirer(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia>
              <CreditCard strokeWidth={1.75} aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>
              Retirer la formule {formuleARetirer ? nomCite(libelleFormule(formuleARetirer)) : ""} de la vente{FINE}?
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>
              Son lien sera désactivé{FINE}: sa page affichera que l’offre n’est plus en vente.
              {formuleARetirer?.mode === "MENSUEL" || formuleARetirer?.mode === "ANNUEL" ? " Les abonnés en cours gardent leur abonnement et leurs accès." : ""}
              {formuleARetirer?.mode === "ECHEANCES" ? " Les élèves qui paient en plusieurs fois continuent leurs échéances et gardent leurs accès." : ""}
              {enVente.length > 1 ? " Les autres formules restent en vente." : ""} Vous pourrez la remettre en vente avec son lien d’origine.
            </AlertDialogDescription>
            {formuleARetirer && message?.ou === formuleARetirer.id && message.ton === "erreur" ? (
              <Alert variant="erreur">
                <CircleAlert strokeWidth={1.75} aria-hidden="true" />
                <AlertDescription>{message.texte}</AlertDescription>
              </Alert>
            ) : null}
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />} disabled={enCours}>
              Annuler
            </AlertDialogClose>
            <Button
              variant="destructive"
              chargement={formuleARetirer !== null && action === formuleARetirer.id}
              onClick={() => (formuleARetirer ? retirer(formuleARetirer) : null)}
            >
              Retirer la formule
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// Une formule, en une ligne du panneau : son prix et son état, puis (en vente) son lien à copier et le menu « … »
// (ouvrir la page de paiement, lien avec un code, retirer) ; retirée, « Remettre en vente ». En vente, son lien suit les
// inscriptions : éteint chez Stripe tant qu'elles sont fermées, sans changer la formule (dit une fois, en tête de la
// liste : la ligne n'a alors pas d'état).
function LigneFormule({
  formule,
  inscriptions,
  disponible,
  lectureSeule,
  occupe,
  charge,
  onRetirer,
  onRemettre,
  ecart,
  reponse,
}: {
  formule: FormuleOffre;
  inscriptions: EtatVentes;
  disponible: boolean;
  lectureSeule: boolean;
  occupe: boolean;
  charge: boolean;
  onRetirer: () => void;
  onRemettre: () => void;
  ecart: ReactNode;
  reponse: ReactNode;
}) {
  const [code, setCode] = useState(false);
  const libelle = libelleFormule(formule);
  const idLien = `lien-${formule.id}`;
  // « lien désactivé » seulement s'il l'est chez Stripe ; sinon l'écart s'affiche sous la formule (EcartLien).
  const etat = !formule.enVente ? (
    <Etat ton="neutre" detail={formule.lienActif ? undefined : "lien désactivé"}>
      Retirée
    </Etat>
  ) : inscriptions.ouvertes ? (
    disponible ? (
      <Etat ton="succes">En vente</Etat>
    ) : (
      <Etat ton="neutre">Prête</Etat>
    )
  ) : lectureSeule ? (
    <Etat ton="neutre">En pause</Etat>
  ) : null;

  return (
    <li className="grid min-w-0 gap-2.5 border-b border-line px-4 py-3.5 last:border-b-0">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className={cn("min-w-0 text-sm tabular-nums", formule.enVente ? "font-medium text-ink" : "text-ink-2")}>
          <span className="sr-only">
            {LIBELLE_MODE[formule.mode]}
            {FINE}:{" "}
          </span>
          {libelle}
        </p>
        <div className="flex items-center gap-2">
          {etat}
          {formule.enVente && !lectureSeule ? (
            <Menu>
              <MenuTrigger
                render={
                  <Button variant="ghost" size="icon-sm" className="relative cible-tactile" aria-label={`Actions sur la formule ${guillemets(libelle)}`} />
                }
              >
                <MoreHorizontal strokeWidth={1.75} aria-hidden="true" />
              </MenuTrigger>
              <MenuContent align="end" className="w-64">
                <MenuItem render={<a href={formule.lienPaiement} target="_blank" rel="noopener noreferrer" />}>
                  <MenuItemIcon>
                    <ExternalLink strokeWidth={1.75} aria-hidden="true" />
                  </MenuItemIcon>
                  Ouvrir la page de paiement
                  <span className="sr-only"> (nouvel onglet)</span>
                </MenuItem>
                {formule.fournisseur === "STRIPE" ? (
                  <MenuItem onSelect={() => setCode(true)}>
                    <MenuItemIcon>
                      <TicketPercent strokeWidth={1.75} aria-hidden="true" />
                    </MenuItemIcon>
                    Copier le lien avec un code
                  </MenuItem>
                ) : null}
                <MenuSeparator />
                <MenuItem destructive disabled={!disponible || occupe} onSelect={onRetirer}>
                  <MenuItemIcon>
                    <CircleSlash strokeWidth={1.75} aria-hidden="true" />
                  </MenuItemIcon>
                  Retirer de la vente…
                </MenuItem>
              </MenuContent>
            </Menu>
          ) : null}
        </div>
      </div>
      {formule.enVente ? (
        <>
          <p id={idLien} className="sr-only">
            Lien de paiement de la formule {libelle}
          </p>
          <div
            role="group"
            aria-labelledby={idLien}
            className="flex h-10 min-w-0 items-center gap-0.5 rounded-md border border-control-line bg-surface pr-1 pl-3 shadow-pose"
          >
            {/* Sans ligatures : JetBrains Mono dessine sinon « :// » comme un signe à part */}
            <span className="donnee min-w-0 flex-1 truncate text-ink [font-variant-ligatures:none]">{formule.lienPaiement}</span>
            <BoutonCopier valeur={formule.lienPaiement} libelle={`Copier le lien de paiement, ${libelle}`} confirmation="Lien de paiement copié." />
          </div>
        </>
      ) : null}
      {formule.enVente && code ? <LienAvecCode formule={formule} libelle={libelle} fermer={() => setCode(false)} /> : null}
      {ecart}
      {reponse}
      {!formule.enVente && !lectureSeule ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" chargement={charge} disabled={!disponible || (occupe && !charge)} onClick={onRemettre}>
            <CreditCard strokeWidth={1.75} aria-hidden="true" />
            Remettre en vente
          </Button>
        </div>
      ) : null}
    </li>
  );
}

// Écart entre l'état voulu du lien et son état chez Stripe tel que le serveur l'a lu ou écrit en dernier
// (Formule.lienActif) : une écriture que Stripe n'a pas acceptée (retrait, archivage, places), ou un lien changé à la
// main dans Stripe. Le tour des inscriptions le réaligne toutes les 5 minutes ; « Réaligner » le fait tout de suite,
// pour tous les liens de l'offre. Rien tant que le lien n'a pas été relu (null).
function EcartLien({
  formule,
  voulu,
  disponible,
  occupe,
  charge,
  onRealigner,
}: {
  formule: FormuleOffre;
  voulu: boolean;
  disponible: boolean;
  occupe: boolean;
  charge: boolean;
  onRealigner: () => void;
}) {
  if (formule.lienActif === null || formule.lienActif === voulu) return null;
  return (
    <Alert variant="attention">
      <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
      <AlertTitle>{`${formule.lienActif ? "Lien encore actif" : "Lien encore éteint"} chez ${nomFournisseur(formule)}`}</AlertTitle>
      <AlertDescription className="grid justify-items-start gap-2">
        <p>
          {formule.lienActif
            ? `Il devrait être désactivé${FINE}: sa page de paiement accepte encore des achats.`
            : `Il devrait être actif${FINE}: sa page de paiement affiche que l’offre n’est plus en vente.`}
          {disponible ? " Le serveur le réaligne toutes les 5 minutes." : ""}
        </p>
        <Button variant="outline" size="sm" chargement={charge} disabled={!disponible || (occupe && !charge)} onClick={onRealigner}>
          Réaligner
        </Button>
      </AlertDescription>
    </Alert>
  );
}

// « Ajouter une formule » : prix TTC, mode, échéances, puis le bouton qui crée le prix et le lien dans Stripe. La même
// formule qu'une formule retirée réactive son lien d'origine ; la même qu'une formule en vente ne change rien.
function AjoutFormule({
  offreId,
  formules,
  inscriptions,
  disponible,
  prestataire,
  occupe,
  charge,
  onAjouter,
  onAnnuler,
  effacerMessage,
}: {
  offreId: string;
  formules: FormuleOffre[];
  inscriptions: EtatVentes;
  disponible: boolean;
  prestataire: "STRIPE" | "CREEM";
  occupe: boolean;
  charge: boolean;
  onAjouter: (valeurs: FormulaireVenteInput, apres: () => void) => Promise<boolean>;
  onAnnuler: (() => void) | null;
  effacerMessage: () => void;
}) {
  const form = useForm<FormulaireVenteInput>({ resolver: zodResolver(formulaireVenteSchema), defaultValues: AJOUT_VIDE });
  const { errors } = form.formState;
  const [prix, mode, saisieEcheances, saisieEssai] = useWatch({ control: form.control, name: ["prix", "mode", "echeances", "essai"] });
  const idPrix = `vente-prix-${offreId}`;
  const idEcheances = `vente-echeances-${offreId}`;
  const idEssai = `vente-essai-${offreId}`;
  const echeancesSaisies = mode === "ECHEANCES" ? nombreDEcheances(saisieEcheances) : null;
  const essaiSaisi = avecEssai(mode) ? (joursDEssai(saisieEssai) ?? null) : null;
  const centimes = centimesDuPrix(prix);
  const meme =
    centimes === null
      ? null
      : formules.find((f) => formuleDe(f.mode, f.prixCentimes, f.nbEcheances, f.essaiJours) === formuleDe(mode, centimes, echeancesSaisies, essaiSaisi));
  const premiere = !formules.length;
  const chez = prestataire === "CREEM" ? "Creem" : "Stripe";
  // Creem n'arrête pas un abonnement après n prélèvements : pas de paiement en plusieurs fois (lib/offres.ts)
  const modes = prestataire === "CREEM" ? MODES.filter((m) => m.valeur !== "ECHEANCES") : MODES;

  // Étape Formules : un prix saisi mais pas encore ajouté, c'est une modification. L'enregistrer crée la formule dans
  // Stripe, avec un lien de paiement qui encaisse : « Continuer » ou un départ le font confirmer, la formule nommée
  // (garde-fou), et le pied n'a pas de « Enregistrer » (le bouton du formulaire est explicite). Abandonnée, la saisie
  // s'efface.
  const libelleSaisi =
    centimes !== null && (mode !== "ECHEANCES" || echeancesSaisies !== null) ? libellePrix(centimes, mode, echeancesSaisies, essaiSaisi) : null;
  const bouton = meme && !meme.enVente ? "Remettre en vente" : premiere ? "Mettre en vente" : "Ajouter la formule";
  const effet: EffetEnregistrement | null = prix.trim()
    ? {
        titre: meme?.enVente
          ? `La formule ${nomCite(meme ? libellePrix(meme.prixCentimes, meme.mode, meme.nbEcheances, meme.essaiJours) : "")} est déjà en vente`
          : `${meme ? "Remettre en vente" : premiere ? "Mettre en vente" : "Ajouter"} la formule ${libelleSaisi ? nomCite(libelleSaisi) : "saisie"}${FINE}?`,
        phrase: meme?.enVente
          ? `Rien ne changera chez ${chez}.`
          : libelleSaisi
            ? `${meme ? "Son lien de paiement d’origine sera réactivé" : `Elle sera créée dans ${chez}, avec un lien de paiement`}${inscriptions.ouvertes ? " qui accepte les achats aussitôt." : `, désactivé jusqu’à la réouverture des inscriptions.`}`
            : `Le prix saisi n’est pas encore valide${FINE}: corrigez-le pour mettre la formule en vente.`,
        bouton,
      }
    : null;
  useFormulaireEtape({
    modifie: prix.trim() !== "",
    effet,
    enregistrer: () => soumettre(form.handleSubmit, (valeurs) => onAjouter(valeurs, () => form.reset(AJOUT_VIDE))),
    abandonner: () => {
      form.reset(AJOUT_VIDE);
      effacerMessage();
    },
  });

  const aide = meme?.enVente
    ? `Cette formule est déjà en vente${FINE}: son lien est plus haut.`
    : meme
      ? `Même formule qu’une formule retirée${FINE}: son lien d’origine est réactivé.`
      : premiere
        ? `Crée le prix et un lien de paiement dans ${chez}.`
        : `Pour changer un prix${FINE}: ajoutez la nouvelle formule, puis retirez l’ancienne.`;
  const enPause = inscriptions.ouvertes ? null : " Son lien restera en pause jusqu’à la réouverture.";

  return (
    <form
      onSubmit={form.handleSubmit(async (valeurs) => {
        await onAjouter(valeurs, () => form.reset(AJOUT_VIDE));
      })}
      noValidate
      aria-labelledby={`ajout-${offreId}`}
      className="grid min-w-0 gap-3"
    >
      <p id={`ajout-${offreId}`} className="texte-meta font-semibold">
        {premiere ? "Première formule" : "Ajouter une formule"}
      </p>
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <Field invalid={errors.prix ? true : undefined} className="w-[148px] gap-1.5">
          <FieldLabel>{mode === "ECHEANCES" ? "Prix total TTC" : "Prix TTC"}</FieldLabel>
          <Controller
            control={form.control}
            name="prix"
            render={({ field }) => (
              <ChampNombre
                valeur={field.value}
                onChange={(v) => {
                  field.onChange(v);
                  effacerMessage();
                }}
                champ={field.ref}
                unite="€"
                min={PRIX_MIN_CENTIMES / 100}
                max={PRIX_MAX_CENTIMES / 100}
                step={0.01}
                disabled={!disponible}
                decritPar={errors.prix ? `${idPrix}-erreur` : undefined}
              />
            )}
          />
        </Field>
        <div className="grid gap-1.5">
          <p className={cn(LIBELLE, "w-fit leading-snug")}>Paiement</p>
          <Controller
            control={form.control}
            name="mode"
            render={({ field }) => (
              <ControleSegmente
                etiquette="Mode de paiement"
                valeur={field.value}
                onChange={(v) => field.onChange(v as ModeVenteChoisi)}
                elements={modes}
                className={cn(!disponible && "pointer-events-none opacity-50")}
              />
            )}
          />
        </div>
        {/* Après le mode, pour que le choix « En plusieurs fois » ne déplace pas le contrôle qu'on vient de toucher */}
        {mode === "ECHEANCES" ? (
          <Field invalid={errors.echeances ? true : undefined} className="w-[112px] gap-1.5">
            <FieldLabel>Échéances</FieldLabel>
            <Controller
              control={form.control}
              name="echeances"
              render={({ field }) => (
                <ChampNombre
                  valeur={field.value}
                  onChange={(v) => {
                    field.onChange(v);
                    effacerMessage();
                  }}
                  champ={field.ref}
                  unite="fois"
                  min={ECHEANCES_MIN}
                  max={ECHEANCES_MAX}
                  placeholder={ECHEANCES_PAR_DEFAUT}
                  mono
                  disabled={!disponible}
                  decritPar={errors.echeances ? `${idEcheances}-aide ${idEcheances}-erreur` : `${idEcheances}-aide`}
                />
              )}
            />
          </Field>
        ) : null}
        {avecEssai(mode) ? (
          <Field invalid={errors.essai ? true : undefined} className="w-[136px] gap-1.5">
            <FieldLabel>Essai offert</FieldLabel>
            <Controller
              control={form.control}
              name="essai"
              render={({ field }) => (
                <ChampNombre
                  valeur={field.value}
                  onChange={(v) => {
                    field.onChange(v);
                    effacerMessage();
                  }}
                  champ={field.ref}
                  unite="jours"
                  min={ESSAI_MIN}
                  max={ESSAI_MAX}
                  placeholder="Aucun"
                  mono
                  disabled={!disponible}
                  decritPar={errors.essai ? `${idEssai}-aide ${idEssai}-erreur` : `${idEssai}-aide`}
                />
              )}
            />
          </Field>
        ) : null}
      </div>
      {/* Erreurs sous la rangée de champs (pas sous chaque champ, trop étroit) : reliées au champ par decritPar */}
      {avecEssai(mode) && errors.essai ? <ErreurRangee id={`${idEssai}-erreur`}>{errors.essai.message}</ErreurRangee> : null}
      {avecEssai(mode) ? (
        <p id={`${idEssai}-aide`} className="texte-meta text-ink-3">
          {essaiSaisi && centimes !== null ? (
            `L’élève lira «${FINE}${libellePrix(centimes, mode, null, essaiSaisi)}${FINE}».`
          ) : (
            <>
              Essai offert{FINE}: facultatif, 1 à {ESSAI_MAX}
              {INSECABLE}jours, premier prélèvement après l’essai.
            </>
          )}
        </p>
      ) : null}
      {errors.prix ? <ErreurRangee id={`${idPrix}-erreur`}>{errors.prix.message}</ErreurRangee> : null}
      {mode === "ECHEANCES" && errors.echeances ? <ErreurRangee id={`${idEcheances}-erreur`}>{errors.echeances.message}</ErreurRangee> : null}
      {mode === "ECHEANCES" ? <ApercuEcheances id={`${idEcheances}-aide`} total={centimes} n={echeancesSaisies} /> : null}
      <p className="texte-meta text-ink-3">
        {aide}
        {meme?.enVente ? null : enPause}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="outline" size="sm" chargement={charge} disabled={!disponible || (occupe && !charge)}>
          <CreditCard strokeWidth={1.75} aria-hidden="true" />
          {bouton}
        </Button>
        {onAnnuler ? (
          <Button type="button" variant="ghost" size="sm" disabled={occupe} onClick={onAnnuler}>
            Annuler
          </Button>
        ) : null}
      </div>
    </form>
  );
}

// Aperçu du paiement en plusieurs fois (« 3 × 166 € ») tant que la saisie se lit, avec le total réellement payé quand
// l'arrondi au centime inférieur le change. Annoncé aux lecteurs d'écran par le champ Échéances (aria-describedby).
function ApercuEcheances({ id, total, n }: { id: string; total: number | null; n: number | null }) {
  const lisible = total !== null && n !== null && n >= ECHEANCES_MIN && n <= ECHEANCES_MAX && montantEcheance(total, n) >= PRIX_MIN_CENTIMES;
  if (!lisible) {
    return (
      <p id={id} className="texte-meta text-ink-3">
        De {ECHEANCES_MIN} à {ECHEANCES_MAX} prélèvements mensuels, puis l’abonnement s’arrête seul.
      </p>
    );
  }
  const echeance = montantEcheance(total, n);
  const paye = echeance * n;
  return (
    <p id={id} className="texte-meta text-ink-2">
      <span className="font-medium text-ink tabular-nums">
        {n}
        {INSECABLE}×{INSECABLE}
        {formaterPrix(echeance)}
      </span>{" "}
      par mois, puis l’accès reste ouvert.
      {paye === total ? null : (
        <>
          {" "}
          Total réellement payé{FINE}: <span className="font-medium text-ink tabular-nums">{formaterPrix(paye)}</span> (chaque échéance est arrondie au centime
          inférieur).
        </>
      )}
    </p>
  );
}

// « Lien avec un code » : le lien de paiement de la formule, avec un code promo prérempli (prefilled_promo_code). Rien
// n'est envoyé à Stripe : le code doit exister dans Stripe (Coupons, codes promo) ; un code inconnu est simplement
// ignoré par la page de paiement. Stripe n'accepte dans ce paramètre que des lettres et des chiffres.
// Ouvert depuis le menu « … » de la formule ; « Fermer » le replie.
function LienAvecCode({ formule, libelle, fermer }: { formule: FormuleOffre; libelle: string; fermer: () => void }) {
  const [code, setCode] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const id = `code-${formule.id}`;
  const champ = useRef<HTMLInputElement>(null);
  // Ouvert du menu au clavier ou à la souris : le champ prend le focus (une fois le menu refermé, qui rend le sien à son
  // bouton). Jamais au doigt : le clavier d'iOS s'ouvrirait d'office.
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const image = requestAnimationFrame(() => requestAnimationFrame(() => champ.current?.focus()));
    return () => cancelAnimationFrame(image);
  }, []);

  function copier(evenement: React.FormEvent) {
    evenement.preventDefault();
    const lu = codePromoSchema.safeParse(code);
    if (!lu.success) return setErreur(lu.error.issues[0]?.message ?? "Code invalide.");
    setErreur(null);
    const lien = lienAvecCode(formule.lienPaiement, lu.data);
    // Hors contexte sécurisé (adresse http autre que localhost), le presse-papiers n'existe pas.
    if (!navigator.clipboard) return void toast.error(`La copie a échoué. Recopiez le lien à la main${FINE}: ${lien}`);
    navigator.clipboard.writeText(lien).then(
      () => toast.success(`Lien avec le code ${lu.data} copié.`, { description: "Le code doit exister dans Stripe pour s’appliquer." }),
      (e: unknown) => {
        console.error("[copie]", e);
        toast.error("La copie a échoué. Recopiez le lien à la main.");
      },
    );
  }

  return (
    <form onSubmit={copier} noValidate className="grid gap-1.5" aria-label={`Lien de paiement avec un code promo, ${libelle}`}>
      <div className="flex flex-wrap items-end gap-2">
        <Field invalid={erreur ? true : undefined} className="w-[200px] gap-1.5">
          <FieldLabel>Code promo</FieldLabel>
          <Input
            ref={champ}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={CODE_PROMO_MAX}
            placeholder="BIENVENUE"
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setErreur(null);
            }}
            className="font-mono uppercase placeholder:font-sans placeholder:normal-case"
            aria-describedby={erreur ? `${id}-aide ${id}-erreur` : `${id}-aide`}
          />
        </Field>
        <Button type="submit" size="sm" variant="outline">
          Copier le lien
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => {
            setErreur(null);
            fermer();
          }}
        >
          Fermer
        </Button>
      </div>
      {erreur ? <ErreurRangee id={`${id}-erreur`}>{erreur}</ErreurRangee> : null}
      <p id={`${id}-aide`} className="texte-meta text-ink-3">
        Code créé d’abord dans{" "}
        <a href="https://dashboard.stripe.com/coupons" target="_blank" rel="noopener noreferrer" className="lien">
          Stripe, rubrique Coupons
          <span className="sr-only"> (nouvel onglet)</span>
        </a>
        {FINE}; lettres et chiffres seulement.
      </p>
    </form>
  );
}

// Message d'erreur posé sous une rangée de champs (hors de leur Field) : le champ le lit par son aria-describedby.
function ErreurRangee({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="texte-meta -mt-1 font-normal text-error">
      {children}
    </p>
  );
}

// Nombre saisi en français (virgule) et gardé en texte par le formulaire (schéma de la page, converti à l'envoi), avec son
// unité collée au bord droit du champ. `step={0.01}` pour un prix (un pas de 1 arrondirait les centimes).
function ChampNombre({
  valeur,
  onChange,
  champ,
  unite,
  min,
  max,
  step = 1,
  placeholder,
  mono = false,
  disabled,
  decritPar,
}: {
  valeur: string;
  onChange: (valeur: string) => void;
  champ: React.Ref<HTMLInputElement>;
  unite: string;
  min: number;
  max: number;
  step?: number;
  placeholder?: string;
  mono?: boolean;
  disabled?: boolean;
  decritPar?: string;
}) {
  const lu = valeur.trim() === "" ? null : Number(valeur.replace(/\s/g, "").replace(",", "."));
  return (
    <NumberInput
      value={lu !== null && Number.isFinite(lu) ? lu : null}
      onValueChange={(v) => onChange(v === null ? "" : String(v))}
      min={min}
      max={max}
      step={step}
      format={{ maximumFractionDigits: step < 1 ? 2 : 0, useGrouping: false }}
      disabled={disabled}
    >
      <NumberInputGroup>
        <NumberInputControl
          ref={champ}
          autoComplete="off"
          placeholder={placeholder}
          aria-describedby={decritPar}
          className={cn("pr-1", mono && "font-mono placeholder:font-sans")}
        />
        <span className="pointer-events-none flex items-center pr-3 text-ink-3" aria-hidden="true">
          {unite}
        </span>
      </NumberInputGroup>
    </NumberInput>
  );
}

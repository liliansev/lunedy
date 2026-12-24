"use client";

import { CircleAlert, Info, Tags, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { tagsSurFiltreAction } from "@/app/(admin)/admin/tags/actions";
import { Button } from "@/components/admin/controles";
import { SelecteurEtiquettes, useEtiquettes } from "@/components/admin/selecteur-etiquettes";
import { ControleSegmente } from "@/components/controle-segmente";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MenuItem, MenuItemIcon } from "@/components/ui/menu";
import { MenuEntete } from "@/components/admin/menu-entete";
import { Field, FieldLabel } from "@/components/ui/field";
import { FINE, formaterNombre, guillemets, INSECABLE } from "@/lib/typographie";
import { bilanInquietant, phraseBilan } from "@/lib/validations/automatisations";
import type { ParametresEleves } from "@/lib/validations/eleves";
import { SEUIL_MASSE_SILENCIEUSE } from "@/lib/validations/etiquettes";

// « Tags » de la liste des élèves : poser ou retirer un tag sur tous les élèves de la recherche en cours (toutes les pages,
// pas seulement celle affichée). La fenêtre dit le nombre, qui est revérifié au moment d'agir (si la liste a changé,
// rien n'est fait). Au-delà de SEUIL_MASSE_SILENCIEUSE élèves, les automatisations s'appliquent sans e-mail d'accès
// (quota Resend) : la fenêtre le dit avant, le bilan après. Traité par lots : un arrêt en cours de route dit combien
// d'élèves ont été traités.
// « Tags de ces élèves » vit dans le menu « … » de l'en-tête, sur ordinateur comme au téléphone (2026-11-13) : un geste
// rare et massif n'a pas sa place à côté de la recherche, au même poids qu'elle.
export function MenuTagsEnMasse({ recherche, total }: { recherche: Omit<ParametresEleves, "page">; total: number }) {
  const contexte = useEtiquettes();
  const [ouvert, setOuvert] = useState(false);
  if (!contexte || !total) return null;
  return (
    <>
      <MenuEntete libelle="Plus d’actions sur la liste">
        <MenuItem onSelect={() => setOuvert(true)}>
          <MenuItemIcon>
            <Tags strokeWidth={1.75} aria-hidden="true" />
          </MenuItemIcon>
          Tags de ces élèves
        </MenuItem>
      </MenuEntete>
      <FenetreTagsEnMasse recherche={recherche} total={total} ouvert={ouvert} onOuvertChange={setOuvert} />
    </>
  );
}

function FenetreTagsEnMasse({
  recherche,
  total,
  ouvert,
  onOuvertChange,
}: {
  recherche: Omit<ParametresEleves, "page">;
  total: number;
  ouvert: boolean;
  onOuvertChange: (ouvert: boolean) => void;
}) {
  const enEnvoi = useRef(false);
  return (
    <Dialog open={ouvert} onOpenChange={(v, details) => (!v && enEnvoi.current ? details.cancel() : onOuvertChange(v))}>
      <DialogContent>
        <Formulaire
          recherche={recherche}
          total={total}
          verrouiller={(v) => {
            enEnvoi.current = v;
          }}
          fermer={() => onOuvertChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function Formulaire({
  recherche,
  total,
  verrouiller,
  fermer,
}: {
  recherche: Omit<ParametresEleves, "page">;
  total: number;
  verrouiller: (v: boolean) => void;
  fermer: () => void;
}) {
  const router = useRouter();
  const contexte = useEtiquettes();
  const etiquettes = contexte?.etiquettes ?? [];
  const [operation, setOperation] = useState<"poser" | "retirer">("poser");
  const [choisi, setChoisi] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const etiquette = etiquettes.find((e) => e.id === choisi);
  const eleves = `${formaterNombre(total)}${INSECABLE}élève${total > 1 ? "s" : ""}`;
  const verbe = operation === "poser" ? "Ajouter" : "Retirer";
  const silencieux = total > SEUIL_MASSE_SILENCIEUSE;

  function envoyer(e: React.FormEvent) {
    e.preventDefault();
    if (!etiquette) return setErreur("Choisissez un tag.");
    setErreur(null);
    verrouiller(true);
    demarrer(async () => {
      try {
        const r = await tagsSurFiltreAction({ recherche, etiquetteId: etiquette.id, operation, attendu: total });
        if (!r.ok) return setErreur(r.erreur);
        const { faits, eleves: n, traites, arret, silencieux, automatisations } = r.donnees;
        const inchanges = traites - faits;
        router.refresh();
        const message =
          operation === "poser"
            ? `Tag ${guillemets(etiquette.nom)} ajouté à ${formaterNombre(faits)} élève${faits > 1 ? "s" : ""}${inchanges ? ` (${formaterNombre(inchanges)} l’avai${inchanges > 1 ? "ent" : "t"} déjà)` : ""}.`
            : `Tag ${guillemets(etiquette.nom)} retiré de ${formaterNombre(faits)} élève${faits > 1 ? "s" : ""}${inchanges ? ` (${formaterNombre(inchanges)} ne l’avai${inchanges > 1 ? "ent" : "t"} pas)` : ""}.`;
        const description =
          [phraseBilan(automatisations), silencieux ? "Sans e-mail aux élèves (plus de 20 élèves)." : ""].filter(Boolean).join(" ") || undefined;
        if (arret) {
          // Arrêt en cours de route : la fenêtre reste ouverte et dit où l'on en est ; relancer ne double rien.
          setErreur(
            `${formaterNombre(traites)} élève${traites > 1 ? "s" : ""} traité${traites > 1 ? "s" : ""} sur ${formaterNombre(n)}, arrêt${FINE}: ${arret} Relancez pour finir${FINE}: ceux déjà traités ne changent pas.`,
          );
          toast.warning(message, { description });
          return;
        }
        fermer();
        if (bilanInquietant(automatisations)) toast.warning(message, { description });
        else toast.success(message, { description });
      } catch (err) {
        console.error(err);
        setErreur("L’action n’a pas abouti. Rechargez la page pour voir ce qui a été fait, puis réessayez.");
      } finally {
        verrouiller(false);
      }
    });
  }

  return (
    <form onSubmit={envoyer} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>Tags de ces élèves</DialogTitle>
        {/* Une ligne : ce que fait le tag choisi (automatisations, e-mails) se lit sous le champ, une fois le tag choisi. */}
        <DialogDescription>{eleves} de la liste, toutes pages</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <ControleSegmente
          etiquette="Ajouter ou retirer"
          // Dans une fenêtre, aucun @container au-dessus pour décider d'un repli : deux choix courts tiennent toujours.
          repli="aucun"
          valeur={operation}
          onChange={(v) => {
            setOperation(v as "poser" | "retirer");
            setErreur(null);
          }}
          className="justify-self-start"
          elements={[
            { valeur: "poser", libelle: "Ajouter un tag" },
            { valeur: "retirer", libelle: "Retirer un tag" },
          ]}
        />
        <Field className="gap-1.5">
          <FieldLabel>Tag</FieldLabel>
          <SelecteurEtiquettes
            seul
            etiquettes={etiquettes}
            valeur={choisi ? [choisi] : []}
            onChange={(ids) => {
              setChoisi(ids.at(-1) ?? null);
              setErreur(null);
            }}
            creer={operation === "poser" ? contexte?.creer : undefined}
            invalide={Boolean(erreur)}
            placeholder={choisi ? "" : operation === "poser" ? "Choisir ou créer un tag" : "Choisir un tag"}
          />
        </Field>
        {etiquette ? (
          <p className="text-sm text-ink-2">
            {operation === "poser"
              ? `Le tag ${guillemets(etiquette.nom)} sera ajouté aux ${eleves}. Ceux qui l’ont déjà ne changent pas.`
              : `Le tag ${guillemets(etiquette.nom)} sera retiré des ${eleves}. Ceux qui ne l’ont pas ne changent pas.`}
          </p>
        ) : null}
        {etiquette && operation === "poser" && etiquette.emailAuAjout ? (
          <Alert variant={silencieux ? "info" : "attention"}>
            {silencieux ? <Info strokeWidth={1.75} aria-hidden="true" /> : <TriangleAlert strokeWidth={1.75} aria-hidden="true" />}
            <AlertDescription>
              {silencieux ? (
                <>
                  Plus de {SEUIL_MASSE_SILENCIEUSE} élèves{FINE}: les automatisations de ce tag s’appliquent sans aucun e-mail aux élèves (ni d’accès, ni
                  message de l’équipe), pour le quota Resend. Prévenez ces élèves autrement, par Mailcheap par exemple.
                </>
              ) : (
                <>
                  Une automatisation de ce tag envoie un e-mail (accès donné ou message de l’équipe){FINE}: jusqu’à {formaterNombre(total)}
                  {INSECABLE}e-mail{total > 1 ? "s" : ""}, dans la limite du quota du jour (les autres attendent ou sont notés sur la fiche).
                </>
              )}
            </AlertDescription>
          </Alert>
        ) : null}
        {etiquette && operation === "retirer" && etiquette.agitAuRetrait ? (
          <Alert variant="attention">
            <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>
              Une automatisation réagit au retrait de ce tag{FINE}: les groupes d’accès qu’il avait donnés seront retirés à ces élèves, jamais un accès acheté
              ou donné à la main, et la progression est gardée.
            </AlertDescription>
          </Alert>
        ) : null}
        {erreur ? (
          <Alert variant="erreur">
            <CircleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>{erreur}</AlertDescription>
          </Alert>
        ) : null}
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="ghost" disabled={enCours} />}>Annuler</DialogClose>
        <Button type="submit" chargement={enCours} disabled={!etiquette}>
          <Tags strokeWidth={1.75} aria-hidden="true" />
          {verbe} {operation === "poser" ? "à" : "de"} {eleves}
        </Button>
      </DialogFooter>
    </form>
  );
}

"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDown, ArrowUp, GripVertical, Link2, MoreHorizontal, PenLine, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { creerLien, deplacerLien, modifierLien, ordonnerLiens, supprimerLien } from "@/app/(admin)/admin/reglages/actions";
import { Button, Input } from "@/components/admin/controles";
import type { TagAcces } from "@/components/admin/donner-acces";
import { IconeLien } from "@/components/eleve/aide/icone-lien";
import { EtatVide } from "@/components/etat-vide";
import { usePointeurFin } from "@/components/raccourcis/avec-raccourci";
import { SelecteurTags } from "@/components/selecteur-tags";
import { Tag } from "@/components/tag";
import { Alert } from "@/components/ui/alert";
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
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Radio, RadioGroup } from "@/components/ui/radio";
import { SortableList, SortableListHandle, SortableListItem } from "@/components/ui/sortable-list";
import type { CouleurTag } from "@/generated/prisma/enums";
import { echecAction } from "@/lib/action-echouee";
import { EMAIL, FINE, guillemets, typographie } from "@/lib/typographie";
import { type LienEntree, type LienSortie, lienSchema } from "@/lib/validations/reglages";
import { useMarque } from "@/components/marque";

export type LienReglage = { id: string; libelle: string; url: string; tags: { cle: string; nom: string; couleur: CouleurTag }[] };

// Adresse lisible : l'hôte et le chemin d'une page, l'adresse d'un e-mail.
function adresseLisible(url: string) {
  if (/^mailto:/i.test(url)) return url.slice(7).split("?")[0] ?? url;
  try {
    const u = new URL(url);
    return `${u.hostname.replace(/^www\./, "")}${u.pathname === "/" ? "" : u.pathname}`;
  } catch {
    return url;
  }
}

type Deplacement = { id: string; sens: "haut" | "bas" };
type Changement = Deplacement | { ordre: string[] };

function deplacer(liens: LienReglage[], changement: Changement) {
  if ("ordre" in changement) {
    const parId = new Map(liens.map((l) => [l.id, l]));
    return changement.ordre.map((id) => parId.get(id)).filter((l): l is LienReglage => l !== undefined);
  }
  const { id, sens } = changement;
  const i = liens.findIndex((l) => l.id === id);
  const j = sens === "haut" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= liens.length) return liens;
  const copie = [...liens];
  [copie[i], copie[j]] = [copie[j]!, copie[i]!];
  return copie;
}

// Liens de la barre latérale de l'élève, dans leur ordre d'affichage : liste réordonnable (poignée à glisser, ou Espace
// puis flèches au clavier ; optimiste), modifier ou supprimer par le menu « … », ajouter en pied. Au doigt, la poignée
// laisse la place au menu, qui porte « Monter » et « Descendre ». Chaque ligne dit à qui le lien est montré : tous les
// élèves, ou les groupes d'accès choisis.
export function LiensBarre({ liens, tags }: { liens: LienReglage[]; tags: TagAcces[] }) {
  const router = useRouter();
  const [affiches, changerAffiches] = useOptimistic(liens, deplacer);
  const [, demarrer] = useTransition();
  const [ajout, setAjout] = useState(false);

  function enregistrer(changement: Changement) {
    demarrer(async () => {
      changerAffiches(changement);
      try {
        const r = "ordre" in changement ? await ordonnerLiens({ ids: changement.ordre }) : await deplacerLien(changement);
        if (!r.ok) toast.error(r.erreur);
      } catch (erreur) {
        toast.error(echecAction("réglages, ordre des liens", erreur));
      }
      router.refresh();
    });
  }

  const libelles = new Map(affiches.map((l) => [l.id, typographie(l.libelle)]));

  return (
    <>
      {affiches.length ? (
        <SortableList
          value={affiches.map((l) => l.id)}
          onValueChange={(ordre) => enregistrer({ ordre })}
          aria-label="Liens de la barre des élèves"
          label={(id) => libelles.get(id) ?? id}
        >
          {({ order }) =>
            order.map((id, i) => {
              const lien = affiches.find((l) => l.id === id);
              if (!lien) return null;
              return (
                // L'icône s'aligne sur la première ligne (plus centrée sur un bloc de 3 ou 4 lignes au téléphone) ; l'adresse a sa
                // propre ligne sous le libellé.
                <SortableListItem
                  key={lien.id}
                  value={lien.id}
                  className="grid grid-cols-[20px_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 border-b border-line px-4 py-3 last:border-b-0"
                >
                  <IconeLien url={lien.url} className="mt-0.5 size-[18px] text-ink-3" />
                  <div className="grid min-w-0 gap-1">
                    <span className="font-semibold break-words text-ink">{typographie(lien.libelle)}</span>
                    <a
                      href={lien.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="donnee relative w-fit max-w-full truncate text-ink-3 transition-colors hover:text-accent-text pointer-coarse:-my-[13px] pointer-coarse:py-[13px]"
                      title={lien.url}
                    >
                      {adresseLisible(lien.url)}
                      <span className="sr-only"> (nouvel onglet)</span>
                    </a>
                    <div className="texte-meta flex flex-wrap items-center gap-1.5 text-ink-3">
                      {lien.tags.length ? (
                        <>
                          <span>Visible pour les groupes{FINE}:</span>
                          {lien.tags.map((t) => (
                            <Tag key={t.cle} nom={t.nom} couleur={t.couleur} />
                          ))}
                        </>
                      ) : (
                        <span>Tous les élèves</span>
                      )}
                    </div>
                  </div>
                  <ActionsLien
                    lien={lien}
                    tags={tags}
                    premier={i === 0}
                    dernier={i === order.length - 1}
                    onDeplacer={(sens) => enregistrer({ id: lien.id, sens })}
                  />
                </SortableListItem>
              );
            })
          }
        </SortableList>
      ) : (
        <EtatVide Icone={Link2} titre="Aucun lien pour l’instant">
          Règlement intérieur, livret d’accueil, page d’aide
        </EtatVide>
      )}
      <div className="border-t border-line bg-surface-2 px-4 py-3">
        <Button variant="outline" size="sm" onClick={() => setAjout(true)}>
          <Plus strokeWidth={1.75} aria-hidden="true" />
          Ajouter un lien
        </Button>
      </div>
      <Dialog open={ajout} onOpenChange={setAjout}>
        <DialogContent>
          <FormulaireLien tags={tags} valeurs={{ libelle: "", url: "", public: "tous", tags: [] }} fermer={() => setAjout(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

// Actions d'un lien : au pointeur fin, la poignée de la liste réordonnable, puis le menu « … » (modifier, supprimer en
// dernier, après confirmation) ; au doigt, un seul « … » de 44 px qui porte tout, « Monter » et « Descendre » compris
// (une poignée et un menu collés se rataient).
function ActionsLien({
  lien,
  tags,
  premier,
  dernier,
  onDeplacer,
}: {
  lien: LienReglage;
  tags: TagAcces[];
  premier: boolean;
  dernier: boolean;
  onDeplacer: (sens: "haut" | "bas") => void;
}) {
  const router = useRouter();
  const [modifier, setModifier] = useState(false);
  const [supprimer, setSupprimer] = useState(false);
  const [enCours, demarrer] = useTransition();
  const auDoigt = !usePointeurFin();
  const valeurs: LienEntree = { libelle: lien.libelle, url: lien.url, public: lien.tags.length ? "tags" : "tous", tags: lien.tags.map((t) => t.cle) };

  function confirmerSuppression() {
    demarrer(async () => {
      try {
        const r = await supprimerLien({ id: lien.id });
        if (!r.ok) return void toast.error(r.erreur);
        setSupprimer(false);
        toast(`${guillemets(lien.libelle)} retiré de la barre des élèves.`);
        router.refresh();
      } catch (erreur) {
        toast.error(echecAction("réglages, suppression d’un lien", erreur));
      }
    });
  }

  return (
    <>
      <div className="flex items-center gap-0.5">
        <span className="flex items-center pointer-coarse:hidden">
          <SortableListHandle value={lien.id} aria-label={`Déplacer ${guillemets(lien.libelle)}`}>
            <GripVertical strokeWidth={1.75} aria-hidden="true" />
          </SortableListHandle>
          <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
        </span>
        <Menu>
          <MenuTrigger
            render={<Button variant="ghost" size="icon-sm" className="pointer-coarse:size-11" aria-label={`Actions pour ${guillemets(lien.libelle)}`} />}
          >
            <MoreHorizontal strokeWidth={1.75} aria-hidden="true" />
          </MenuTrigger>
          <MenuContent align="end" className="w-52">
            <MenuItem onSelect={() => setModifier(true)}>
              <MenuItemIcon>
                <PenLine strokeWidth={1.75} aria-hidden="true" />
              </MenuItemIcon>
              Modifier
            </MenuItem>
            {/* Au doigt seulement : au pointeur fin, la poignée déplace le lien. */}
            {auDoigt ? (
              <>
                <MenuItem disabled={premier} onSelect={() => onDeplacer("haut")}>
                  <MenuItemIcon>
                    <ArrowUp strokeWidth={1.75} aria-hidden="true" />
                  </MenuItemIcon>
                  Monter
                </MenuItem>
                <MenuItem disabled={dernier} onSelect={() => onDeplacer("bas")}>
                  <MenuItemIcon>
                    <ArrowDown strokeWidth={1.75} aria-hidden="true" />
                  </MenuItemIcon>
                  Descendre
                </MenuItem>
              </>
            ) : null}
            <MenuSeparator />
            <MenuItem destructive onSelect={() => setSupprimer(true)}>
              <MenuItemIcon>
                <Trash2 strokeWidth={1.75} aria-hidden="true" />
              </MenuItemIcon>
              Supprimer
            </MenuItem>
          </MenuContent>
        </Menu>
      </div>

      <Dialog open={modifier} onOpenChange={setModifier}>
        <DialogContent>
          <FormulaireLien id={lien.id} tags={tags} valeurs={valeurs} fermer={() => setModifier(false)} />
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={supprimer}
        onOpenChange={(ouvert, details) => {
          if (enCours) return details.cancel();
          setSupprimer(ouvert);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>
              Supprimer {guillemets(lien.libelle)}
              {FINE}?
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>Le lien disparaît de la barre latérale et de la page d’aide des élèves.</AlertDialogDescription>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />} disabled={enCours}>
              Annuler
            </AlertDialogClose>
            <Button variant="destructive" chargement={enCours} onClick={confirmerSuppression}>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
              Supprimer
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

// Fenêtre d'ajout ou de modification : libellé court, adresse (https:// ou mailto:), et public (tous les élèves, ou ceux
// qui ont un accès actif à l'un des groupes d'accès choisis, avec le sélecteur des lives).
function FormulaireLien({ id, valeurs, tags, fermer }: { id?: string; valeurs: LienEntree; tags: TagAcces[]; fermer: () => void }) {
  const { lab: fonctionLab } = useMarque();
  const router = useRouter();
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const form = useForm<LienEntree, unknown, LienSortie>({ resolver: zodResolver(lienSchema), defaultValues: valeurs });
  const { errors, isSubmitting } = form.formState;
  const audience = useWatch({ control: form.control, name: "public" });

  async function envoyer(v: LienSortie) {
    setErreurServeur(null);
    try {
      const r = id ? await modifierLien({ id, lien: v }) : await creerLien(v);
      if (!r.ok) return setErreurServeur(r.erreur);
      fermer();
      toast.success(id ? "Lien modifié." : `Lien ajouté${FINE}: les élèves concernés le voient à leur prochaine page.`);
      router.refresh();
    } catch (erreur) {
      setErreurServeur(echecAction(id ? "réglages, modification d’un lien" : "réglages, ajout d’un lien", erreur));
    }
  }

  const invalide = (nom: keyof LienEntree) => (errors[nom] ? true : undefined);
  const erreur = (nom: keyof LienEntree) => <FieldError match>{errors[nom]?.message}</FieldError>;

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>{id ? "Modifier le lien" : "Nouveau lien"}</DialogTitle>
        <DialogDescription>
          Sous «{FINE}Mes formations{FINE}», et dans l’aide.
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Field invalid={invalide("libelle")} className="gap-1.5">
          <FieldLabel>Libellé</FieldLabel>
          <Input
            autoComplete="off"
            maxLength={40}
            placeholder={fonctionLab ? "Groupe WhatsApp du Lab" : "Groupe WhatsApp des stagiaires"}
            {...form.register("libelle")}
          />
          <FieldDescription>Court{FINE}: il tient sur une ou deux lignes de la barre.</FieldDescription>
          {erreur("libelle")}
        </Field>

        <Field invalid={invalide("url")} className="gap-1.5">
          <FieldLabel>Adresse</FieldLabel>
          <Input
            inputMode="url"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={`Collez le lien de la page ou une adresse ${EMAIL}`}
            {...form.register("url")}
          />
          <FieldDescription>Une page (https://…) s’ouvre dans un nouvel onglet{FINE}; une adresse e-mail ouvre la messagerie de l’élève.</FieldDescription>
          {erreur("url")}
        </Field>

        <FieldSet className="gap-2">
          <FieldLegend variant="label">Montré à</FieldLegend>
          <Controller
            control={form.control}
            name="public"
            render={({ field }) => (
              <RadioGroup value={field.value} onValueChange={(v) => v && field.onChange(v)} className="gap-0.5">
                {(
                  [
                    { valeur: "tous", libelle: "Tous les élèves" },
                    { valeur: "tags", libelle: "Les élèves de certains groupes d’accès" },
                  ] as const
                ).map((o) => (
                  <Label key={o.valeur} className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm font-normal text-ink">
                    <Radio value={o.valeur} />
                    {o.libelle}
                  </Label>
                ))}
              </RadioGroup>
            )}
          />
          {audience === "tags" ? (
            <Field invalid={invalide("tags")} className="gap-1.5">
              <FieldLabel className="sr-only">Groupes d’accès</FieldLabel>
              <Controller
                control={form.control}
                name="tags"
                render={({ field }) => (
                  <SelecteurTags tags={tags} valeur={field.value} onChange={field.onChange} placeholder="Tapez un groupe ou une formation" />
                )}
              />
              <FieldDescription>Avec un accès actif, comme pour les formations et les lives.</FieldDescription>
              {erreur("tags")}
            </Field>
          ) : null}
        </FieldSet>

        {erreurServeur ? <Alert variant="erreur">{erreurServeur}</Alert> : null}
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="ghost" />}>Annuler</DialogClose>
        <Button type="submit" chargement={isSubmitting}>
          {id ? "Enregistrer" : "Ajouter le lien"}
        </Button>
      </DialogFooter>
    </form>
  );
}

"use client";

import { Ban, CircleAlert, KeyRound, Search, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { donnerAcces, retablirAcces, retirerAccesAdmin } from "@/app/(admin)/admin/actions";
import type { AccesLigne, EleveMenu } from "@/components/admin/actions-eleve";
import { Button, Input } from "@/components/admin/controles";
import { DateInput } from "@/components/ui/date-input";
import type { TagAcces } from "@/components/admin/donner-acces";
import { useMarquerNouveaux } from "@/components/admin/eleves/nouveaux";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Radio, RadioGroup } from "@/components/ui/radio";
import { type DonneesToast, toastAnnulable } from "@/components/ui/toast";
import { Switch } from "@/components/ui/switch";
import { deNom } from "@/lib/initiales";
import { cn } from "@/lib/utils";
import { EMAIL, FINE, guillemets, TRAIT_INSECABLE } from "@/lib/typographie";
import { CLE_TAG_LAB, donnerAccesSchema } from "@/lib/validations/acces";
import { type BilanAutomatisations, bilanInquietant, bilanVide, cumulerBilans, phraseBilan } from "@/lib/validations/automatisations";
import { useMarque } from "@/components/marque";
import { Tag } from "@/components/tag";

const ERREUR_RESEAU = "L’action n’a pas abouti. Vérifiez votre connexion puis réessayez.";

// Sans accents ni casse : « eleve » trouve « Élève ».
const normaliser = (texte: string) => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const enumeration = (mots: string[]) => (mots.length > 1 ? `${mots.slice(0, -1).join(", ")} et ${mots.at(-1)}` : (mots[0] ?? ""));
const cites = (noms: string[]) => enumeration(noms.map(guillemets));
const ouvert = (a: AccesLigne) => a.statut === "actif" || a.statut === "fin_programmee";

// Un groupe d'accès tel que l'élève le vit : ses accès ouverts (deux au plus souvent : acheté puis offert), ou le dernier
// retrait encore annulable (le recocher le rétablit, progression comprise).
type Groupe = TagAcces & { ouverts: AccesLigne[]; retire: AccesLigne | null };

// Les groupes de l'élève d'abord, puis ceux qu'on lui a retirés, puis les autres, chacun par ordre alphabétique. Un
// groupe archivé ne se propose plus, sauf à l'élève qui l'a encore.
function groupesDe(tags: TagAcces[], acces: AccesLigne[]): Groupe[] {
  const rang = (g: Groupe) => (g.ouverts.length ? 0 : g.retire ? 1 : 2);
  return tags
    .map((t) => {
      const siens = acces.filter((a) => (a.cle ?? a.tag) === t.cle);
      const ouverts = siens.filter(ouvert);
      const retire = ouverts.length ? null : (siens.findLast((a) => a.statut === "retire" && !a.finPassee) ?? null);
      return { ...t, ouverts, retire };
    })
    .filter((g) => !g.archive || g.ouverts.length > 0 || g.retire !== null)
    .toSorted((a, b) => rang(a) - rang(b) || a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" }));
}

// Ce que la ligne dit du groupe, tant qu'on n'y touche pas : sa durée et son origine s'il est ouvert, le retrait s'il
// vient d'être retiré, sinon les formations qu'il ouvre.
function etatGroupe(g: Groupe) {
  if (g.ouverts.length) return g.ouverts.map((a) => (a.etat ? `${a.etat} · ${a.origine}` : a.origine)).join(" ; ");
  if (g.retire) return "Retiré, progression conservée";
  return g.ouvre.length ? `Ouvre${FINE}: ${enumeration(g.ouvre)}` : "N’ouvre aucune formation";
}

// « Gérer les accès » d'un élève (menu « … » de la liste, carte au téléphone, fiche ; seul chemin pour donner, retirer et
// redonner depuis le 2026-11-13) : tous les groupes d'accès, une case
// chacun, cochée pour ceux qu'il a. On coche ou décoche, puis on enregistre : les groupes cochés s'ouvrent (avec la durée
// et l'e-mail choisis en bas), les décochés se retirent (progression conservée, annulable 10 s dans le toast). Remplace
// les « Retirer « … » » du menu, une ligne par groupe, qui débordaient dès trois formations.
export function FenetreGererAcces({
  eleve,
  acces,
  tags,
  ouvert: estOuverte,
  onOuvertChange,
}: {
  eleve: EleveMenu;
  acces: AccesLigne[];
  tags: TagAcces[];
  ouvert: boolean;
  onOuvertChange: (ouvert: boolean) => void;
}) {
  const enEnvoi = useRef(false);
  return (
    <Dialog open={estOuverte} onOpenChange={(valeur, details) => (!valeur && enEnvoi.current ? details.cancel() : onOuvertChange(valeur))}>
      <DialogContent>
        <Formulaire
          eleve={eleve}
          acces={acces}
          tags={tags}
          verrouiller={(valeur) => {
            enEnvoi.current = valeur;
          }}
          fermer={() => onOuvertChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function Formulaire({
  eleve,
  acces,
  tags,
  verrouiller,
  fermer,
}: {
  eleve: EleveMenu;
  acces: AccesLigne[];
  tags: TagAcces[];
  verrouiller: (enEnvoi: boolean) => void;
  fermer: () => void;
}) {
  const { lab: fonctionLab } = useMarque();
  const router = useRouter();
  const marquerNouveaux = useMarquerNouveaux();
  // L'ordre est fixé à l'ouverture : une ligne ne saute pas quand on la coche.
  const groupes = useMemo(() => groupesDe(tags, acces), [tags, acces]);
  const [coches, setCoches] = useState<ReadonlySet<string>>(() => new Set(groupes.filter((g) => g.ouverts.length).map((g) => g.cle)));
  const [saisie, setSaisie] = useState("");
  const [duree, setDuree] = useState<"vie" | "jusqua">("vie");
  const [fin, setFin] = useState("");
  const [erreurFin, setErreurFin] = useState<string | null>(null);
  const [inviter, setInviter] = useState(true);
  const [abonnementLab, setAbonnementLab] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  const aDonner = groupes.filter((g) => !g.ouverts.length && coches.has(g.cle));
  const aRetirer = groupes.filter((g) => g.ouverts.length && !coches.has(g.cle));
  const requete = normaliser(saisie);
  const visibles = requete ? groupes.filter((g) => normaliser(g.nom).includes(requete) || g.ouvre.some((f) => normaliser(f).includes(requete))) : groupes;
  const prenom = eleve.nom.split(" ")[0] || eleve.nom;
  const relieStripe = aRetirer.filter((g) => g.ouverts.some((a) => a.abonnement));

  function basculer(cle: string, coche: boolean) {
    setErreur(null);
    setCoches((avant) => {
      const apres = new Set(avant);
      if (coche) apres.add(cle);
      else apres.delete(cle);
      return apres;
    });
  }

  // Annule un retrait depuis le toast : chaque accès reprend tel qu'il était (même fin éventuelle).
  function redonner(retires: AccesLigne[]) {
    void (async () => {
      const echecs: string[] = [];
      // Le premier accès rétabli d'un groupe déclenche « groupe donné », les suivants rien : on cumule les bilans.
      const bilanAuto = bilanVide();
      for (const a of retires) {
        try {
          const r = await retablirAcces({ accesId: a.id });
          if (!r.ok) echecs.push(r.erreur);
          else cumulerBilans(bilanAuto, r.donnees.automatisations);
        } catch (e) {
          console.error(e);
          echecs.push(ERREUR_RESEAU);
        }
      }
      router.refresh();
      if (echecs.length) return void toast.error(echecs[0]);
      const noms = [...new Set(retires.map((a) => a.tag))];
      const message = `Accès à ${cites(noms)} ${noms.length > 1 ? "redonnés" : "redonné"} à ${eleve.nom}. Sa progression reprend là où elle s’était arrêtée.`;
      const description = phraseBilan(bilanAuto);
      if (bilanInquietant(bilanAuto)) toast.warning(message, { description });
      else toast.success(message, { description });
    })().catch(console.error);
  }

  function enregistrer() {
    setErreur(null);
    setErreurFin(null);
    const cles = aDonner.map((g) => g.cle);
    const entree = {
      emails: eleve.email,
      nom: "",
      tags: cles,
      duree,
      fin: duree === "jusqua" ? fin : "",
      inviter,
      abonnementLab: abonnementLab && cles.includes(CLE_TAG_LAB),
      etiquettes: [],
    };
    if (cles.length) {
      const verifie = donnerAccesSchema.safeParse(entree);
      if (!verifie.success) {
        const issue = verifie.error.issues[0];
        if (issue?.path[0] === "fin") return setErreurFin(issue.message);
        return setErreur(issue?.message ?? "Formulaire incomplet.");
      }
    }

    demarrer(async () => {
      verrouiller(true);
      try {
        const echecs: string[] = [];
        let donnes: string[] = [];
        let emailsEnvoyes = 0;
        let invitationRatee = false;
        let automatisations: BilanAutomatisations | null = null;
        if (cles.length) {
          try {
            const r = await donnerAcces(entree);
            if (!r.ok) echecs.push(r.erreur);
            else if (r.donnees.echecs.some((e) => e.genre === "acces")) echecs.push(`${cites(aDonner.map((g) => g.nom))}${FINE}: accès non ouvert.`);
            else {
              donnes = aDonner.map((g) => g.nom);
              emailsEnvoyes = r.donnees.emailsEnvoyes;
              invitationRatee = r.donnees.echecs.some((e) => e.genre === "invitation");
              automatisations = r.donnees.automatisations;
            }
          } catch (e) {
            console.error(e);
            echecs.push(ERREUR_RESEAU);
          }
        }
        // Un groupe ne compte comme retiré que si tous ses accès ouverts le sont ; sinon l'erreur le nomme.
        const retires: AccesLigne[] = [];
        const nomsRetires: string[] = [];
        for (const g of aRetirer) {
          let complet = true;
          for (const a of g.ouverts) {
            try {
              const r = await retirerAccesAdmin({ accesId: a.id });
              if (r.ok) retires.push(a);
              else {
                complet = false;
                echecs.push(`${guillemets(g.nom)} reste ouvert (${r.erreur.replace(/\.$/, "")}).`);
              }
            } catch (e) {
              console.error(e);
              complet = false;
              echecs.push(`${guillemets(g.nom)} reste ouvert${FINE}: la connexion a échoué.`);
            }
          }
          if (complet) nomsRetires.push(g.nom);
        }

        // Rien n'a bougé : la fenêtre reste ouverte et dit pourquoi (la liste est relue au cas où une partie aurait abouti).
        if (!donnes.length && !nomsRetires.length) {
          router.refresh();
          return void setErreur(echecs[0] ?? ERREUR_RESEAU);
        }

        marquerNouveaux([eleve.id]);
        router.refresh();
        fermer();

        const message =
          donnes.length && nomsRetires.length
            ? `Accès ${deNom(eleve.nom)} mis à jour${FINE}: ${cites(donnes)} ${donnes.length > 1 ? "donnés" : "donné"}, ${cites(nomsRetires)} ${nomsRetires.length > 1 ? "retirés" : "retiré"}.`
            : donnes.length
              ? `Accès à ${cites(donnes)} ${donnes.length > 1 ? "donnés" : "donné"} à ${eleve.nom}.`
              : `Accès à ${cites(nomsRetires)} ${nomsRetires.length > 1 ? "retirés" : "retiré"} pour ${eleve.nom}.`;
        const description =
          [
            echecs.length ? `Pas tout à fait${FINE}: ${echecs[0]}` : "",
            invitationRatee
              ? `L’${EMAIL} n’est pas parti${FINE}: renvoyez le lien de connexion depuis sa fiche.`
              : emailsEnvoyes
                ? `E${TRAIT_INSECABLE}mail de bienvenue envoyé.`
                : "",
            automatisations ? (phraseBilan(automatisations) ?? "") : "",
          ]
            .filter(Boolean)
            .join(" ") || undefined;

        if (echecs.length || invitationRatee || (automatisations && bilanInquietant(automatisations))) return void toast.warning(message, { description });
        // Retrait seul : rattrapable 10 s depuis le toast (comme l'ancien « Retirer » du menu).
        if (!donnes.length) {
          return void toastAnnulable(message, () => redonner(retires), {
            description,
            data: { icone: <Ban className="size-[18px]" strokeWidth={1.75} aria-hidden="true" /> } satisfies DonneesToast,
          });
        }
        toast.success(message, { description });
      } finally {
        verrouiller(false);
      }
    });
  }

  return (
    <>
      <DialogHeader>
        {/* Pas de chapô (2026-11-13) : cocher, décocher puis enregistrer se comprend sans mode d'emploi. */}
        <DialogTitle className="truncate">Accès {deNom(eleve.nom)}</DialogTitle>
      </DialogHeader>

      {/* La recherche reste en place, seule la liste défile (longue liste au téléphone, clavier ouvert). */}
      <div className="grid min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-2 px-6 pt-4 pb-3">
        <div className="relative">
          <label htmlFor="gerer-acces-recherche" className="sr-only">
            Chercher un groupe d’accès
          </label>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
          <Input
            id="gerer-acces-recherche"
            type="search"
            value={saisie}
            onValueChange={(valeur) => setSaisie(valeur)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && saisie) {
                e.stopPropagation();
                setSaisie("");
              }
            }}
            placeholder="Groupe ou formation"
            autoComplete="off"
            spellCheck={false}
            className="peer h-[38px] pr-10 pl-[38px] pointer-coarse:h-10 [&::-webkit-search-cancel-button]:appearance-none"
          />
          <button
            type="button"
            onClick={() => setSaisie("")}
            aria-label="Effacer la recherche"
            className="absolute top-1/2 right-1.5 hidden size-7 -translate-y-1/2 place-items-center rounded-full text-ink-3 transition-colors peer-[:not(:placeholder-shown)]:grid after:absolute after:-inset-2 hover:bg-hover hover:text-ink"
          >
            <X className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {groupes.length ? (
          <fieldset className="-mx-2 min-h-0 overflow-y-auto overscroll-contain">
            <legend className="sr-only">Groupes d’accès {deNom(eleve.nom)}</legend>
            {visibles.length ? (
              <ul className="grid">
                {visibles.map((g) => {
                  const coche = coches.has(g.cle);
                  const change = coche !== g.ouverts.length > 0;
                  return (
                    <li key={g.cle}>
                      <label className="flex min-h-[52px] cursor-pointer items-start gap-3 rounded-md px-2 py-2.5 transition-colors hover:bg-hover">
                        <Checkbox className="mt-[3px]" checked={coche} onCheckedChange={(valeur) => basculer(g.cle, valeur === true)} disabled={enCours} />
                        <span className="grid min-w-0 flex-1 gap-0.5">
                          <Tag nom={g.nom} couleur={g.couleur} className="max-w-full justify-self-start" />
                          <span className="texte-meta truncate text-ink-3">
                            {change ? (
                              <>
                                <span className={cn("font-medium", coche ? "text-success-text" : "text-error")}>
                                  {coche ? (g.retire ? "Sera redonné" : "Sera donné") : "Sera retiré"}
                                </span>
                                {" · "}
                              </>
                            ) : null}
                            {etatGroupe(g)}
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="px-2 py-6 text-center text-sm text-ink-3">Aucun groupe ne correspond à {guillemets(saisie.trim())}.</p>
            )}
          </fieldset>
        ) : (
          <p className="py-4 text-sm text-ink-3">
            Aucun groupe d’accès pour l’instant. Créez-en un dans{" "}
            <Link href="/admin/groupes" className="lien">
              Groupes d’accès
            </Link>
            .
          </p>
        )}
      </div>

      {/* Ce que l'enregistrement va faire, seulement quand il y a quelque chose à faire. */}
      {aDonner.length || aRetirer.length || erreur ? (
        <div className="grid gap-3 border-t border-line px-6 py-3.5">
          {aDonner.length ? (
            <>
              <fieldset className="grid gap-1" aria-describedby={erreurFin ? "gerer-acces-fin-erreur" : undefined}>
                <legend className="texte-meta mb-1 font-semibold">Durée {aDonner.length > 1 ? "des accès donnés" : "de l’accès donné"}</legend>
                {/* La date suit le second choix, hors du groupe radio : ses flèches ↑↓ restent à ses parties. */}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <RadioGroup<"vie" | "jusqua">
                    aria-label={`Durée ${aDonner.length > 1 ? "des accès donnés" : "de l’accès donné"}`}
                    value={duree}
                    onValueChange={(valeur) => valeur && setDuree(valeur)}
                    className="flex w-auto flex-wrap items-center gap-x-4 gap-y-1"
                  >
                    <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm">
                      <Radio value="vie" />À vie
                    </label>
                    <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm">
                      <Radio value="jusqua" />
                      Jusqu’au
                    </label>
                  </RadioGroup>
                  <DateInput
                    aria-label="Date de fin"
                    value={fin || null}
                    onValueChange={(valeur) => {
                      setFin(valeur ?? "");
                      setErreurFin(null);
                    }}
                    disabled={duree !== "jusqua"}
                    className="w-auto"
                    aria-invalid={erreurFin ? true : undefined}
                    aria-describedby={erreurFin ? "gerer-acces-fin-erreur" : undefined}
                  />
                </div>
                {erreurFin ? (
                  <p id="gerer-acces-fin-erreur" role="alert" className="texte-meta text-error">
                    {erreurFin}
                  </p>
                ) : aDonner.some((g) => g.retire) ? (
                  // accorderAcces rouvre l'accès retiré tel quel quand sa fin était plus lointaine (ou à vie).
                  <p className="texte-meta text-ink-3">Un groupe redonné garde sa durée d’avant si elle est plus longue</p>
                ) : null}
              </fieldset>
              {fonctionLab && aDonner.some((g) => g.cle === CLE_TAG_LAB) ? (
                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line bg-surface-2 px-3.5 py-3 text-sm">
                  <Checkbox className="mt-0.5" checked={abonnementLab} onCheckedChange={(valeur) => setAbonnementLab(valeur === true)} />
                  <span className="grid gap-0.5">
                    <span className="font-medium">Abonnement payant au Lab</span>
                    <span className="texte-meta text-ink-3">Stripe fermera l’accès à la résiliation{FINE}; la durée choisie ne s’applique pas au Lab</span>
                  </span>
                </label>
              ) : null}
              <div className="flex min-h-10 items-center justify-between gap-4 text-sm">
                <span id="gerer-acces-inviter">
                  Prévenir {prenom} par {EMAIL}
                </span>
                <Switch checked={inviter} onCheckedChange={(valeur) => setInviter(valeur)} aria-labelledby="gerer-acces-inviter" />
              </div>
            </>
          ) : null}

          {aRetirer.length ? (
            <Alert variant="attention">
              <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
              <AlertDescription>
                {prenom} perd tout de suite l’accès à {cites(aRetirer.map((g) => g.nom))}. Sa progression est conservée.
                {relieStripe.length ? (
                  <>
                    {" "}
                    {cites(relieStripe.map((g) => g.nom))} {relieStripe.length > 1 ? "sont reliés" : "est relié"} à un abonnement Stripe, qui continue d’être
                    prélevé{FINE}: résiliez-le aussi dans Stripe.
                  </>
                ) : null}
              </AlertDescription>
            </Alert>
          ) : null}

          {erreur ? (
            <Alert variant="erreur">
              <CircleAlert strokeWidth={1.75} aria-hidden="true" />
              <AlertDescription>{erreur}</AlertDescription>
            </Alert>
          ) : null}
        </div>
      ) : null}

      <DialogFooter>
        <DialogClose render={<Button type="button" variant="ghost" disabled={enCours} />}>Annuler</DialogClose>
        <Button type="button" chargement={enCours} disabled={!aDonner.length && !aRetirer.length} onClick={enregistrer}>
          <KeyRound strokeWidth={1.75} aria-hidden="true" />
          Enregistrer
        </Button>
      </DialogFooter>
    </>
  );
}

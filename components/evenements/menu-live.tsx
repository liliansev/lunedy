"use client";

import { Bell, ExternalLink, MailCheck, MailX, MessageSquarePlus, Play, Radio } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CSSProperties, ReactNode } from "react";
import { ElementsAgenda } from "@/components/evenements/ajouter-agenda";
import { BadgeDirect } from "@/components/evenements/badge-direct";
import { heureParis, useRappel } from "@/components/evenements/me-rappeler";
import { Tag } from "@/components/tag";
import { Menu, MenuCheckboxItem, MenuContent, MenuItem, MenuItemIcon, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import type { CouleurTag } from "@/generated/prisma/enums";
import type { EtatRappel } from "@/lib/evenements";
import { INSECABLE } from "@/lib/typographie";

// Un live tel que le menu le montre : dates déjà écrites par le serveur, à l'heure de Paris (pas de décalage d'un
// fuseau à l'autre entre le serveur et le navigateur).
export type LiveDuMenu = {
  id: string;
  titre: string;
  debut: string;
  fin: string;
  // « jeudi 29 octobre », « 18:30 – 19:30 », « Dans 3 jours »
  quand: string;
  horaire: string;
  bientot: string;
  etat: "direct" | "a_venir" | "passe";
  tags: { nom: string; couleur: CouleurTag }[];
  // Adresse de « Rejoindre le live » (/lives/<id>/rejoindre, qui note la présence), quand le lien de la visio est ouvert
  rejoindre: string | null;
  // « Proposer un thème » : espace du tag, à l'ancre du live (lives à venir d'un tag qui recueille des thèmes)
  proposerTheme: string | null;
  // `ouvreLe` : « 5 novembre », la rediffusion est dans un module pas encore ouvert
  rediffusion: { href: string; ouvreLe: string | null } | null;
  rappel: { etat: EtatRappel; envoi: string; modifiable: boolean } | null;
};

const NOTE = "texte-meta flex items-center gap-2.5 px-2.5 py-2 text-ink-2 [&_svg]:size-4 [&_svg]:shrink-0";

// Menu d'un live du calendrier (maquette v5, menu .mh ; menu de 14 px de la direction C) : en-tête (état, titre, date et
// heure en mono, tags), puis les actions de son état, comme dans la vue Liste : rejoindre le live, me rappeler, ajouter
// à l'agenda, voir la rediffusion. Le déclencheur (pastille de la grille ou ligne de la liste du mois) est dessiné par
// l'appelant.
export function MenuLive({
  live,
  adresse,
  className,
  style,
  children,
  "aria-label": etiquette,
}: {
  live: LiveDuMenu;
  adresse: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  "aria-label"?: string;
}) {
  const router = useRouter();
  const rappel = useRappel({
    evenementId: live.id,
    titre: live.titre,
    etat: live.rappel?.etat ?? "aucun",
    envoi: live.rappel?.envoi ?? live.debut,
    apres: () => router.refresh(),
  });
  const prevu = rappel.affiche === "prevu";
  // Le rappel montre-t-il une ligne (état d'envoi, case, heure prévue) ? Sinon, pas de séparateur pour rien.
  const ligneRappel = Boolean(live.rappel && (rappel.affiche === "envoye" || rappel.affiche === "echec" || live.rappel.modifiable || prevu));

  return (
    <>
      <Menu>
        <MenuTrigger aria-label={etiquette} className={className} style={style}>
          {children}
        </MenuTrigger>
        <MenuContent align="start" className="w-[min(300px,calc(100vw-16px))]">
          <div className="grid gap-1 px-2.5 pt-2 pb-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {live.etat === "direct" ? <BadgeDirect /> : <span className="surtitre">{live.etat === "passe" ? "Passé" : live.bientot}</span>}
              {live.tags.map((t) => (
                <Tag key={t.nom} nom={t.nom} couleur={t.couleur} />
              ))}
            </div>
            <p className="titre-carte text-[0.9375rem] text-ink">{live.titre}</p>
            <p className="texte-meta text-ink-3">
              <span className="inline-block first-letter:uppercase">{live.quand}</span> ·{" "}
              <span className="font-semibold text-ink-2 tabular-nums">{live.horaire}</span>
            </p>
            {live.etat === "a_venir" && !live.rejoindre ? <p className="text-xs text-ink-3">Le lien de la visio s’ouvre 15{INSECABLE}min avant</p> : null}
          </div>
          <MenuSeparator />

          {/* Le lien de la visio arrive 15 min avant le début et reste 30 min après la fin (lib/evenements.ts) : le menu le
              propose dès qu'il est là, comme la liste (NOUVEAU-C-G-1). Il passe par /lives/<id>/rejoindre, qui note la
              présence : un simple <a>, jamais préchargé. */}
          {live.rejoindre ? (
            <MenuItem render={<a href={live.rejoindre} target="_blank" rel="noopener noreferrer" />}>
              <MenuItemIcon>
                <Radio className={live.etat === "direct" ? "icone-arcs" : undefined} strokeWidth={1.75} />
              </MenuItemIcon>
              Rejoindre le live
              <span className="sr-only"> (nouvel onglet)</span>
              <ExternalLink className="ml-auto size-3.5" strokeWidth={1.75} aria-hidden="true" />
            </MenuItem>
          ) : live.etat === "direct" ? (
            <p className={NOTE}>
              <Radio className="text-ink-3" strokeWidth={1.75} aria-hidden="true" />
              Le lien arrive. La page se met à jour seule.
            </p>
          ) : null}
          {live.rejoindre && live.etat === "a_venir" ? <MenuSeparator /> : null}

          {live.etat === "a_venir" ? (
            <>
              {live.rappel && (rappel.affiche === "envoye" || rappel.affiche === "echec") ? (
                <p className={NOTE}>
                  {rappel.affiche === "envoye" ? (
                    <MailCheck className="text-success-text" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <MailX className="text-error" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  {rappel.affiche === "envoye" ? "Rappel envoyé" : "Rappel non envoyé"}
                </p>
              ) : live.rappel?.modifiable ? (
                <MenuCheckboxItem value="rappel" checked={prevu} onCheckedChange={() => rappel.basculer()}>
                  <MenuItemIcon>
                    <Bell strokeWidth={1.75} />
                  </MenuItemIcon>
                  {prevu ? (
                    <span>
                      Rappel par e-mail à <span className="tabular-nums">{heureParis(live.rappel.envoi)}</span>
                    </span>
                  ) : (
                    <span>Me rappeler par e-mail 1{INSECABLE}h avant</span>
                  )}
                </MenuCheckboxItem>
              ) : live.rappel && prevu ? (
                <p className={NOTE}>
                  <Bell className="text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    Rappel par e-mail à <span className="tabular-nums">{heureParis(live.rappel.envoi)}</span>
                  </span>
                </p>
              ) : null}
              {ligneRappel ? <MenuSeparator /> : null}
              <ElementsAgenda id={live.id} titre={live.titre} debut={live.debut} fin={live.fin} adresse={adresse} />
              {live.proposerTheme ? (
                <>
                  <MenuSeparator />
                  <MenuItem render={<Link href={live.proposerTheme} />}>
                    <MenuItemIcon>
                      <MessageSquarePlus strokeWidth={1.75} />
                    </MenuItemIcon>
                    Proposer un thème
                  </MenuItem>
                </>
              ) : null}
            </>
          ) : null}

          {live.etat === "passe" ? (
            live.rediffusion && !live.rediffusion.ouvreLe ? (
              <MenuItem render={<Link href={live.rediffusion.href} />}>
                <MenuItemIcon>
                  <Play strokeWidth={1.75} />
                </MenuItemIcon>
                Voir la rediffusion
              </MenuItem>
            ) : (
              <p className={NOTE}>
                <Play className="text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                {live.rediffusion?.ouvreLe ? `Rediffusion le ${live.rediffusion.ouvreLe}` : "Pas de rediffusion"}
              </p>
            )
          ) : null}
        </MenuContent>
      </Menu>
      <span role="status" className="sr-only">
        {rappel.annonce}
      </span>
    </>
  );
}

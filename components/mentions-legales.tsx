"use client";

import { ExternalLink } from "lucide-react";
import { Contact, LienContact, useContact } from "@/components/contact";
import { useMarque } from "@/components/marque";
import { cn } from "@/lib/utils";

// Contact et pages légales, pour la connexion, la page du lien et le menu du compte ; le pied des e-mails lit les mêmes
// valeurs (emails/enveloppe.ts). Pages légales : lib/marque-base.ts. Adresse affichée : celle des réglages
// (lib/reglages.ts, components/contact.tsx).

// Lien discret du pied : ardoise 3, encre et soulignement au survol ; zone de 44 px au doigt.
const LIEN_PIED =
  "relative cible-tactile inline-flex items-center gap-1 rounded-xs text-ink-3 underline-offset-3 transition-colors hover:text-ink hover:underline";

// Pied des pages publiques (connexion, page du lien, introuvable hors espace) : aide, pages légales, mention des marques.
// Au téléphone, deux rangées voulues : l'aide seule, puis les trois pages légales ensemble (jamais un lien orphelin sur
// une deuxième ligne). `sansAide` : la carte de la page écrit déjà le contact (au revoir, introuvable, erreur) ; il
// n'est pas redit 200 px plus bas (2026-11-13).
export function PiedLegal({ sansAide = false, className }: { sansAide?: boolean; className?: string }) {
  const { liensLegaux } = useMarque();
  const contact = useContact();
  return (
    <footer className={cn("grid justify-items-center gap-2.5 text-center text-xs leading-normal text-ink-3", className)}>
      {/* Au doigt, 14 px entre deux rangées : la zone de 44 px d'un lien ne recouvre plus le texte du lien du dessus (revue du 2026-12-04, C1) */}
      <ul className="flex flex-wrap justify-center gap-x-5 gap-y-1 pointer-coarse:gap-y-3.5">
        {sansAide || !contact ? null : (
          <li className="max-sm:basis-full">
            <LienContact className={LIEN_PIED}>
              Aide{" "}: <Contact />
            </LienContact>
          </li>
        )}
        {liensLegaux.map((lien) => (
          <li key={lien.cle}>
            <a href={lien.href} target="_blank" rel="noopener noreferrer" className={LIEN_PIED}>
              {lien.libelle}
              <ExternalLink className="size-3" strokeWidth={1.75} aria-hidden="true" />
              <span className="sr-only"> (nouvel onglet)</span>
            </a>
          </li>
        ))}
      </ul>
    </footer>
  );
}

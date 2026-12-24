"use client";

import { createContext, type ReactNode, use } from "react";
import { CONTACT } from "@/lib/contact-defaut";

// Adresse de contact réglée dans /admin/reglages (lib/reglages.ts), posée par le layout racine. Hors de ce layout
// (global-error), l'adresse par défaut.
const ContexteContact = createContext(CONTACT);

export function FournisseurContact({ contact, children }: { contact: string; children: ReactNode }) {
  return <ContexteContact value={contact}>{children}</ContexteContact>;
}

export function useContact() {
  return use(ContexteContact);
}

// L'adresse seule, en texte
export function Contact() {
  return useContact();
}

// Lien mailto vers l'adresse de contact ; sans contenu, le lien affiche l'adresse
export function LienContact({ className, children }: { className?: string; children?: ReactNode }) {
  const contact = useContact();
  return (
    <a className={className} href={`mailto:${contact}`}>
      {children ?? contact}
    </a>
  );
}

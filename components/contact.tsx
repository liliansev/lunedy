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

// Une phrase ou un pied qui n'a de sens qu'avec une adresse : rien tant que l'organisme n'en a pas réglé
export function SiContact({ children }: { children: ReactNode }) {
  return useContact() ? children : null;
}

// Lien mailto vers l'adresse de contact ; sans contenu, le lien affiche l'adresse ; sans adresse réglée, aucun lien
export function LienContact({ className, children }: { className?: string; children?: ReactNode }) {
  const contact = useContact();
  if (!contact) return null;
  return (
    <a className={className} href={`mailto:${contact}`}>
      {children ?? contact}
    </a>
  );
}

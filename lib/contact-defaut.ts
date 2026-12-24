import { marqueDuBuild } from "@/lib/marque-base";

// Adresse de contact par défaut, tant que l'administration n'en a pas réglé une autre (/admin/reglages,
// lib/reglages.ts) : celle de la marque. Module sans dépendance hors lib/marque-base.ts : le contexte React de
// components/contact.tsx (createContext) a besoin de cette valeur dès le chargement, côté navigateur aussi.
export const CONTACT = marqueDuBuild().contact;

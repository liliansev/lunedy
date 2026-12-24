import "server-only";
import { env } from "@/lib/env";
import { CLES_MARQUE, construireMarque, type Marque, type ValeursMarque } from "@/lib/marque-base";
import { multiConstruit } from "@/lib/organisme/construction";
import { organismeOuNull } from "@/lib/organisme/contexte";
import { modeMulti, type Organisme } from "@/lib/organisme/registre";

// Source unique de la marque côté serveur. Organisme unique (sans registre) : variables MARQUE_* et FONCTION_* validées
// par lib/env.ts, toutes facultatives. Plusieurs organismes : valeurs de `marque` du registre, avec le nom de
// l'organisme et son adresse ; jamais la marque par défaut ni ses fonctions (Lab, Circle) par défaut. Les composants
// clients la reçoivent en props ou par le contexte de components/marque.tsx (posé par le layout racine, avec
// marqueCourante). Détail du calcul (accent, liens légaux, icônes, fonctions) : lib/marque-base.ts.
const valeursEnv: ValeursMarque = Object.fromEntries(CLES_MARQUE.map((cle) => [cle, env[cle] ?? undefined]));
const marqueUnique = construireMarque(valeursEnv);

// Hors de tout organisme en mode multi (construction, tâche sans contexte) : une marque neutre, jamais celle d'un client
const MARQUE_NEUTRE = construireMarque({ MARQUE_NOM: "Formation", FONCTION_LAB: "0", FONCTION_CIRCLE: "0" });

const g = globalThis as unknown as { __marquesOrganismes?: Map<string, { source: string; marque: Marque }> };
const parOrganisme = (g.__marquesOrganismes ??= new Map());

const texte = (v: unknown) => (typeof v === "string" && v.trim() ? v : undefined);

export function marqueDe(org: Organisme): Marque {
  if (org.unique) return marqueUnique;
  const source = JSON.stringify([org.nom, org.urlApp, org.marque]);
  const garde = parOrganisme.get(org.id);
  if (garde?.source === source) return garde.marque;
  const valeurs: ValeursMarque = Object.fromEntries(CLES_MARQUE.map((cle) => [cle, texte(org.marque[cle])]));
  const m = construireMarque({
    ...valeurs,
    MARQUE_NOM: valeurs.MARQUE_NOM ?? org.nom,
    FONCTION_LAB: valeurs.FONCTION_LAB ?? "0",
    FONCTION_CIRCLE: valeurs.FONCTION_CIRCLE ?? "0",
    BETTER_AUTH_URL: org.urlApp,
    // Expéditeur : celui de l'envoi branché par l'organisme (étape 4), pas celui de l'installation
    EMAIL_FROM: valeurs.EMAIL_FROM,
  });
  parOrganisme.set(org.id, { source, marque: m });
  return m;
}

// Image construite pour plusieurs organismes : jamais la marque de l'installation, même quand le code se croit chez
// l'organisme unique (construction de l'image, sans registre : pages introuvables prérendues, métadonnées)
export function marqueCourante(): Marque {
  const org = organismeOuNull();
  if (org && !(org.unique && multiConstruit())) return marqueDe(org);
  return modeMulti() || multiConstruit() ? MARQUE_NEUTRE : marqueUnique;
}

// Lecture à chaque accès : `marque.nom` donne la marque de l'organisme qui sert la requête. Ne pas la passer telle
// quelle à un composant client (un Proxy se sérialise vide) : passer marqueCourante().
export const marque: Marque = new Proxy({} as Marque, {
  get: (_, propriete) => Reflect.get(marqueCourante(), propriete),
  has: (_, propriete) => Reflect.has(marqueCourante(), propriete),
  ownKeys: () => Reflect.ownKeys(marqueCourante()),
  getOwnPropertyDescriptor: (_, propriete) => Reflect.getOwnPropertyDescriptor(marqueCourante(), propriete),
});

export { cssAccent, type Marque } from "@/lib/marque-base";

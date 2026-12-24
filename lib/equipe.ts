import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { envoyerLienBienvenue } from "@/lib/acces";
import { SANS_APERCU } from "@/lib/apercu";
import { prisma } from "@/lib/db";
import { adresseSansEnvoi } from "@/lib/email";
import { profilComplet } from "@/lib/qualiopi/intervenants";

// Équipe de l'organisme (pack Qualiopi, page /admin/equipe) : les comptes ADMIN, FORMATEUR et JURY. Un formateur voit et
// émarge les sessions qui lui sont confiées (espace /formateur) ; un juré (épreuves de certification, 2026-11-19) note
// et signe les seuls passages où il est désigné (espace /jury) ; ni l'un ni l'autre n'entre dans l'administration. Un
// formateur ou un admin peut aussi être désigné juré d'un passage sans changer de rôle. Cette page ne touche jamais à un
// compte ADMIN (ni promotion, ni rétrogradation) : les admins se gèrent hors de l'application. Chaque changement de rôle
// est journalisé sur la fiche du compte (Activite). Les entrées sont validées par Zod dans les actions
// (app/(admin)/admin/equipe/actions.ts), qui vérifient l'administrateur.

export const ACTIVITE_EQUIPE = {
  cree: "equipe.formateur_cree",
  ajoute: "equipe.formateur_ajoute",
  retire: "equipe.formateur_retire",
  jure_cree: "equipe.jure_cree",
  jure_ajoute: "equipe.jure_ajoute",
  jure_retire: "equipe.jure_retire",
} as const;

// Rôles qu'on donne et qu'on retire depuis la page Équipe
export type RoleEquipe = "FORMATEUR" | "JURY";

export type MembreEquipe = {
  id: string;
  nom: string;
  email: string;
  role: "ADMIN" | RoleEquipe;
  // Sessions confiées (en cours, à venir et passées)
  sessions: number;
  // Passages d'épreuve où il est désigné juré, et ceux qu'il n'a pas encore signés (retirés avec le rôle)
  passages: number;
  passagesNonSignes: number;
  // Connecté au moins une fois (lien de connexion suivi)
  connecte: boolean;
  // Profil de compétences rempli (indicateur 21, fiche /admin/equipe/[id])
  profilComplet: boolean;
  createdAt: Date;
};

const roleMembre = (role: string): MembreEquipe["role"] => (role === "ADMIN" ? "ADMIN" : role === "JURY" ? "JURY" : "FORMATEUR");

export async function listeEquipe(): Promise<MembreEquipe[]> {
  const comptes = await prisma.user.findMany({
    where: { role: { in: ["ADMIN", "FORMATEUR", "JURY"] }, ...SANS_APERCU },
    orderBy: [{ role: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      emailVerified: true,
      createdAt: true,
      profilIntervenant: { select: { domaines: true, diplomes: true, experience: true } },
      _count: { select: { sessionsAnimees: true, passagesJures: true } },
    },
  });
  // Passages pas encore signés, comptés à part (ce que le retrait du rôle emporte)
  const nonSignes = new Map(
    (
      await prisma.passageJure.groupBy({
        by: ["userId"],
        where: { userId: { in: comptes.map((c) => c.id) }, signeLe: null },
        _count: { _all: true },
      })
    ).map((g) => [g.userId, g._count._all]),
  );
  return comptes.map((c) => ({
    id: c.id,
    nom: c.name,
    email: c.email,
    role: roleMembre(c.role),
    sessions: c._count.sessionsAnimees,
    passages: c._count.passagesJures,
    passagesNonSignes: nonSignes.get(c.id) ?? 0,
    connecte: c.emailVerified,
    profilComplet: profilComplet(c.profilIntervenant),
    createdAt: c.createdAt,
  }));
}

export type IssueAjout =
  // Compte créé avec le rôle demandé, ou compte existant passé à ce rôle
  | { statut: "cree" | "promu"; id: string; nom: string; role: RoleEquipe; invitation: Invitation }
  // Un compte existe déjà avec cette adresse (élève, ou juré qu'on passe formateur) : l'admin confirme d'abord
  | { statut: "a_confirmer"; nom: string; roleActuel: "ELEVE" | "JURY" }
  // Déjà ce rôle, ou formateur qu'on voudrait juré (il peut déjà être désigné juré d'un passage)
  | { statut: "deja_membre"; nom: string; roleActuel: RoleEquipe }
  | { statut: "admin"; nom: string };

// Ajoute un formateur ou un juré : crée le compte s'il n'existe pas, ou passe un compte existant au rôle demandé
// (seulement avec `confirmer`) : un élève devient formateur ou juré, un juré devient formateur (il reste désigné sur ses
// passages). Jamais un admin, jamais un formateur rétrogradé en juré. Puis l'e-mail d'invitation : le lien de connexion
// habituel (envoyerLienBienvenue, lib/acces.ts), qui mène à « / », d'où le formateur est renvoyé vers /formateur et le
// juré vers /jury (components/formateur/redirection-formateur.tsx). Un e-mail qui ne part pas n'annule pas l'ajout : la
// réponse le dit, et le lien se renvoie depuis la liste.
export async function ajouterMembre({
  nom,
  email,
  role,
  confirmer,
  par,
}: {
  nom: string;
  email: string;
  role: RoleEquipe;
  confirmer: boolean;
  par: string;
}): Promise<IssueAjout> {
  const adresse = email.trim().toLowerCase();
  const activites = role === "JURY" ? { cree: ACTIVITE_EQUIPE.jure_cree, ajoute: ACTIVITE_EQUIPE.jure_ajoute } : ACTIVITE_EQUIPE;
  const issue = await prisma.$transaction(async (tx) => {
    const existant = await tx.user.findUnique({ where: { email: adresse }, select: { id: true, name: true, role: true } });
    if (existant?.role === "ADMIN") return { statut: "admin" as const, nom: existant.name };
    if (existant?.role === role || existant?.role === "FORMATEUR") return { statut: "deja_membre" as const, nom: existant.name, roleActuel: existant.role };
    if (existant) {
      const avant = existant.role === "JURY" ? ("JURY" as const) : ("ELEVE" as const);
      if (!confirmer) return { statut: "a_confirmer" as const, nom: existant.name, roleActuel: avant };
      // Seulement si le compte a toujours le rôle lu (deux onglets) : le rôle ne change jamais un admin
      const { count } = await tx.user.updateMany({ where: { id: existant.id, role: avant }, data: { role } });
      if (!count) {
        const relu = await tx.user.findUnique({ where: { id: existant.id }, select: { role: true } });
        if (relu?.role === "ADMIN") return { statut: "admin" as const, nom: existant.name };
        return { statut: "deja_membre" as const, nom: existant.name, roleActuel: relu?.role === "JURY" ? ("JURY" as const) : ("FORMATEUR" as const) };
      }
      await tx.activite.create({ data: { userId: existant.id, type: activites.ajoute, details: { par, avant } } });
      return { statut: "promu" as const, id: existant.id, nom: existant.name };
    }
    const cree = await tx.user.create({ data: { id: randomUUID(), email: adresse, name: nom, role }, select: { id: true, name: true } });
    await tx.activite.create({ data: { userId: cree.id, type: activites.cree, details: { par } } });
    return { statut: "cree" as const, id: cree.id, nom: cree.name };
  });
  if (issue.statut !== "cree" && issue.statut !== "promu") return issue;
  return { ...issue, role, invitation: await inviter(issue.id, adresse, role) };
}

// Ancien nom (avant le rôle JURY) : ajoute un formateur
export function ajouterFormateur(a: { nom: string; email: string; confirmer: boolean; par: string }) {
  return ajouterMembre({ ...a, role: "FORMATEUR" });
}

// Issue de l'e-mail d'invitation : parti, adresse en .invalid (rien ne part, lib/email.ts), ou refusé
export type Invitation = "envoyee" | "fictive" | "echec";

// E-mail d'invitation (lien de connexion) ; un échec est noté sur la fiche du compte, sans lever
async function inviter(userId: string, email: string, role: RoleEquipe): Promise<Invitation> {
  if (adresseSansEnvoi(email)) return "fictive";
  try {
    await envoyerLienBienvenue(email, null);
    return "envoyee";
  } catch (erreur) {
    console.error(`[equipe] invitation non envoyée (${email})`, erreur);
    await prisma.activite
      .create({
        data: {
          userId,
          type: "acces.email_non_envoye",
          details: { origine: role === "JURY" ? "invitation juré" : "invitation formateur", erreur: String(erreur).slice(0, 300) },
        },
      })
      .catch((e: unknown) => console.error("[equipe] échec d'invitation non journalisé", e));
    return "echec";
  }
}

// Renvoie le lien de connexion d'un formateur ou d'un juré (jamais d'un admin depuis cette page)
export async function renvoyerInvitation(id: string) {
  const compte = await prisma.user.findUnique({ where: { id }, select: { email: true, role: true } });
  if (compte?.role !== "FORMATEUR" && compte?.role !== "JURY") return null;
  return { email: compte.email, invitation: await inviter(id, compte.email, compte.role) };
}

export type IssueRetrait =
  | { statut: "retire"; nom: string; role: RoleEquipe; sessions: number; passagesRetires: number; passagesGardes: number }
  | { statut: "soi" | "admin" | "deja_eleve" | "absent" };

// Retire le rôle de formateur ou de juré : le compte redevient élève, quitte les sessions qui lui étaient confiées et les
// passages de jury qu'il n'a pas encore signés (un élève n'est jamais juré). Ses signatures déjà posées restent, avec son
// nom : émargements, et grilles de jury qu'il a signées (sa désignation signée reste aussi, preuve du passage). Jamais un
// admin, jamais soi-même.
export async function retirerMembre({ id, par, parId }: { id: string; par: string; parId: string }): Promise<IssueRetrait> {
  if (id === parId) return { statut: "soi" };
  try {
    return await prisma.$transaction(async (tx): Promise<IssueRetrait> => {
      const compte = await tx.user.findUnique({
        where: { id },
        select: { role: true, name: true, sessionsAnimees: { select: { session: { select: { id: true, nom: true } } } } },
      });
      if (!compte) return { statut: "absent" };
      if (compte.role !== "FORMATEUR" && compte.role !== "JURY") return { statut: compte.role === "ADMIN" ? "admin" : "deja_eleve" };
      const role = compte.role;
      const nonSignes = await tx.passageJure.findMany({ where: { userId: id, signeLe: null }, select: { passageId: true } });
      const { count: retires } = await tx.passageJure.deleteMany({ where: { userId: id, signeLe: null } });
      const gardes = await tx.passageJure.count({ where: { userId: id } });
      await tx.user.update({
        where: { id },
        data: { role: "ELEVE", sessionsAnimees: { deleteMany: {} }, creneauxAnimes: { deleteMany: {} }, sallesAnimees: { set: [] } },
      });
      await tx.activite.create({
        data: {
          userId: id,
          type: role === "JURY" ? ACTIVITE_EQUIPE.jure_retire : ACTIVITE_EQUIPE.retire,
          details: {
            par,
            sessions: compte.sessionsAnimees.map((s) => s.session),
            passagesRetires: nonSignes.map((p) => p.passageId),
            passagesSignes: gardes,
          },
        },
      });
      return { statut: "retire", nom: compte.name, role, sessions: compte.sessionsAnimees.length, passagesRetires: retires, passagesGardes: gardes };
    });
  } catch (erreur) {
    if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2025") return { statut: "absent" };
    throw erreur;
  }
}

// Ancien nom (avant le rôle JURY)
export const retirerFormateur = retirerMembre;

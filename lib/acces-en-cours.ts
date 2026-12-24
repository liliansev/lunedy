import "server-only";
import { cache } from "react";
import { accesActif } from "@/lib/acces";
import { prisma } from "@/lib/db";

// Accès en cours de l'élève (lib/acces.ts, `accesActif`) et ce que leurs groupes disent d'eux-mêmes. Une page de l'élève
// pose plusieurs questions à cette même liste (a-t-il un accès, les lives, le Lab, quels groupes) : elle se lit une fois
// par requête, et chaque règle reste chez elle (lib/public-lives.ts, lib/lab.ts, lib/catalogue.ts, lib/evenements.ts).
// Hors d'un rendu (action, route, tour de fond), `cache` ne garde rien : chaque appel relit la base.
export const accesEnCours = cache((userId: string) =>
  prisma.acces.findMany({ where: { userId, ...accesActif() }, select: { tagId: true, fin: true, tag: { select: { cle: true, lives: true } } } }),
);

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { origineAutorisee } from "@/lib/organisme/contexte";
import { incidentVideoSchema, TYPE_INCIDENT_VIDEO } from "@/lib/validations/incident-video";

// Au-delà, les incidents de l'heure sont ignorés : la fiche garde les premiers, qui suffisent à dire la cause.
const PAR_HEURE = 12;
const CORPS_MAX = 2_000;
const reponse = (status: number) => new Response(null, { status });

// Échec de lecture d'une vidéo, dit par le lecteur (components/lecteur/incident-video.ts) : gardé dans l'activité de
// l'élève avec son navigateur, pour que l'équipe voie quel appareil bute et sur quoi (fiche de l'élève), et écrit au
// journal du serveur. Rien n'est renvoyé au navigateur.
export async function POST(requete: Request, { params }: { params: Promise<{ leconId: string }> }) {
  if (!origineAutorisee(requete.headers.get("origin"))) return reponse(403);
  const session = await auth.api.getSession({ headers: requete.headers });
  if (!session) return reponse(401);
  const { leconId } = await params;

  const texte = await requete.text().catch(() => "");
  if (!texte || texte.length > CORPS_MAX) return reponse(400);
  let brut: unknown;
  try {
    brut = JSON.parse(texte);
  } catch {
    return reponse(400);
  }
  const v = incidentVideoSchema.safeParse(brut);
  if (!v.success) return reponse(400);

  const userId = session.user.id;
  const [lecon, recents] = await Promise.all([
    prisma.lecon.findUnique({ where: { id: leconId }, select: { id: true, vimeoId: true } }),
    prisma.activite.count({ where: { userId, type: TYPE_INCIDENT_VIDEO, createdAt: { gte: new Date(Date.now() - 60 * 60_000) } } }),
  ]);
  if (!lecon) return reponse(404);
  if (recents >= PAR_HEURE) return reponse(204);

  const navigateur = (requete.headers.get("user-agent") ?? "").slice(0, 300);
  const details = { leconId: lecon.id, vimeoId: lecon.vimeoId, ...v.data, navigateur };
  console.error(`[video] échec de lecture : ${JSON.stringify({ userId, ...details })}`);
  await prisma.activite.create({ data: { userId, type: TYPE_INCIDENT_VIDEO, details } });
  return reponse(204);
}

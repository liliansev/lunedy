import { prisma } from "@/lib/db";
import { evenementsDuFlux } from "@/lib/evenements";
import { calendrierIcs } from "@/lib/ics";
import { marque } from "@/lib/marque";
import { urlApp } from "@/lib/organisme/contexte";

// Flux d'agenda personnel (abonnement webcal) : l'agenda de l'élève le relit seul, sans session.
// Le jeton secret identifie l'élève ; ce qu'il voit suit ses accès du moment.
export async function GET(_requete: Request, { params }: RouteContext<"/api/agenda/[token]">) {
  const jeton = (await params).token.replace(/\.ics$/, "");
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(jeton)) return new Response("Flux introuvable.", { status: 404 });
  const user = await prisma.user.findUnique({ where: { jetonAgenda: jeton }, select: { id: true, role: true } });
  if (!user) return new Response("Flux introuvable.", { status: 404 });
  const evenements = await evenementsDuFlux({ id: user.id, role: user.role === "ADMIN" ? "ADMIN" : "ELEVE" });
  const url = new URL("/evenements", urlApp()).toString();
  return new Response(
    calendrierIcs(
      evenements.map((e) => ({ ...e, url })),
      { nom: `Lives ${marque.nomCourt}` },
    ),
    {
      headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, max-age=900" },
    },
  );
}

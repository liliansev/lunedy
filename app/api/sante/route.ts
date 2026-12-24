import { connection, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { organismeOuNull } from "@/lib/organisme/contexte";
import { modeMulti, registreCharge } from "@/lib/organisme/registre";

const sansCache = { "cache-control": "no-store" };

// Route de santé pour Docker et la surveillance : l'application répond et joint la base. Serveur multi-organismes
// appelé par un hôte qui n'est à aucun organisme (contrôle de Docker sur 127.0.0.1) : santé du serveur lui-même, registre
// lu ; par l'hôte d'un organisme : sa base.
export async function GET() {
  // À la demande : jamais exécutée pendant la construction
  await connection();
  if (modeMulti() && !organismeOuNull()) {
    if (!registreCharge()) return NextResponse.json({ ok: false }, { status: 503, headers: sansCache });
    return NextResponse.json({ ok: true }, { headers: sansCache });
  }
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ ok: true }, { headers: sansCache });
  } catch (erreur) {
    console.error("[sante] base injoignable", erreur);
    return NextResponse.json({ ok: false }, { status: 503, headers: sansCache });
  }
}

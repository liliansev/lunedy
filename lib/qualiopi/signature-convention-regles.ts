import { createHash } from "node:crypto";

// Règles pures de la signature en ligne d'une convention ou d'un contrat (contrôlées par scripts/qa/convention-signature.ts).

export const empreinteFichier = (octets: Uint8Array) => createHash("sha256").update(octets).digest("hex");

// Empreinte d'une signature : elle lie le tracé, le signataire et l'instant au document exact qu'il a signé
export function empreinteSignature(d: {
  role: "client" | "organisme";
  originalEmpreinte: string;
  nom: string;
  qualite: string | null;
  email: string;
  trace: string;
  le: Date;
  ip: string | null;
  userAgent: string | null;
}) {
  const parties = [d.role, d.originalEmpreinte, d.nom, d.qualite, d.email, d.trace, d.le.toISOString(), d.ip, d.userAgent];
  return createHash("sha256").update(JSON.stringify(parties)).digest("hex");
}

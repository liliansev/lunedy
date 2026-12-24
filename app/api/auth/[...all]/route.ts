import { authDe } from "@/lib/auth";
import { organismeCourant } from "@/lib/organisme/contexte";

// Routes de Better-Auth, servies par l'instance de l'organisme de l'hôte (lib/auth.ts)
const gerer = (request: Request) => authDe(organismeCourant()).handler(request);
export const GET = gerer;
export const POST = gerer;

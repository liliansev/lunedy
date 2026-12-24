import { cn } from "@/lib/utils";

// Signature enregistrée (chemin SVG dans le cadre de 600 × 200 du pavé, components/qualiopi/pave-signature.tsx), redessinée
// à la taille du conteneur, à l'encre du thème. Utilisable côté serveur (pages, documents) comme côté client.
export function ApercuSignature({ trace, libelle = "Signature", className }: { trace: string; libelle?: string; className?: string }) {
  return (
    <svg viewBox="0 0 600 200" role="img" aria-label={libelle} className={cn("block aspect-[3/1] w-full text-ink", className)}>
      <path d={trace} fill="none" stroke="currentColor" strokeWidth={2.75} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

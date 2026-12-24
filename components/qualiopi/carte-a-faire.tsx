import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Etat } from "@/components/etat";
import { autresDemarches, VedetteParcours } from "@/components/qualiopi/carte-parcours";
import { Scene } from "@/components/scene";
import { cardVariants } from "@/components/ui/card";
import type { ParcoursInscription } from "@/lib/qualiopi/parcours";
import { typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

const LIGNE =
  "anneau-dedans group flex min-h-12 items-center gap-3 border-t border-line px-4 py-2 text-sm transition-colors duration-150 hover:bg-hover @min-[520px]:px-5";
const VISIBLES = 2;

// Accueil du stagiaire : la démarche du moment (présence à signer, réunion, contrat, questionnaire) sur la couverture,
// puis les autres, une ligne chacune. Le détail est dans « Mon parcours ».
export function CarteAFaire({ parcours }: { parcours: ParcoursInscription }) {
  const autres = autresDemarches(parcours);
  const reste = autres.length - VISIBLES;
  return (
    <section aria-label="À faire maintenant" className={cn(cardVariants(), "gap-0 overflow-hidden p-0")}>
      <Scene coins="aucun" reliure className="grid gap-4 p-4 sm:p-6">
        <VedetteParcours parcours={parcours} />
      </Scene>
      <ul>
        {autres.slice(0, VISIBLES).map((d) => (
          <li key={d.cle} className="first:[&>*]:border-t-0">
            <Link href={d.href} className={LIGNE}>
              <span className="min-w-0 flex-1 truncate font-medium text-ink">{d.titre}</span>
              {d.retard ? <Etat ton="attention">En retard</Etat> : <Etat ton="creux">À faire</Etat>}
              <ChevronRight className="size-4 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          </li>
        ))}
        <li className="first:[&>*]:border-t-0">
          <Link href="/parcours" className={cn(LIGNE, "text-ink-2")}>
            <span className="min-w-0 flex-1 truncate">{typographie(parcours.formation.titre)}</span>
            <span className="flex-none font-medium text-accent-text group-hover:underline">
              {reste > 0 ? `Mon parcours, ${reste} de plus` : "Mon parcours"}
            </span>
            <ChevronRight className="size-4 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </li>
      </ul>
    </section>
  );
}

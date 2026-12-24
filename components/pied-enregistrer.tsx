import { Button } from "@/components/admin/controles";
import { cn } from "@/lib/utils";

// Pied d'un formulaire long, collé en bas de l'écran tant que le formulaire dépasse : « Enregistrer » reste sous la main.
// Le formulaire a un retrait de 16 px (sinon, `className="mx-0 mb-0"`) ; la carte qui le porte rogne avec overflow-clip (overflow-hidden l'empêcherait de coller).
export function PiedEnregistrer({ enCours, modifie, className }: { enCours: boolean; modifie: boolean; className?: string }) {
  return (
    <div className={cn("sticky bottom-0 z-10 -mx-4 -mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line bg-card px-4 py-3", className)}>
      <Button type="submit" chargement={enCours} disabled={!modifie}>
        Enregistrer
      </Button>
      <p className="texte-meta text-ink-2" role="status">
        {modifie ? "Non enregistré" : ""}
      </p>
    </div>
  );
}

import { Button } from "@/components/admin/controles";

// Pied d'un formulaire long, collé en bas de l'écran tant que le formulaire dépasse : « Enregistrer » reste sous la main.
// Le formulaire a un retrait de 16 px ; la carte qui le porte rogne avec overflow-clip (overflow-hidden l'empêcherait de coller).
export function PiedEnregistrer({ enCours, modifie }: { enCours: boolean; modifie: boolean }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-4 -mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line bg-card px-4 py-3">
      <Button type="submit" chargement={enCours} disabled={!modifie}>
        Enregistrer
      </Button>
      <p className="texte-meta text-ink-2" role="status">
        {modifie ? "Non enregistré" : ""}
      </p>
    </div>
  );
}

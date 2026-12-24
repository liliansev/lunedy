"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { LIBELLES_ORIGINE_AMELIORATION } from "@/components/admin/qualiopi/reclamations/libelles";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ORIGINES_AMELIORATION } from "@/lib/validations/qualiopi";

const TOUTES = "toutes";

// Filtre par origine du registre d'amélioration continue (?origine=), qui garde le filtre de statut.
export function FiltreOrigine({ origine, statut }: { origine: string | null; statut: string | null }) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const items = [{ value: TOUTES, label: "Toutes les origines" }, ...ORIGINES_AMELIORATION.map((o) => ({ value: o, label: LIBELLES_ORIGINE_AMELIORATION[o] }))];

  function choisir(valeur: string | null) {
    const p = new URLSearchParams();
    if (statut) p.set("statut", statut);
    if (valeur && valeur !== TOUTES) p.set("origine", valeur);
    const q = p.toString();
    demarrer(() => router.push(q ? `/admin/amelioration?${q}` : "/admin/amelioration", { scroll: false }));
  }

  return (
    <Select items={items} value={origine ?? TOUTES} onValueChange={choisir}>
      <SelectTrigger className="w-auto min-w-48" aria-label="Origine" aria-busy={enCours || undefined}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((i) => (
          <SelectItem key={i.value} value={i.value}>
            {i.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// Choix de l'exercice du bilan pédagogique et financier (année civile) : la page se relit sur ?exercice=<année>
export function ChoixExercice({ exercice, annees }: { exercice: number; annees: number[] }) {
  const router = useRouter();
  const [, demarrer] = useTransition();
  const items = annees.map((a) => ({ value: String(a), label: `Exercice ${a}` }));
  return (
    <Select items={items} value={String(exercice)} onValueChange={(v) => v && demarrer(() => router.push(`/admin/qualiopi/bpf?exercice=${v}`))}>
      <SelectTrigger className="w-44" aria-label="Exercice">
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

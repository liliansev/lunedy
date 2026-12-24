"use client";

import { ArrowLeft } from "lucide-react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

// Bouton du formulaire « Revenir à l'admin » : il travaille (anneau) pendant que l'action efface le cookie et redirige.
export function BoutonRevenir() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="outline" size="sm" chargement={pending}>
      <ArrowLeft strokeWidth={1.75} aria-hidden="true" data-icon="inline-start" />
      Revenir à l’admin
    </Button>
  );
}

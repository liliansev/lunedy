import { cn } from "cn";

// Anneau de chargement : 14 px, trait de 2 px en couleur du texte, un quart ouvert, un tour en 0,8 s ; il continue de
// tourner, lentement, quand l'utilisateur réduit les animations (seul signe d'attente). Décoratif par défaut : le
// libellé du bouton ou du message dit déjà ce qui se passe. Passez `libelle` s'il est seul.
function Spinner({ className, libelle, ...props }: React.ComponentProps<"span"> & { libelle?: string }) {
  return (
    <span
      data-slot="spinner"
      className={cn("anneau-chargement", className)}
      {...(libelle ? { role: "status", "aria-label": libelle } : { "aria-hidden": true })}
      {...props}
    />
  );
}

export { Spinner };

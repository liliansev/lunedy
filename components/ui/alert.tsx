import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

// Encart (une source pour les bandeaux recopiés à la main) : coins de 10 px, filet teinté, icône Lucide de 16 px
// en tête, texte en encre 15 px. Jamais la couleur seule : l'icône et le mot portent l'état.
// - erreur : voile d'erreur, filet erreur à 40 %, icône erreur (role="alert" par défaut) ;
// - attention : teinte ambre à 10 %, filet ambre à 40 %, icône en ambre lisible (décrochage, contenu manquant) ;
// - info : papier gris, filet, icône ardoise 3 (explication, consigne) ;
// - succes : teinte verte à 10 %, filet vert à 40 %, icône en vert lisible.
// Usage : <Alert variant="erreur"><TriangleAlert strokeWidth={1.75} /><AlertTitle>…</AlertTitle><AlertDescription>…</AlertDescription></Alert>
const alertVariants = cva(
  "group/alert relative grid w-full gap-0.5 rounded-lg border px-3.5 py-3 text-left text-[0.9375rem] text-ink has-data-[slot=alert-action]:pr-18 has-[>svg]:grid-cols-[auto_1fr] has-[>svg]:gap-x-2.5 *:[svg]:row-span-2 *:[svg]:mt-[3px] *:[svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        info: "border-line bg-surface-2 *:[svg]:text-ink-3",
        erreur: "border-error/40 bg-error-soft *:[svg]:text-error",
        attention: "border-warn/40 bg-warn/10 *:[svg]:text-warn-text",
        succes: "border-success/40 bg-success/10 *:[svg]:text-success-text",
      },
    },
    defaultVariants: {
      variant: "info",
    },
  },
);

function Alert({ className, variant = "info", role, ...props }: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div
      data-slot="alert"
      data-variant={variant}
      role={role ?? (variant === "erreur" ? "alert" : undefined)}
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  );
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="alert-title" className={cn("font-semibold group-has-[>svg]/alert:col-start-2", className)} {...props} />;
}

function AlertDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        "group-has-[>svg]/alert:col-start-2 group-has-data-[slot=alert-title]/alert:text-ink-2 [&_a]:text-accent-text [&_a]:underline [&_a]:decoration-primary/35 [&_a]:decoration-[1.5px] [&_a]:underline-offset-3 [&_p:not(:last-child)]:mb-2",
        className,
      )}
      {...props}
    />
  );
}

function AlertAction({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="alert-action" className={cn("absolute top-2 right-2", className)} {...props} />;
}

export { Alert, AlertTitle, AlertDescription, AlertAction, alertVariants };

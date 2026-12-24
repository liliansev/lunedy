import type * as React from "react";
import * as Base from "@ui-sdk/react/separator";
import { cn } from "@/lib/utils";

// Filet de 1 px : rôle separator par défaut ; `decorative` le cache aux lecteurs d'écran (role="none") quand il ne
// sépare rien qu'on doive entendre. Un trait vertical prend la hauteur de sa rangée.
function Separator({ className, ...props }: Omit<React.ComponentProps<typeof Base.Separator>, "className"> & { className?: string }) {
  return (
    <Base.Separator
      className={cn("shrink-0 bg-border data-horizontal:h-px data-horizontal:w-full data-vertical:w-px data-vertical:self-stretch", className)}
      {...props}
    />
  );
}

export { Separator };

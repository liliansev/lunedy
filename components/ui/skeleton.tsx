import { cn } from "cn";

// Squelette : creux (survol en sombre, plus clair que le fond) avec un reflet qui balaie en 1,4 s, aux dimensions
// finales du contenu, coins de 10 px. Le reflet s'arrête quand l'utilisateur réduit les animations. Une couverture ou
// un lecteur : passez trame-canevas (la scène remplace le creux).
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn(
        "reflet relative overflow-hidden rounded-md bg-sunken dark:bg-hover",
        className?.includes("trame-canevas") && "bg-canvas dark:bg-canvas",
        className,
      )}
      {...props}
    />
  );
}

export { Skeleton };

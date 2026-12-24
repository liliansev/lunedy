import { FlaskConical } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { typographie } from "@/lib/typographie";

// Bloc ```bac-a-sable illisible ou incomplet : un encadré discret plutôt qu'une page en erreur. L'admin le voit dans
// l'aperçu de l'éditeur, avec la raison ; l'élève, s'il passe à travers, comprend qu'il n'y est pour rien.
export function BacMalRegle({ raison, detail }: { raison: string; detail?: string }) {
  return (
    <Alert variant="info">
      <FlaskConical strokeWidth={1.75} aria-hidden="true" />
      <AlertTitle>Ce bac à sable est mal réglé</AlertTitle>
      <AlertDescription className="grid gap-1 text-[0.875rem] leading-normal">
        <p>{typographie(raison)}</p>
        {detail ? <code className="font-mono text-xs break-words text-ink-3">{detail}</code> : null}
      </AlertDescription>
    </Alert>
  );
}

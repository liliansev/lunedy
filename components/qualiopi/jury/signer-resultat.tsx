"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "@ui-sdk/react/toast";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { signerResultatAction } from "@/app/(eleve)/parcours/epreuve-actions";
import { Signature } from "@/components/icones";
import { PaveSignature } from "@/components/qualiopi/pave-signature";
import { Button } from "@/components/ui/button";
import { echecAction } from "@/lib/action-echouee";
import { traceSignatureSchema } from "@/lib/validations/qualiopi";

// Signature du résultat par le candidat, une fois la grille signée par le jury : le pavé de signature, puis « Signer
// mon résultat ». Datée par le serveur, avec l'adresse IP et le navigateur, scellée avec le contenu de la grille ; une
// seule fois (la page se relit ensuite : « Signé le … »).
const schema = z.object({ trace: traceSignatureSchema });

export function SignerResultat({ inscriptionId, passageId }: { inscriptionId: string; passageId: string }) {
  const router = useRouter();
  const form = useForm<{ trace: string }>({ resolver: zodResolver(schema), defaultValues: { trace: "" } });
  const { isSubmitting, errors } = form.formState;

  async function envoyer({ trace }: { trace: string }) {
    const r = await signerResultatAction({ inscriptionId, passageId, trace }).catch((e: unknown) => ({
      ok: false as const,
      erreur: echecAction("parcours, signature du résultat", e),
    }));
    if (!r.ok) {
      form.setError("trace", { message: r.erreur });
      return;
    }
    toast.success("Résultat signé.");
    router.refresh();
  }

  return (
    <form noValidate onSubmit={form.handleSubmit(envoyer)} className="grid gap-4">
      <PaveSignature
        disabled={isSubmitting}
        onChange={(trace) => {
          form.setValue("trace", trace ?? "", { shouldValidate: form.formState.isSubmitted });
        }}
      />
      {errors.trace?.message ? (
        <p role="alert" className="texte-meta text-error">
          {errors.trace.message}
        </p>
      ) : null}
      <div className="grid justify-items-start gap-2 border-t border-line pt-4">
        {/* L'action principale de l'écran : jaune */}
        <Button type="submit" variant="jaune" chargement={isSubmitting}>
          <Signature data-icon="inline-start" aria-hidden="true" />
          Signer mon résultat
        </Button>
        <p className="texte-meta text-pretty text-ink-3">En signant, vous attestez avoir pris connaissance de votre résultat</p>
      </div>
    </form>
  );
}

"use client";

import { ErreurPage } from "@/components/erreur-page";

export default function Erreur({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErreurPage error={error} retry={retry} />;
}

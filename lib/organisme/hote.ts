import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external";

// SPIKE : hôte de la requête, lu sans await
export const contexteHote = new AsyncLocalStorage<string>();

export function hoteCourant(): { hote: string | null; source: string } {
  const pose = contexteHote.getStore();
  if (pose) return { hote: pose, source: "als" };
  const store = workUnitAsyncStorage.getStore();
  if (!store) return { hote: null, source: "aucun" };
  if (store.type === "request" || store.type === "prerender-runtime" || store.type === "private-cache")
    return { hote: store.headers.get("host"), source: `next:${store.type}:${store.phase}` };
  return { hote: null, source: `next:${store.type}` };
}

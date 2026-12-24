import type { IncidentVideo } from "@/components/lecteur/use-source-hls";

// Au plus quelques envois par page ouverte : une panne qui dure ne doit pas remplir la fiche de l'élève.
const ENVOIS_PAR_PAGE = 6;
let envois = 0;

// Dit au serveur pourquoi un lecteur a échoué (app/api/video/[leconId]/incident) : l'équipe lit la cause sur la fiche
// de l'élève au lieu de la deviner. Sans effet si l'envoi lui-même échoue.
export function signalerIncident(leconId: string, incident: IncidentVideo) {
  if (envois >= ENVOIS_PAR_PAGE) return;
  envois += 1;
  fetch(`/api/video/${leconId}/incident`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...incident, enLigne: navigator.onLine }),
    keepalive: true,
  }).catch(() => {});
}

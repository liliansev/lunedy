import { z } from "zod";

// Échec d'un lecteur vidéo, envoyé par le navigateur (components/lecteur/incident-video.ts) et gardé dans l'activité
// de l'élève (type `video.erreur`). `repli` : l'autre lecteur a pris la suite ; `abandon` : l'élève a vu l'erreur.
export const incidentVideoSchema = z.object({
  moteur: z.enum(["hls", "natif"]),
  issue: z.enum(["repli", "abandon"]),
  cause: z.string().trim().min(1).max(240),
  code: z.number().int().min(0).max(999).optional(),
  hote: z.string().trim().max(120).optional(),
  enLigne: z.boolean().optional(),
});

export const TYPE_INCIDENT_VIDEO = "video.erreur";

// « iPhone (iOS 18.5), DuckDuckGo » : l'appareil et le navigateur, lus dans l'en-tête User-Agent.
export function appareilDe(ua: string) {
  const ios = /OS (\d+)[_.](\d+)/.exec(ua);
  const version = ios ? ` (iOS ${ios[1]}.${ios[2]})` : "";
  const systeme = /iPhone|iPod/.test(ua)
    ? `iPhone${version}`
    : /iPad/.test(ua)
      ? `iPad${version}`
      : /Android/.test(ua)
        ? "Android"
        : /Macintosh|Mac OS X/.test(ua)
          ? "Mac"
          : /Windows/.test(ua)
            ? "Windows"
            : /Linux|CrOS/.test(ua)
              ? "Linux"
              : "appareil inconnu";
  const navigateur = /DuckDuckGo/.test(ua)
    ? "DuckDuckGo"
    : /Edg(A|iOS)?\//.test(ua)
      ? "Edge"
      : /FxiOS|Firefox\//.test(ua)
        ? "Firefox"
        : /CriOS|Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : null;
  return navigateur ? `${systeme}, ${navigateur}` : systeme;
}

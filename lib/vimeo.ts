import "server-only";
import { z } from "zod";
import { env } from "@/lib/env";
import { organismeCourant } from "@/lib/organisme/contexte";

// Lien de lecture HLS d'une vidéo Vimeo du compte (valable environ 24 h), demandé à l'API avec le jeton du compte
// et gardé en mémoire jusqu'à une heure avant son expiration. null si Vimeo ne le donne pas (jeton absent, vidéo
// encore en traitement, API injoignable) : la route vidéo se rabat alors sur la copie R2.
const reponseSchema = z.object({
  play: z.object({ hls: z.object({ link: z.url(), link_expiration_time: z.string() }) }),
});

const MARGE_MS = 60 * 60_000;
const cache = new Map<string, { lien: string; expire: number }>();

// VIMEO_TOKEN ne sert qu'à l'organisme unique ; un organisme du registre a son propre jeton (services.vimeo), sinon
// il lit sa copie R2.
function jetonVimeo() {
  const org = organismeCourant();
  return org.unique ? env.VIMEO_TOKEN : org.services.vimeo?.jeton;
}

export async function lienHlsVimeo(vimeoId: string): Promise<string | null> {
  const org = organismeCourant();
  const jeton = jetonVimeo();
  if (!jeton || !/^\d+$/.test(vimeoId)) return null;
  const cle = `${org.id}:${vimeoId}`;
  const garde = cache.get(cle);
  if (garde && garde.expire - MARGE_MS > Date.now()) return garde.lien;
  try {
    const reponse = await fetch(`https://api.vimeo.com/videos/${vimeoId}?fields=play.hls`, {
      headers: { Authorization: `bearer ${jeton}`, Accept: "application/vnd.vimeo.*+json;version=3.4" },
      signal: AbortSignal.timeout(5_000),
      cache: "no-store",
    });
    if (!reponse.ok) {
      console.error(`[vimeo] lien de lecture refusé pour ${vimeoId} (${reponse.status})`);
      return null;
    }
    const donnees = reponseSchema.safeParse(await reponse.json());
    if (!donnees.success) {
      console.error(`[vimeo] pas de lien HLS pour ${vimeoId} (vidéo en traitement ?)`);
      return null;
    }
    const { link, link_expiration_time } = donnees.data.play.hls;
    cache.set(cle, { lien: link, expire: Date.parse(link_expiration_time) || Date.now() + 2 * MARGE_MS });
    return link;
  } catch (erreur) {
    console.error(`[vimeo] API injoignable pour ${vimeoId}`, erreur);
    return null;
  }
}

// Vignette d'une vidéo Vimeo (l'image que Vimeo montre avant la lecture), pour l'affiche du lecteur : la taille de
// 1 280 px de large, sinon la plus grande. Gardée six heures en mémoire (une absence aussi, dix minutes, pour ne pas
// rappeler Vimeo à chaque page). null sans jeton, sans image ou si Vimeo ne répond pas : le lecteur garde son affiche.
const vignetteSchema = z.object({
  pictures: z.object({ sizes: z.array(z.object({ width: z.number(), link: z.url() })).min(1) }),
});

const VIGNETTE_MS = 6 * 60 * 60_000;
const SANS_VIGNETTE_MS = 10 * 60_000;
const vignettes = new Map<string, { lien: string | null; expire: number }>();

export async function vignetteVimeo(vimeoId: string): Promise<string | null> {
  const org = organismeCourant();
  const jeton = jetonVimeo();
  if (!jeton || !/^\d+$/.test(vimeoId)) return null;
  const cle = `${org.id}:${vimeoId}`;
  const gardee = vignettes.get(cle);
  if (gardee && gardee.expire > Date.now()) return gardee.lien;
  const retenir = (lien: string | null) => {
    vignettes.set(cle, { lien, expire: Date.now() + (lien ? VIGNETTE_MS : SANS_VIGNETTE_MS) });
    return lien;
  };
  try {
    const reponse = await fetch(`https://api.vimeo.com/videos/${vimeoId}?fields=pictures.sizes`, {
      headers: { Authorization: `bearer ${jeton}`, Accept: "application/vnd.vimeo.*+json;version=3.4" },
      signal: AbortSignal.timeout(5_000),
      cache: "no-store",
    });
    if (!reponse.ok) {
      console.error(`[vimeo] vignette refusée pour ${vimeoId} (${reponse.status})`);
      return retenir(null);
    }
    const donnees = vignetteSchema.safeParse(await reponse.json());
    if (!donnees.success) return retenir(null);
    const tailles = donnees.data.pictures.sizes.toSorted((a, b) => a.width - b.width);
    const choisie = tailles.find((t) => t.width >= 1280) ?? tailles.at(-1)!;
    return retenir(choisie.link);
  } catch (erreur) {
    console.error(`[vimeo] API injoignable pour la vignette de ${vimeoId}`, erreur);
    return retenir(null);
  }
}

// Vidéo du compte Vimeo à relier à une leçon (éditeur) : sa durée, et si Vimeo la sert déjà (lien de lecture). Une
// erreur dit à l'admin quoi faire : vidéo introuvable dans le compte, ou Vimeo injoignable.
const infosSchema = z.object({
  duration: z.number().nonnegative().nullish(),
  play: z.object({ hls: z.object({ link: z.url() }).nullish() }).nullish(),
});

export type InfosVimeo = { ok: true; dureeSecondes: number | null; lisible: boolean } | { ok: false; erreur: string };

export async function infosVimeo(vimeoId: string): Promise<InfosVimeo> {
  const jeton = jetonVimeo();
  if (!jeton) return { ok: false, erreur: "Le jeton Vimeo n’est pas réglé sur le serveur (VIMEO_TOKEN)." };
  try {
    const reponse = await fetch(`https://api.vimeo.com/videos/${vimeoId}?fields=duration,play.hls`, {
      headers: { Authorization: `bearer ${jeton}`, Accept: "application/vnd.vimeo.*+json;version=3.4" },
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
    if (reponse.status === 404 || reponse.status === 403) return { ok: false, erreur: "Vimeo ne trouve pas cette vidéo dans votre compte. Vérifiez le lien." };
    if (!reponse.ok) {
      console.error(`[vimeo] informations refusées pour ${vimeoId} (${reponse.status})`);
      return { ok: false, erreur: "Vimeo n’a pas répondu. Réessayez dans un instant." };
    }
    const donnees = infosSchema.safeParse(await reponse.json());
    if (!donnees.success) return { ok: false, erreur: "Vimeo a renvoyé une réponse illisible. Réessayez dans un instant." };
    const duree = donnees.data.duration ? Math.round(donnees.data.duration) : null;
    return { ok: true, dureeSecondes: duree, lisible: Boolean(donnees.data.play?.hls?.link) };
  } catch (erreur) {
    console.error(`[vimeo] API injoignable pour ${vimeoId}`, erreur);
    return { ok: false, erreur: "Vimeo n’a pas répondu. Réessayez dans un instant." };
  }
}

// Chapitres d'une vidéo tels que réglés sur Vimeo (GET /videos/{id}/chapters : titre et début en secondes), pour
// « Reprendre de Vimeo » dans le chapitrage du constructeur. Lecture seule : l'API ne laisse pas la plateforme en
// écrire, les chapitres réglés ici restent dans la leçon. Rangés dans l'ordre du temps, un seul par début.
const chapitresVimeoSchema = z.object({
  data: z.array(z.object({ title: z.string(), timecode: z.number().nonnegative() })),
});

export type ChapitresVimeo = { ok: true; chapitres: { debut: number; titre: string }[] } | { ok: false; erreur: string };

export async function chapitresVimeo(vimeoId: string): Promise<ChapitresVimeo> {
  const jeton = jetonVimeo();
  if (!jeton) return { ok: false, erreur: "Le jeton Vimeo n’est pas réglé sur le serveur (VIMEO_TOKEN)." };
  if (!/^\d+$/.test(vimeoId)) return { ok: false, erreur: "Cette leçon n’a pas de vidéo Vimeo." };
  try {
    const reponse = await fetch(`https://api.vimeo.com/videos/${vimeoId}/chapters?per_page=100&fields=title,timecode`, {
      headers: { Authorization: `bearer ${jeton}`, Accept: "application/vnd.vimeo.*+json;version=3.4" },
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
    if (reponse.status === 404 || reponse.status === 403) return { ok: false, erreur: "Vimeo ne trouve pas cette vidéo dans votre compte." };
    if (!reponse.ok) {
      console.error(`[vimeo] chapitres refusés pour ${vimeoId} (${reponse.status})`);
      return { ok: false, erreur: "Vimeo n’a pas répondu. Réessayez dans un instant." };
    }
    const lu = chapitresVimeoSchema.safeParse(await reponse.json());
    if (!lu.success) return { ok: false, erreur: "Vimeo a renvoyé une réponse illisible. Réessayez dans un instant." };
    const chapitres = lu.data.data
      .map((c) => ({ debut: Math.floor(c.timecode), titre: c.title.trim().slice(0, 120) }))
      .filter((c) => c.titre)
      .sort((a, b) => a.debut - b.debut)
      .filter((c, i, liste) => i === 0 || c.debut !== liste[i - 1]!.debut);
    return { ok: true, chapitres };
  } catch (erreur) {
    console.error(`[vimeo] API injoignable pour les chapitres de ${vimeoId}`, erreur);
    return { ok: false, erreur: "Vimeo n’a pas répondu. Réessayez dans un instant." };
  }
}

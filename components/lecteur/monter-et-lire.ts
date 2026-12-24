"use client";

import type { RefObject } from "react";
import { flushSync } from "react-dom";

// Lecteur monté par un clic (aperçu de l'admin : panneau de la leçon, éditeur vidéo) : la lecture se demande dans le
// geste lui-même. Demandée plus tard (playlist reçue, métadonnées lues), Safari, l'iPhone et les navigateurs stricts la
// refusent avec le son, et le lecteur restait sur son propre bouton : un second clic. Le lecteur se monte donc tout de
// suite (flushSync, qui pose aussi `refVideo`), puis la vidéo est lancée aussitôt : elle part dès que sa playlist
// arrive. Un refus laisse le bouton du lecteur, comme avant.
export function monterEtLire(monter: () => void, video: RefObject<HTMLVideoElement | null>) {
  flushSync(monter);
  video.current?.play().catch((e: unknown) => {
    if (e instanceof DOMException && e.name === "AbortError") return;
    console.error(e);
  });
}

"use client";

import { useEffect } from "react";
import type { ChatEleve } from "@/lib/chat";
import { CLE_IDENTITE_CHAT as CLE_IDENTITE, oublierChat } from "@/components/eleve/chat/oublier-chat";

// Bulle de Chatwoot (lib/chat.ts). Le SDK se charge une fois par page (script `/packs/js/sdk.js` de Chatwoot) et ajoute
// sa bulle et son cadre à <body> : ils survivent aux changements de layout (espace élève ↔ leçon), où ce composant est
// démonté puis remonté. D'où : chargement unique, identité posée à chaque montage (setUser ne refait rien si elle n'a pas
// changé), et bulle cachée au démontage, rendue au montage suivant.
//
// Une autre personne sur le même navigateur : Chatwoot garde la conversation dans ses cookies (cw_*), liés à la page et
// pas au compte. Avant le premier chargement, si l'identité retenue n'est pas celle de l'élève connecté, ces cookies
// sont effacés : il repart d'une conversation à lui. La déconnexion les efface aussi (components/menu-compte.tsx).

type SdkChatwoot = { run: (options: { websiteToken: string; baseUrl: string }) => void };
type ApiChatwoot = {
  hasLoaded?: boolean;
  isOpen?: boolean;
  toggle: (etat: "open" | "close") => void;
  setUser: (identifiant: string, utilisateur: { name?: string; email?: string; identifier_hash?: string }) => void;
  setCustomAttributes: (attributs: Record<string, string>) => void;
  setLocale: (langue: string) => void;
  toggleBubbleVisibility: (etat: "show" | "hide") => void;
};

declare global {
  interface Window {
    chatwootSDK?: SdkChatwoot;
    $chatwoot?: ApiChatwoot;
    chatwootSettings?: Record<string, unknown>;
  }
}

const ID_SCRIPT = "chatwoot-sdk";
// Attributs déjà envoyés pendant cette page : setCustomAttributes écrit à chaque appel, contrairement à setUser.
let attributsEnvoyes: string | null = null;

export function WidgetChat({ url, jeton, identifiant, empreinte, nom, email, attributs }: ChatEleve) {
  const attributsJson = JSON.stringify(attributs);

  useEffect(() => {
    const identifier = () => {
      const api = window.$chatwoot;
      if (!api) return;
      api.setLocale("fr");
      api.setUser(identifiant, { name: nom, email, identifier_hash: empreinte });
      if (attributsEnvoyes !== attributsJson) {
        api.setCustomAttributes(JSON.parse(attributsJson) as Record<string, string>);
        attributsEnvoyes = attributsJson;
      }
      api.toggleBubbleVisibility("show");
    };

    window.addEventListener("chatwoot:ready", identifier);
    if (window.$chatwoot?.hasLoaded) identifier();
    else if (!document.getElementById(ID_SCRIPT)) {
      try {
        if (localStorage.getItem(CLE_IDENTITE) !== identifiant) {
          oublierChat();
          localStorage.setItem(CLE_IDENTITE, identifiant);
        }
      } catch {
        // Stockage refusé (navigation privée stricte) : les cookies de Chatwoot restent, la conversation aussi
      }
      window.chatwootSettings = {
        locale: "fr",
        position: "right",
        type: "standard",
        darkMode: "auto",
        useBrowserLanguage: false,
      };
      const script = document.createElement("script");
      script.id = ID_SCRIPT;
      script.src = `${url}/packs/js/sdk.js`;
      script.async = true;
      script.onload = () => window.chatwootSDK?.run({ websiteToken: jeton, baseUrl: url });
      document.body.appendChild(script);
    }

    return () => {
      window.removeEventListener("chatwoot:ready", identifier);
      window.$chatwoot?.toggleBubbleVisibility("hide");
    };
  }, [url, jeton, identifiant, empreinte, nom, email, attributsJson]);

  return null;
}

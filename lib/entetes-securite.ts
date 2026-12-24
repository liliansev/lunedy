// En-têtes de sécurité des pages, posés par proxy.ts : ils dépendent de CHATWOOT_URL, connue au démarrage du serveur et
// pas à la construction de l'image. Les en-têtes qui ne dépendent de rien sont dans next.config.ts, sur toute réponse.
// Sans jeton (« nonce ») dans les scripts : il faudrait calculer chaque page à la demande, alors que leur coquille est
// prérendue. `script-src` garde donc 'unsafe-inline' ; la règle ferme le reste : script d'un autre site, <base> et
// formulaire détournés, objets et cadres étrangers.
// `local` : application servie en http (développement, démo), avec ses faux services et le rechargement à chaud.
export function politiqueContenu({ chat, local = false }: { chat: string | null; local?: boolean }) {
  const http = local ? "http:" : null;
  const regles: [string, ...(string | null)[]][] = [
    ["default-src", "'self'"],
    // 'unsafe-eval' : les bacs à sable évaluent le code de l'élève dans un Worker né d'un Blob, qui hérite de cette
    // règle (lib/bac-a-sable/execution.ts)
    ["script-src", "'self'", "'unsafe-inline'", "'unsafe-eval'", chat],
    // Bacs à sable et découpage des vidéos (hls.js)
    ["worker-src", "'self'", "blob:"],
    ["style-src", "'self'", "'unsafe-inline'", chat],
    ["font-src", "'self'", "data:", chat],
    // Images des leçons et vidéos : R2, Vimeo, ou une adresse collée dans le texte
    ["img-src", "'self'", "data:", "blob:", "https:", http],
    ["media-src", "'self'", "data:", "blob:", "https:", http],
    // Le bac à sable « http » appelle l'API que l'élève choisit
    ["connect-src", "'self'", "data:", "blob:", "https:", http, local ? "ws:" : null],
    ["frame-src", "'self'", chat],
    ["object-src", "'none'"],
    ["base-uri", "'self'"],
    ["form-action", "'self'"],
    ["frame-ancestors", "'self'"],
  ];
  return regles.map((regle) => regle.filter(Boolean).join(" ")).join("; ");
}

// Capteurs et paiement du navigateur : la plateforme ne s'en sert pas. Micro et caméra restent ouverts au cadre du chat ;
// un cadre ne les reçoit que si la page les a aussi, d'où `self`.
export function permissions(chat: string | null) {
  const duChat = chat ? `(self "${chat}")` : "()";
  return `geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), camera=${duChat}, microphone=${duChat}`;
}

export function origineDuChat(adresse = process.env.CHATWOOT_URL): string | null {
  const url = adresse?.trim();
  return url && URL.canParse(url) ? new URL(url).origin : null;
}

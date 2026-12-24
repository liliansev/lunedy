// Adresses IP que l'action « appeler une URL » des automatisations refuse (protection SSRF, lib/webhook-automatisation.ts) :
// bouclage, réseaux privés, lien local, partage d'opérateur, multidiffusion, réservées, documentation. Pur (sans `node:net`) :
// sert aussi au formulaire, pour refuser tout de suite une adresse écrite en chiffres.

// IPv4 en quatre octets, null si la chaîne n'en est pas une (pas de forme abrégée ni octale).
function octetsIpv4(ip: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (!m) return null;
  const o = m.slice(1).map(Number);
  return o.every((n) => n >= 0 && n <= 255) ? o : null;
}

function ipv4Refusee([a, b, c]: number[]) {
  return (
    a === 0 || // « ce réseau »
    a === 10 ||
    (a === 100 && b >= 64 && b <= 127) || // partage d'opérateur (CGNAT)
    a === 127 ||
    (a === 169 && b === 254) || // lien local (métadonnées des hébergeurs)
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) || // bancs d'essai
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) ||
    a >= 224 // multidiffusion, réservées, diffusion
  );
}

// IPv6 en huit groupes de 16 bits (forme « :: » et IPv4 en fin acceptées), null si la chaîne n'en est pas une.
function groupesIpv6(brute: string): number[] | null {
  let ip = brute.replace(/^\[|\]$/g, "").split("%")[0]!.toLowerCase();
  if (!ip.includes(":")) return null;
  // IPv4 en fin (::ffff:10.0.0.1) : deux groupes
  const v4 = /:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(ip);
  if (v4) {
    const o = octetsIpv4(v4[1]!);
    if (!o) return null;
    ip = `${ip.slice(0, v4.index)}:${((o[0]! << 8) | o[1]!).toString(16)}:${((o[2]! << 8) | o[3]!).toString(16)}`;
  }
  const morceaux = ip.split("::");
  if (morceaux.length > 2) return null;
  const lire = (s: string) => (s ? s.split(":") : []);
  const debut = lire(morceaux[0]!);
  const fin = morceaux.length === 2 ? lire(morceaux[1]!) : [];
  const manquants = 8 - debut.length - fin.length;
  if (morceaux.length === 1 ? debut.length !== 8 : manquants < 1) return null;
  const tous = [...debut, ...Array(morceaux.length === 2 ? manquants : 0).fill("0"), ...fin];
  if (!tous.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return null;
  return tous.map((g) => parseInt(g, 16));
}

// Vrai pour une adresse IP (v4 ou v6) qu'un appel sortant ne doit jamais joindre ; faux pour une adresse publique, et
// pour ce qui n'est pas une adresse IP (un nom se vérifie après résolution).
export function adresseIpRefusee(ip: string): boolean {
  const v4 = octetsIpv4(ip);
  if (v4) return ipv4Refusee(v4);
  const g = groupesIpv6(ip);
  if (!g) return false;
  const nul = g.slice(0, 6).every((x) => x === 0);
  // :: et ::1, puis IPv4 compatible ou projetée (::a.b.c.d, ::ffff:a.b.c.d) et traduction NAT64 (64:ff9b::/96) : l'IPv4
  // embarquée décide
  if (nul && g[6] === 0 && (g[7] === 0 || g[7] === 1)) return true;
  const embarquee = [g[6]! >> 8, g[6]! & 0xff, g[7]! >> 8, g[7]! & 0xff];
  if (nul || (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) || (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0))) {
    return ipv4Refusee(embarquee);
  }
  return (
    (g[0]! & 0xfe00) === 0xfc00 || // adresses locales uniques (fc00::/7)
    (g[0]! & 0xffc0) === 0xfe80 || // lien local (fe80::/10)
    (g[0]! & 0xffc0) === 0xfec0 || // site local, obsolète (fec0::/10)
    (g[0]! & 0xff00) === 0xff00 || // multidiffusion
    (g[0] === 0x2001 && g[1] === 0xdb8) // documentation
  );
}

// Noms d'hôte qui ne désignent jamais un service public.
export const hoteLocal = (hote: string) => /(^|\.)(localhost|local|internal|intranet|lan|home|corp|localdomain)\.?$/i.test(hote) || !hote.includes(".");

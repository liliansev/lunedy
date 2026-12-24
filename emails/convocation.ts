import { bloc, enveloppe, fr, piedTexte } from "@/emails/enveloppe";
import { guillemets } from "@/lib/typographie";

// Convocation à une session de formation (pack Qualiopi) : dates, horaires, lieu ou lien de connexion, référents, et le
// lien vers l'espace du stagiaire, où la convocation se télécharge en PDF avec le livret d'accueil et le règlement.

export type DonneesEmailConvocation = {
  prenom?: string;
  organisme: string;
  formation: string;
  session: string;
  // « du 1er décembre 2026 au 12 décembre 2026 »
  dates: string;
  horaires: string | null;
  // « À distance », « En présentiel, 12 rue … »
  lieu: string;
  lienVisio: string | null;
  // Réunions qui ont leur propre lien, par créneau (« mardi 5 janvier 2027, 9:00 à 12:30 »)
  reunions: { quand: string; salles: { libelle: string; url: string }[] }[];
  // Référents à joindre : « Référent handicap : Nom, adresse »
  contacts: string[];
  accueilALire: boolean;
  url: string;
};

export function emailConvocation(d: DonneesEmailConvocation) {
  const salut = d.prenom ? `Bonjour ${d.prenom},` : "Bonjour,";
  const titre = guillemets(d.formation);
  const sujet = fr(`Convocation : formation ${titre}`);
  // La session est nommée une fois, en titre de l'encadré qui donne ses dates, ses horaires et son lieu
  const intro = `${d.organisme} a le plaisir de vous convoquer à la formation ${titre}.`;
  const dates = d.dates.charAt(0).toUpperCase() + d.dates.slice(1);
  // « 16 h », « 30 min » saisis avec une espace ordinaire : insécable, l'unité ne part pas seule à la ligne
  const horaires = d.horaires?.replace(/(\d) (h|min)\b/g, "$1\u00a0$2");
  const quand = [dates, horaires ? `Horaires : ${horaires}` : null, d.lieu].filter((l): l is string => Boolean(l));
  const visio = d.lienVisio ? { libelle: "Classe virtuelle :", texte: "Rejoindre la classe virtuelle", url: d.lienVisio } : undefined;
  const accueil = d.accueilALire
    ? "Avant le début, lisez et acceptez le livret d’accueil et le règlement intérieur dans votre espace : votre convocation y est aussi, à télécharger."
    : "Votre convocation est à télécharger dans votre espace de formation.";
  const handicap =
    "Besoin d’un aménagement (situation de handicap, contrainte particulière) ? Dites-le au référent handicap avant la formation : nous adapterons ce qui peut l’être.";
  const pourquoi = "Vous recevez ce message à la suite de votre inscription à une session de formation.";

  const corps = [
    bloc.salut(salut),
    bloc.paragraphe(intro),
    bloc.encadre(d.session, quand, visio),
    ...d.reunions.flatMap((r) => r.salles.map((s) => bloc.encadre(r.quand, [], { texte: `Rejoindre la classe virtuelle (${s.libelle})`, url: s.url }))),
    bloc.paragraphe(accueil),
    bloc.bouton("Ouvrir mon espace", d.url),
    d.contacts.length ? bloc.note(d.contacts, undefined, "Vos contacts") : "",
    bloc.note(handicap),
  ]
    .filter(Boolean)
    .join("\n");
  const html = enveloppe({ sujet, apercu: intro, corps, raison: pourquoi });
  const texte = [
    fr(salut),
    fr(intro),
    [fr(d.session), ...quand.map(fr), visio ? `${fr(visio.libelle)} ${visio.url}` : null].filter(Boolean).join("\n"),
    ...d.reunions.map((r) => [fr(r.quand), ...r.salles.map((s) => `${fr(`${s.libelle} :`)} ${s.url}`)].join("\n")),
    fr(accueil),
    `${fr("Ouvrir mon espace :")}\n${d.url}`,
    d.contacts.length ? ["Vos contacts", ...d.contacts].map(fr).join("\n") : null,
    fr(handicap),
    piedTexte(pourquoi),
  ]
    .filter(Boolean)
    .join("\n\n");
  return { sujet, html, texte };
}

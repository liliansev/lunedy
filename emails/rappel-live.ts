import { bloc, enveloppe, fr, piedTexte } from "@/emails/enveloppe";
import { guillemets, INSECABLE } from "@/lib/typographie";

// L'heure s'écrit « 18:30 », comme dans l'application (components/evenements/dates.ts) ; une heure reçue à
// l'ancienne (« 18h30 ») est réécrite, pour que l'e-mail et la page Lives disent la même chose.
const heureCommeLApplication = (heure: string) => heure.trim().replace(/^(\d{1,2})\s*h\s*(\d{2})$/i, (_, h: string, m: string) => `${h.padStart(2, "0")}:${m}`);

// Rappel demandé par l'élève (« Me rappeler ») : le live dans un encadré (titre, jour et heure de Paris), un bouton
// « Mes lives », le mot de la navigation de l'espace.
// Le lien de la visio n'y figure pas : il n'apparaît dans l'espace que 15 minutes avant le début.
// « Lien de la visio » pour un live, « lien de connexion » pour entrer dans l'espace (revue E-44).
export function emailRappelLive({ prenom, titre, jour, heure: heureRecue, url }: { prenom?: string; titre: string; jour: string; heure: string; url: string }) {
  const heure = heureCommeLApplication(heureRecue);
  const salut = prenom ? `Bonjour ${prenom},` : "Bonjour,";
  const live = guillemets(titre);
  const sujet = fr(`Rappel : ${live} ${jour} à ${heure}`);
  const intro = `Le live ${live} commence ${jour} à ${heure}, heure de Paris.`;
  const suite = `Le lien de la visio apparaît dans votre espace 15${INSECABLE}minutes avant le début.`;
  const pourquoi = "Vous recevez ce message parce que vous avez demandé un rappel pour ce live sur votre espace de formation.";
  // Le live dans un encadré (titre, puis le moment) : l'élève le reconnaît d'un coup d'œil.
  const quand = `${jour} à ${heure}, heure de Paris`;
  const corps = [
    bloc.salut(salut),
    bloc.paragraphe("Le live pour lequel vous avez demandé un rappel commence bientôt :", 12),
    bloc.encadre(titre, quand.charAt(0).toUpperCase() + quand.slice(1)),
    bloc.paragraphe(suite, 20),
    bloc.bouton("Mes lives", url),
  ].join("\n");
  const html = enveloppe({ sujet, apercu: intro, corps, raison: pourquoi });
  const texte = [fr(salut), `${fr(intro)}\n${fr(suite)}`, `${fr("Mes lives :")}\n${url}`, piedTexte(pourquoi)].join("\n\n");
  return { sujet, html, texte };
}

import "server-only";
import { Document, renderToBuffer, View } from "@react-pdf/renderer";
import { LIBELLES_MODALITE, type Organisme } from "@/lib/validations/qualiopi";
import { Champ, PageDocument, Puce, styles, T } from "./commun";
import type { ContexteInscription } from "./donnees";
import type { ReunionStagiaire } from "@/lib/qualiopi/salles";
import { aujourdhuiIso, blocsMarkdown, heures, jourLong, nomFichier, plageJour } from "./format";

// Convocation à une session (pack Qualiopi, indicateur 9 : information du stagiaire sur les conditions de déroulement) :
// dates, horaires, lieu ou lien de connexion, programme résumé (modules publiés), matériel, contacts des référents dont le
// référent handicap, livret d'accueil et règlement intérieur à lire, accessibilité.

// `reunions` : créneaux qui ont leurs propres salles de réunion (lib/qualiopi/salles.ts)
export type InfosConvocation = { espace: string; accueil: boolean; reunions: ReunionStagiaire[] };

// « Référent handicap : Nom (adresse) » pour chaque référent renseigné
export function contactsReferents(o: Organisme) {
  return [
    { libelle: "Référent pédagogique", r: o.referentPedagogique },
    { libelle: "Référent administratif", r: o.referentAdministratif },
    { libelle: "Référent handicap", r: o.referentHandicap },
  ].flatMap(({ libelle, r }) => (r?.nom || r?.email ? [`${libelle} : ${[r.nom, r.email].filter(Boolean).join(", ")}`] : []));
}

const MATERIEL = {
  DISTANCIEL: "un ordinateur avec une connexion Internet et un navigateur récent ; un micro et une caméra pour les classes virtuelles.",
  MIXTE:
    "un ordinateur avec une connexion Internet et un navigateur récent pour les leçons à distance et les classes virtuelles ; de quoi prendre des notes en salle.",
  PRESENTIEL: "de quoi prendre des notes ; un ordinateur portable si le programme le demande.",
} as const;

function Convocation({ ctx, infos, maintenant }: { ctx: ContexteInscription; infos: InfosConvocation; maintenant: Date }) {
  const { organisme, inscription: i, fiche } = ctx;
  const { session } = i;
  const duree = session.dureeHeures ?? fiche.dureeHeures ?? null;
  const distance = session.modalite !== "PRESENTIEL";
  const contacts = contactsReferents(organisme);
  const joindre = [organisme.telephone, organisme.email].filter(Boolean).join(", ");
  const accessibilite = blocsMarkdown(fiche.accessibilite);
  const prenom = i.user.name.trim().split(/\s+/)[0];

  return (
    <Document title={`Convocation, ${i.user.name}`} author={organisme.raisonSociale} language="fr-FR">
      <PageDocument organisme={organisme} edite={`Convocation éditée le ${jourLong(maintenant)}.`} droite={`${i.user.name}\n${i.user.email}`}>
        <T style={styles.titre}>CONVOCATION</T>
        <T style={styles.sousTitre}>{session.formation.titre}</T>

        <T style={styles.paragraphe}>
          {`${prenom ? `Bonjour ${prenom}, ` : ""}${organisme.raisonSociale} a le plaisir de vous convoquer à la formation « ${session.formation.titre} », session « ${session.nom} ».`}
        </T>

        <View style={[styles.encart, { marginTop: 4 }]}>
          <Champ libelle="Dates" valeur={`du ${jourLong(session.debut)} au ${jourLong(session.fin)}`} />
          <Champ libelle="Horaires" valeur={session.horaires ?? "précisés par votre formateur"} />
          {duree !== null ? <Champ libelle="Durée" valeur={heures(duree)} /> : null}
          <Champ libelle="Modalité" valeur={LIBELLES_MODALITE[session.modalite]} />
          {session.modalite !== "DISTANCIEL" ? <Champ libelle="Lieu" valeur={session.lieu ?? "communiqué par l’organisme"} /> : null}
          {distance ? <Champ libelle="Classe virtuelle" valeur={session.lienVisio ?? "lien envoyé avant chaque classe"} /> : null}
          {session.formateurNom ? <Champ libelle="Formateur" valeur={session.formateurNom} /> : null}
          <Champ
            libelle="Programme"
            valeur={session.formation.modules.length ? session.formation.modules.map((m) => m.titre).join(" ; ") : "détaillé dans votre espace de formation"}
          />
        </View>

        {infos.reunions.length ? (
          <View style={styles.section}>
            <T style={styles.sectionTitre}>Vos réunions en ligne</T>
            {infos.reunions.flatMap((r) =>
              r.salles.map((s) => (
                <Puce
                  key={`${r.debut.toISOString()}-${s.url}`}
                >{`${[plageJour(r.debut, r.fin), r.intitule, s.libelle].filter(Boolean).join(", ")} : ${s.url}`}</Puce>
              )),
            )}
          </View>
        ) : null}

        <View style={styles.section}>
          <T style={styles.sectionTitre}>Avant de commencer</T>
          {infos.accueil ? (
            <Puce>{`Lisez et acceptez le livret d’accueil et le règlement intérieur dans votre espace de formation : ${infos.espace}`}</Puce>
          ) : (
            <Puce>{`Votre espace de formation : ${infos.espace}`}</Puce>
          )}
          <Puce>Répondez aux questionnaires d’entrée (recueil de vos besoins, évaluation de positionnement) s’ils vous sont proposés.</Puce>
          <Puce>{`Matériel : ${MATERIEL[session.modalite]}`}</Puce>
          <Puce>Pensez à signer la feuille d’émargement à chaque classe : elle atteste votre présence.</Puce>
        </View>

        <View style={styles.section}>
          <T style={styles.sectionTitre}>Accessibilité et aménagements</T>
          {accessibilite.map((b, n) =>
            b.puce ? (
              <Puce key={n}>{b.texte}</Puce>
            ) : (
              <T key={n} style={styles.paragraphe}>
                {b.texte}
              </T>
            ),
          )}
          {accessibilite.length ? null : (
            <T style={styles.paragraphe}>Un besoin d’aménagement (handicap, contrainte particulière) ? Signalez-le au référent handicap avant la formation.</T>
          )}
        </View>

        <View style={styles.section} wrap={false}>
          <T style={styles.sectionTitre}>Vos contacts</T>
          {contacts.length ? contacts.map((c) => <Puce key={c}>{c}</Puce>) : null}
          {joindre ? <Puce>{`${organisme.raisonSociale} : ${joindre}`}</Puce> : null}
          {!contacts.length && !joindre ? <T style={styles.doux}>Répondez à l’e-mail de convocation pour joindre l’organisme.</T> : null}
        </View>
      </PageDocument>
    </Document>
  );
}

export async function pdfConvocation(ctx: ContexteInscription, infos: InfosConvocation, maintenant = new Date()) {
  const buffer = await renderToBuffer(<Convocation ctx={ctx} infos={infos} maintenant={maintenant} />);
  const fichier = `${nomFichier("convocation", ctx.inscription.user.name, aujourdhuiIso(maintenant))}.pdf`;
  return { buffer, fichier };
}

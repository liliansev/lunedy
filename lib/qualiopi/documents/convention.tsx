import "server-only";
import { Document, renderToBuffer, Text, View } from "@react-pdf/renderer";
import { Children, type ReactNode } from "react";
import {
  LIBELLES_FINANCEMENT,
  LIBELLES_MENTION_TVA,
  LIBELLES_MODALITE,
  type ModeleConvention,
  modeleConvention,
  type Organisme,
  TAUX_TVA_NORMAL,
} from "@/lib/validations/qualiopi";
import { adresseOrganisme, Champ, PageDocument, Puce, styles, T } from "./commun";
import type { ContexteInscription } from "./donnees";
import { aujourdhuiIso, blocsMarkdown, euros, heures, jourLong, nombre, nomFichier } from "./format";

// Convention ou contrat de formation professionnelle d'une inscription, un seul générateur qui choisit le modèle :
// - convention (article L6353-1 et D6353-1 du Code du travail) quand un acheteur personne morale paie : entreprise,
//   OPCO (l'entreprise signe, l'opérateur prend en charge), France Travail, ou autre financeur nommé ;
// - contrat (articles L6353-3 à L6353-7) quand une personne physique se forme à titre individuel et à ses frais :
//   financement personnel, ou stagiaire classé « particulier » sans autre financeur ;
// - rien pour le CPF : les conditions générales d'utilisation de Mon Compte Formation tiennent lieu de convention
//   (article D6353-1, III).
// Contenu de D6353-1 (I) : intitulé, objectif et contenu de l'action, moyens prévus, durée et période de réalisation,
// part à distance, modalités de déroulement, de suivi et de sanction, prix et modalités de règlement. Contenu de
// L6353-4 pour le contrat : nature, durée, programme, objectif, effectif ; niveau de connaissances préalable ; modalités,
// moyens, contrôle des connaissances et sanction ; diplômes, titres ou références des formateurs ; modalités de paiement
// et conditions financières en cas de cessation anticipée ou d'abandon. Délai de rétractation de 10 jours (L6353-5),
// aucun paiement avant son terme et 30 % au plus ensuite (L6353-6), rupture pour force majeure (L6353-7).

type Inscription = ContexteInscription["inscription"];
export { modeleConvention };

// Ce qui manque pour éditer le document (en plus de l'identité de l'organisme, vérifiée par l'appelant)
export function manquesConvention(ctx: ContexteInscription): string[] {
  const { inscription: i, organisme } = ctx;
  const manques: string[] = [];
  if (i.tarifCentimes === null) manques.push("le tarif du stagiaire");
  if (!organisme.mentionTva) manques.push("la mention de TVA de l’organisme");
  if (modeleConvention(i) === "convention" && i.financement !== "FRANCE_TRAVAIL" && !i.entreprise) manques.push("la raison sociale de l’entreprise");
  return manques;
}

// Prix : TTC saisi ; hors taxes égal au TTC sans TVA facturée (exonération, franchise), sinon TTC / 1,2
export function prix(tarifCentimes: number, mention: Organisme["mentionTva"]) {
  const ht = mention === "assujetti" ? Math.round(tarifCentimes / (1 + TAUX_TVA_NORMAL)) : tarifCentimes;
  return { ttc: tarifCentimes, ht, tva: tarifCentimes - ht };
}

// Un article : son titre ne reste jamais seul en bas de page (il part avec le premier bloc qui le suit)
function Article({ numero, titre, children }: { numero: number; titre: string; children: ReactNode }) {
  const [premier, ...suite] = Children.toArray(children);
  return (
    <View style={styles.section}>
      <View wrap={false}>
        <T style={styles.sectionTitre}>{`Article ${numero} · ${titre}`}</T>
        {premier}
      </View>
      {suite}
    </View>
  );
}

function Blocs({ md, vide }: { md: string | null | undefined; vide: string }) {
  const blocs = blocsMarkdown(md);
  if (!blocs.length) return <T style={styles.doux}>{vide}</T>;
  return (
    <>
      {blocs.map((b, i) =>
        b.puce ? (
          <Puce key={i}>{b.texte}</Puce>
        ) : (
          <T key={i} style={styles.paragraphe}>
            {b.texte}
          </T>
        ),
      )}
    </>
  );
}

function Para({ children }: { children: ReactNode }) {
  return <T style={styles.paragraphe}>{children}</T>;
}

const partDistance = (modalite: Inscription["session"]["modalite"]) =>
  modalite === "DISTANCIEL"
    ? "La totalité de l’action se déroule à distance."
    : modalite === "MIXTE"
      ? "Une partie de l’action se déroule à distance, sur la plateforme de formation et en classe virtuelle, selon le programme."
      : "L’action se déroule en présentiel ; aucune partie n’est dispensée à distance.";

// Signataire désigné quand le document part à signer en ligne : les cadres renvoient alors à la page de signatures jointe
export type SignataireEnLigne = { nom: string; qualite: string | null };
const nomQualite = (s: SignataireEnLigne) => [s.nom, s.qualite].filter(Boolean).join(", ");
const EN_LIGNE = "Signature électronique : voir la dernière page";

function Signatures({
  gauche,
  droite,
  ville,
  maintenant,
  enLigne,
}: {
  gauche: string[];
  droite: string[];
  ville: string;
  maintenant: Date;
  enLigne?: SignataireEnLigne;
}) {
  return (
    <View wrap={false} style={{ marginTop: 18 }}>
      <Text style={{ marginBottom: 10 }}>
        <T>{enLigne ? "Document établi pour signature électronique, à " : "Fait en deux exemplaires originaux, à "}</T>
        <T style={styles.gras}>{ville}</T>
        <T>, le </T>
        <T style={styles.gras}>{jourLong(maintenant)}</T>
        <T>.</T>
      </Text>
      <View style={{ flexDirection: "row", gap: 16 }}>
        {[gauche, droite].map((lignes, n) => (
          <View key={n} style={[styles.cadre, { flex: 1, height: 110 }]}>
            {lignes.map((l, i) => (
              <T key={l} style={i === 0 ? styles.gras : [styles.petit, styles.doux]}>
                {l}
              </T>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

function ContenuCommun({ ctx, debut }: { ctx: ContexteInscription; debut: number }) {
  const { inscription, fiche } = ctx;
  const { session } = inscription;
  const modules = session.formation.modules;
  const duree = session.dureeHeures ?? fiche.dureeHeures ?? null;
  const lieu = session.lieu ?? (session.modalite === "DISTANCIEL" ? "À distance" : "communiqué dans la convocation");
  return (
    <>
      <Article numero={debut} titre="Objet, intitulé et objectifs">
        <Para>
          L’organisme de formation organise l’action de formation (article L6313-1 du Code du travail) intitulée « {session.formation.titre} », session «{" "}
          {session.nom} ».
        </Para>
        <T style={[styles.semi, { marginBottom: 3 }]}>Objectifs</T>
        <Blocs md={fiche.objectifs} vide="Objectifs non renseignés dans la fiche de la formation." />
        {fiche.publicVise ? (
          <>
            <T style={[styles.semi, { marginBottom: 3, marginTop: 4 }]}>Public visé</T>
            <Blocs md={fiche.publicVise} vide="" />
          </>
        ) : null}
      </Article>

      <Article numero={debut + 1} titre="Prérequis et programme">
        <T style={[styles.semi, { marginBottom: 3 }]}>Niveau de connaissances préalable requis</T>
        <Blocs md={fiche.prerequis} vide="Aucun prérequis indiqué dans la fiche de la formation." />
        <T style={[styles.semi, { marginBottom: 3, marginTop: 4 }]}>Programme</T>
        {modules.length ? modules.map((m, i) => <Puce key={i}>{m.titre}</Puce>) : <T style={styles.doux}>Programme non encore publié.</T>}
      </Article>

      <Article numero={debut + 2} titre="Durée, dates, lieu et effectif">
        <View style={styles.encart}>
          <Champ libelle="Durée" valeur={duree !== null ? heures(duree) : "non renseignée"} />
          <Champ libelle="Dates" valeur={`du ${jourLong(session.debut)} au ${jourLong(session.fin)}`} />
          <Champ libelle="Horaires" valeur={session.horaires ?? "communiqués dans la convocation"} />
          <Champ libelle="Modalité" valeur={LIBELLES_MODALITE[session.modalite]} />
          <Champ libelle="Lieu" valeur={lieu} />
          <Champ
            libelle="Effectif de la session"
            valeur={`${nombre(session._count.inscriptions)} ${session._count.inscriptions > 1 ? "stagiaires" : "stagiaire"}`}
          />
        </View>
        <T style={[styles.petit, styles.doux, { marginTop: 4 }]}>{partDistance(session.modalite)}</T>
      </Article>

      <Article numero={debut + 3} titre="Moyens pédagogiques, techniques et d’encadrement">
        <Blocs md={fiche.methodes} vide="Méthodes et moyens pédagogiques non renseignés dans la fiche de la formation." />
        <Para>
          Les leçons sont accessibles sur la plateforme de formation de l’organisme, avec un compte personnel du stagiaire.
          {session.formateurNom ? ` Formation animée par ${session.formateurNom}.` : ""}
          {ctx.organisme.referentPedagogique?.nom ? ` Référent pédagogique : ${ctx.organisme.referentPedagogique.nom}.` : ""}
        </Para>
        {fiche.accessibilite ? (
          <>
            <T style={[styles.semi, { marginBottom: 3 }]}>Accessibilité</T>
            <Blocs md={fiche.accessibilite} vide="" />
          </>
        ) : null}
      </Article>

      <Article numero={debut + 4} titre="Suivi, évaluation et sanction">
        <Para>
          L’exécution de l’action est suivie par les feuilles d’émargement signées à chaque créneau de classe et le relevé du temps passé sur les leçons à
          distance. Les acquis sont évalués à l’entrée et à la sortie de la formation.
        </Para>
        <Blocs md={fiche.modalitesEvaluation} vide="" />
        <Para>
          À l’issue de la formation, l’organisme remet au stagiaire une attestation de fin de formation (article L6353-1 du Code du travail) et un certificat de
          réalisation.{fiche.certification ? ` La formation prépare à la certification : ${fiche.certification}.` : ""}
        </Para>
      </Article>
    </>
  );
}

function Prix({ ctx, numero, contrat }: { ctx: ContexteInscription; numero: number; contrat: boolean }) {
  const { inscription: i, organisme } = ctx;
  const p = prix(i.tarifCentimes ?? 0, organisme.mentionTva);
  return (
    <Article numero={numero} titre="Prix et modalités de règlement">
      <View style={styles.encart}>
        {organisme.mentionTva === "assujetti" ? (
          <>
            <Champ libelle="Prix hors taxes" valeur={euros(p.ht)} />
            <Champ libelle="TVA (20 %)" valeur={euros(p.tva)} />
          </>
        ) : null}
        <Champ libelle="Prix toutes taxes comprises" valeur={euros(p.ttc)} />
        {organisme.mentionTva && organisme.mentionTva !== "assujetti" ? <Champ libelle="TVA" valeur={LIBELLES_MENTION_TVA[organisme.mentionTva]} /> : null}
        {!contrat ? (
          <Champ libelle="Financement" valeur={`${LIBELLES_FINANCEMENT[i.financement]}${i.numeroDossier ? `, dossier n° ${i.numeroDossier}` : ""}`} />
        ) : null}
      </View>
      {contrat ? (
        <>
          <Para>
            Aucune somme ne peut être exigée du stagiaire avant l’expiration du délai de rétractation. À son expiration, le stagiaire verse un acompte qui ne
            peut dépasser 30 % du prix convenu ; le solde est échelonné au fur et à mesure du déroulement de la formation (article L6353-6 du Code du travail).
          </Para>
          {organisme.conditionsReglement ? <Blocs md={organisme.conditionsReglement} vide="" /> : null}
        </>
      ) : (
        <>
          {i.financement === "OPCO" ? (
            <Para>
              L’entreprise demande la prise en charge à son opérateur de compétences avant le début de la formation ; la part que l’opérateur ne prend pas en
              charge reste due par l’entreprise.
            </Para>
          ) : null}
          <Blocs md={organisme.conditionsReglement} vide="Le règlement intervient à réception de la facture." />
        </>
      )}
    </Article>
  );
}

function Convention({ ctx, maintenant, enLigne }: { ctx: ContexteInscription; maintenant: Date; enLigne?: SignataireEnLigne }) {
  const { organisme, inscription: i } = ctx;
  const representant = [organisme.representantNom, organisme.representantQualite].filter(Boolean).join(", ");
  const acheteur = i.entreprise ?? (i.financement === "FRANCE_TRAVAIL" ? "France Travail" : "");
  return (
    <Document title={`Convention de formation, ${i.user.name}`} author={organisme.raisonSociale} language="fr-FR">
      <PageDocument organisme={organisme} edite={`Convention éditée le ${jourLong(maintenant)}.`}>
        <T style={styles.titre}>CONVENTION DE FORMATION PROFESSIONNELLE</T>
        <T style={styles.sousTitre}>Articles L6353-1 et D6353-1 du Code du travail</T>

        <T style={[styles.semi, { marginBottom: 4 }]}>Entre les soussignés</T>
        <View style={[styles.encart, { marginBottom: 6 }]}>
          <T style={styles.gras}>{organisme.raisonSociale}</T>
          <T>{adresseOrganisme(organisme)}</T>
          <T>
            {[organisme.siret ? `SIRET ${organisme.siret}` : null, organisme.nda ? `déclaration d’activité n° ${organisme.nda}` : null]
              .filter(Boolean)
              .join(", ")}
          </T>
          <T>Représenté par {representant}, ci-après « l’organisme de formation »,</T>
        </View>
        <T style={{ marginBottom: 4 }}>et</T>
        <View style={styles.encart}>
          <T style={styles.gras}>{acheteur}</T>
          {i.entrepriseAdresse ? <T>{i.entrepriseAdresse}</T> : null}
          {i.entrepriseSiret ? <T>SIRET {i.entrepriseSiret}</T> : null}
          <T>
            {i.entrepriseContact ? `Représentée par ${i.entrepriseContact}, ` : ""}ci-après « {i.entreprise ? "l’entreprise" : "le financeur"} »,
          </T>
        </View>
        <Para>
          {"\n"}est conclue la convention suivante, pour la formation de : {i.user.name}
          {i.entreprise && i.financement !== "FRANCE_TRAVAIL" ? `, salarié(e) de l’entreprise` : ""}.
        </Para>

        <ContenuCommun ctx={ctx} debut={1} />
        <Prix ctx={ctx} numero={6} contrat={false} />

        <Article numero={7} titre="Inexécution, absence ou abandon">
          <Para>
            En cas d’inexécution totale ou partielle de l’action de formation, l’organisme rembourse les sommes indûment perçues de ce fait (article L6354-1 du
            Code du travail). Seules les heures réellement suivies par le stagiaire, attestées par le certificat de réalisation, sont dues au titre de la
            formation professionnelle.
          </Para>
        </Article>

        <Article numero={8} titre="Différends">
          <Para>
            Les parties recherchent d’abord une solution amiable. À défaut, le litige est porté devant le tribunal compétent du siège de l’organisme de
            formation.
          </Para>
        </Article>

        <Signatures
          ville={organisme.ville ?? ""}
          maintenant={maintenant}
          enLigne={enLigne}
          gauche={[
            i.entreprise ? "Pour l’entreprise" : "Pour le financeur",
            enLigne ? nomQualite(enLigne) : (i.entrepriseContact ?? "Nom et qualité du signataire"),
            enLigne ? EN_LIGNE : "Cachet et signature",
          ]}
          droite={["Pour l’organisme de formation", representant, enLigne ? EN_LIGNE : "Cachet et signature"]}
        />
      </PageDocument>
    </Document>
  );
}

function Contrat({ ctx, maintenant, enLigne }: { ctx: ContexteInscription; maintenant: Date; enLigne?: SignataireEnLigne }) {
  const { organisme, inscription: i } = ctx;
  const representant = [organisme.representantNom, organisme.representantQualite].filter(Boolean).join(", ");
  return (
    <Document title={`Contrat de formation, ${i.user.name}`} author={organisme.raisonSociale} language="fr-FR">
      <PageDocument organisme={organisme} edite={`Contrat édité le ${jourLong(maintenant)}.`}>
        <T style={styles.titre}>CONTRAT DE FORMATION PROFESSIONNELLE</T>
        <T style={styles.sousTitre}>Articles L6353-3 à L6353-7 du Code du travail</T>

        <T style={[styles.semi, { marginBottom: 4 }]}>Entre les soussignés</T>
        <View style={[styles.encart, { marginBottom: 6 }]}>
          <T style={styles.gras}>{organisme.raisonSociale}</T>
          <T>{adresseOrganisme(organisme)}</T>
          <T>
            {[organisme.siret ? `SIRET ${organisme.siret}` : null, organisme.nda ? `déclaration d’activité n° ${organisme.nda}` : null]
              .filter(Boolean)
              .join(", ")}
          </T>
          <T>Représenté par {representant}, ci-après « l’organisme de formation »,</T>
        </View>
        <T style={{ marginBottom: 4 }}>et</T>
        <View style={styles.encart}>
          <T style={styles.gras}>{i.user.name}</T>
          <T>{i.user.email}</T>
          <T>qui entreprend la formation à titre individuel et à ses frais, ci-après « le stagiaire »,</T>
        </View>
        <Para>{"\n"}est conclu le présent contrat, avant l’inscription définitive du stagiaire et tout règlement de frais (article L6353-3).</Para>

        <ContenuCommun ctx={ctx} debut={1} />

        <Article numero={6} titre="Formateurs">
          <Para>
            {ctx.inscription.session.formateurNom ? `Formateur : ${ctx.inscription.session.formateurNom}.` : "Formateur : à préciser."} Diplômes, titres ou
            références professionnelles :
          </Para>
          <T style={styles.doux}>
            .............................................................................................................................
          </T>
        </Article>

        <Article numero={7} titre="Délai de rétractation">
          <Para>
            À compter de la date de signature du présent contrat, le stagiaire dispose d’un délai de dix jours pour se rétracter. Il en informe l’organisme de
            formation par lettre recommandée avec avis de réception (article L6353-5 du Code du travail). Dans ce cas, aucune somme ne peut être exigée du
            stagiaire.
          </Para>
        </Article>

        <Prix ctx={ctx} numero={8} contrat />

        <Article numero={9} titre="Interruption de la formation">
          <Para>
            Si, par suite de force majeure dûment reconnue, le stagiaire est empêché de suivre la formation, il peut rompre le contrat. Dans ce cas, seules les
            prestations effectivement dispensées sont dues, au prorata temporis de leur valeur prévue au présent contrat (article L6353-7 du Code du travail).
          </Para>
          <Para>
            En cas de cessation anticipée de la formation du fait de l’organisme, ou d’abandon du stagiaire pour un autre motif, seules les prestations
            effectivement dispensées sont dues, au prorata de leur valeur prévue au contrat.
          </Para>
        </Article>

        <Article numero={10} titre="Différends et médiation">
          <Para>Les parties recherchent d’abord une solution amiable.</Para>
          {organisme.mediateur ? (
            <Para>
              Le stagiaire peut recourir gratuitement au médiateur de la consommation (articles L612-1 et suivants du Code de la consommation) :{" "}
              {organisme.mediateur}.
            </Para>
          ) : null}
        </Article>

        <Signatures
          ville={organisme.ville ?? ""}
          maintenant={maintenant}
          enLigne={enLigne}
          gauche={["Le stagiaire", i.user.name, enLigne ? EN_LIGNE : "Signature précédée de « Lu et approuvé »"]}
          droite={["Pour l’organisme de formation", representant, enLigne ? EN_LIGNE : "Cachet et signature"]}
        />
      </PageDocument>
    </Document>
  );
}

export async function pdfConvention(ctx: ContexteInscription, modele: ModeleConvention, maintenant = new Date(), enLigne?: SignataireEnLigne) {
  const Modele = modele === "contrat" ? Contrat : Convention;
  // Appel direct : renderToBuffer attend un élément <Document>
  const buffer = await renderToBuffer(Modele({ ctx, maintenant, enLigne }));
  const fichier = `${nomFichier(modele === "contrat" ? "contrat-formation" : "convention-formation", ctx.inscription.user.name, aujourdhuiIso(maintenant))}.pdf`;
  return { buffer, fichier };
}

import "server-only";
import { Document, Page, renderToBuffer, Text, View } from "@react-pdf/renderer";
import type { ComponentProps, ReactNode } from "react";
import type { ContenuAttestation } from "@/lib/attestations/contenu";
import { TEXTE } from "@/lib/attestations/polices";
import { marque } from "@/lib/marque";
import { adresseOrganisme, mentionDeclaration } from "@/lib/qualiopi/documents/commun";
import { aujourdhuiIso, duree, jourLong, nomFichier, textePdf } from "@/lib/qualiopi/documents/format";

// Attestation que l'élève édite lui-même (page « Mes documents »), en A4 : un seul modèle pour l'inscription et la fin
// de formation. Document imprimé classique : fond blanc, Instrument Sans seule, ni grille, ni filets, ni cadre, ni
// étiquettes en mono ; la couleur de la marque (pêche) ne marque que le type dans le titre, les numéros des modules et
// « terminé ». Remplace le dessin « page du site » (fond #fafafa, colonnes à filets, cadre de sélection) du même jour.
// Le type ne change que le titre, la phrase d'attestation, les dates et la marque « terminé » des modules. Le programme
// imprimé est celui qui était en ligne le jour de l'édition (contenu.ts), sans rien « à venir ». Rien n'y dit «
// organisme de formation » ; la mention de déclaration d'activité n'apparaît que si un numéro est réglé. Pas de
// signature manuscrite : le numéro et l'adresse de vérification en tiennent lieu.

const NBSP = " ";
const MM = 2.8346;

const C = {
  encre: "#0b0b0c",
  intro: "#2e2e31",
  doux: "#6b6b6e",
  // Pêche de la marque : aplat (filigrane de l'aperçu), trait (titre et numéros, gras ou grands) et texte (petits mots,
  // contraste suffisant sur blanc), mêmes valeurs que --marque dans app/globals.css
  peche: "#f07d4e",
  pecheTrait: "#d86738",
  pecheTexte: "#b04308",
};

const MARGE = 20 * MM;

const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) => `${n}${NBSP}${n > 1 ? motPluriel : mot}`;

// « d’Ambre », « de Paul » ; « qu’Ambre », « que Paul »
const VOYELLE = /^[aeiouyàâäéèêëîïôöùûüœæ]/i;
const de = (nom: string) => (VOYELLE.test(nom) ? `d’${nom}` : `de ${nom}`);

function montant(m: { centimes: number; devise: string }) {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: m.devise })
    .format(m.centimes / 100)
    .replace(/,00(?=\s)/, "")
    .replace(/[  ]/g, NBSP);
}

function texteAcces(a: ContenuAttestation["acces"]) {
  if (a.etat === "a_vie") return "Accès à vie";
  if (a.etat === "abonnement") return "Accès par abonnement, en cours";
  if (a.etat === "jusquau") return `Accès ouvert jusqu’au ${jourLong(new Date(a.fin))}`;
  return a.le ? `Accès terminé le ${jourLong(new Date(a.le))}` : "Accès terminé";
}

// Leçons d'un module, à la suite : au-delà du budget de signes (~150), « et N autres » (le nombre exact est dans la
// colonne de droite). Une formation à beaucoup de modules réduit ce budget pour tenir sur une page (pdfAttestationEleve)
function lignesDuModule(lecons: string[], budget: number) {
  const gardees: string[] = [];
  let longueur = 0;
  for (const l of lecons) {
    if (gardees.length && longueur + l.length > budget) break;
    gardees.push(l);
    longueur += l.length + 3;
  }
  const reste = lecons.length - gardees.length;
  const liste = gardees.join(", ");
  return reste ? `${liste} et ${pluriel(reste, "autre leçon", "autres leçons")}` : liste;
}

// Mot de la marque en haut à gauche, comme le logo du site : le nom du site sans son extension, à défaut le nom de la
// marque
function motMarque() {
  const hote = marque.site?.hote.replace(/^www\./, "");
  return (hote ? hote.split(".")[0] : marque.nom).toLowerCase();
}

export function adresseVerification(origine: string, code: string) {
  return `${origine.replace(/\/$/, "")}/attestations/${code}`;
}

function T({ children, style }: { children: ReactNode; style?: ComponentProps<typeof View>["style"] }) {
  const propre = (n: ReactNode): ReactNode => (typeof n === "string" ? textePdf(n) : Array.isArray(n) ? n.map(propre) : n);
  return <Text style={style}>{propre(children)}</Text>;
}

// Libellé d'une ligne de détail, à gauche, et sa valeur à droite (sans filet : l'espace sépare les lignes)
function Ligne({ libelle, children }: { libelle: string; children: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", marginBottom: 2.6 * MM }} wrap={false}>
      <T style={{ width: 34 * MM, paddingRight: 3 * MM, fontSize: 8.6, lineHeight: 1.45, color: C.doux }}>{libelle}</T>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}
const Valeur = ({ children }: { children: ReactNode }) => <T style={{ fontSize: 9.6, fontWeight: 500, lineHeight: 1.4 }}>{children}</T>;
const Sous = ({ children }: { children: ReactNode }) => <T style={{ fontSize: 8.6, lineHeight: 1.4, color: C.doux }}>{children}</T>;
const petit = { fontSize: 7.6, lineHeight: 1.5, color: C.doux } as const;

type Densite = { budget: number; serre?: boolean; tassee?: boolean };
// `apercu` : attestation que l'admin télécharge en regardant l'espace d'un élève (« Voir en tant que ») : même mise en
// page, filigrane « aperçu », ni numéro ni adresse de vérification (rien n'est enregistré)
type ProprietesAttestation = { contenu: ContenuAttestation; code: string; emiseLe: Date; origine: string; densite?: Densite; apercu?: boolean };

function Attestation({ contenu, code, emiseLe, origine, densite = DENSITES[0], apercu = false }: ProprietesAttestation) {
  const { organisme, eleve, formation, type, paiement, fin } = contenu;
  const inscription = type === "INSCRIPTION";
  const nomType = inscription ? "d’inscription" : "de fin de formation";
  const hote = new URL(origine).host;
  const inscriptionLe = jourLong(new Date(contenu.inscriptionLe));
  const finLe = fin ? jourLong(new Date(fin.le)) : null;
  const representant = organisme.representantNom;
  const qualite = organisme.representantQualite ? organisme.representantQualite.charAt(0).toUpperCase() + organisme.representantQualite.slice(1) : null;
  const adresse = adresseOrganisme(organisme as Parameters<typeof adresseOrganisme>[0]);
  const declaration = mentionDeclaration(organisme as Parameters<typeof mentionDeclaration>[0]);
  const fort = { color: C.encre, fontWeight: 600 } as const;
  const auJour = jourLong(inscription || !fin ? emiseLe : new Date(fin.le));
  const ecart = densite.tassee ? 0.7 : 1;

  return (
    <Document title={`${apercu ? "Aperçu, attestation" : "Attestation"} ${nomType}, ${eleve.nom}`} author={organisme.raisonSociale} language="fr-FR">
      <Page
        size="A4"
        style={{
          backgroundColor: "#ffffff",
          fontFamily: TEXTE,
          fontSize: 9.4,
          lineHeight: 1.45,
          color: C.encre,
          paddingTop: 16 * MM,
          paddingBottom: 14 * MM,
          paddingHorizontal: MARGE,
        }}
      >
        {apercu ? (
          <Text
            fixed
            style={{
              position: "absolute",
              top: 128 * MM,
              left: 0,
              right: 0,
              textAlign: "center",
              fontFamily: TEXTE,
              fontSize: 96,
              fontWeight: 600,
              letterSpacing: -2,
              color: C.peche,
              opacity: 0.13,
              transform: "rotate(-28deg)",
            }}
          >
            aperçu
          </Text>
        ) : null}

        {/* En-tête : la marque à gauche, le numéro à droite */}
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
          <T style={{ fontSize: 13, fontWeight: 600, letterSpacing: -0.26 }}>{motMarque()}</T>
          <T style={[petit, { color: apercu ? C.pecheTexte : C.doux }]}>{apercu ? "Aperçu, sans numéro ni valeur" : `Attestation n° ${code}`}</T>
        </View>

        {/* Titre : le type en couleur */}
        <Text style={{ marginTop: (densite.tassee ? 10 : 15) * MM, fontSize: 24, fontWeight: 500, letterSpacing: -0.7, lineHeight: 1.15 }}>
          <T>Attestation </T>
          <T style={{ color: C.pecheTrait }}>{nomType}</T>
        </Text>

        <Text style={{ marginTop: 5 * MM, fontSize: 10.2, lineHeight: 1.55, color: C.intro }}>
          <T style={fort}>{organisme.raisonSociale}</T>
          {representant ? <T>{`, représentée par ${representant}${organisme.representantQualite ? `, ${organisme.representantQualite}` : ""},`}</T> : null}
          {inscription ? (
            <>
              <T>{` atteste l’inscription ${de(eleve.nom).replace(eleve.nom, "")}`}</T>
              <T style={fort}>{eleve.nom}</T>
              <T> à la formation en ligne </T>
              <T style={fort}>{`« ${formation.titre} »`}</T>
              <T>{` depuis le ${inscriptionLe}${paiement ? ", frais d’inscription réglés." : "."}`}</T>
            </>
          ) : (
            <>
              <T>{` atteste ${VOYELLE.test(eleve.nom) ? "qu’" : "que "}`}</T>
              <T style={fort}>{eleve.nom}</T>
              <T> a suivi la formation en ligne </T>
              <T style={fort}>{`« ${formation.titre} »`}</T>
              <T>
                {finLe
                  ? ` du ${inscriptionLe} au ${finLe} et en a terminé toutes les leçons en ligne à cette date.`
                  : " et en a terminé toutes les leçons en ligne."}
              </T>
            </>
          )}
        </Text>

        {/* Détails, en deux colonnes sans filet */}
        <View style={{ marginTop: (densite.tassee ? 5 : 8) * MM }}>
          <Ligne libelle="Élève">
            <Valeur>{eleve.nom}</Valeur>
            {eleve.societe ? <Sous>{eleve.societe}</Sous> : null}
            {eleve.adresse ? <Sous>{eleve.adresse}</Sous> : null}
          </Ligne>
          <Ligne libelle="Dates">
            {inscription || !finLe ? (
              <>
                <Valeur>{`Inscription le ${inscriptionLe}`}</Valeur>
                <Sous>{texteAcces(contenu.acces)}</Sous>
              </>
            ) : (
              <>
                <Valeur>{`Du ${inscriptionLe} au ${finLe}`}</Valeur>
                <Sous>{`Toutes les leçons${fin?.bonusPasses ? " obligatoires" : ""} en ligne au ${finLe} terminées${fin ? `, soit ${fin.lecons} sur ${fin.lecons}` : ""}`}</Sous>
              </>
            )}
          </Ligne>
          <Ligne libelle={formation.dureeEstimeeHeures ? "Durée estimée" : "Contenu en ligne"}>
            {formation.dureeEstimeeHeures ? (
              <>
                <Valeur>{`${formation.dureeEstimeeHeures}${NBSP}heures environ`}</Valeur>
                <Sous>{`${duree(formation.dureeVideoSecondes)} de vidéo en ${pluriel(formation.lecons, "leçon")}, plus les exercices pratiques`}</Sous>
              </>
            ) : (
              <Valeur>{`${pluriel(formation.lecons, "leçon")} en ${pluriel(formation.modules.length, "module")}`}</Valeur>
            )}
          </Ligne>
          <Ligne libelle="Modalité">
            <Valeur>À distance, à son rythme</Valeur>
            <Sous>{`Formation en ligne sur ${hote}, sans horaires imposés`}</Sous>
          </Ligne>
          {paiement ? (
            <Ligne libelle="Montant réglé">
              <Valeur>
                {paiement.montant ? `${montant(paiement.montant)} TTC, le ${jourLong(new Date(paiement.le))}` : `Réglé le ${jourLong(new Date(paiement.le))}`}
              </Valeur>
              {paiement.creem ? <Sous>Encaissé par Creem (Armitage Labs OÜ), revendeur officiel, qui émet la facture</Sous> : null}
            </Ligne>
          ) : null}
        </View>

        {/* Programme : prend la place libre, la signature et le pied restent en bas de la page */}
        <View style={{ flexGrow: 1, marginTop: (densite.tassee ? 3 : 5) * MM }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginBottom: 2.4 * MM * ecart }}>
            <T style={{ fontSize: 12, fontWeight: 600, letterSpacing: -0.2 }}>{inscription ? "Contenu en ligne" : "Contenu suivi"}</T>
            <T style={petit}>
              {[
                pluriel(formation.lecons, "leçon"),
                formation.dureeVideoSecondes >= 60 ? `${duree(formation.dureeVideoSecondes)} de vidéo` : null,
                `au ${auJour}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </T>
          </View>
          {formation.modules.map((m, i) => {
            const chiffres = [pluriel(m.lecons.length, "leçon"), m.dureeVideoSecondes >= 60 ? duree(m.dureeVideoSecondes) : null].filter(Boolean).join(" · ");
            const lecons = densite.budget > 0 && m.lecons.length ? lignesDuModule(m.lecons, densite.budget) : null;
            return (
              <View key={i} wrap={false} style={{ flexDirection: "row", alignItems: "flex-start", marginBottom: (densite.serre ? 1.1 : 2) * MM * ecart }}>
                <T style={{ width: 7 * MM, fontSize: 8.8, fontWeight: 600, lineHeight: 1.35, color: C.pecheTrait }}>
                  {m.numero ? String(Number(m.numero)) : ""}
                </T>
                <View style={{ flex: 1, marginRight: 4 * MM }}>
                  <T style={{ fontSize: 8.8, fontWeight: 600, lineHeight: 1.35 }}>{m.titre}</T>
                  {lecons ? <T style={{ fontSize: 8, lineHeight: 1.4, color: C.doux }}>{lecons}</T> : null}
                </View>
                <Text style={{ fontSize: 8, lineHeight: 1.5, textAlign: "right", color: C.doux }}>
                  {inscription ? null : <T style={{ color: C.pecheTexte, fontWeight: 500 }}>{`terminé${NBSP}· `}</T>}
                  <T>{chiffres}</T>
                </Text>
              </View>
            );
          })}
        </View>

        {/* Mention et signature */}
        <View style={{ flexDirection: "row", marginTop: 4 * MM, alignItems: "flex-end" }} wrap={false}>
          <View style={{ flex: 1.1, paddingRight: 8 * MM }}>
            <T style={{ fontSize: 8.6, lineHeight: 1.5, color: C.intro }}>
              {`Programme et durée établis sur le contenu en ligne au ${auJour}. Attestation délivrée pour servir et valoir ce que de droit.`}
            </T>
            <T style={[petit, { marginTop: 2 * MM }]}>
              {apercu
                ? "Aperçu non enregistré : l’élève édite son attestation depuis son compte."
                : `Sans signature manuscrite : vérifiable sur ${adresseVerification(origine, code).replace(/^https?:\/\//, "")}`}
            </T>
          </View>
          <View style={{ flex: 1 }}>
            <T style={{ fontSize: 9, lineHeight: 1.45, color: C.intro }}>
              {organisme.ville ? `Fait à ${organisme.ville}, le ${jourLong(emiseLe)}` : `Fait le ${jourLong(emiseLe)}`}
            </T>
            <T style={{ fontSize: 9, lineHeight: 1.45, color: C.intro, marginTop: 3 * MM }}>{`Pour ${organisme.raisonSociale}`}</T>
            <T style={{ fontSize: 10, fontWeight: 600, lineHeight: 1.4 }}>{representant ?? organisme.raisonSociale}</T>
            {qualite ? <T style={{ fontSize: 9, lineHeight: 1.4, color: C.doux }}>{qualite}</T> : null}
          </View>
        </View>

        {/* Pied : la société, sans cadre */}
        <View style={{ marginTop: (densite.tassee ? 5 : 8) * MM, alignItems: "center" }} wrap={false}>
          <T style={[petit, { textAlign: "center" }]}>
            {[
              organisme.raisonSociale,
              organisme.siret ? `SIRET ${organisme.siret}` : null,
              organisme.certificatQualiopi ? `Qualiopi : ${organisme.certificatQualiopi}` : null,
              adresse,
            ]
              .filter(Boolean)
              .join(" · ")}
          </T>
          <T style={[petit, { textAlign: "center" }]}>{[organisme.email, marque.site?.hote].filter(Boolean).join(" · ")}</T>
          {declaration ? <T style={[petit, { textAlign: "center" }]}>{declaration}</T> : null}
        </View>

        <Text
          fixed
          style={[petit, { position: "absolute", top: 841.89 - 8 * MM, left: MARGE, right: MARGE, fontSize: 7, textAlign: "right" }]}
          render={({ pageNumber, totalPages }: { pageNumber: number; totalPages: number }) =>
            totalPages > 1 ? `${apercu ? "Aperçu" : `Attestation n° ${code}`} · page ${pageNumber} sur ${totalPages}` : ""
          }
        />
      </Page>
    </Document>
  );
}

// Densités du programme, de la plus généreuse à la plus serrée : la première qui tient sur une page A4 gagne (une
// formation de 16 modules débordait sur une seconde page, constat du 2026-12-10). Budget : signes de titres de leçons sous
// chaque module (0 : titres des modules seuls, une ligne chacun) ; serrée : lignes rapprochées ; tassée : marges réduites
const DENSITES: Densite[] = [
  { budget: 150 },
  { budget: 90 },
  { budget: 60 },
  { budget: 0 },
  { budget: 0, serre: true },
  { budget: 0, serre: true, tassee: true },
];
const nombreDePages = (pdf: Buffer) => (pdf.toString("latin1").match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length;

export async function pdfAttestationEleve(args: Omit<ProprietesAttestation, "densite">) {
  let buffer = await renderToBuffer(<Attestation {...args} densite={DENSITES[0]} />);
  for (const densite of DENSITES.slice(1)) {
    if (nombreDePages(buffer) <= 1) break;
    buffer = await renderToBuffer(<Attestation {...args} densite={densite} />);
  }
  const prefixe = `${args.apercu ? "apercu-" : ""}${args.contenu.type === "INSCRIPTION" ? "attestation-inscription" : "attestation-fin-formation"}`;
  const fichier = `${nomFichier(prefixe, args.contenu.formation.titre, args.contenu.eleve.nom, aujourdhuiIso(args.emiseLe))}.pdf`;
  return { buffer, fichier };
}

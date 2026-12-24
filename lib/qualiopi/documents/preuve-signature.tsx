import "server-only";
import { PDFDocument } from "@cantoo/pdf-lib";
import { Document, renderToBuffer, View } from "@react-pdf/renderer";
import type { Organisme } from "@/lib/validations/qualiopi";
import { Champ, PageDocument, styles, T, TraceSignature } from "./commun";
import { heure, jourLong } from "./format";

// Page de signatures et de preuves jointe à la suite d'une convention ou d'un contrat signé en ligne. L'original n'est
// jamais redessiné : ses pages sont recopiées telles quelles, et son empreinte figure ici. Signature électronique simple
// (règlement eIDAS, article 25 ; articles 1366 et 1367 du Code civil).

export type Signataire = {
  nom: string;
  qualite: string | null;
  email: string;
  trace: string;
  le: Date;
  ip: string | null;
  userAgent: string | null;
  empreinte: string;
};

export type DonneesPreuve = {
  id: string;
  modele: "convention" | "contrat";
  fichier: string;
  originalEmpreinte: string;
  envoyeLe: Date | null;
  consulteLe: Date | null;
  client: Signataire;
  organisme: Signataire;
};

const instant = (d: Date) => `${jourLong(d)} à ${heure(d)} (heure de Paris)`;
// Coupée en deux pour tenir dans la colonne, sinon la césure y glisserait un tiret
const empreinteLisible = (e: string) => `${e.slice(0, 32)} ${e.slice(32)}`;

function BlocSignataire({ titre, s, adresse }: { titre: string; s: Signataire; adresse: string }) {
  return (
    <View style={[styles.section, { marginTop: 12 }]} wrap={false}>
      <T style={styles.sectionTitre}>{titre}</T>
      <View style={{ flexDirection: "row", gap: 14 }}>
        <View style={{ flex: 1 }}>
          <Champ libelle="Signataire" valeur={[s.nom, s.qualite].filter(Boolean).join(", ")} />
          <Champ libelle={adresse} valeur={s.email} />
          <Champ libelle="Signé le" valeur={instant(s.le)} />
          <Champ libelle="Adresse IP" valeur={s.ip ?? "non transmise"} />
        </View>
        <View style={[styles.cadre, { width: 160, height: 76, alignItems: "center", justifyContent: "center" }]}>
          <TraceSignature trace={s.trace} largeur={140} />
        </View>
      </View>
      <Champ libelle="Navigateur" valeur={s.userAgent ?? "non transmis"} />
      <Champ libelle="Empreinte" valeur={empreinteLisible(s.empreinte)} />
    </View>
  );
}

function Preuve({ d, organisme }: { d: DonneesPreuve; organisme: Organisme }) {
  const contrat = d.modele === "contrat";
  return (
    <Document title="Signatures électroniques" author={organisme.raisonSociale} language="fr-FR">
      <PageDocument organisme={organisme} edite={`Page de signatures établie le ${jourLong(d.organisme.le)}.`}>
        <T style={styles.titre}>SIGNATURES ÉLECTRONIQUES</T>
        <T style={styles.sousTitre}>{`Page jointe ${contrat ? "au contrat" : "à la convention"} de formation professionnelle qui précède`}</T>

        <View style={styles.section}>
          <T style={styles.sectionTitre}>Document signé</T>
          <Champ libelle="Fichier" valeur={d.fichier} />
          <Champ libelle="Empreinte SHA-256" valeur={empreinteLisible(d.originalEmpreinte)} />
          <Champ libelle="Référence" valeur={d.id} />
          {d.envoyeLe ? <Champ libelle="Envoyé le" valeur={instant(d.envoyeLe)} /> : null}
          {d.consulteLe ? <Champ libelle="Ouvert le" valeur={instant(d.consulteLe)} /> : null}
        </View>

        <BlocSignataire titre={contrat ? "Le stagiaire" : "L’entreprise ou le financeur"} s={d.client} adresse="Lien reçu à" />
        <BlocSignataire titre="L’organisme de formation" s={d.organisme} adresse="Compte utilisé" />

        <T style={[styles.petit, styles.doux, { marginTop: 14 }]}>
          Chaque signataire a donné son accord au document désigné ci-dessus en le signant en ligne, le premier depuis le lien reçu à son adresse e-mail, le
          second depuis son compte. Signature électronique simple au sens du règlement (UE) n° 910/2014 (article 25) et des articles 1366 et 1367 du Code civil.
          L’empreinte porte sur le document tel qu’il a été envoyé, sans cette page.
        </T>
      </PageDocument>
    </Document>
  );
}

export async function pdfSigne(original: Uint8Array, d: DonneesPreuve, organisme: Organisme): Promise<Buffer> {
  const preuve = await renderToBuffer(Preuve({ d, organisme }));
  const document = await PDFDocument.load(original, { updateMetadata: false });
  const page = await PDFDocument.load(preuve);
  for (const p of await document.copyPages(page, page.getPageIndices())) document.addPage(p);
  return Buffer.from(await document.save());
}

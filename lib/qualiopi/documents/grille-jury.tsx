import "server-only";
import { Document, renderToBuffer, View } from "@react-pdf/renderer";
import { libelleCompetence, libelleDecision, libelleNote, phraseRegle } from "@/lib/qualiopi/jury/calcul";
import { empreinteCourte } from "@/lib/qualiopi/jury/empreintes";
import { libelleCertification } from "@/lib/qualiopi/jury/instantane";
import { LIBELLES_MODALITE_EPREUVE } from "@/lib/validations/jury";
import { Champ, COULEURS, PageDocument, styles, T, TraceSignature } from "./commun";
import { aujourdhuiIso, heure, jourLong, nomFichier } from "./format";
import type { ContexteGrilleJury, SignatureLue } from "./grille-jury-donnees";

// Grille d'évaluation d'un passage d'épreuve de certification (A4, React PDF) : en-tête (certification, bloc, candidat,
// évaluateurs, date, session), mise en situation, un tableau par compétence (critère, note en toutes lettres,
// observation ; score, seuil et état de la compétence), synthèse globale (score, compétences validées, décision),
// commentaire du jury, signatures (tracés, noms, dates, empreintes abrégées), puis la mention de pied du certificateur.
// Tant que la grille n'est pas gelée, un bandeau dit « Brouillon, non signé » (seuls l'administration et les jurés la
// voient alors : lib/qualiopi/documents/index.ts).

type Competence = ContexteGrilleJury["grille"]["competences"][number];

const LARGEUR_NOTE = 116;
const LARGEUR_OBSERVATION = 170;

const quand = (d: Date) => `${jourLong(d)} à ${heure(d)}`;

function Bandeau({ texte }: { texte: string }) {
  return (
    <View style={{ borderWidth: 0.75, borderColor: COULEURS.alerte, padding: 8, marginBottom: 12 }}>
      <T style={[styles.semi, { color: COULEURS.alerte, textAlign: "center" }]}>{texte}</T>
    </View>
  );
}

function TableauCompetence({ competence, ctx }: { competence: Competence; ctx: ContexteGrilleJury }) {
  const r = ctx.calcul.competences.find((x) => x.id === competence.id);
  // Une compétence courte ne se coupe pas d'une page à l'autre ; une longue (plus de 6 critères) se coupe entre ses lignes
  return (
    <View style={{ marginBottom: 12 }} wrap={competence.criteres.length > 6}>
      <View style={{ backgroundColor: COULEURS.fond, paddingVertical: 5, paddingHorizontal: 6 }} minPresenceAhead={60}>
        <T style={styles.semi}>
          {competence.code} · {competence.intitule}
        </T>
      </View>
      <View style={styles.tableauEntete}>
        <T style={[styles.tableauEnteteCellule, { flex: 1 }]}>Critère</T>
        <T style={[styles.tableauEnteteCellule, { width: LARGEUR_NOTE }]}>Note</T>
        <T style={[styles.tableauEnteteCellule, { width: LARGEUR_OBSERVATION }]}>Observation</T>
      </View>
      {competence.criteres.map((cr) => {
        const n = ctx.notes[cr.id];
        const valeur = n?.valeur ?? null;
        return (
          <View key={cr.id} style={styles.tableauLigne} wrap={false}>
            <T style={[styles.tableauCellule, { flex: 1 }]}>{cr.texte}</T>
            <T style={[styles.tableauCellule, { width: LARGEUR_NOTE }, valeur === null ? styles.doux : {}]}>
              {valeur === null ? "Non noté" : `${libelleNote(valeur, ctx.bareme.echelle)} (${valeur})`}
            </T>
            <T style={[styles.tableauCellule, { width: LARGEUR_OBSERVATION }, n?.observation ? {} : styles.doux]}>{n?.observation ?? "Aucune"}</T>
          </View>
        );
      })}
      <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 5, paddingHorizontal: 4 }} wrap={false}>
        <T style={styles.petit}>{r ? `Score : ${r.score} / ${r.max} · seuil ${r.seuil} points` : ""}</T>
        <T style={[styles.petit, styles.semi]}>{r ? libelleCompetence(r.etat) : ""}</T>
      </View>
    </View>
  );
}

function CadreSignature({ role, signature }: { role: string; signature: SignatureLue }) {
  return (
    <View style={[styles.cadre, { width: 158, minHeight: 96 }]} wrap={false}>
      <T style={[styles.petit, styles.doux]}>{role}</T>
      <T style={[styles.semi, { marginBottom: 2 }]}>{signature.nom}</T>
      {signature.trace && signature.signeLe ? (
        <>
          <TraceSignature trace={signature.trace} largeur={132} />
          <T style={styles.petit}>Signée le {quand(signature.signeLe)}</T>
          {signature.empreinte ? <T style={[styles.petit, styles.doux]}>Empreinte {empreinteCourte(signature.empreinte)}</T> : null}
        </>
      ) : (
        <T style={[styles.doux, { marginTop: 8 }]}>Non signée.</T>
      )}
    </View>
  );
}

function Paragraphes({ texte }: { texte: string }) {
  return (
    <>
      {texte
        .split(/\r?\n\s*\r?\n/)
        .map((p) => p.replace(/\s*\r?\n\s*/g, " ").trim())
        .filter(Boolean)
        .map((p, i) => (
          <T key={i} style={styles.paragraphe}>
            {p}
          </T>
        ))}
    </>
  );
}

function GrilleJury({ ctx, maintenant }: { ctx: ContexteGrilleJury; maintenant: Date }) {
  const { organisme, passage, grille, calcul, jures, candidat, session, epreuve, bareme } = ctx;
  const gele = Boolean(passage.figeLe);
  const absent = passage.statut === "ABSENT";
  const resultat = passage.scelle ?? {
    scoreTotal: calcul.scoreTotal,
    scoreMax: calcul.scoreMax,
    competencesValidees: calcul.competencesValidees,
    competencesTotal: calcul.competencesTotal,
    decision: calcul.decision,
  };
  const decision = libelleDecision({ decision: resultat.decision, aRetravailler: calcul.aRetravailler }, bareme.objet);
  const bloc = [grille.bloc.code, grille.bloc.intitule].filter(Boolean).join(" · ");
  const date = passage.debut
    ? `${jourLong(passage.debut)}, ${heure(passage.debut)}${passage.fin ? ` à ${heure(passage.fin)}` : ""} (heure de Paris)`
    : "Non planifiée";
  const certificateur = [grille.certificateur.nom, grille.certificateur.siret ? `SIRET ${grille.certificateur.siret}` : null].filter(Boolean).join(" · ");
  const edite = `Grille éditée le ${quand(maintenant)}. ${gele ? "Signatures électroniques simples, horodatées et scellées (SHA-256)." : "Brouillon, non signé."}`;

  return (
    <Document title={`Grille d’évaluation, ${candidat.nom}`} author={organisme.raisonSociale} language="fr-FR">
      <PageDocument organisme={organisme} edite={edite}>
        <T style={styles.titre}>GRILLE D’ÉVALUATION</T>
        <T style={[styles.sousTitre, { marginBottom: 14 }]}>{grille.titre}</T>
        {absent ? <Bandeau texte="Candidat absent à l’épreuve : aucune évaluation." /> : !gele ? <Bandeau texte="Brouillon, non signé" /> : null}

        <View style={[styles.encart, { marginBottom: 4 }]}>
          <Champ libelle="Certification" valeur={libelleCertification(grille.certification)} />
          {bloc ? <Champ libelle="Bloc de compétences" valeur={bloc} /> : null}
          <Champ libelle="Candidat" valeur={candidat.nom} />
          <Champ libelle={jures.length > 1 ? "Évaluateurs" : "Évaluateur"} valeur={jures.map((j) => j.nom).join(", ") || "Non désigné"} />
          <Champ libelle="Date de l’épreuve" valeur={date} />
          <Champ
            libelle="Épreuve"
            valeur={`${epreuve.titre} · ${LIBELLES_MODALITE_EPREUVE[epreuve.modalite].toLowerCase()}${epreuve.lieu ? `, ${epreuve.lieu}` : ""}`}
          />
          <Champ libelle="Session" valeur={`${session.formation} · ${session.nom}`} />
        </View>

        {grille.description ? (
          <View style={styles.section}>
            <T style={styles.sectionTitre}>Mise en situation professionnelle</T>
            <Paragraphes texte={grille.description} />
          </View>
        ) : null}

        <View style={styles.section}>
          <T style={styles.sectionTitre}>Évaluation par compétence</T>
          <T style={[styles.petit, styles.doux, { marginBottom: 8 }]}>
            {`Échelle de notes : ${bareme.echelle.map((e) => `${e.valeur} (${e.libelle.charAt(0).toLowerCase()}${e.libelle.slice(1)})`).join(", ")}. Une compétence est validée quand tous ses critères sont notés et que son score atteint son seuil. ${phraseRegle(bareme)}`}
          </T>
          {grille.competences.map((c) => (
            <TableauCompetence key={c.id} competence={c} ctx={ctx} />
          ))}
        </View>

        <View style={styles.section} wrap={false}>
          <T style={styles.sectionTitre}>Synthèse globale</T>
          <View style={styles.cadre}>
            <Champ libelle="Score global" valeur={`${resultat.scoreTotal} / ${resultat.scoreMax}`} />
            <Champ libelle="Compétences validées" valeur={`${resultat.competencesValidees} sur ${resultat.competencesTotal}`} />
            <Champ libelle="Décision" valeur={absent ? "Absent" : decision} />
          </View>
        </View>

        <View style={styles.section}>
          <T style={styles.sectionTitre}>Commentaire du jury</T>
          {passage.synthese ? <Paragraphes texte={passage.synthese} /> : <T style={styles.doux}>Aucun commentaire.</T>}
        </View>

        <View style={styles.section} wrap={false}>
          <T style={styles.sectionTitre}>Signatures</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
            {jures.map((j, i) => (
              <CadreSignature key={`${j.nom}-${i}`} role="Évaluateur" signature={j} />
            ))}
            <CadreSignature role="Candidat" signature={candidat} />
          </View>
          {gele && passage.figeLe ? (
            <T style={[styles.petit, styles.doux, { marginTop: 6 }]}>
              Grille signée le {quand(passage.figeLe)}
              {passage.contenuEmpreinte ? `, contenu scellé (empreinte ${empreinteCourte(passage.contenuEmpreinte)})` : ""}. Chaque signature scelle ce contenu.
            </T>
          ) : null}
        </View>

        {certificateur || grille.certificateur.mentionPied ? (
          <View style={{ marginTop: 16, borderTopWidth: 0.5, borderTopColor: COULEURS.filet, paddingTop: 6 }} wrap={false}>
            {certificateur ? <T style={[styles.petit, styles.semi]}>Certificateur : {certificateur}</T> : null}
            {grille.certificateur.mentionPied ? <T style={[styles.petit, styles.doux]}>{grille.certificateur.mentionPied}</T> : null}
          </View>
        ) : null}
      </PageDocument>
    </Document>
  );
}

export async function pdfGrilleJury(ctx: ContexteGrilleJury, maintenant = new Date()) {
  const buffer = await renderToBuffer(<GrilleJury ctx={ctx} maintenant={maintenant} />);
  const jour = aujourdhuiIso(ctx.passage.figeLe ?? ctx.passage.debut ?? maintenant);
  const fichier = `${nomFichier("grille-evaluation", ctx.candidat.nom, jour)}.pdf`;
  return { buffer, fichier };
}

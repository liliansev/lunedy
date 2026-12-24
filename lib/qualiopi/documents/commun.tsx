import "server-only";
import path from "node:path";
import { Font, Page, Path, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import type { ComponentProps, ReactNode } from "react";
import type { Organisme } from "@/lib/validations/qualiopi";
import { textePdf } from "./format";

// Socle des documents Qualiopi (React PDF) : police Inter embarquée (@fontsource/inter, sous-ensembles latin et latin
// étendu, en WOFF que React PDF lit), page A4, en-tête et pied de l'organisme, cases à cocher, tracés de signature.
// Les fichiers de police sont lus depuis node_modules : next.config.ts les ajoute à la sortie standalone
// (outputFileTracingIncludes des routes /api/qualiopi).

const DOSSIER_POLICES = path.join(process.cwd(), "node_modules", "@fontsource", "inter", "files");
const police = (sousEnsemble: string, graisse: number, style: "normal" | "italic") =>
  path.join(DOSSIER_POLICES, `inter-${sousEnsemble}-${graisse}-${style}.woff`);

// Une seule fois par processus : chaque route a sa propre copie de ce module, mais la table des polices de React PDF est
// commune. Une famille enregistrée deux fois mélange ses sources entre la mise en page et l'incorporation, et le texte du
// PDF (copier-coller, recherche) devient illisible. Le drapeau vit donc sur globalThis.
const DRAPEAU = Symbol.for("lms.qualiopi.polices");
function enregistrerPolices() {
  const global = globalThis as { [DRAPEAU]?: boolean };
  if (global[DRAPEAU]) return;
  for (const [famille, sousEnsemble] of [
    ["Inter", "latin"],
    ["InterExt", "latin-ext"],
  ] as const) {
    // Sources laissées par une copie du module chargée avant ce drapeau (rechargement à chaud) : retirées
    const existante = (Font.getRegisteredFonts() as Record<string, { sources: unknown[] } | undefined>)[famille];
    if (existante) existante.sources.length = 0;
    Font.register({
      family: famille,
      fonts: [
        { src: police(sousEnsemble, 400, "normal"), fontWeight: 400 },
        { src: police(sousEnsemble, 400, "italic"), fontWeight: 400, fontStyle: "italic" },
        { src: police(sousEnsemble, 700, "normal"), fontWeight: 700 },
      ],
    });
  }
  // Pas de césure : un nom ou un intitulé ne se coupe pas au milieu d'un mot
  Font.registerHyphenationCallback((mot) => [mot]);
  global[DRAPEAU] = true;
}
enregistrerPolices();

// Encre seule : un document de l'organisme s'imprime souvent en noir et blanc, et sa hiérarchie tient à la graisse et à
// la taille. Aucune couleur de marque (marque blanche : le document est celui de l'organisme, pas de la plateforme) ;
// l'alerte ne sert qu'à « Absent », toujours écrit.
export const COULEURS = {
  encre: "#1b1a1f",
  doux: "#57555e",
  filet: "#d7d5dc",
  fond: "#f4f3f6",
  alerte: "#9a3412",
};

export const styles = StyleSheet.create({
  page: {
    fontFamily: ["Inter", "InterExt"],
    fontSize: 10,
    lineHeight: 1.45,
    color: COULEURS.encre,
    paddingTop: 40,
    paddingBottom: 80,
    paddingHorizontal: 48,
  },
  entete: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 18 },
  enteteNom: { fontSize: 11, fontWeight: 700 },
  enteteLigne: { fontSize: 8.5, color: COULEURS.doux },
  enteteDroite: { fontSize: 8.5, color: COULEURS.doux, textAlign: "right", maxWidth: 220 },
  titre: { fontSize: 17, fontWeight: 700, textAlign: "center", marginTop: 6, marginBottom: 9, letterSpacing: 0.3 },
  sousTitre: { fontSize: 9.5, color: COULEURS.doux, textAlign: "center", marginBottom: 22 },
  section: { marginTop: 14 },
  sectionTitre: { fontSize: 10.5, fontWeight: 700, marginBottom: 6 },
  // Intertitre dans une section (« Objectifs », « Programme »)
  intertitre: { fontWeight: 700, marginTop: 4, marginBottom: 3 },
  paragraphe: { marginBottom: 6 },
  gras: { fontWeight: 700 },
  // Pas de demi-gras : la copie du texte de l'Inter 600 perdait des signes (points, apostrophes) dans certains PDF
  semi: { fontWeight: 700 },
  doux: { color: COULEURS.doux },
  italique: { fontStyle: "italic" },
  petit: { fontSize: 8.5 },
  ligneChamp: { flexDirection: "row", marginBottom: 5 },
  champLibelle: { width: 150, color: COULEURS.doux },
  champValeur: { flex: 1 },
  puce: { flexDirection: "row", marginBottom: 3, paddingLeft: 4 },
  puceSigne: { width: 10 },
  puceTexte: { flex: 1 },
  // Placé par le haut (A4 : 842 pt) : avec un interligne réglé sur la page, React PDF 4.9 perd un bloc fixe ancré par
  // le bas qui contient un texte à rendu différé (numéro de page). Jusqu'à cinq lignes tiennent sous le corps.
  pied: {
    position: "absolute",
    top: 772,
    left: 48,
    right: 48,
    borderTopWidth: 0.5,
    borderTopColor: COULEURS.filet,
    paddingTop: 6,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 7.5,
    color: COULEURS.doux,
  },
  piedTexte: { flex: 1, paddingRight: 6 },
  cadre: { borderWidth: 0.75, borderColor: COULEURS.encre, padding: 10 },
  encart: { backgroundColor: COULEURS.fond, padding: 10, borderRadius: 3 },
  // Tableaux
  tableau: { borderTopWidth: 0.75, borderTopColor: COULEURS.encre },
  tableauEntete: { flexDirection: "row", borderBottomWidth: 0.75, borderBottomColor: COULEURS.encre, paddingVertical: 4 },
  tableauEnteteCellule: { fontSize: 8, fontWeight: 700, paddingHorizontal: 4 },
  tableauLigne: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: COULEURS.filet, paddingVertical: 4 },
  tableauCellule: { fontSize: 8.5, paddingHorizontal: 4 },
});

export const EXPOSANT = { fontSize: 6.5, verticalAlign: "super" } as const;

// Texte de document : espaces et traits insécables ramenés aux glyphes de la police embarquée
export function T({ children, style }: { children: ReactNode; style?: ComponentProps<typeof View>["style"] }) {
  const propre = (n: ReactNode): ReactNode => (typeof n === "string" ? textePdf(n) : Array.isArray(n) ? n.map(propre) : n);
  return <Text style={style}>{propre(children)}</Text>;
}

export function adresseOrganisme(o: Organisme) {
  return [o.adresse, [o.codePostal, o.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ");
}

// Mention de l'article L6352-12 du Code du travail, obligatoire dès que le numéro de déclaration est cité
export function mentionDeclaration(o: Organisme) {
  if (!o.nda) return null;
  return `Déclaration d’activité enregistrée sous le numéro ${o.nda} auprès du préfet de région. Cet enregistrement ne vaut pas agrément de l’État.`;
}

// En-tête de chaque page : le nom et l'adresse de l'organisme ; SIRET, déclaration d'activité et certification sont dans
// le pied (une seule fois par page). `droite` : le destinataire d'une convocation. Plus de titre courant à droite : le
// pied nomme le document (« Relevé édité le … »).
export function EnteteOrganisme({ organisme, droite }: { organisme: Organisme; droite?: string }) {
  const adresse = adresseOrganisme(organisme);
  return (
    <View style={styles.entete} fixed>
      <View>
        <T style={styles.enteteNom}>{organisme.raisonSociale || "Organisme de formation"}</T>
        {adresse ? <T style={styles.enteteLigne}>{adresse}</T> : null}
      </View>
      {droite ? <T style={styles.enteteDroite}>{droite}</T> : null}
    </View>
  );
}

export function PiedOrganisme({ organisme, edite }: { organisme: Organisme; edite: string }) {
  const lignes = [
    [
      organisme.raisonSociale,
      organisme.siret ? `SIRET ${organisme.siret}` : null,
      organisme.certificatQualiopi ? `Qualiopi : ${organisme.certificatQualiopi}` : null,
    ]
      .filter(Boolean)
      .join(" · "),
    mentionDeclaration(organisme),
    edite,
  ].filter(Boolean) as string[];
  // Bloc fixe en position absolue : le numéro de page (texte à rendu différé) doit rester dans une rangée à côté d'une
  // colonne de textes simples, sinon React PDF 4.9 perd les lignes qui suivent (mention de déclaration comprise).
  return (
    <View style={styles.pied} fixed>
      <View style={styles.piedTexte}>
        {lignes.map((l) => (
          <T key={l}>{l}</T>
        ))}
      </View>
      <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
    </View>
  );
}

export function PageDocument({ organisme, edite, droite, children }: { organisme: Organisme; edite: string; droite?: string; children: ReactNode }) {
  return (
    <Page size="A4" style={styles.page}>
      <EnteteOrganisme organisme={organisme} droite={droite} />
      {children}
      <PiedOrganisme organisme={organisme} edite={edite} />
    </Page>
  );
}

export function Champ({ libelle, valeur }: { libelle: string; valeur: ReactNode }) {
  return (
    <View style={styles.ligneChamp} wrap={false}>
      <T style={styles.champLibelle}>{libelle}</T>
      <T style={styles.champValeur}>{valeur}</T>
    </View>
  );
}

export function Puce({ children }: { children: ReactNode }) {
  return (
    <View style={styles.puce} wrap={false}>
      <Text style={styles.puceSigne}>•</Text>
      <T style={styles.puceTexte}>{children}</T>
    </View>
  );
}

// Case à cocher dessinée (la police n'a pas les symboles ☐ ☒)
export function Case({ cochee, libelle, appel }: { cochee: boolean; libelle: string; appel?: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 4, paddingLeft: 12 }} wrap={false}>
      <View style={{ width: 9, height: 9, borderWidth: 0.9, borderColor: COULEURS.encre, marginRight: 8, alignItems: "center", justifyContent: "center" }}>
        {cochee ? (
          <Svg width={7} height={7} viewBox="0 0 10 10">
            <Path d="M1 1 L9 9 M9 1 L1 9" stroke={COULEURS.encre} strokeWidth={1.6} />
          </Svg>
        ) : null}
      </View>
      <Text>
        <T>{libelle}</T>
        {appel ? <Text style={EXPOSANT}>{appel}</Text> : null}
      </Text>
    </View>
  );
}

// Tracé de signature (chemin SVG dans un cadre de 600 × 200, lib/validations/qualiopi.ts), rendu en vectoriel
export function TraceSignature({ trace, largeur = 120 }: { trace: string; largeur?: number }) {
  return (
    <Svg width={largeur} height={largeur / 3} viewBox="0 0 600 200">
      <Path d={trace} stroke={COULEURS.encre} strokeWidth={5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export type Colonne<L> = { titre: string; largeur: number | string; rendu: (ligne: L) => ReactNode; aligne?: "left" | "right" | "center" };

export function Tableau<L>({ colonnes, lignes, vide, cle }: { colonnes: Colonne<L>[]; lignes: L[]; vide: string; cle: (l: L, i: number) => string }) {
  const largeur = (c: Colonne<L>) => (typeof c.largeur === "number" ? { width: c.largeur } : { flex: 1 });
  return (
    <View style={styles.tableau}>
      <View style={styles.tableauEntete} fixed>
        {colonnes.map((c) => (
          <T key={c.titre} style={[styles.tableauEnteteCellule, largeur(c), { textAlign: c.aligne ?? "left" }]}>
            {c.titre}
          </T>
        ))}
      </View>
      {lignes.length ? (
        lignes.map((l, i) => (
          <View key={cle(l, i)} style={styles.tableauLigne} wrap={false}>
            {colonnes.map((c) => {
              const contenu = c.rendu(l);
              return (
                <View key={c.titre} style={[largeur(c), { paddingHorizontal: 4, justifyContent: "center" }]}>
                  {typeof contenu === "string" || typeof contenu === "number" ? (
                    <T style={[styles.tableauCellule, { paddingHorizontal: 0, textAlign: c.aligne ?? "left" }]}>{String(contenu)}</T>
                  ) : (
                    contenu
                  )}
                </View>
              );
            })}
          </View>
        ))
      ) : (
        <View style={styles.tableauLigne}>
          <T style={[styles.tableauCellule, styles.doux]}>{vide}</T>
        </View>
      )}
    </View>
  );
}

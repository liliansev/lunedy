import type { TypeBacASable } from "@/lib/validations/bac-a-sable";

// Modèles insérés par le menu « Bac à sable » de l'éditeur Markdown : un exemple complet et lisible par type, à
// adapter. Le code s'écrit en liste de lignes, plus facile à relire qu'un texte plein de \n.
export const MODELES_BAC_A_SABLE: { type: TypeBacASable; libelle: string; description: string; texte: string }[] = [
  {
    type: "expression",
    libelle: "Expression n8n",
    description: "Données d’entrée et champ {{ }}, résultat en direct",
    texte: `\`\`\`bac-a-sable
{
  "type": "expression",
  "titre": "Saluer un contact",
  "consigne": "Complétez l'expression pour obtenir « Bonjour camille ». Indice : toLowerCase() met un texte en minuscules.",
  "donnees": { "prenom": "CAMILLE", "ville": "Lyon" },
  "expression": "Bonjour {{ $json.prenom }}",
  "attendu": "Bonjour camille"
}
\`\`\``,
  },
  {
    type: "code",
    libelle: "Code JavaScript",
    description: "Nœud Code, mode « Run Once for All Items »",
    texte: `\`\`\`bac-a-sable
{
  "type": "code",
  "titre": "Calculer le total de chaque commande",
  "consigne": "Ajoutez à chaque item un champ total égal à prix × quantite, puis renvoyez les items.",
  "donnees": [
    { "produit": "Carnet", "prix": 12, "quantite": 2 },
    { "produit": "Stylo", "prix": 3, "quantite": 5 }
  ],
  "code": [
    "for (const item of $input.all()) {",
    "  console.log(item.json.produit);",
    "}",
    "",
    "return $input.all();"
  ],
  "attendu": [
    { "produit": "Carnet", "prix": 12, "quantite": 2, "total": 24 },
    { "produit": "Stylo", "prix": 3, "quantite": 5, "total": 15 }
  ]
}
\`\`\``,
  },
  {
    type: "http",
    libelle: "Requête HTTP",
    description: "Appel d’une API publique, paramètres modifiables",
    texte: `\`\`\`bac-a-sable
{
  "type": "http",
  "titre": "Lister les premiers Pokémon",
  "consigne": "Changez le paramètre limit pour ne recevoir que 3 Pokémon, puis cliquez sur Envoyer.",
  "methode": "GET",
  "url": "https://pokeapi.co/api/v2/pokemon",
  "parametres": { "limit": "10" },
  "attendu": { "results": [{ "name": "bulbasaur" }, { "name": "ivysaur" }, { "name": "venusaur" }] }
}
\`\`\``,
  },
];

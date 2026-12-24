/* eslint-disable @typescript-eslint/no-require-imports -- préchargé par --require */
// Le code de l'application lancé par tsx, hors de Next, jusqu'à ses PDF. La condition « react-server » laisserait passer
// `server-only`, mais elle donne un React avec lequel les PDF ne se dessinent pas : `server-only` est donc neutralisé ici.
// @react-pdf/hyphenate, lui, ne s'annonce qu'à `import` alors que tsx passe par `require` : on lui donne son fichier.
const Module = require("node:module");
const { existsSync } = require("node:fs");
const { dirname, join } = require("node:path");

const VIDE = join(dirname(require.resolve("server-only")), "empty.js");
const PAQUET = "@react-pdf/hyphenate/";
const resoudre = Module._resolveFilename;
Module._resolveFilename = function (demande, parent, ...reste) {
  if (demande === "server-only") return VIDE;
  if (typeof demande !== "string" || !demande.startsWith(PAQUET)) return resoudre.call(this, demande, parent, ...reste);
  const racine = parent.paths.map((p) => join(p, ...PAQUET.split("/"))).find((p) => existsSync(p));
  if (!racine) return resoudre.call(this, demande, parent, ...reste);
  return join(racine, "lib", `${demande.slice(PAQUET.length)}.js`);
};

// Plusieurs processus sur un même serveur, pour une installation à plusieurs organismes. Un processus Node ne se sert que
// d'un cœur, soit une dizaine de pages par seconde : PROCESSUS=4 en lance quatre et répartit les organismes entre eux,
// selon leur taille, chacun toujours servi par le même (lib/organisme/repartition.ts). Sans PROCESSUS, ou sans registre : `node server.js`
// tel quel. Ce fichier n'a aucune dépendance : il tourne à côté de server.js dans l'image.

import { fork } from "node:child_process";
import http from "node:http";

const nombre = process.env.REGISTRE_DATABASE_URL ? Math.max(1, Math.floor(Number(process.env.PROCESSUS)) || 1) : 1;
const port = Number(process.env.PORT) || 3000;

if (nombre === 1) await import(new URL("./server.js", import.meta.url));
else {
  const agent = new http.Agent({ keepAlive: true, timeout: 60_000 });
  const processusParHote = new Map();
  const processusParOrganisme = new Map();
  const charge = Array(nombre).fill(0);
  const enfants = [];
  let arret = false;

  // Un organisme déjà attribué ne bouge plus ; les nouveaux vont, du plus grand au plus petit, au processus le moins
  // chargé. Le poids fixe compte la part d'un organisme qui ne dépend pas de sa taille (tâches de fond, mémoire).
  const attribuer = (organismes) => {
    const nouveaux = organismes.filter((o) => !processusParOrganisme.has(o.id)).sort((a, b) => b.actifs - a.actifs || (a.id < b.id ? -1 : 1));
    for (const o of nouveaux) {
      const numero = charge.indexOf(Math.min(...charge));
      charge[numero] += o.actifs + 10;
      processusParOrganisme.set(o.id, numero);
    }
    processusParHote.clear();
    for (const o of organismes) for (const hote of o.hotes) processusParHote.set(hote, processusParOrganisme.get(o.id));
  };
  const miens = (numero) => [...processusParOrganisme].filter(([, n]) => n === numero).map(([id]) => id);

  const lancer = (numero) => {
    const enfant = fork(new URL("./server.js", import.meta.url), {
      env: {
        ...process.env,
        PORT: String(port + 1 + numero),
        HOSTNAME: "127.0.0.1",
        PORT_PUBLIC: String(port),
        PROCESSUS_NUMERO: String(numero),
        PROCESSUS_NOMBRE: String(nombre),
        // Plus long que les connexions gardées ici : le processus ne ferme jamais une connexion qu'une requête va prendre
        KEEP_ALIVE_TIMEOUT: "75000",
      },
    });
    enfants[numero] = enfant;
    enfant.on("message", (m) => {
      if (!Array.isArray(m?.organismes)) return;
      attribuer(m.organismes);
      if (enfant.connected) enfant.send({ miens: miens(numero) });
    });
    enfant.on("exit", (code, signal) => {
      if (arret) {
        if (enfants.every((e) => e.exitCode !== null || e.signalCode !== null)) process.exit(0);
        return;
      }
      console.error(`[repartition] processus ${numero} arrêté (${signal ?? code}), relancé dans 1 s`);
      setTimeout(() => !arret && lancer(numero), 1000);
    });
  };
  for (let i = 0; i < nombre; i++) lancer(i);

  // Même règle que normaliserHote (lib/organisme/hotes.ts)
  const hoteDe = (requete) => (requete.headers.host ?? "").trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");

  const interroger = (numero) =>
    new Promise((resoudre) => {
      http
        .get({ host: "127.0.0.1", port: port + 1 + numero, path: "/api/sante", timeout: 4000 }, (r) => {
          r.resume();
          resoudre(r.statusCode === 200);
        })
        .on("timeout", function () {
          this.destroy();
        })
        .on("error", () => resoudre(false));
    });

  const serveur = http.createServer(async (requete, reponse) => {
    const hote = hoteDe(requete);
    // Contrôle de santé du serveur lui-même (un hôte qui n'est à aucun organisme) : tous les processus répondent
    if (requete.url === "/api/sante" && !processusParHote.has(hote)) {
      const ok = (await Promise.all(enfants.map((_, i) => interroger(i)))).every(Boolean);
      reponse.writeHead(ok ? 200 : 503, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify({ ok }));
      return;
    }
    const headers = { ...requete.headers };
    headers["x-forwarded-for"] ??= requete.socket.remoteAddress;
    const relais = http.request(
      { host: "127.0.0.1", port: port + 1 + (processusParHote.get(hote) ?? 0), method: requete.method, path: requete.url, headers, agent },
      (r) => {
        reponse.writeHead(r.statusCode, r.statusMessage, r.rawHeaders);
        r.pipe(reponse);
        r.on("error", () => reponse.destroy());
      },
    );
    relais.on("error", (erreur) => {
      if (reponse.destroyed) return;
      if (reponse.headersSent) return reponse.destroy();
      console.error(`[repartition] ${hote} : ${erreur.message}`);
      reponse.writeHead(503, { "retry-after": "2", "content-type": "text/plain; charset=utf-8" }).end("Service momentanément indisponible, réessayez.");
    });
    // Le visiteur est parti : le rendu en cours s'arrête aussi
    reponse.on("close", () => relais.destroy());
    requete.pipe(relais);
  });
  // Les gros envois de fichiers dépassent les 5 minutes par défaut ; server.js garde ses propres limites
  serveur.requestTimeout = 0;
  serveur.keepAliveTimeout = 65_000;
  serveur.listen(port, process.env.HOSTNAME || "0.0.0.0", () => console.log(`[repartition] ${nombre} processus derrière le port ${port}`));

  for (const signal of ["SIGTERM", "SIGINT"])
    process.once(signal, () => {
      arret = true;
      serveur.close();
      for (const e of enfants) e.kill(signal);
    });
}

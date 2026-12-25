// Au téléphone, un bouton ouvre la suite d'une liste (data-deplier, aria-controls) puis s'efface. La place repliée ne se
// voit qu'avec JavaScript et sous 48 rem : c'est la feuille de style de chaque section qui la cache, tant que data-deplie manque.
document.querySelectorAll<HTMLButtonElement>("[data-deplier]").forEach((bouton) =>
  bouton.addEventListener("click", () => {
    const suite = document.getElementById(bouton.getAttribute("aria-controls")!)!;
    suite.toggleAttribute("data-deplie", true);
    bouton.hidden = true;
    // Le clavier continue là où la liste reprend
    suite.tabIndex = -1;
    suite.focus({ preventScroll: true });
  }),
);

(() => {
  // Variante maison (admin-a) : regarde le frère du titre ET le frère de son parent, retire padding et bordures,
  // inclut les titres de fenêtres (hors alertdialog) et les titres h4.
  const res = [];
  const titres = [...document.querySelectorAll('h1,h2,h3,h4,[data-slot="card-title"],[data-slot="sheet-title"],[data-slot="dialog-title"],[data-titre]')]
    .filter((e) => e.offsetParent && !e.closest('[role="alertdialog"]') && !e.closest('.prose,[data-markdown]'));
  const vus = new Set();
  for (const t of titres) {
    const cands = [t.nextElementSibling, t.parentElement && t.parentElement.nextElementSibling];
    for (const c of cands) {
      if (!c || !c.offsetParent || vus.has(c)) continue;
      vus.add(c);
      if (c.matches('input,textarea,select,button,ul,ol,table,form,section,article,nav,[role=list],[role=tablist],[data-slot="field"]')) continue;
      if (c.querySelector('input,textarea,select,button,table,ul,ol,h1,h2,h3,h4')) continue;
      const txt = c.innerText.trim();
      if (!txt || txt.length < 3) continue;
      const cs = getComputedStyle(c);
      const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4;
      const h = c.getBoundingClientRect().height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - parseFloat(cs.borderTopWidth) - parseFloat(cs.borderBottomWidth);
      const lignes = Math.round(h / lh);
      if (lignes > 1) res.push({ titre: t.innerText.trim().slice(0, 50), lignes, texte: txt.slice(0, 110) });
    }
  }
  return JSON.stringify(res);
})()

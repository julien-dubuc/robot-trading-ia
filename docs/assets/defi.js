/* Mini-jeu « Défie les joueurs » : devine si le prix sera plus haut ou plus bas dans 5 jours. */
(() => {
  const TOURS = 10, PASSE = 60, FUTUR = 5;
  const box = document.getElementById("defi-chart");
  const actions = document.getElementById("defi-actions");
  const scoreBox = document.getElementById("defi-score");
  const NOMS = {};
  let data, partie;

  const BOTS = [
    { id: "toi", nom: "Toi", avatar: "🫵" },
    { id: "suiveur", nom: "Le Suiveur", avatar: "🏄" },
    { id: "contrarien", nom: "Le Contrarien", avatar: "🙃" },
    { id: "singe", nom: "Le Singe", avatar: "🐒" },
  ];

  function rsi(p, n = 14) {
    let g = 0, l = 0;
    for (let i = p.length - n; i < p.length; i++) {
      const d = p[i] - p[i - 1];
      d > 0 ? g += d : l -= d;
    }
    return l === 0 ? 100 : 100 - 100 / (1 + g / l);
  }

  // Version simplifiée des stratégies : ici, tout le monde doit choisir un sens.
  function choixBots(passe) {
    const n = passe.length;
    return {
      suiveur: passe[n - 1] >= passe[n - 6] ? "up" : "down",
      contrarien: rsi(passe) < 50 ? "up" : "down",
      singe: Math.random() < 0.5 ? "up" : "down",
    };
  }

  function record() {
    const r = JSON.parse(localStorage.getItem("defi-record") || "null");
    document.getElementById("defi-record").textContent = r ? `🏅 Ton record : ${r.score}/${TOURS} (${r.parties} partie${r.parties > 1 ? "s" : ""})` : "";
  }

  function nouvellePartie() {
    partie = { tour: 0, scores: { toi: 0, suiveur: 0, contrarien: 0, singe: 0 } };
    nouveauTour();
  }

  function nouveauTour() {
    partie.tour++;
    const tickers = Object.keys(data).filter(t => data[t]?.prix?.length > PASSE + FUTUR + 20);
    const t = tickers[Math.floor(Math.random() * tickers.length)];
    const s = data[t];
    const fin = PASSE + 14 + Math.floor(Math.random() * (s.prix.length - PASSE - FUTUR - 15));
    partie.courant = { t, debut: fin - PASSE + 1, fin, s };
    partie.courant.bots = choixBots(s.prix.slice(0, fin + 1));
    document.getElementById("defi-actif").textContent = `🕵️ Actif mystère n° ${partie.tour}`;
    document.getElementById("defi-round").textContent = `Manche ${partie.tour} / ${TOURS}`;
    dessiner(false);
    actions.innerHTML = `<button class="btn btn-up" data-c="up">▲ Ça va monter</button><button class="btn btn-down" data-c="down">▼ Ça va baisser</button>`;
    actions.querySelectorAll("button").forEach(b => b.onclick = () => repondre(b.dataset.c));
    afficherScores(null);
    document.querySelector(".reveal-msg")?.remove();
  }

  function points(s, a, b) {
    const out = [];
    for (let i = a; i <= b; i++) out.push({ x: s.dates[i], y: s.prix[i] });
    return out;
  }

  function dessiner(revele) {
    const { s, debut, fin } = partie.courant;
    const passe = points(s, debut, fin);
    const series = [{ id: "p", label: "Prix", color: "#a5b4fc", points: passe, area: true }];
    if (revele) {
      const fut = points(s, fin, fin + FUTUR);
      const monte = s.prix[fin + FUTUR] > s.prix[fin];
      series.push({ id: "f", label: "Suite", color: monte ? "#22c55e" : "#f43f5e", points: fut, animate: 900 });
    } else {
      // Les dates futures existent sur l'axe mais restent vides : on voit où ça se joue.
      series.push({ id: "f", label: "Suite", color: "transparent", points: points(s, fin, fin + FUTUR).map(p => ({ ...p, y: s.prix[fin] })) });
    }
    Charts.lines(box, series, { height: 300, revealFrom: PASSE - 1, tooltip: revele, yFormat: v => v.toLocaleString("fr-FR", { maximumFractionDigits: v < 10 ? 2 : 0 }) });
  }

  function afficherScores(choix, juste) {
    scoreBox.innerHTML = BOTS.map(b => {
      const c = choix?.[b.id];
      const ok = juste && c === juste;
      return `<div class="dsc ${b.id === "toi" ? "you" : ""} ${choix ? (ok ? "flash-ok" : "flash-ko") : ""}">
        <div class="dsc-a">${b.avatar}</div><div class="dsc-n">${b.nom}</div>
        <div class="dsc-s">${partie.scores[b.id]}</div>
        <div class="dsc-p ${c === "up" ? "up" : c === "down" ? "down" : "muted"}">${c ? (c === "up" ? "▲ hausse" : "▼ baisse") + (ok ? " ✓" : " ✗") : "réfléchit…"}</div>
      </div>`;
    }).join("");
  }

  function repondre(c) {
    const { s, fin, t, bots } = partie.courant;
    const v = (s.prix[fin + FUTUR] / s.prix[fin] - 1) * 100;
    const juste = v > 0 ? "up" : "down";
    const choix = { toi: c, ...bots };
    for (const k in choix) if (choix[k] === juste) partie.scores[k]++;
    dessiner(true);
    afficherScores(choix, juste);
    const mois = new Date(s.dates[fin] + "T12:00:00").toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
    document.getElementById("defi-actif").textContent = `${NOMS[t]?.logo || ""} C'était ${NOMS[t]?.nom || t} (${mois})`;
    actions.insertAdjacentHTML("beforebegin", `<div class="reveal-msg ${v > 0 ? "up" : "down"}">${c === juste ? "🎉 Bien vu !" : "😬 Raté !"} ${v > 0 ? "▲" : "▼"} ${(v > 0 ? "+" : "") + v.toFixed(2).replace(".", ",")} % en 5 jours</div>`);
    actions.innerHTML = partie.tour < TOURS
      ? `<button class="btn btn-primary" id="suivant">Manche suivante →</button>`
      : `<button class="btn btn-primary" id="suivant">Voir le résultat final 🏁</button>`;
    document.getElementById("suivant").onclick = partie.tour < TOURS ? nouveauTour : fin_;
  }

  function fin_() {
    document.querySelector(".reveal-msg")?.remove();
    const sc = partie.scores;
    const classement = BOTS.map(b => ({ ...b, s: sc[b.id] })).sort((a, b) => b.s - a.s);
    const r = JSON.parse(localStorage.getItem("defi-record") || '{"score":0,"parties":0}');
    r.parties++; r.score = Math.max(r.score, sc.toi);
    localStorage.setItem("defi-record", JSON.stringify(r));
    record();
    const msg = sc.toi > sc.singe ? (sc.toi >= 8 ? "Impressionnant. Ou très chanceux. 😎" : "Tu bats le singe. C'est déjà ça ! 🐒")
      : sc.toi === sc.singe ? "Égalité avec le singe. La bourse est cruelle. 🙈" : "Le singe t'a battu. Ne le dis à personne. 🙊";
    document.getElementById("defi-actif").textContent = "🏁 Fin de la partie";
    box.innerHTML = `<div class="defi-fin"><div class="big">${sc.toi} / ${TOURS}</div><p>${msg}</p>
      <p class="muted small">${classement.map((b, i) => `${["🥇", "🥈", "🥉", "4."][i]} ${b.avatar} ${b.nom} : ${b.s}`).join(" &nbsp;·&nbsp; ")}</p>
      <p class="muted small">Sur 10 coups, le hasard pèse énormément. C'est toute la leçon : il faut beaucoup de paris pour séparer le talent de la chance.</p></div>`;
    actions.innerHTML = `<button class="btn btn-primary" id="rejouer">🔄 Rejouer</button><button class="btn btn-ghost" id="partager">📋 Partager mon score</button>`;
    document.getElementById("rejouer").onclick = nouvellePartie;
    document.getElementById("partager").onclick = () => {
      const txt = `J'ai eu ${sc.toi}/${TOURS} au défi « L'IA contre le singe » 🐒🤖 (le singe : ${sc.singe}/${TOURS}). À toi : ${location.href.split("#")[0]}#defi`;
      navigator.clipboard?.writeText(txt).then(() => toast("Copié ! Colle-le où tu veux."), () => toast(txt));
    };
  }

  // Les 100 Ko de cours ne sont chargés que lorsque le visiteur approche du jeu
  function demarrer() {
    fetch("data/defi.json")
      .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(async d => {
        data = d;
        try { (await window.CLASSEMENT).actifs.forEach(a => NOMS[a.ticker] = a); }
        catch { /* les noms restent les symboles boursiers */ }
        record();
        nouvellePartie();
      })
      .catch(() => {
        box.innerHTML = `<div class="empty"><span class="big">🎮</span>Le jeu sera disponible après la première soirée du robot.</div>`;
        actions.innerHTML = "";
      });
  }
  if ("IntersectionObserver" in window) {
    const obs = new IntersectionObserver(e => {
      if (e.some(x => x.isIntersecting)) { obs.disconnect(); demarrer(); }
    }, { rootMargin: "800px" });
    obs.observe(document.getElementById("defi"));
  } else demarrer();
})();

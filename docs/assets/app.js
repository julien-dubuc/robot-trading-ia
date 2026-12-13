/* Affichage de l'arène à partir de data/classement.json (écrit chaque soir par le robot). */
const $ = s => document.querySelector(s);
const eur = v => v.toLocaleString("fr-FR", { maximumFractionDigits: 0 }) + " €";
const pct = (v, d = 2) => v == null ? "–" : (v > 0 ? "+" : "") + v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d }) + " %";
const cls = v => v > 0 ? "up" : v < 0 ? "down" : "flat";
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const FLECHE = { ACHETER: "▲", VENDRE: "▼", ATTENDRE: "•" };
const MOT = { ACHETER: "HAUSSE", VENDRE: "BAISSE", ATTENDRE: "RIEN" };

const state = { data: null, hidden: new Set(), highlight: null, journalIdx: 0, tab: "ouverte" };

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg; t.classList.add("show");
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2200);
}

/* ---------- Compte à rebours jusqu'à la prochaine soirée (22 h 30 UTC en semaine) ---------- */
function prochaineSoiree() {
  const n = new Date();
  const d = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate(), 22, 30));
  while (d <= n || d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 1);
  return d;
}
function tick() {
  const ms = prochaineSoiree() - new Date();
  const h = Math.floor(ms / 3.6e6), m = Math.floor(ms / 6e4) % 60, s = Math.floor(ms / 1000) % 60;
  $("#stat-countdown").textContent = h >= 24 ? `${Math.floor(h / 24)} j ${h % 24} h` : `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/* ---------- Accueil ---------- */
function renderHero(d) {
  const [a, b, c] = d.joueurs;
  $("#stat-manches").textContent = d.nb_manches;
  $("#stat-leader").textContent = d.nb_manches ? `${a.avatar} ${a.nom.replace(/^L[ea'] ?/, "")}` : "Ex æquo";
  const debut = new Date(d.saison_debut + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  $("#saison-label").textContent = `SAISON 1 · DEPUIS LE ${debut.toUpperCase()}`;
  const pod = (j, place, n) => `
    <div class="pod ${place}" style="--c:${j.couleur}">
      <div class="pod-avatar">${n === 1 && d.nb_manches ? '<span class="pod-crown">👑</span>' : ""}${j.avatar}</div>
      <div class="pod-name">${esc(j.nom)}</div>
      <div class="pod-perf ${cls(j.perf)}">${pct(j.perf)}</div>
      <div class="pod-block">${n}</div>
    </div>`;
  if (!d.nb_manches) {
    // Avant la première manche notée : tous les joueurs sur la ligne de départ
    $("#podium").innerHTML = `<div class="depart">${d.joueurs.map((j, i) => `
      <div class="depart-j" style="--c:${j.couleur};animation-delay:${i * 70}ms">
        <div class="pod-avatar">${j.avatar}</div>
        <div class="pod-name">${esc(j.nom)}</div>
        <div class="depart-cap">10 000 €</div>
      </div>`).join("")}</div>`;
    $("#podium").classList.add("is-depart");
  } else {
    $("#podium").classList.remove("is-depart");
    $("#podium").innerHTML = pod(b, "second", 2) + pod(a, "first", 1) + pod(c, "third", 3);
  }
  const ia = d.joueurs.find(j => j.id === "ia");
  $("#podium-note").innerHTML = !d.nb_manches
    ? `🏁 ${d.joueurs.length} joueurs sur la ligne de départ. ${d.manche_ouverte ? "Les premiers paris sont placés : " : ""}verdict à la prochaine soirée de semaine.`
    : `🤖 Le Comité IA est <b>${ia.rang}${ia.rang === 1 ? "er" : "e"}</b> sur ${d.joueurs.length}${ia.rang > d.joueurs.findIndex(j => j.id === "singe") + 1 ? ", derrière le singe 🐒" : ""}.`;
}

/* ---------- Classement ---------- */
function renderBoard(d) {
  const maj = d.mis_a_jour ? new Date(d.mis_a_jour).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" }) : "–";
  $("#maj").textContent = `Mis à jour le ${maj}`;
  const medal = ["🥇", "🥈", "🥉"];
  $("#board").innerHTML = d.joueurs.map(j => `
    <tr data-id="${j.id}" class="${state.highlight === j.id ? "sel" : ""}">
      <td class="rank">${d.nb_manches ? medal[j.rang - 1] || j.rang : "–"}</td>
      <td><div class="who"><div class="avatar" style="--c:${j.couleur}">${j.avatar}</div>
        <div><div class="who-name">${esc(j.nom)}${j.id === "ia" ? '<span class="tag-ia">IA</span>' : ""}</div>
        <div class="who-slogan">${esc(j.slogan)}</div></div></div></td>
      <td class="money">${eur(j.capital)}</td>
      <td class="perf ${cls(j.perf)}">${pct(j.perf)}</td>
      <td class="hide-sm"><div class="hit-txt">${j.reussite == null ? "–" : Math.round(j.reussite) + " %"} <span class="muted">(${j.paris_gagnes}/${j.paris_joues})</span></div>
        <div class="bar"><i style="width:${j.reussite || 0}%;background:${j.couleur}"></i></div></td>
      <td class="r mono hide-sm ${j.pire_chute < 0 ? "down" : "muted"}">${j.pire_chute < 0 ? pct(j.pire_chute, 1) : "–"}</td>
      <td class="hide-sm"><div class="forme">${j.forme.length ? j.forme.map(f => `<i class="${f}">${f}</i>`).join("") : '<span class="muted small">–</span>'}</div></td>
      <td class="hide-xs">${Charts.sparkline(j.courbe.map(p => p.capital), j.couleur)}</td>
    </tr>`).join("");
  $("#board").querySelectorAll("tr").forEach(tr => tr.onclick = () => {
    state.highlight = state.highlight === tr.dataset.id ? null : tr.dataset.id;
    renderBoard(d); renderCourse(d);
    $("#course").scrollIntoView({ behavior: "smooth", block: "center" });
  });
}

function renderCourse(d) {
  const chips = $("#chips");
  chips.innerHTML = d.joueurs.map(j => `<button class="chip ${state.hidden.has(j.id) ? "off" : ""}" data-id="${j.id}"><span class="sw" style="background:${j.couleur}"></span>${j.avatar} ${esc(j.nom.replace(/^L[ea] /, ""))}</button>`).join("");
  chips.querySelectorAll(".chip").forEach(c => c.onclick = () => {
    state.hidden.has(c.dataset.id) ? state.hidden.delete(c.dataset.id) : state.hidden.add(c.dataset.id);
    renderCourse(d);
  });
  const box = $("#course");
  if (d.nb_manches < 1) {
    box.innerHTML = `<div class="empty"><span class="big">🏁</span>Les joueurs sont sur la ligne de départ.<br>La course s'affichera après la première manche notée.</div>`;
    return;
  }
  Charts.lines(box, d.joueurs.map(j => ({ id: j.id, label: j.nom, color: j.couleur, avatar: j.avatar, points: j.courbe.map(p => ({ x: p.date, y: p.capital })) })),
    { height: 360, refLine: 10000, hidden: state.hidden, highlight: state.highlight, endLabels: true, yFormat: v => eur(v) });
}

/* ---------- Grille des paris ---------- */
function renderGrille(d) {
  const m = state.tab === "ouverte" ? d.manche_ouverte : d.derniere_manche;
  const leg = $("#manche-legende"), box = $("#grille");
  if (!m) {
    leg.textContent = "";
    box.innerHTML = `<div class="empty"><span class="big">⏳</span>${state.tab === "ouverte" ? "Pas de paris en cours." : "Aucune manche n'a encore été notée. Rendez-vous après la prochaine soirée !"}</div>`;
    return;
  }
  const res = state.tab === "derniere";
  const date = Charts.fmtDate(m.date);
  leg.innerHTML = res
    ? `Manche n° ${m.id} : paris du ${date}, notés le ${Charts.fmtDate(m.date_resultat)} · <span class="up">Vert</span> = bien vu, <span class="down">rouge</span> = raté.`
    : `Manche n° ${m.id} : paris placés le ${date} · verdict à la prochaine soirée. <b class="up">▲</b> hausse · <b class="down">▼</b> baisse · <b class="flat">•</b> rien`;
  const actifs = d.actifs.filter(a => Object.values(m.paris).some(p => p[a.ticker]) || (m.variations && a.ticker in m.variations));
  const tot = jid => {
    const vs = actifs.map(a => m.variations?.[a.ticker]).filter(v => v != null);
    if (!vs.length) return null;
    const pos = { ACHETER: 1, VENDRE: -1, ATTENDRE: 0 };
    return actifs.reduce((s, a) => s + (m.variations[a.ticker] != null ? (pos[m.paris[jid]?.[a.ticker]] || 0) * m.variations[a.ticker] : 0), 0) / vs.length;
  };
  let h = `<table class="grille"><thead><tr><th></th>${actifs.map(a => `<th><span class="lg">${a.logo}</span><span class="tk">${a.ticker.replace("-USD", "")}</span>${res ? `<span class="vr ${cls(m.variations[a.ticker])}">${m.variations[a.ticker] == null ? "fermé" : pct(m.variations[a.ticker], 1)}</span>` : `<span>${esc(a.nom)}</span>`}</th>`).join("")}${res ? "<th>Manche</th>" : ""}</tr></thead><tbody>`;
  for (const j of d.joueurs) {
    const p = m.paris[j.id];
    h += `<tr><td class="pl"><span>${j.avatar}</span>${esc(j.nom.replace(/^L[ea] /, ""))}</td>`;
    for (const a of actifs) {
      const dec = p?.[a.ticker];
      if (!dec) { h += `<td class="cell none" title="Absent">absent</td>`; continue; }
      let k = dec;
      const v = m.variations?.[a.ticker];
      if (res && v != null && dec !== "ATTENDRE" && v !== 0) k += ((dec === "ACHETER") === (v > 0)) ? " win" : " lose";
      h += `<td class="cell ${k}" title="${MOT[dec]}">${FLECHE[dec]}</td>`;
    }
    if (res) { const t = tot(j.id); h += `<td class="tot ${cls(t)}">${p ? pct(t) : "absent"}</td>`; }
    h += "</tr>";
  }
  box.innerHTML = h + "</tbody></table>";
}

/* ---------- Journal de l'IA ---------- */
function renderJournal(d) {
  const dates = $("#journal-dates"), box = $("#journal-cartes");
  if (!d.journal.length) {
    dates.innerHTML = "";
    box.innerHTML = `<div class="card empty" style="grid-column:1/-1"><span class="big">🤖</span>L'IA n'a pas encore joué. Ses raisonnements apparaîtront ici après la prochaine soirée.</div>`;
    return;
  }
  dates.innerHTML = d.journal.map((j, i) => `<button class="chip ${i === state.journalIdx ? "on" : ""}" data-i="${i}">${j.statut === "ouverte" ? "🔴 Ce soir" : Charts.fmtDate(j.date)}</button>`).join("");
  dates.querySelectorAll(".chip").forEach(c => c.onclick = () => { state.journalIdx = +c.dataset.i; renderJournal(d); });
  const manche = d.journal[state.journalIdx];
  box.innerHTML = manche.cartes.map(c => {
    const i = c.indicateurs || {};
    const logo = d.actifs.find(a => a.ticker === c.ticker)?.logo || "";
    const s = c.sentiment;
    const sLabel = s == null ? "–" : s > 0.15 ? "😊 positive" : s < -0.15 ? "😟 négative" : "😐 neutre";
    let v;
    if (manche.statut === "ouverte") v = `<div class="verdict attente">⏳ Verdict à la prochaine soirée</div>`;
    else if (c.verdict === "gagne") v = `<div class="verdict gagne">✅ Bien vu : ${pct(c.variation)}</div>`;
    else if (c.verdict === "perdu") v = `<div class="verdict perdu">❌ Raté : ${pct(c.variation)}</div>`;
    else v = `<div class="verdict neutre">${c.variation == null ? "Marché fermé" : `Pas de pari · l'actif a fait ${pct(c.variation)}`}</div>`;
    return `<article class="jcard ${manche.statut === "terminee" ? c.verdict || "" : ""}">
      <div class="jhead"><div class="jname">${logo} ${esc(c.nom)}<small>${c.ticker}</small></div><span class="badge ${c.decision}">${FLECHE[c.decision]} ${MOT[c.decision]}</span></div>
      ${c.conviction != null ? `<div class="conv">Conviction <div class="bar"><i style="width:${c.conviction}%;background:linear-gradient(90deg,#6d28d9,#22d3ee)"></i></div><b>${c.conviction} %</b></div>` : ""}
      ${c.raison ? `<p class="quote">« ${esc(c.raison)} »</p>` : ""}
      <div class="kpis">
        <div class="kpi"><div class="kpi-v ${cls(i.var_5j)}">${pct(i.var_5j, 1)}</div><div class="kpi-l">sur 5 jours</div></div>
        <div class="kpi"><div class="kpi-v">${i.rsi14 ?? "–"}</div><div class="kpi-l">RSI 14 j</div></div>
        <div class="kpi"><div class="kpi-v">${sLabel}</div><div class="kpi-l">presse ${s == null ? "" : `(${s > 0 ? "+" : ""}${s.toFixed(2)})`}</div></div>
      </div>
      ${c.titres.length ? `<details><summary>📰 Ce qu'elle a lu (${c.titres.length} titres)</summary><ul>${c.titres.map(t => `<li>${esc(t)}</li>`).join("")}</ul></details>` : ""}
      ${v}
    </article>`;
  }).join("");
}

function renderFame(d) {
  const item = x => `<div class="fame"><div class="fame-imp ${cls(x.impact)}">${pct(x.impact, 1)}</div>
    <div><div class="fame-t">${FLECHE[x.decision]} <b>${MOT[x.decision]}</b> sur ${esc(x.nom)}${x.conviction != null ? ` · sûre à ${x.conviction} %` : ""} <span class="muted small">(${Charts.fmtDate(x.date)})</span></div>
    ${x.raison ? `<div class="fame-r">« ${esc(x.raison)} »</div>` : ""}</div></div>`;
  $("#honte").innerHTML = d.honte.length ? d.honte.map(item).join("") : `<p class="muted small">Pas encore d'erreur. Ça ne durera pas. 😏</p>`;
  $("#genie").innerHTML = d.genie.length ? d.genie.map(item).join("") : `<p class="muted small">Pas encore de pari gagnant.</p>`;
  const n = d.calibration.reduce((s, x) => s + x.paris, 0);
  if (n < 10) $("#calibration").innerHTML = `<div class="empty"><span class="big">🔬</span>Il faut au moins 10 paris notés pour juger (${n} pour l'instant).</div>`;
  else Charts.calibration($("#calibration"), d.calibration);
}

function renderPlayers(d) {
  $("#players").innerHTML = d.joueurs.slice().sort((a, b) => (a.id === "ia" ? -1 : b.id === "ia" ? 1 : 0)).map(j => `
    <div class="pcard" style="--c:${j.couleur}">
      <div class="prk">${d.nb_manches ? `#${j.rang} · ${pct(j.perf)}` : ""}</div>
      <div class="avatar" style="--c:${j.couleur}">${j.avatar}</div>
      <h3>${esc(j.nom)}</h3>
      <p class="slogan">« ${esc(j.slogan)} »</p>
      <p class="meth">${esc(j.methode)}</p>
    </div>`).join("");
}

function renderAll() {
  const d = state.data;
  renderHero(d); renderBoard(d); renderCourse(d); renderGrille(d); renderJournal(d); renderFame(d); renderPlayers(d);
}

document.querySelectorAll("#manche-tabs button").forEach(b => b.onclick = () => {
  document.querySelectorAll("#manche-tabs button").forEach(x => x.classList.toggle("on", x === b));
  state.tab = b.dataset.t; renderGrille(state.data);
});

let resizeT;
window.addEventListener("resize", () => { clearTimeout(resizeT); resizeT = setTimeout(() => state.data && (renderCourse(state.data), renderFame(state.data)), 200); });

tick(); setInterval(tick, 1000);

// Une seule requête, partagée avec le mini-jeu (et préchargée par le <head>)
window.CLASSEMENT = fetch("data/classement.json")
  .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });

window.CLASSEMENT
  .then(d => {
    state.data = d;
    if (!d.manche_ouverte && d.derniere_manche) {
      state.tab = "derniere";
      document.querySelectorAll("#manche-tabs button").forEach(x => x.classList.toggle("on", x.dataset.t === "derniere"));
    }
    renderAll();
  })
  .catch(() => {
    $("#classement").insertAdjacentHTML("afterbegin", `<div class="banner">⏳ Les premiers paris arrivent après la prochaine soirée du robot (en semaine, vers 23 h 30). En attendant, <a href="#defi">🎮 joue au défi</a> : il marche déjà !</div>`);
    $("#podium-note").textContent = "La saison n'a pas encore commencé.";
  });

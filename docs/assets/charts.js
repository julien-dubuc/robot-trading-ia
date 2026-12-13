/* Petits graphiques SVG faits maison : aucune dépendance externe. */
const Charts = (() => {
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs = {}, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (parent) parent.appendChild(n);
    return n;
  };
  const fmtDate = d => new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" });

  function niceTicks(min, max, n = 4) {
    const span = max - min || 1;
    const step0 = span / n;
    const mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= step0);
    const ticks = [];
    for (let v = Math.floor(min / step) * step; v <= max + step * 0.001; v += step) ticks.push(+v.toFixed(6));
    return ticks;
  }

  /**
   * Graphique en lignes.
   * series: [{id, label, color, avatar, points: [{x: "YYYY-MM-DD", y}]}]
   * opts: {height, yFormat, refLine, hidden: Set, highlight, revealFrom, animate}
   */
  function lines(container, series, opts = {}) {
    container.innerHTML = "";
    container.style.position = "relative";
    const W = container.clientWidth || 800;
    const H = opts.height || 340;
    const pad = { t: 16, r: opts.endLabels ? 56 : 16, b: 28, l: 64 };
    const visibles = series.filter(s => !(opts.hidden && opts.hidden.has(s.id)));
    const allX = [...new Set(series.flatMap(s => s.points.map(p => p.x)))].sort();
    const allY = visibles.flatMap(s => s.points.map(p => p.y)).concat(opts.refLine != null ? [opts.refLine] : []);
    if (!allY.length) return;
    let yMin = Math.min(...allY), yMax = Math.max(...allY);
    const m = (yMax - yMin) * 0.1 || Math.abs(yMax) * 0.01 || 1;
    yMin -= m; yMax += m;
    const ticks = niceTicks(yMin, yMax);
    yMin = Math.min(yMin, ticks[0]); yMax = Math.max(yMax, ticks[ticks.length - 1]);

    const xi = Object.fromEntries(allX.map((x, i) => [x, i]));
    const X = i => pad.l + (allX.length === 1 ? (W - pad.l - pad.r) / 2 : (i / (allX.length - 1)) * (W - pad.l - pad.r));
    const Y = v => pad.t + (1 - (v - yMin) / (yMax - yMin)) * (H - pad.t - pad.b);
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, width: "100%", height: H, role: "img" }, container);
    const yFmt = opts.yFormat || (v => v.toLocaleString("fr-FR"));

    for (const t of ticks) {
      if (t < yMin || t > yMax) continue;
      el("line", { x1: pad.l, x2: W - pad.r, y1: Y(t), y2: Y(t), class: "gridline" }, svg);
      el("text", { x: pad.l - 10, y: Y(t) + 4, "text-anchor": "end", class: "axis" }, svg).textContent = yFmt(t);
    }
    if (opts.refLine != null) {
      el("line", { x1: pad.l, x2: W - pad.r, y1: Y(opts.refLine), y2: Y(opts.refLine), stroke: "rgba(255,255,255,.25)", "stroke-dasharray": "4 5" }, svg);
    }
    const nLab = Math.min(allX.length, W < 500 ? 3 : 6);
    for (let k = 0; k < nLab; k++) {
      const i = nLab === 1 ? 0 : Math.round((k / (nLab - 1)) * (allX.length - 1));
      el("text", { x: X(i), y: H - 6, "text-anchor": k === 0 ? "start" : k === nLab - 1 ? "end" : "middle", class: "axis" }, svg).textContent = fmtDate(allX[i]);
    }
    if (opts.revealFrom != null) {
      const x0 = X(opts.revealFrom);
      el("rect", { x: x0, y: pad.t, width: W - pad.r - x0, height: H - pad.t - pad.b, fill: "rgba(139,92,246,.07)" }, svg);
      el("line", { x1: x0, x2: x0, y1: pad.t, y2: H - pad.b, stroke: "rgba(139,92,246,.6)", "stroke-dasharray": "3 4" }, svg);
    }

    const paths = {};
    for (const s of visibles) {
      if (!s.points.length) continue;
      const d = s.points.map((p, k) => `${k ? "L" : "M"}${X(xi[p.x]).toFixed(1)},${Y(p.y).toFixed(1)}`).join("");
      if (s.area) {
        const last = s.points[s.points.length - 1], first = s.points[0];
        const gid = "g" + Math.random().toString(36).slice(2);
        const grad = el("linearGradient", { id: gid, x1: 0, x2: 0, y1: 0, y2: 1 }, el("defs", {}, svg));
        el("stop", { offset: "0%", "stop-color": s.color, "stop-opacity": .28 }, grad);
        el("stop", { offset: "100%", "stop-color": s.color, "stop-opacity": 0 }, grad);
        el("path", { d: `${d}L${X(xi[last.x])},${H - pad.b}L${X(xi[first.x])},${H - pad.b}Z`, fill: `url(#${gid})` }, svg);
      }
      const p = el("path", { d, class: "serie", stroke: s.color }, svg);
      if (s.dash) p.setAttribute("stroke-dasharray", "5 5");
      if (opts.highlight) p.classList.add(opts.highlight === s.id ? "hi" : "dim");
      const anim = s.animate || opts.animate;
      if (anim) {
        const L = p.getTotalLength();
        p.style.strokeDasharray = L; p.style.strokeDashoffset = L;
        p.getBoundingClientRect();
        p.style.transition = `stroke-dashoffset ${anim}ms ease-out`;
        p.style.strokeDashoffset = 0;
      }
      paths[s.id] = p;
      if (opts.endLabels && s.avatar) {
        const last = s.points[s.points.length - 1];
        const g = el("g", { transform: `translate(${X(xi[last.x]) + 16},${Y(last.y)})` }, svg);
        el("circle", { r: 13, fill: "#141729", stroke: s.color, "stroke-width": 2 }, g);
        el("text", { "text-anchor": "middle", y: 5, "font-size": 14 }, g).textContent = s.avatar;
        if (opts.highlight && opts.highlight !== s.id) g.setAttribute("opacity", .2);
      }
    }

    // Infobulle au survol
    if (opts.tooltip !== false && allX.length > 1) {
      const tip = document.createElement("div");
      tip.className = "chart-tip";
      container.appendChild(tip);
      const guide = el("line", { y1: pad.t, y2: H - pad.b, stroke: "rgba(255,255,255,.2)", visibility: "hidden" }, svg);
      svg.addEventListener("mousemove", e => {
        const r = svg.getBoundingClientRect();
        const mx = (e.clientX - r.left) * (W / r.width);
        const i = Math.max(0, Math.min(allX.length - 1, Math.round(((mx - pad.l) / (W - pad.l - pad.r)) * (allX.length - 1))));
        const x = allX[i];
        guide.setAttribute("x1", X(i)); guide.setAttribute("x2", X(i)); guide.setAttribute("visibility", "visible");
        const rows = visibles.map(s => ({ s, p: s.points.find(p => p.x === x) })).filter(o => o.p).sort((a, b) => b.p.y - a.p.y);
        tip.innerHTML = `<div class="muted">${fmtDate(x)}</div>` + rows.map(o =>
          `<div>${o.s.avatar || "●"} ${o.s.label} : <b style="color:${o.s.color}">${yFmt(o.p.y)}</b></div>`).join("");
        tip.style.display = "block";
        const px = (X(i) / W) * r.width;
        tip.style.left = (px > r.width / 2 ? px - tip.offsetWidth - 12 : px + 12) + "px";
        tip.style.top = "10px";
      });
      svg.addEventListener("mouseleave", () => { tip.style.display = "none"; guide.setAttribute("visibility", "hidden"); });
    }
    return { svg, X, Y, paths };
  }

  function sparkline(points, color, w = 96, h = 30) {
    if (points.length < 2) return `<svg width="${w}" height="${h}"><line x1="0" x2="${w}" y1="${h / 2}" y2="${h / 2}" stroke="${color}" stroke-opacity=".4" stroke-dasharray="3 3"/></svg>`;
    const min = Math.min(...points), max = Math.max(...points), span = max - min || 1;
    const d = points.map((v, i) => `${i ? "L" : "M"}${((i / (points.length - 1)) * (w - 4) + 2).toFixed(1)},${(h - 3 - ((v - min) / span) * (h - 6)).toFixed(1)}`).join("");
    return `<svg width="${w}" height="${h}"><path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }

  /* Barres de calibration : réussite réelle vs conviction annoncée */
  function calibration(container, data) {
    container.innerHTML = "";
    const W = container.clientWidth || 700, H = 240, pad = { t: 14, r: 10, b: 44, l: 44 };
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, width: "100%", height: H }, container);
    const bw = (W - pad.l - pad.r) / data.length;
    const Y = v => pad.t + (1 - v / 100) * (H - pad.t - pad.b);
    for (const t of [0, 25, 50, 75, 100]) {
      el("line", { x1: pad.l, x2: W - pad.r, y1: Y(t), y2: Y(t), class: "gridline" }, svg);
      el("text", { x: pad.l - 8, y: Y(t) + 4, "text-anchor": "end", class: "axis" }, svg).textContent = t + " %";
    }
    data.forEach((d, i) => {
      const x = pad.l + i * bw;
      if (d.reussite != null) {
        const good = Math.abs(d.reussite - d.annonce) <= 10;
        el("rect", { x: x + bw * 0.2, width: bw * 0.6, y: Y(d.reussite), height: Y(0) - Y(d.reussite), rx: 6,
          fill: good ? "rgba(34,197,94,.55)" : "rgba(139,92,246,.6)" }, svg);
        el("text", { x: x + bw / 2, y: Y(d.reussite) - 6, "text-anchor": "middle", class: "axis", fill: "#eceefb" }, svg).textContent = Math.round(d.reussite) + " %";
      }
      el("line", { x1: x + bw * 0.12, x2: x + bw * 0.88, y1: Y(d.annonce), y2: Y(d.annonce), stroke: "#fbbf24", "stroke-width": 2, "stroke-dasharray": "4 3" }, svg);
      el("text", { x: x + bw / 2, y: H - 24, "text-anchor": "middle", class: "axis" }, svg).textContent = d.tranche;
      el("text", { x: x + bw / 2, y: H - 8, "text-anchor": "middle", class: "axis", "font-size": 10 }, svg).textContent = d.paris + " paris";
    });
  }

  return { lines, sparkline, calibration, fmtDate };
})();

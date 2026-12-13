"""Calcul du classement à partir de l'historique des manches.

Règle de notation, identique pour tous :
- ACHETER = +1 (gagne si l'actif monte), VENDRE = -1 (gagne s'il baisse), ATTENDRE = 0.
- Le capital du joueur est réparti à parts égales sur les actifs de la manche.
- Rendement de la manche = moyenne de (position × variation de l'actif).
"""

from __future__ import annotations

from .config import CAPITAL_DEPART, JOUEURS, UNIVERS

POSITION = {"ACHETER": 1, "VENDRE": -1, "ATTENDRE": 0}
NOMS = {a["ticker"]: a["nom"] for a in UNIVERS}


def _rendement_manche(paris: dict, resultats: dict) -> tuple[float, int, int]:
    """Rendement (en %) d'un joueur sur une manche, nombre de paris gagnés et joués."""
    valides = [t for t, r in resultats.items() if r.get("var") is not None]
    if not valides:
        return 0.0, 0, 0
    total, gagnes, joues = 0.0, 0, 0
    for t in valides:
        pari = paris.get(t)
        pos = POSITION.get(pari["d"], 0) if pari else 0
        var = resultats[t]["var"]
        total += pos * var
        if pos != 0 and var != 0:
            joues += 1
            gagnes += 1 if pos * var > 0 else 0
    return total / len(valides), gagnes, joues


def _pire_chute(courbe: list[float]) -> float:
    sommet, pire = courbe[0], 0.0
    for v in courbe:
        sommet = max(sommet, v)
        pire = min(pire, (v / sommet - 1) * 100)
    return round(pire, 2)


def calculer(etat: dict) -> dict:
    terminees = [m for m in etat["manches"] if m["statut"] == "terminee"]
    ouverte = next((m for m in etat["manches"] if m["statut"] == "ouverte"), None)

    joueurs = []
    for j in JOUEURS:
        capital, courbe = CAPITAL_DEPART, [{"date": etat["saison_debut"], "capital": CAPITAL_DEPART}]
        gagnes = joues = 0
        forme, absences = [], 0
        meilleure = pire = None
        for m in terminees:
            paris = m["paris"].get(j["id"])
            if paris is None:
                absences += 1
                paris = {}
            r, g, n = _rendement_manche(paris, m["resultats"])
            capital *= 1 + r / 100
            gagnes += g
            joues += n
            courbe.append({"date": m["date_resultat"], "capital": round(capital, 2)})
            forme.append("V" if r > 0 else "D" if r < 0 else "N")
            if meilleure is None or r > meilleure:
                meilleure = r
            if pire is None or r < pire:
                pire = r
        joueurs.append({
            **j,
            "capital": round(capital, 2),
            "perf": round((capital / CAPITAL_DEPART - 1) * 100, 2),
            "reussite": round(gagnes / joues * 100, 1) if joues else None,
            "paris_gagnes": gagnes,
            "paris_joues": joues,
            "pire_chute": _pire_chute([p["capital"] for p in courbe]),
            "meilleure_manche": round(meilleure, 2) if meilleure is not None else None,
            "pire_manche": round(pire, 2) if pire is not None else None,
            "forme": forme[-5:],
            "absences": absences,
            "courbe": courbe,
        })
    joueurs.sort(key=lambda x: (-x["capital"], x["id"] != "ia"))
    for i, j in enumerate(joueurs, 1):
        j["rang"] = i

    return {
        "saison_debut": etat["saison_debut"],
        "mis_a_jour": etat.get("mis_a_jour"),
        "nb_manches": len(terminees),
        "actifs": UNIVERS,
        "joueurs": joueurs,
        "derniere_manche": _grille(terminees[-1]) if terminees else None,
        "manche_ouverte": _grille(ouverte) if ouverte else None,
        "journal": _journal(terminees, ouverte),
        "calibration": _calibration(terminees),
        "honte": _extremes(terminees, pire=True),
        "genie": _extremes(terminees, pire=False),
    }


def _grille(m: dict) -> dict:
    """Tous les paris d'une manche, actif par actif, avec le résultat s'il est connu."""
    res = m.get("resultats") or {}
    return {
        "id": m["id"],
        "date": m["date"],
        "date_resultat": m.get("date_resultat"),
        "variations": {t: r.get("var") for t, r in res.items()},
        "paris": {jid: {t: p["d"] for t, p in paris.items()} for jid, paris in m["paris"].items()},
    }


def _paris_ia(manches: list[dict]):
    for m in manches:
        for t, pari in (m["paris"].get("ia") or {}).items():
            var = (m.get("resultats") or {}).get(t, {}).get("var")
            yield m, t, pari, var


def _journal(terminees: list[dict], ouverte: dict | None) -> list[dict]:
    """Les raisonnements de l'IA : la manche en cours et les 5 dernières terminées."""
    manches = ([ouverte] if ouverte else []) + list(reversed(terminees[-5:]))
    sortie = []
    for m in manches:
        cartes = []
        for t, pari in (m["paris"].get("ia") or {}).items():
            actif = m["actifs"].get(t, {})
            senti = actif.get("sentiment") or {}
            var = (m.get("resultats") or {}).get(t, {}).get("var")
            pos = POSITION[pari["d"]]
            cartes.append({
                "ticker": t,
                "nom": NOMS.get(t, t),
                "decision": pari["d"],
                "conviction": pari.get("c"),
                "raison": pari.get("r"),
                "indicateurs": actif.get("indicateurs"),
                "sentiment": senti.get("score"),
                "titres": [x["titre"] for x in senti.get("titres", [])[:3]],
                "variation": var,
                "verdict": None if var is None or pos == 0 or var == 0
                else ("gagne" if pos * var > 0 else "perdu"),
            })
        if cartes:
            sortie.append({"id": m["id"], "date": m["date"], "statut": m["statut"], "cartes": cartes})
    return sortie


def _calibration(terminees: list[dict]) -> list[dict]:
    """Quand l'IA annonce X % de conviction, a-t-elle raison X % du temps ?"""
    tranches = [(0, 49), (50, 59), (60, 69), (70, 79), (80, 89), (90, 100)]
    stats = {tr: [0, 0] for tr in tranches}
    for _, _, pari, var in _paris_ia(terminees):
        pos = POSITION[pari["d"]]
        if pos == 0 or not var or pari.get("c") is None:
            continue
        for tr in tranches:
            if tr[0] <= pari["c"] <= tr[1]:
                stats[tr][0] += 1
                stats[tr][1] += 1 if pos * var > 0 else 0
    return [{"tranche": f"{a}–{b} %", "annonce": (a + b) / 2, "paris": n,
             "reussite": round(g / n * 100, 1) if n else None}
            for (a, b), (n, g) in stats.items()]


def _extremes(terminees: list[dict], pire: bool, n: int = 5) -> list[dict]:
    """Mur de la honte (grosses erreurs sûres d'elles) ou coups de génie de l'IA."""
    liste = []
    for m, t, pari, var in _paris_ia(terminees):
        pos = POSITION[pari["d"]]
        if pos == 0 or not var:
            continue
        gain = pos * var
        if (gain < 0) != pire:
            continue
        liste.append({"date": m["date"], "ticker": t, "nom": NOMS.get(t, t), "decision": pari["d"],
                      "conviction": pari.get("c"), "raison": pari.get("r"),
                      "variation": var, "impact": round(gain, 2)})
    liste.sort(key=lambda x: (x["impact"] * (1 if pire else -1), -(x["conviction"] or 0)))
    return liste[:n]

"""Lance une soirée de l'arène :

    python -m arena            # soirée complète (IA comprise)
    python -m arena --sans-ia  # uniquement les joueurs à règles, pour tester vite

Une soirée = 1) on note la manche de la veille avec les vrais prix,
             2) on ouvre la manche suivante : chaque joueur parie sur chaque actif,
             3) on recalcule le classement et on écrit les fichiers lus par le site.
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from datetime import datetime, timezone

from . import classement, donnees, ia, joueurs
from .config import DATA_DIR, JOUEURS, UNIVERS

FICHIER_MANCHES = DATA_DIR / "manches.json"
FICHIER_CLASSEMENT = DATA_DIR / "classement.json"
FICHIER_DEFI = DATA_DIR / "defi.json"
BUDGET_LLM_S = 30 * 60  # 30 minutes maximum de réflexion pour l'IA


def charger() -> dict:
    if FICHIER_MANCHES.exists():
        return json.loads(FICHIER_MANCHES.read_text(encoding="utf-8"))
    return {"saison_debut": None, "manches": []}


def ecrire(chemin, contenu, compact=False):
    chemin.parent.mkdir(parents=True, exist_ok=True)
    texte = json.dumps(contenu, ensure_ascii=False, separators=(",", ":")) if compact \
        else json.dumps(contenu, ensure_ascii=False, indent=1)
    chemin.write_text(texte, encoding="utf-8")


def noter(manche: dict, historiques: dict) -> bool:
    """Compare les prix au moment du pari aux derniers prix connus.
    Renvoie False si le marché n'a pas encore bougé (jour férié, relance le même soir…)."""
    resultats, avances = {}, 0
    for t, actif in manche["actifs"].items():
        closes = historiques.get(t)
        if closes is None:
            resultats[t] = {"var": None}
            continue
        date_new = closes.index[-1].strftime("%Y-%m-%d")
        if date_new <= actif["date_prix"]:
            resultats[t] = {"var": None, "prix": actif["prix"], "date_prix": actif["date_prix"]}
            continue
        prix = round(float(closes.iloc[-1]), 4)
        resultats[t] = {"prix": prix, "date_prix": date_new,
                        "var": round((prix / actif["prix"] - 1) * 100, 3)}
        if t != "BTC-USD":  # le bitcoin bouge tous les jours, il ne compte pas pour décider
            avances += 1
    actions = sum(1 for t in manche["actifs"] if t != "BTC-USD")
    if avances < max(1, actions // 2):
        return False
    manche["resultats"] = resultats
    manche["statut"] = "terminee"
    manche["date_resultat"] = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    return True


def ouvrir(etat: dict, historiques: dict, aujourd_hui: str, avec_ia: bool) -> dict:
    llm_ok = False
    if avec_ia:
        print("🧠 Chargement du LLM…")
        llm_ok = ia.charger_llm()
        if not llm_ok:
            print("⚠️  LLM indisponible : le Comité IA ne jouera pas ce soir.")
    manche = {"id": len(etat["manches"]) + 1, "date": aujourd_hui, "statut": "ouverte",
              "actifs": {}, "paris": {j["id"]: {} for j in JOUEURS},
              "resultats": None, "date_resultat": None}
    debut = time.monotonic()
    for a in UNIVERS:
        t = a["ticker"]
        closes = historiques.get(t)
        if closes is None or len(closes) < 30:
            continue
        # Sécurité : si le LLM est trop lent ce soir, l'IA passe son tour sur les actifs
        # restants, pour que la soirée se termine et soit enregistrée quoi qu'il arrive.
        if llm_ok and time.monotonic() - debut > BUDGET_LLM_S:
            print("⏱️  Budget de temps du LLM dépassé : l'IA s'arrête là pour ce soir.")
            llm_ok = False
        ind = donnees.indicateurs(closes)
        senti = ia.sentiment(donnees.actualites(t, a["nom"])) if avec_ia else None
        manche["actifs"][t] = {"prix": round(float(closes.iloc[-1]), 4),
                               "date_prix": closes.index[-1].strftime("%Y-%m-%d"),
                               "indicateurs": ind, "sentiment": senti}
        paris = {
            "suiveur": joueurs.suiveur(ind),
            "contrarien": joueurs.contrarien(ind),
            "singe": joueurs.singe(aujourd_hui, t),
            "paresseux": joueurs.paresseux(),
            "presse": joueurs.presse(senti),
            "ia": joueurs.comite_ia(a["nom"], t, ind, senti, llm_ok),
            "astrologue": joueurs.astrologue(aujourd_hui),
        }
        paris["mouton"] = joueurs.mouton(list(paris.values()))
        resume = []
        for jid, pari in paris.items():
            if pari is not None:
                manche["paris"][jid][t] = pari
                resume.append(f"{jid}={pari['d'][:3]}")
        print(f"   {a['logo']} {t:8} {' '.join(resume)}")
    # Un joueur qui n'a rien pu parier ce soir est noté absent
    manche["paris"] = {j: p for j, p in manche["paris"].items() if p}
    return manche


def defi_a_rafraichir() -> bool:
    try:
        maj = json.loads(FICHIER_DEFI.read_text(encoding="utf-8"))["maj"]
        return (datetime.now(timezone.utc).date() - datetime.fromisoformat(maj).date()).days >= 7
    except Exception:
        return True


def main():
    parser = argparse.ArgumentParser(description="Lance une soirée de l'arène")
    parser.add_argument("--sans-ia", action="store_true",
                        help="ne charge ni FinBERT ni le LLM (test rapide)")
    args = parser.parse_args()
    if hasattr(sys.stdout, "reconfigure"):  # émojis lisibles même dans la console Windows
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    aujourd_hui = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    etat = charger()
    etat["saison_debut"] = etat["saison_debut"] or aujourd_hui

    print("📥 Téléchargement des prix…")
    historiques = donnees.historiques([a["ticker"] for a in UNIVERS], "2y")
    # Lancée en journée (push, bouton manuel), la soirée ignore la séance du jour, encore
    # en cours : paris et notation se font toujours sur des cours de clôture complets.
    maintenant = datetime.now(timezone.utc)
    if (maintenant.hour, maintenant.minute) < (21, 30):
        historiques = {t: c[c.index.strftime("%Y-%m-%d") < aujourd_hui] for t, c in historiques.items()}

    ouverte = next((m for m in etat["manches"] if m["statut"] == "ouverte"), None)
    if ouverte:
        if noter(ouverte, historiques):
            print(f"✅ Manche {ouverte['id']} notée.")
            ouverte = None
        else:
            print(f"⏸️  Manche {ouverte['id']} : le marché n'a pas encore bougé, on attend.")

    if ouverte is None:
        print("🎲 Les joueurs parient…")
        etat["manches"].append(ouvrir(etat, historiques, aujourd_hui, not args.sans_ia))

    etat["mis_a_jour"] = datetime.now(timezone.utc).isoformat(timespec="minutes")
    ecrire(FICHIER_MANCHES, etat)
    ecrire(FICHIER_CLASSEMENT, classement.calculer(etat), compact=True)

    # Données du mini-jeu : 2 ans de cours par actif. Rafraîchies une fois par semaine
    # seulement, pour ne pas alourdir l'historique git de 100 Ko chaque soir.
    if defi_a_rafraichir():
        defi = {"maj": aujourd_hui}
        for t, closes in historiques.items():
            defi[t] = {"dates": [d.strftime("%Y-%m-%d") for d in closes.index],
                       "prix": [round(float(p), 2) for p in closes]}
        ecrire(FICHIER_DEFI, defi, compact=True)
    print(f"💾 Fichiers écrits dans {DATA_DIR}")


if __name__ == "__main__":
    main()

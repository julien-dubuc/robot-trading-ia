"""Les stratégies des joueurs. Chacune reçoit les mêmes informations et rend un pari :
ACHETER (pari à la hausse), VENDRE (pari à la baisse) ou ATTENDRE (pas de pari)."""

from __future__ import annotations

import random
from collections import Counter
from datetime import datetime

from . import ia


def suiveur(ind: dict) -> dict:
    if ind["var_5j"] > 1:
        return {"d": "ACHETER"}
    if ind["var_5j"] < -1:
        return {"d": "VENDRE"}
    return {"d": "ATTENDRE"}


def contrarien(ind: dict) -> dict:
    if ind["rsi14"] < 35:
        return {"d": "ACHETER"}
    if ind["rsi14"] > 65:
        return {"d": "VENDRE"}
    return {"d": "ATTENDRE"}


def singe(date: str, ticker: str) -> dict:
    # Graine = date + actif : n'importe qui peut refaire le tirage et vérifier.
    tirage = random.Random(f"{date}-{ticker}").choice(["ACHETER", "VENDRE", "ATTENDRE"])
    return {"d": tirage}


def paresseux() -> dict:
    return {"d": "ACHETER"}


def presse(senti: dict | None) -> dict | None:
    if senti is None:
        return None
    if senti["score"] > 0.15:
        return {"d": "ACHETER"}
    if senti["score"] < -0.15:
        return {"d": "VENDRE"}
    return {"d": "ATTENDRE"}


def comite_ia(nom: str, ticker: str, ind: dict, senti: dict | None, llm_ok: bool) -> dict | None:
    if senti is None or not llm_ok:  # pas de presse ou pas de LLM : l'IA passe son tour
        return None
    rep = ia.decision_patron(nom, ticker, ind, senti)
    if rep is None:
        return None
    return {"d": rep["decision"], "c": rep["conviction"], "r": rep["raison"]}


def astrologue(date: str) -> dict:
    """Âge de la Lune (jours depuis la dernière nouvelle lune), calcul astronomique classique."""
    reference = datetime(2000, 1, 6, 18, 14)  # une nouvelle lune connue
    jours = (datetime.fromisoformat(date).replace(hour=12) - reference).total_seconds() / 86400
    age = jours % 29.530589
    if age < 1.5 or age > 28 or 13.3 < age < 16.2:
        return {"d": "ATTENDRE"}  # nouvelle lune ou pleine lune : les astres hésitent
    return {"d": "ACHETER" if age < 14.77 else "VENDRE"}


def mouton(paris_des_autres: list[dict]) -> dict:
    """Suit la majorité des autres joueurs sur cet actif."""
    votes = Counter(p["d"] for p in paris_des_autres if p)
    if not votes:
        return {"d": "ATTENDRE"}
    (premier, n1), *reste = votes.most_common()
    if reste and reste[0][1] == n1:
        return {"d": "ATTENDRE"}
    return {"d": premier}

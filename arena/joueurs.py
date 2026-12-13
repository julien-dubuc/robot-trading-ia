"""Les stratégies des joueurs. Chacune reçoit les mêmes informations et rend un pari :
ACHETER (pari à la hausse), VENDRE (pari à la baisse) ou ATTENDRE (pas de pari)."""

from __future__ import annotations

import random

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

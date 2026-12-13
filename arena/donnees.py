"""Récupération des prix et des actualités (Yahoo Finance, sans clé)."""

from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone

import pandas as pd
import yfinance as yf


def historique(ticker: str, periode: str = "1y") -> pd.Series:
    """Cours de clôture quotidiens, du plus ancien au plus récent."""
    hist = yf.Ticker(ticker).history(period=periode, auto_adjust=True)
    if hist.empty:
        raise ValueError(f"Aucune donnée de prix pour {ticker}")
    closes = hist["Close"].dropna()
    closes.index = closes.index.tz_localize(None) if closes.index.tz is not None else closes.index
    return closes


def historiques(tickers: list[str], periode: str = "2y") -> dict[str, pd.Series]:
    """Tous les cours en une seule requête groupée (bien plus rapide qu'actif par actif).
    Si un actif manque dans la réponse groupée, on le retente seul."""
    sortie: dict[str, pd.Series] = {}
    try:
        df = yf.download(tickers, period=periode, auto_adjust=True, group_by="ticker",
                         threads=True, progress=False)
        for t in tickers:
            if t in df.columns.get_level_values(0):
                closes = df[t]["Close"].dropna()
                if len(closes):
                    closes.index = pd.DatetimeIndex(closes.index).tz_localize(None)
                    sortie[t] = closes
    except Exception as e:
        print(f"   ⚠️  Téléchargement groupé impossible : {e}")
    for t in tickers:
        if t not in sortie:
            try:
                sortie[t] = historique(t, periode)
            except Exception as e:
                print(f"   ⚠️  {t} : {e}")
    return sortie


def rsi(closes: pd.Series, n: int = 14) -> float:
    delta = closes.diff().dropna()
    gains = delta.clip(lower=0).ewm(alpha=1 / n, adjust=False).mean()
    pertes = (-delta.clip(upper=0)).ewm(alpha=1 / n, adjust=False).mean()
    if pertes.iloc[-1] == 0:
        return 100.0
    rs = gains.iloc[-1] / pertes.iloc[-1]
    return float(100 - 100 / (1 + rs))


def indicateurs(closes: pd.Series) -> dict:
    """Les chiffres que voient les joueurs pour décider (uniquement le passé)."""
    prix = float(closes.iloc[-1])

    def variation(jours: int) -> float:
        if len(closes) <= jours:
            return 0.0
        return round((prix / float(closes.iloc[-1 - jours]) - 1) * 100, 2)

    sma20 = float(closes.tail(20).mean())
    rend = closes.pct_change().dropna().tail(20)
    vol = float(rend.std() * math.sqrt(252) * 100) if len(rend) > 1 else 0.0
    return {
        "prix": round(prix, 2),
        "var_1j": variation(1),
        "var_5j": variation(5),
        "var_20j": variation(20),
        "rsi14": round(rsi(closes), 1),
        "ecart_sma20": round((prix / sma20 - 1) * 100, 2),
        "volatilite": round(vol, 1),
    }


def _titre(article: dict) -> tuple[str | None, datetime | None]:
    """yfinance a changé de format plusieurs fois : on gère les deux."""
    contenu = article.get("content") or article
    titre = contenu.get("title")
    date = None
    if contenu.get("pubDate"):
        try:
            date = datetime.fromisoformat(contenu["pubDate"].replace("Z", "+00:00"))
        except ValueError:
            date = None
    elif article.get("providerPublishTime"):
        date = datetime.fromtimestamp(article["providerPublishTime"], tz=timezone.utc)
    return titre, date


def actualites(ticker: str, nom: str = "", max_titres: int = 10, jours: int = 7) -> list[str]:
    """Titres de presse récents (en anglais) sur l'actif.
    Yahoo mélange parfois des articles hors sujet : on garde en priorité ceux qui citent
    l'entreprise ou son symbole, et on ne complète avec les autres que s'il en manque."""
    titres = _titres_recents(ticker, jours)
    cles = {ticker.split(".")[0].split("-")[0].lower(), nom.lower()} - {""}
    pertinents = [t for t in titres if any(c in t.lower() for c in cles)]
    if len(pertinents) < 3:
        pertinents += [t for t in titres if t not in pertinents][: 3 - len(pertinents)]
    return pertinents[:max_titres]


def _titres_recents(ticker: str, jours: int) -> list[str]:
    try:
        brut = yf.Ticker(ticker).news or []
    except Exception:
        return []
    limite = datetime.now(timezone.utc) - timedelta(days=jours)
    titres, vus = [], set()
    for article in brut:
        titre, date = _titre(article)
        if not titre or titre in vus:
            continue
        if date and date < limite:
            continue
        vus.add(titre)
        titres.append(titre.strip())
    return titres

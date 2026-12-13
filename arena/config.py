"""Réglages de l'arène : les actifs suivis, les joueurs et les chemins des fichiers."""

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# Dossier des fichiers JSON lus par le site (modifiable pour faire des essais à part)
DATA_DIR = Path(os.environ.get("ARENE_DATA_DIR", ROOT / "docs" / "data"))

# Capital virtuel de départ de chaque joueur (en euros fictifs)
CAPITAL_DEPART = 10_000

# Les actifs sur lesquels tous les joueurs parient chaque soir
UNIVERS = [
    {"ticker": "AAPL", "nom": "Apple", "logo": "🍎"},
    {"ticker": "MSFT", "nom": "Microsoft", "logo": "🪟"},
    {"ticker": "NVDA", "nom": "Nvidia", "logo": "🟩"},
    {"ticker": "TSLA", "nom": "Tesla", "logo": "🚗"},
    {"ticker": "AMZN", "nom": "Amazon", "logo": "📦"},
    {"ticker": "GOOGL", "nom": "Alphabet", "logo": "🔎"},
    {"ticker": "META", "nom": "Meta", "logo": "👓"},
    {"ticker": "MC.PA", "nom": "LVMH", "logo": "👜"},
    {"ticker": "AIR.PA", "nom": "Airbus", "logo": "✈️"},
    {"ticker": "BTC-USD", "nom": "Bitcoin", "logo": "₿"},
]

# Les joueurs de l'arène. "id" sert de clé dans les fichiers JSON.
JOUEURS = [
    {
        "id": "ia",
        "nom": "Le Comité IA",
        "avatar": "🤖",
        "couleur": "#8b5cf6",
        "slogan": "Lit la presse, calcule, puis réfléchit.",
        "methode": "FinBERT note le ton des actualités, des indicateurs mesurent la tendance, "
                   "puis un LLM open source (Qwen) tranche et justifie sa décision.",
    },
    {
        "id": "presse",
        "nom": "Le Lecteur de presse",
        "avatar": "📰",
        "couleur": "#06b6d4",
        "slogan": "Bonnes nouvelles ? J'achète.",
        "methode": "Uniquement le score FinBERT des titres de presse : positif → achat, "
                   "négatif → vente. Sert à voir si le LLM apporte quelque chose en plus.",
    },
    {
        "id": "suiveur",
        "nom": "Le Suiveur",
        "avatar": "🏄",
        "couleur": "#22c55e",
        "slogan": "La tendance est ton amie.",
        "methode": "Si le prix a monté de plus de 1 % en 5 jours → achat. "
                   "S'il a baissé de plus de 1 % → vente. Sinon il attend.",
    },
    {
        "id": "contrarien",
        "nom": "Le Contrarien",
        "avatar": "🙃",
        "couleur": "#f97316",
        "slogan": "Ce qui monte trop finit par baisser.",
        "methode": "Indicateur RSI sur 14 jours : sous 35 (survendu) → achat, "
                   "au-dessus de 65 (suracheté) → vente. Sinon il attend.",
    },
    {
        "id": "singe",
        "nom": "Le Singe",
        "avatar": "🐒",
        "couleur": "#eab308",
        "slogan": "Pile ou face, mais avec conviction.",
        "methode": "Tire au hasard : achat, vente ou attente. Le hasard est fixé par la date "
                   "pour que chaque tirage soit vérifiable.",
    },
    {
        "id": "paresseux",
        "nom": "Le Paresseux",
        "avatar": "😴",
        "couleur": "#94a3b8",
        "slogan": "J'achète tout et je fais la sieste.",
        "methode": "Parie toujours à la hausse sur tout. C'est la référence : "
                   "si une stratégie ne le bat pas, elle ne sert à rien.",
    },
]

JOUEURS += [
    {
        "id": "astrologue",
        "nom": "L'Astrologue",
        "avatar": "🔮",
        "couleur": "#ec4899",
        "slogan": "Les astres ne mentent jamais.",
        "methode": "Suit la Lune : croissante → achat de tout, décroissante → vente de tout, "
                   "pleine ou nouvelle lune → il attend. Aussi sérieux qu'il en a l'air.",
    },
    {
        "id": "mouton",
        "nom": "Le Mouton",
        "avatar": "🐑",
        "couleur": "#a3e635",
        "slogan": "Je fais comme tout le monde.",
        "methode": "Regarde les paris des autres joueurs et suit la majorité. "
                   "En cas d'égalité, il n'ose rien faire.",
    },
]

# Modèles d'IA open source (aucune clé nécessaire)
MODELE_SENTIMENT = "ProsusAI/finbert"
MODELE_LLM = "Qwen/Qwen2.5-3B-Instruct"

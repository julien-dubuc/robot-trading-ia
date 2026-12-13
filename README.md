# 🏟️ Arène Trading IA

**Une IA open source peut-elle battre un singe en bourse ?** Chaque soir, elle parie contre lui et quatre stratégies classiques. Le marché tranche le lendemain.

[![Soirée de l'arène](https://github.com/julien-dubuc/robot-trading-ia/actions/workflows/arene.yml/badge.svg)](https://github.com/julien-dubuc/robot-trading-ia/actions/workflows/arene.yml)
![IA open source](https://img.shields.io/badge/IA-100%25%20open%20source-8b5cf6)
![Sans clé d'API](https://img.shields.io/badge/cl%C3%A9%20d'API-aucune-22c55e)
![Coût](https://img.shields.io/badge/co%C3%BBt-0%20%E2%82%AC-fbbf24)

### 👉 [Voir l'arène en direct](https://julien-dubuc.github.io/robot-trading-ia/)

[![Aperçu de l'Arène Trading IA](docs/assets/hero.webp)](https://julien-dubuc.github.io/robot-trading-ia/)

---

## 🎯 L'idée

Les démos « IA de trading » affichent souvent un verdict du type « ACHETER, conviction 85 % ». Personne ne sait si c'est juste.

Ici, on le vérifie. Chaque soir, 8 joueurs parient sur les mêmes 10 actifs (Apple, Nvidia, Tesla, LVMH, Airbus, Bitcoin…). Le lendemain, on compare aux vrais prix de clôture. Chaque soirée est enregistrée par un commit automatique : l'historique est public et ne peut pas être retouché en douce.

| Joueur | Stratégie |
|---|---|
| 🤖 **Le Comité IA** | FinBERT note la presse, des indicateurs décrivent les prix, puis le LLM Qwen 2.5 décide et justifie en français |
| 📰 **Le Lecteur de presse** | Uniquement le score FinBERT. Permet de voir si le LLM apporte vraiment quelque chose |
| 🏄 **Le Suiveur** | Ça monte depuis 5 jours, il achète. Ça baisse, il vend |
| 🙃 **Le Contrarien** | RSI : survendu, il achète. Suracheté, il vend |
| 🐒 **Le Singe** | Hasard pur, mais reproductible : le tirage dépend de la date |
| 😴 **Le Paresseux** | Parie toujours à la hausse. C'est la référence à battre |
| 🔮 **L'Astrologue** | Suit la Lune : croissante, il achète, décroissante, il vend |
| 🐑 **Le Mouton** | Suit la majorité des autres joueurs |

**Pourquoi un test en direct ?** Un LLM a lu internet pendant son entraînement : il « connaît » déjà le passé. Le tester sur des données historiques, c'est lui donner les réponses de l'examen. La seule épreuve honnête, c'est de le faire parier sur un futur que personne ne connaît encore.

## ✨ Sur le site

- 🏆 **Classement et podium** : capital virtuel, performance, taux de paris gagnés, pire chute, forme sur les 5 dernières manches
- 📈 **La course** : l'évolution du capital de chaque joueur
- 🎲 **La grille des paris** : les paris de ce soir et les résultats de la veille, actif par actif
- 🧠 **Dans la tête de l'IA** : ce qu'elle a lu, ses chiffres, sa décision et sa justification mot pour mot, puis le verdict
- 🤡 **Le mur de la honte** et 🎯 **les coups de génie**
- 🔍 **Calibration** : quand l'IA se dit sûre à 80 %, a-t-elle raison 8 fois sur 10 ?
- 🎮 **Le défi** : devine la suite de 10 vrais graphiques contre le Suiveur, le Contrarien et le Singe

## 🏗️ Architecture

```
Chaque soir de semaine, vers 23 h 30 (heure de Paris), GitHub Actions :
  1. télécharge les prix des 10 actifs en une requête (Yahoo Finance) et les titres de presse
  2. note la manche de la veille avec les vrais prix de clôture
  3. fait parier les 8 joueurs pour la manche suivante
       └─ IA : FinBERT (presse) + indicateurs + Qwen 2.5 3B (décision), sur processeur
  4. enregistre tout dans docs/data/*.json (commit automatique = historique public)
  5. republie le site sur GitHub Pages
```

| Choix | Pourquoi |
|---|---|
| Modèles open source via `transformers` | Aucune clé, aucun compte, rien qui expire. Une seule bibliothèque pour les deux modèles |
| Exécution sur processeur (torch CPU) | Fonctionne sur les machines gratuites de GitHub. Modèles gardés en cache d'une soirée à l'autre |
| Site statique sans framework | Chargement instantané, rien à maintenir, graphiques SVG faits maison (aucune dépendance JS) |
| Données en JSON dans le repo | Historique versionné et vérifiable par tous |

```
arena/
  config.py       ← actifs suivis, joueurs, modèles (c'est ici qu'on personnalise)
  donnees.py      ← prix, indicateurs (RSI, tendance, volatilité), actualités filtrées
  ia.py           ← FinBERT + LLM Qwen
  joueurs.py      ← les stratégies
  classement.py   ← notation, classement, calibration, mur de la honte
  __main__.py     ← une soirée complète
docs/             ← le site + data/ (écrit par le robot)
.github/workflows/arene.yml ← le robot
```

**Règle de notation :** le capital est réparti à parts égales sur les actifs. « Hausse » gagne la variation de l'actif, « baisse » gagne son inverse, « rien » ne rapporte ni ne coûte.

---

## 🚀 Mise en ligne

Le dépôt existe déjà et GitHub Pages est activé. Il reste trois étapes, à faire une seule fois :

1. **Remplacer le contenu du dépôt** par ce dossier (l'ancienne version Streamlit reste dans l'historique git) :
   ```bash
   git clone https://github.com/julien-dubuc/robot-trading-ia.git
   cd robot-trading-ia
   git rm -r -q .
   # copier ici le contenu de ce dossier (arena/, docs/, .github/, README.md, requirements.txt, .gitignore)
   git add -A
   git commit -m "Arène Trading IA : l'IA contre le singe"
   git push
   ```
2. **Faire publier Pages par le robot** : *Settings → Pages → Build and deployment → Source : **GitHub Actions***.
3. **Lancer la première soirée** : onglet *Actions*, puis *Soirée de l'arène*, puis *Run workflow*.
   La première exécution prend environ 10 minutes (téléchargement des modèles). Les suivantes vont plus vite grâce au cache.

> Si l'étape « Enregistrer les résultats » échoue avec une erreur de permission : *Settings → Actions → General → Workflow permissions → **Read and write permissions***.

Pense aussi à mettre à jour la description du dépôt (roue dentée à côté de *About*) avec le lien du site.

## 💻 Lancer en local

```bash
pip install torch --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
python -m arena --sans-ia        # test rapide, sans IA
python -m arena                  # soirée complète (télécharge ~7 Go de modèles la première fois)
python -m http.server -d docs    # puis ouvrir http://localhost:8000
```

## 🎛️ Personnaliser

- **Changer les actifs** : la liste `UNIVERS` dans `arena/config.py` (n'importe quel symbole Yahoo Finance).
- **Ajouter un joueur** : une fonction dans `joueurs.py`, une entrée dans `JOUEURS` (`config.py`), et une ligne dans `ouvrir()` (`__main__.py`).
- **Changer de LLM** : `MODELE_LLM` dans `config.py`, avec n'importe quel modèle « Instruct » de Hugging Face (par exemple `Qwen/Qwen2.5-1.5B-Instruct`, deux fois plus rapide mais nettement moins cohérent).

---

⚠️ **Expérience éducative.** Le capital est virtuel et aucun ordre n'est passé. Rien ici n'est un conseil d'investissement.

👨‍💻 Un projet de **Julien Dubuc** · [LinkedIn](https://www.linkedin.com/in/julien-dubuc14/) · [Portfolio](https://julien-dubuc.github.io/portfolio/)

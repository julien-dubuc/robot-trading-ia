"""Les deux briques d'IA open source, sans clé, qui tournent sur le processeur :

- FinBERT : un modèle spécialisé finance qui lit un titre de presse et dit s'il est
  positif, négatif ou neutre.
- Qwen 2.5 Instruct : un LLM qui joue le « patron » du comité. Il lit les chiffres et
  le score de presse, puis décide et justifie en français.

Les deux passent par la même bibliothèque (transformers) : rien d'autre à installer.
Les modèles sont téléchargés une fois, puis gardés en cache.
"""

from __future__ import annotations

import json
import os
import re

from .config import MODELE_LLM, MODELE_SENTIMENT

_finbert_pipe = None
_llm = None


def _torch_threads():
    import torch

    torch.set_num_threads(os.cpu_count() or 4)
    return torch


def _finbert():
    global _finbert_pipe
    if _finbert_pipe is None:
        _torch_threads()
        from transformers import pipeline

        _finbert_pipe = pipeline("text-classification", model=MODELE_SENTIMENT, top_k=None)
    return _finbert_pipe


def sentiment(titres: list[str]) -> dict | None:
    """Score moyen de -1 (très négatif) à +1 (très positif), plus le détail par titre."""
    if not titres:
        return {"score": 0.0, "positifs": 0, "negatifs": 0, "neutres": 0, "titres": []}
    try:
        resultats = _finbert()(titres, truncation=True, batch_size=16)
    except Exception as e:  # modèle absent ou non téléchargeable
        print(f"   ⚠️  FinBERT indisponible : {e}")
        return None
    detail, total = [], 0.0
    compte = {"positive": 0, "negative": 0, "neutral": 0}
    for titre, scores in zip(titres, resultats):
        s = {x["label"]: x["score"] for x in scores}
        note = s.get("positive", 0) - s.get("negative", 0)
        label = max(s, key=s.get)
        compte[label] = compte.get(label, 0) + 1
        total += note
        detail.append({"titre": titre, "note": round(note, 2)})
    return {
        "score": round(total / len(titres), 3),
        "positifs": compte["positive"],
        "negatifs": compte["negative"],
        "neutres": compte["neutral"],
        "titres": detail,
    }


def charger_llm() -> bool:
    """Charge le LLM une fois pour toute la soirée. Renvoie False s'il est indisponible."""
    global _llm
    if _llm is not None:
        return True
    try:
        torch = _torch_threads()
        from transformers import AutoModelForCausalLM, AutoTokenizer

        tok = AutoTokenizer.from_pretrained(MODELE_LLM)
        modele = AutoModelForCausalLM.from_pretrained(MODELE_LLM, dtype=torch.float32)
        modele.eval()
        _llm = (tok, modele, torch)
        return True
    except Exception as e:
        print(f"   ⚠️  LLM indisponible : {e}")
        return False


SYSTEME = ("Tu es le patron d'un comité d'investissement. Tu réponds uniquement avec un objet "
           "JSON valide, sans texte autour.")

CONSIGNE = """Parie sur l'évolution de {nom} ({ticker}) d'ici la prochaine clôture.

Rapport de l'analyste presse (FinBERT, de -1 très négatif à +1 très positif) :
- Score moyen : {score}
- Titres positifs / négatifs / neutres : {positifs} / {negatifs} / {neutres}
- Exemples de titres : {exemples}

Rapport de l'analyste quantitatif :
- Prix : {prix}
- Variation 1 jour : {var_1j} % · 5 jours : {var_5j} % · 20 jours : {var_20j} %
- RSI 14 jours : {rsi14} (sous 30 = survendu, au-dessus de 70 = suracheté)
- Écart à la moyenne 20 jours : {ecart_sma20} %
- Volatilité annualisée : {volatilite} %

Réponds avec ce JSON :
{{"decision": "ACHETER" ou "VENDRE" ou "ATTENDRE", "conviction": entier de 0 à 100, "raison": "deux phrases courtes en français qui citent les chiffres décisifs"}}"""


def _generer(prompt: str) -> str:
    tok, modele, torch = _llm
    messages = [{"role": "system", "content": SYSTEME}, {"role": "user", "content": prompt}]
    texte = tok.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
    entree = tok(texte, return_tensors="pt")
    with torch.inference_mode():
        sortie = modele.generate(**entree, max_new_tokens=160, do_sample=False,
                                 pad_token_id=tok.eos_token_id)
    return tok.decode(sortie[0][entree["input_ids"].shape[1]:], skip_special_tokens=True)


def _lire_json(texte: str) -> dict:
    """Extrait le premier objet JSON de la réponse (le modèle ajoute parfois des ```)."""
    m = re.search(r"\{.*\}", texte, re.S)
    if not m:
        raise ValueError(f"pas de JSON dans : {texte[:80]!r}")
    return json.loads(m.group(0))


def decision_patron(nom: str, ticker: str, ind: dict, senti: dict) -> dict | None:
    if _llm is None:
        return None
    exemples = "; ".join(t["titre"] for t in senti["titres"][:4]) or "aucun titre récent"
    prompt = CONSIGNE.format(nom=nom, ticker=ticker, exemples=exemples, **ind,
                             **{k: senti[k] for k in ("score", "positifs", "negatifs", "neutres")})
    for essai in range(2):  # un nouvel essai si la réponse est mal formée
        try:
            texte = _generer(prompt if essai == 0 else prompt + "\n\nUniquement le JSON, rien d'autre.")
            rep = _lire_json(texte)
            decision = str(rep.get("decision", "")).upper().strip()
            if decision not in ("ACHETER", "VENDRE", "ATTENDRE"):
                raise ValueError(f"décision inconnue : {decision!r}")
            conviction = max(0, min(100, int(float(rep.get("conviction", 50)))))
            raison = str(rep.get("raison", "")).strip()[:400]
            return {"decision": decision, "conviction": conviction, "raison": raison}
        except Exception as e:
            print(f"   ⚠️  Réponse LLM inutilisable ({ticker}) : {e}")
    return None

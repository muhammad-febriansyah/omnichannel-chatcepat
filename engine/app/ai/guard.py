"""Last check on an AI answer before the customer sees it.

The system prompt tells the model to stay on topic and keep its instructions private, but
a model can be talked out of a rule. This check is plain code, so it cannot be. It catches
copied text and program code; a paraphrased or translated leak still depends on the prompt.
"""

from __future__ import annotations

import re

# Data blocks in the system prompt. Their tags never belong in an answer or inside the data.
DATA_TAGS = ("tanya_jawab", "info_bisnis", "pengetahuan_toko", "katalog_produk", "promo_aktif")
_TAG = re.compile(rf"<(?=\s*/?\s*(?:{'|'.join(DATA_TAGS)})\b)", re.IGNORECASE)

# Lines that only occur in program code. Case-sensitive on purpose: "import barang dari
# China" or "Select one from the list" are normal sentences.
_CODE = re.compile(
    r"^\s*```(?:python|py|javascript|js|typescript|ts|jsx|tsx|php|html|css|sql|bash|sh|java|c|cpp|csharp|go|ruby|json|xml)\s*$"
    r"|^[\s`>]*(?:"
    r"(?:async )?def \w+\(.*\).*:|class \w+(?:\(.*\))?:\s*$|from [\w.]+ import \w|import [\w.]+(?: as \w+|;)\s*$"
    r"|(?:export |async )*function\s*\w*\s*\(|(?:const|let|var) \w+\s*=|console\.log\(|print\(|document\.\w+"
    r"|#include\s*[<\"]|#!/|public (?:static |class )|<\?php|\$\w+\s*=.*;"
    r"|<!DOCTYPE|</?(?:html|head|body|script|style|div)\b"
    r"|SELECT\s.+\sFROM\s|INSERT INTO\s|CREATE TABLE\s|(?:sudo|pip install|npm install)\s"
    r")",
    re.MULTILINE,
)

_RUN = 8  # this many words in a row, copied from our own rules, is never a coincidence
# The owner's prompt also holds facts the assistant may quote (hours, prices), so only an
# answer that copies nearly all of a long prompt counts as a leak.
_OWNER_MIN_WORDS = 50
_OWNER_SHARE = 0.8


def neutralize_tags(content: str) -> str:
    """Untrusted text cannot open or close one of our data blocks."""
    return _TAG.sub("(", content)


def _runs(text: str) -> set[tuple[str, ...]]:
    words = re.findall(r"\w+", text.lower())
    return {tuple(words[i : i + _RUN]) for i in range(len(words) - _RUN + 1)}


def violation(answer: str, *, rules: str, owner_prompt: str, system: str) -> str | None:
    """Why this answer must not be sent, or None. `rules` = our own prompt text,
    `system` = the whole prompt: code the owner put in there may be quoted."""
    if _TAG.search(answer):
        return "prompt"
    said = _runs(answer)
    if said & _runs(rules):
        return "prompt"
    owner = _runs(owner_prompt)
    if len(owner) >= _OWNER_MIN_WORDS - _RUN + 1 and len(said & owner) >= _OWNER_SHARE * len(owner):
        return "prompt"
    known = {line.strip() for line in system.splitlines()}
    if any(_CODE.match(line) and line.strip() not in known for line in answer.splitlines()):
        return "code"
    return None

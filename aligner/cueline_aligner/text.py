"""Script parsing: turn a narration script into display words + spoken forms.

Keeps the writer's exact spelling and punctuation for display, while producing a
clean "spoken" form for the synthesizer. Line breaks are preserved so the
caption builder can respect the author's phrasing.
"""
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field

_WORD_CHARS = re.compile(r"[\w%$€£#@&+]", re.UNICODE)
_STRIP_EDGES = re.compile(r"^[^\w%$€£#@&+]+|[^\w%$€£#@&+]+$", re.UNICODE)
# Pause hints used when synthesizing (seconds) – mirrors natural reading.
_PAUSE_AFTER = {",": 0.12, ";": 0.18, ":": 0.18, "—": 0.15, "–": 0.15,
                ".": 0.32, "!": 0.32, "?": 0.32, "…": 0.35}


@dataclass
class Word:
    index: int
    text: str          # what is displayed (original spelling + punctuation)
    spoken: str        # what the synthesizer should say
    line: int          # 0-based line number in the script
    pause_after: float = 0.0


@dataclass
class Script:
    words: list[Word] = field(default_factory=list)
    lines: list[str] = field(default_factory=list)


def _normalize(s: str) -> str:
    s = unicodedata.normalize("NFKC", s)
    return (s.replace("’", "'").replace("‘", "'")
             .replace("“", '"').replace("”", '"'))


def parse_script(raw: str) -> Script:
    raw = _normalize(raw)
    script = Script()
    line_no = 0
    for line in raw.splitlines():
        line = line.strip()
        if not line:
            continue
        script.lines.append(line)
        for tok in line.split():
            spoken = _STRIP_EDGES.sub("", tok)
            if not _WORD_CHARS.search(tok) or not spoken:
                # Pure punctuation ("—", "...") – attach to previous word.
                if script.words:
                    prev = script.words[-1]
                    if prev.line == line_no:
                        prev.text += " " + tok
                    prev.pause_after = max(prev.pause_after, _pause_for(tok))
                continue
            w = Word(index=len(script.words), text=tok, spoken=spoken, line=line_no,
                     pause_after=_pause_for(tok))
            script.words.append(w)
        if script.words and script.words[-1].line == line_no:
            # Line breaks are natural pauses too.
            script.words[-1].pause_after = max(script.words[-1].pause_after, 0.2)
        line_no += 1
    return script


def _pause_for(tok: str) -> float:
    tail = tok.rstrip("\"')]}")
    return _PAUSE_AFTER.get(tail[-1], 0.0) if tail else 0.0

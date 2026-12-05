"""Command line: python -m cueline_aligner MEDIA SCRIPT.txt [-o out.json] [--progress]

With --progress, progress lines are written to stderr as `PROGRESS <pct> <stage>`
so a host process can stream them to the UI.
"""
from __future__ import annotations

import argparse
import json
import sys

from .align import align
from .audio import AlignerError


def main() -> int:
    p = argparse.ArgumentParser(prog="cueline_aligner")
    p.add_argument("media")
    p.add_argument("script")
    p.add_argument("-o", "--out")
    p.add_argument("--voice", default="en-us")
    p.add_argument("--progress", action="store_true")
    args = p.parse_args()

    def progress(stage: str, pct: int) -> None:
        if args.progress:
            print(f"PROGRESS {pct} {stage}", file=sys.stderr, flush=True)

    try:
        with open(args.script, encoding="utf-8") as f:
            text = f.read()
        result = align(args.media, text, voice=args.voice, progress=progress)
    except AlignerError as e:
        print(f"ERROR {e}", file=sys.stderr, flush=True)
        return 2
    data = json.dumps(result, ensure_ascii=False, indent=1)
    if args.out:
        with open(args.out, "w", encoding="utf-8") as f:
            f.write(data)
    else:
        print(data)
    return 0


if __name__ == "__main__":
    sys.exit(main())

"""Compare aligner word starts against reference timings.

Put a test clip at tests/fixtures/sample.mov (not committed) with its script in
sample_script.txt and reference word starts in sample_reference.json.
"""
import json, sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
from cueline_aligner import align
fx = pathlib.Path(__file__).parent / "fixtures"
res = align(str(fx / "sample.mov"), (fx / "sample_script.txt").read_text())
ref = json.loads((fx / "sample_reference.json").read_text())
errs = []
for w, r in zip(res["words"], ref):
    e = w["start"] - r; errs.append(abs(e))
    print(f'{w["text"]:<14} {w["start"]:6.2f} {w["end"]:6.2f}  ref {r:5.2f}  err {e:+.2f}')
errs.sort()
print(f"words={len(errs)} mean={sum(errs)/len(errs)*1000:.0f}ms median={errs[len(errs)//2]*1000:.0f}ms "
      f"p90={errs[int(len(errs)*.9)]*1000:.0f}ms within100ms={sum(e<=.1 for e in errs)/len(errs):.0%} time={res['elapsed']}s")

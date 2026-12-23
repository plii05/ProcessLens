"""Audit Boston 311 outcome availability, with the browser model kept fixed.

From the repository root, run python3 -B scripts/industry_sensitivity.py b.parquet
Only feature columns go to the local Node process. No source rows are exported.
"""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

import numpy as np
import pandas as pd
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score


ROOT = Path(__file__).resolve().parents[1]
SOURCE_SHA256 = "afdb6d7cba51a39b89156485d0a68473b16975d4693c119420794b65010d090b"
MODEL = ROOT / "web/industry-boston311.js"
OUTPUT = ROOT / "results/industry-sensitivity.json"
FEATURES = ["open_dt", "sla_target_dt", "subject", "reason", "source"]
LABELS = {"ONTIME": 0, "OVERDUE": 1}
SCORE = """
const fs = require('node:fs'), vm = require('node:vm')
const src = ['industry-engine', 'industry-boston311']
  .map(name => fs.readFileSync('web/' + name + '.js', 'utf8')).join('\\n;')
const {E, model} = vm.runInNewContext(src + '\\n;({E: IndustryEngine, model: risk_boston311})', {Math})
const rows = JSON.parse(fs.readFileSync(0, 'utf8'))
const values = rows.map(row => {
  for (const [k, levels] of Object.entries(model.categories)) {
    if (!levels.includes(row[k])) row[k] = '__OTHER__'
  }
  return E.predict(model, E.vector(model, row))
})
process.stdout.write(JSON.stringify(values))
"""


def score(frame):
    x = frame[FEATURES].rename(columns={"open_dt": "start", "sla_target_dt": "due"})
    for name in ["start", "due"]:
        if not x[name].dt.floor("s").equals(x[name]):
            raise ValueError("Sub-second timestamp cannot be represented by browser input")
        x[name] = x[name].dt.strftime("%Y-%m-%dT%H:%M:%S")
    data = subprocess.check_output(
        ["node", "-e", SCORE], cwd=ROOT, input=x.to_json(orient="records").encode()
    )
    p = np.asarray(json.loads(data), dtype=float)
    if len(p) != len(frame) or not np.all((p >= 0) & (p <= 1)):
        raise ValueError("Invalid browser scores")
    return p


def summary(y, p):
    return {
        "n": len(y),
        "overdue": int(y.sum()),
        "overdue_rate": float(y.mean()),
        "mean": float(p.mean()),
        "auc": float(roc_auc_score(y, p)),
        "ap": float(average_precision_score(y, p)),
        "brier": float(brier_score_loss(y, p)),
    }


def audit(source):
    if hashlib.sha256(source.read_bytes()).hexdigest() != SOURCE_SHA256:
        raise ValueError("Expected the exact Boston 311 snapshot used by scripts/industry.py")
    model = json.loads(MODEL.read_text(encoding="utf-8").split("const risk_boston311=", 1)[1])
    first = model["cuts"][2]
    df = pd.read_parquet(source, columns=FEATURES + ["closed_dt", "on_time"])
    later = df[df.open_dt >= first]
    invalid_deadline = later.sla_target_dt < later.open_dt
    valid = later[later.sla_target_dt >= later.open_dt]
    defined = valid.on_time.isin(LABELS)
    cases = valid[defined & ~(valid.closed_dt < valid.open_dt)].sort_values("open_dt", kind="stable")
    closed = cases.closed_dt.notna().to_numpy()
    y = cases.on_time.map(LABELS).to_numpy(dtype=int)
    late = (cases.closed_dt > cases.sla_target_dt).to_numpy()
    if not np.array_equal(y[closed], late[closed]):
        raise ValueError("Source flags disagree with observed closed-case timestamps")
    p = score(cases)
    baseline = summary(y[closed], p[closed])
    expanded = summary(y, p)
    keys = ["mean", "auc", "ap", "brier"]
    if [baseline["n"], baseline["overdue"]] != model["counts"][3] or any(
        abs(baseline[k] - model["test"]["raw"][k]) > 1e-10 for k in keys
    ):
        raise ValueError("The closed-only cohort did not reproduce published raw test metrics")

    return {
        "model": "boston311",
        "score": "Frozen browser raw risk. No fitting, calibration or threshold selection.",
        "source_sha256": SOURCE_SHA256,
        "start_inclusive": first,
        "end_inclusive": later.open_dt.max().date().isoformat(),
        "outcome": "Source on_time flag. OVERDUE = 1 and ONTIME = 0.",
        "interpretation": (
            "Missing closure timestamps may reflect unresolved cases or incomplete records. "
            "Their flags describe the source snapshot and do not confirm final closure times. "
            "This sensitivity comparison changes eligibility, not the scoring model."
        ),
        "counts": {
            "source_rows": len(df),
            "missing_open_dt": int(df.open_dt.isna().sum()),
            "later_starts": len(later),
            "later_missing_by_field": {k: int(v) for k, v in later.isna().sum().items()},
            "later_deadline_before_open": int(invalid_deadline.sum()),
            "valid_deadline": len(valid),
            "valid_deadline_undefined_flag": int((~defined).sum()),
            "valid_deadline_closed_before_open": int((valid.closed_dt < valid.open_dt).sum()),
            "included_missing_closed_dt": int((~closed).sum()),
            "included_missing_closed_dt_overdue": int(y[~closed].sum()),
            "included_missing_closed_dt_ontime": int((1 - y[~closed]).sum()),
        },
        "closed_only": baseline,
        "including_missing_closure": expanded,
        "change_from_closed_only": {k: expanded[k] - baseline[k] for k in ["overdue_rate", *keys]},
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("parquet", type=Path)
    result = audit(parser.parse_args().parquet)
    report = json.dumps(result, allow_nan=False, indent=2) + "\n"
    OUTPUT.write_text(report, encoding="utf-8")
    compact = {key: result[key] for key in ("closed_only", "including_missing_closure")}
    (ROOT / "web/industry-audit.js").write_text(
        "// Derived from results/industry-sensitivity.json\nconst risk_audit=" +
        json.dumps(compact, allow_nan=False, separators=(",", ":")) + "\n", encoding="utf-8"
    )
    print(report, end="")

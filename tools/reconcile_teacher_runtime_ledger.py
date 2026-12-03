#!/usr/bin/env python3
"""Reconcile the existing teacher evidence with the actual browser keyspace.

No dictionary classifications are invented. Only formatting-equivalent exact keys
are merged; source-only supplements remain grade D unless already supported by
the existing audit. Unknown non-core keys block publication.
"""
import csv
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path
from normalize_inline_reading_vocab import row_rank
import sync_teacher_audit_metadata
import export_teacher_review_queue

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
TSV = DATA / "jlpt_teacher_audit.tsv"
META = DATA / "vocab_audit.json"
OVERLAY = DATA / "vocab_teacher_runtime_overlay.js"
REPORT = DATA / "teacher_runtime_reconciliation.json"
AUDIO = DATA / "vocab_audio_pending_20261203.json"
INLINE = re.compile(r"([\u3400-\u4dbf\u4e00-\u9fff々〆ヵヶ])\[[ぁ-ゖァ-ヺー・]+\]")
LEVELS = ("N5", "N4", "N3", "N2", "N1")

def dump(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))

def canonical(reading, display):
    return reading.strip() + "|" + re.sub(r"\s+", "", INLINE.sub(r"\1", display))

def source_key(row):
    return canonical(row["reading"], row["display"])

def counts(rows, field):
    return dict(sorted(Counter(r[field] for r in rows).items()))

def load_snapshot(path):
    s = json.loads(Path(path).read_text(encoding="utf-8"))
    runtime = {w["key"]: w for w in s["words"]}
    assert len(runtime) == len(s["words"]) >= 32000
    assert all(k == source_key(w) and w["level"] in LEVELS for k,w in runtime.items())
    return s, runtime

def read_ledger():
    with TSV.open(encoding="utf-8", newline="") as f:
        rd = csv.DictReader(f, delimiter="\t")
        return rd.fieldnames, list(rd)

def verify(snapshot):
    _, runtime = load_snapshot(snapshot)
    _, rows = read_ledger()
    audited = {source_key(r):r for r in rows}
    assert len(rows) == len(audited) == len(runtime), (len(rows),len(audited),len(runtime))
    assert set(audited) == set(runtime), (list(set(audited)-set(runtime))[:10],list(set(runtime)-set(audited))[:10])
    bad = [k for k,r in audited.items() if runtime[k]["level"] != r["level"]]
    assert not bad, ("runtime/ledger level mismatch", bad[:20])
    assert all(not INLINE.search(r["display"]) and not (r["level"]=="N1" and r["status"].startswith("estimated")) for r in rows)
    print("CANONICAL RUNTIME EXACT KEY AND LEVEL PASS", len(rows), counts(rows,"level"))

def main(snapshot):
    snap,runtime=load_snapshot(snapshot)
    fields,old=read_ledger()
    grouped=defaultdict(list)
    for r in old:
        grouped[source_key(r)].append(r)
    absent=set(grouped)-set(runtime)
    assert not absent, ("existing audited canonical keys absent in browser", sorted(absent)[:50])
    fixups={source_key(w):w for w in snap["fixups"]}
    previous=OVERLAY.read_text(encoding="utf-8")
    old_t=json.JSONDecoder().raw_decode(previous.split(",T=",1)[1])[0]
    previous_keys={canonical(*x[0].split("|",1)) for x in old_t}
    previous_sources={canonical(*x[0].split("|",1)):x[5] for x in old_t}
    collisions=[]; new=[]; unknown=[]; rows=[]; changed=[]
    for k,w in runtime.items():
        rds,display=k.split("|",1)
        g=grouped.get(k,[])
        if g:
            winner=max(g,key=row_rank)
            row=dict(winner)
            row["reading"]=rds;row["display"]=display
            if len(g)>1:
                collisions.append({"key":k,"selected":winner,"alternatives":[x for x in g if x is not winner]})
        elif k in fixups:
            f=fixups[k]; level=f["level"]
            if level=="N1":level="N2"
            row=dict.fromkeys(fields,"")
            row.update(reading=rds,display=display,level=level,grade="D",status="estimated",basis="runtime-estimate:direct-reviewed-lexical-supplement-no-direct-level-evidence",evidence=compact({"source":"data/vocab_common_fixups.js","id":f["id"],"sourceLevel":f["level"],"levelPolicy":"study estimate only; no independent JLPT source claimed"}))
            new.append({"key":k,"source":"fixup","id":f["id"],"level":level})
        elif str(w.get("id","")).startswith("c-") and not w.get("estimated") and w.get("levelSource") in ("","external-core-fetch"):
            # Observed browser row from the upstream core deck: source is the deck,
            # not an independent teacher/manual attestation.
            row=dict.fromkeys(fields,"")
            row.update(reading=rds,display=display,level=w["level"],grade="B",status="direct",basis="core-exact",evidence=compact({"source":"5mdld/anki-jlpt-decks core CSV at browser capture","id":w["id"],"sourceLevel":w["level"]}))
            new.append({"key":k,"source":"core-deck","id":w["id"],"level":w["level"]})
        else:
            unknown.append({"key":k,"id":w.get("id"),"level":w["level"],"source":w.get("levelSource")})
            continue
        if row["level"]=="N1" and row["status"].startswith("estimated"):
            raise RuntimeError("unsupported estimated N1: "+k)
        assert row["grade"] in ("A","B","C","D") and row["basis"], k
        if w["level"]!=row["level"]:changed.append({"key":k,"runtimeBefore":w["level"],"canonical":row["level"],"basis":row["basis"]})
        rows.append(row)
    if unknown:
        print("UNKNOWN RUNTIME KEYS",compact(unknown))
        raise RuntimeError("unattributed keys; no publication")
    assert len(rows)==len(runtime)
    rows.sort(key=lambda r:(LEVELS.index(r["level"]),r["reading"],r["display"]))
    by_key={source_key(r):r for r in rows}
    # The existing overlay + every fixup + every actual level/status mismatch.
    # Canonicalization is exact; no reading-only or kana-script equivalence.
    supplement_keys=(previous_keys|set(fixups))&set(runtime)
    affected=supplement_keys|{x["key"] for x in collisions}|{x["key"] for x in new}|{x["key"] for x in changed}
    affected|={k for k,r in by_key.items() if bool(runtime[k]["estimated"])!=r["status"].startswith("estimated")}
    tuples=[[k,by_key[k]["level"],by_key[k]["grade"],by_key[k]["basis"],by_key[k]["status"],["vocab_common_fixups"] if k in fixups else previous_sources.get(k,["canonical-runtime-reconciliation"])] for k in sorted(affected)]
    overlay_meta={"version":"20260826-teacher-runtime-v2-lineage","configuredKeys":len(tuples),"rule":"evidence-first canonical exact reading+display; applied after all additive fixups"}
    js=(
        "// Generated by tools/reconcile_teacher_runtime_ledger.py from existing teacher evidence and actual browser inventory.\n"
        '(()=>{"use strict";\nconst M='+compact(overlay_meta)+',T='+compact(tuples)+';\n'
        "const map=new Map(T.map(x=>[x[0],x]));let applied=0,changed=0;\n"
        "const clean=s=>String(s||'').replace(/([\\u3400-\\u4dbf\\u4e00-\\u9fff々〆ヵヶ])\\[[ぁ-ゖァ-ヺー・]+\\]/g,'$1').replace(/\\s+/g,'');\n"
        "function apply(rows){for(const w of rows){const reading=String(w.reading||'').trim(),display=clean(w.kanji||w.displayWord||reading),x=map.get(reading+'|'+display);if(!x)continue;applied++;if(w.level!==x[1])changed++;w.level=x[1];w.teacherGrade=x[2];w.teacherBasis=x[3];w.estimated=String(x[4]).startsWith('estimated');w.levelSource='teacher-runtime-overlay:'+x[3];}return rows;}\n"
        "window.applyVocabTeacherAudit=apply;apply(Array.isArray(window.ADVANCED_WORDS)?window.ADVANCED_WORDS:[]);\n"
        "window.VOCAB_TEACHER_RUNTIME_OVERLAY_META={...M,appliedRows:applied,changedRows:changed};\n})();\n")
    with TSV.open("w",encoding="utf-8",newline="") as f:
        wr=csv.DictWriter(f,fieldnames=fields,delimiter="\t",lineterminator="\n");wr.writeheader();wr.writerows(rows)
    OVERLAY.write_text(js,encoding="utf-8")
    sync_teacher_audit_metadata.main()
    meta=json.loads(META.read_text(encoding="utf-8"))
    meta["jlptRecalibration"]["runtimeExtendedAuditRows"]=len(rows)
    runtime_meta=meta["runtimeTeacherAudit"]
    runtime_meta.update(rowCount=len(rows),countsByLevel=counts(rows,"level"),gradeCounts=counts(rows,"grade"),estimatedN1=0,duplicateExactKeys=0,supplementConfiguredUniqueKeys=len(supplement_keys),overlay=overlay_meta)
    runtime_meta["canonicalRuntimeReconciliation"]={"previousAuditRows":len(old),"previousCanonicalKeys":len(grouped),"newKeys":len(new),"normalizedDuplicateRowsRemoved":len(old)-len(grouped),"levelMismatchesCorrected":len(changed),"actualBrowserRows":len(runtime),"supplementKeys":len(supplement_keys),"overlayKeys":len(affected)}
    dump(META,meta)
    export_teacher_review_queue.main()
    report={"status":"candidate-verified-by-following-browser-gate","previousAuditRows":len(old),"previousCanonicalKeys":len(grouped),"actualRuntimeRows":len(runtime),"newAuditedRows":len(new),"inlineAnnotationRows":sum(bool(INLINE.search(r["display"])) for r in old),"normalizedDuplicateRowsRemoved":len(old)-len(grouped),"collisionGroups":collisions,"newRows":new,"levelCorrections":changed,"overlayKeys":len(affected),"policy":"Existing strongest evidence retained; alternatives recorded; new supplements remain provisional grade D; no N1 estimates."}
    dump(REPORT,report)
    # Preserve existing catalog identities. This is an exact-key gap inventory,
    # not a claim that recordings have been generated or acoustically verified.
    def catalog_union(names):
        result=set()
        for name in names:
            c=json.loads((ROOT/name).read_text(encoding="utf-8"))
            assert c.get("status")=="ready",name
            result.update((c.get("words") or {}).keys())
        return result
    sup=catalog_union(["word-supertonic3-catalog.json","word-supertonic3-delta-catalog.json","word-supertonic3-runtime-delta-catalog.json"])
    vv=catalog_union(["word-voicevox-catalog.json","word-voicevox-delta-catalog.json"])
    gaps=[]
    for k,w in sorted(runtime.items()):
        missing=[]
        if k not in sup:missing.append("supertonic3")
        if k not in vv:missing.append("voicevox")
        if missing:gaps.append({"key":k,"reading":w["reading"],"display":w["display"],"missingCatalogs":missing})
    dump(AUDIO,{"status":"audio-generation-pending","scope":"actual browser canonical exact keys versus ready hosted word catalogs; no reading-only fallback counted; NAS/audio bytes not independently checked","runtimeRows":len(runtime),"supertonic3MissingKeys":sum("supertonic3" in x["missingCatalogs"] for x in gaps),"voicevoxMissingKeys":sum("voicevox" in x["missingCatalogs"] for x in gaps),"items":gaps})
    print("LEDGER RECONCILIATION CANDIDATE",compact({k:v for k,v in report.items() if k not in ("collisionGroups","newRows","levelCorrections")}))
    print("EXACT HOSTED AUDIO GAPS",len(gaps),"Supertonic",sum("supertonic3" in x["missingCatalogs"] for x in gaps),"VOICEVOX",sum("voicevox" in x["missingCatalogs"] for x in gaps))

if __name__=="__main__":
    if len(sys.argv)==3 and sys.argv[1]=="--verify":verify(sys.argv[2])
    else:main(sys.argv[1])

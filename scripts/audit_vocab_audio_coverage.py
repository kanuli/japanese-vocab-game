"""Separate hosted index integrity, snapshot evidence, and strict backup coverage.
Snapshot evidence is operator-supplied, not a fresh NAS or mirror read.
"""
import argparse
import collections
import concurrent.futures
import csv
import hashlib
import json
import re
import time
import urllib.request
import urllib.parse
from pathlib import Path

VOICES = {
    "supertonic3": ("F1","F2","F3","F4","F5","M1","M2","M3","M4","M5"),
    "voicevox": tuple("s%02d" % i for i in range(1,44)),
}
CATALOGS = {
    "word-supertonic3-catalog.json":"supertonic3",
    "word-supertonic3-delta-catalog.json":"supertonic3",
    "word-supertonic3-runtime-delta-catalog.json":"supertonic3",
    "word-voicevox-catalog.json":"voicevox",
    "word-voicevox-delta-catalog.json":"voicevox",
}
LEDGER = "data/jlpt_teacher_audit.tsv"
EVIDENCE = "data/vocab_audio_coverage_evidence.json"
ORDER = [e+"|"+v for e, voices in VOICES.items() for v in voices]

def require(ok, msg):
    if not ok:
        raise ValueError(msg)

def load(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))

def blob(path):
    data = Path(path).read_bytes()
    return hashlib.sha1(("blob %d\0" % len(data)).encode()+data).hexdigest()

def digest(rows):
    h = hashlib.sha256()
    for row in rows:
        h.update((json.dumps(row,ensure_ascii=False,separators=(",",":"))+"\n").encode("utf-8"))
    return h.hexdigest()

def runtime():
    keys = set()
    normalized = {}
    with open(LEDGER, encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f,delimiter="\t"):
            reading,display = r["reading"],r["display"]
            require(reading and display and reading==reading.strip() and display==display.strip(), "blank/noncanonical lexical key")
            require(not re.search(r"[\[\]<>\r\n]",reading+display), "malformed lexical key: "+display)
            key = reading+"|"+display
            require(key not in keys, "duplicate exact key: "+key)
            nk = reading+"|"+re.sub(r"\[[ぁ-ゖァ-ヺー]+\]","",display)
            require(nk not in normalized, "normalized lexical collision: "+key)
            normalized[nk]=key
            keys.add(key)
    require(len(keys)>=32000, "runtime unexpectedly small")
    return sorted(keys)

def catalogs():
    out={}
    for path,e in CATALOGS.items():
        c=load(path)
        require(c.get("status")=="ready", path+" not ready")
        words=c["words"]
        require(isinstance(words,dict) and words, path+" empty")
        group=c.get("voices") or c.get("speakers") or {}
        require(set(group)==set(VOICES[e]), path+" voice inventory mismatch")
        for field in ("voiceCount","speakerCount"):
            if field in c:
                require(int(c[field])==len(VOICES[e]), path+" "+field+" mismatch")
        if "recordingCount" in c:
            require(int(c["recordingCount"])==len(words)*len(VOICES[e]), path+" recordingCount mismatch")
        for key,loc in words.items():
            require(isinstance(loc,list) and len(loc)==2 and isinstance(loc[0],str) and loc[0], path+" malformed locator: "+key)
        out[path]=(e,words,group)
    return out

def fetch_index(meta):
    errors=[]
    for field in ("indexGithubUrl","indexUrl","indexHfUrl"):
        url=meta.get(field)
        if not url:
            continue
        u=urllib.parse.urlsplit(url)
        if not u.scheme:
            path=Path(u.path)
            require(not path.is_absolute() and ".." not in path.parts,"unsafe local index")
            if path.is_file():
                data=path.read_bytes()
                return json.loads(data),str(path),hashlib.sha256(data).hexdigest()
            errors.append("missing "+str(path))
            continue
        require(u.scheme=="https" and u.hostname in ("github.com","huggingface.co","raw.githubusercontent.com"),"unexpected index host")
        for attempt in range(3):
            try:
                req=urllib.request.Request(url,headers={"User-Agent":"vocab-coverage-regression/2.0"})
                with urllib.request.urlopen(req,timeout=45) as response:
                    data=response.read(64*1024*1024+1)
                    require(len(data)<=64*1024*1024,"oversize index")
                return json.loads(data),url,hashlib.sha256(data).hexdigest()
            except Exception as exc:
                errors.append(str(exc))
                if attempt<2:
                    time.sleep(attempt+1)
    raise ValueError("No usable voice index: "+str(errors))

def audit_index(task):
    path,e,words,v,meta=task
    idx,source,sha=fetch_index(meta)
    bundles=idx.get("bundles") or {}
    for key,(wid,shard) in words.items():
        b=bundles.get(str(shard)) or {}
        m=(b.get("members") or {}).get(wid)
        urls=[b.get(f) for f in ("githubUrl","hfUrl","url")]
        good_url=any(isinstance(u,str) and urllib.parse.urlsplit(u).scheme=="https" for u in urls)
        require(isinstance(m,list) and len(m)>=2 and type(m[0]) is int and type(m[1]) is int and m[0]>=512 and m[0]%512==0 and m[1]>0 and good_url,
                "%s %s invalid index member %s" % (path,v,key))
    return {"catalog":path,"engine":e,"voice":v,"members":len(words),"index_source":source,"index_sha256":sha}

def gap_stats(keys,cats):
    union={e:set() for e in VOICES}
    for e,words,_ in cats.values():
        union[e].update(words)
    result={}
    for e,voices in VOICES.items():
        missing=[k for k in keys if k not in union[e]]
        result[e]={"voices":len(voices),"expected_pairs":len(keys)*len(voices),
                   "hosted_missing_pairs":len(missing)*len(voices),
                   "hosted_index_pairs":(len(keys)-len(missing))*len(voices),
                   "hosted_gap_pairs_sha256":digest([k,e,v] for k in missing for v in voices)}
    return result

def inputs(keys,cats):
    return {"runtime_words":len(keys),
            "runtime_keyset_sha256":digest([k] for k in keys),
            "source_git_blob_hashes":{p:blob(p) for p in [LEDGER,*CATALOGS]},
            "voice_order":ORDER,
            "engines":gap_stats(keys,cats)}

def indexes(keys,cats,summary):
    tasks=[(p,e,words,v,meta) for p,(e,words,group) in cats.items() for v,meta in group.items()]
    receipts=[]
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        fs=[pool.submit(audit_index,t) for t in tasks]
        for f in concurrent.futures.as_completed(fs):
            r=f.result()
            receipts.append(r)
            print("INDEX PASS",r["catalog"],r["voice"],r["members"],"%d/%d"%(len(receipts),len(tasks)),flush=True)
    expected={(p,e,v) for p,(e,_,_) in cats.items() for v in VOICES[e]}
    require({(r["catalog"],r["engine"],r["voice"]) for r in receipts}==expected and len(receipts)==len(expected),"incomplete index receipts")
    data=inputs(keys,cats)
    data.update(index_count=len(receipts),index_receipts=receipts)
    Path(summary).write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding="utf-8")
    print("HOSTED_INDEX_INTEGRITY=PASS",len(receipts))
    for e,s in data["engines"].items():
        print(e,"HOSTED_MISSING_PAIRS",s["hosted_missing_pairs"])

def checked_summary(keys,cats,path):
    s=load(path)
    for k,v in inputs(keys,cats).items():
        require(s.get(k)==v,"index summary input mismatch: "+k)
    expected={(p,e,v) for p,(e,_,_) in cats.items() for v in VOICES[e]}
    receipts=s["index_receipts"]
    require(s["index_count"]==len(receipts)==len(expected) and {(r["catalog"],r["engine"],r["voice"]) for r in receipts}==expected,"index receipts incomplete")
    for r in receipts:
        require(r["members"]==len(cats[r["catalog"]][1]) and re.fullmatch(r"[0-9a-f]{64}",r["index_sha256"]),"invalid index receipt")
    return s

def snapshot(s):
    ev=load(EVIDENCE)
    require(ev["version"]==1 and ev["status"]=="VERIFIED_AUDIT_SNAPSHOT","missing approved snapshot")
    for k in ("runtime_words","runtime_keyset_sha256","source_git_blob_hashes","voice_order"):
        require(ev[k]==s[k],"STALE_SNAPSHOT: "+k)
    require(ev["hosted_index_count"]==s["index_count"],"STALE_SNAPSHOT: index count")
    require(ev["live_nas_verification"] is False and ev["full_hosted_mirror_verification"] is False,"incorrect scope of evidence")
    require(set(ev["engines"])==set(VOICES),"engine evidence mismatch")
    for field in ("nas_snapshot_sha256","nas_physical_results_sha256","hosted_physical_results_sha256","hosted_source_references_sha256"):
        require(re.fullmatch(r"[0-9a-f]{64}",ev[field]),"invalid evidence digest: "+field)
    require(set(ev["report_sha256"])=={"local","nas","hosted_index","nas_physical","hosted_physical"} and all(re.fullmatch(r"[0-9a-f]{64}",h) for h in ev["report_sha256"].values()),"invalid report hashes")
    totals=collections.Counter()
    for e,current in s["engines"].items():
        r=ev["engines"][e]
        for k,v in current.items():
            require(r[k]==v,"STALE_SNAPSHOT: "+e+" "+k)
        nas=r["nas_verified_pairs"]
        extra=r.get("hosted_only_physical_pairs",0)
        target=r["expected_pairs"]
        missing=r["hosted_missing_pairs"]
        require(all(type(x) is int and x>=0 for x in (nas,extra,target,missing)),"invalid evidence counts")
        require(nas+extra==target==r["combined_verified_pairs"] and extra<=r["hosted_index_pairs"] and missing<=nas and r["hosted_missing_nas_verified"]==missing,"combined snapshot arithmetic mismatch")
        require(re.fullmatch(r"[0-9a-f]{64}",r["nas_verified_pairs_sha256"]),"invalid NAS digest")
        totals.update(nas_verified_pairs=nas,hosted_only_physical_pairs=extra,combined_verified_pairs=target,hosted_missing_pairs=missing)
    for k,v in totals.items():
        require(ev[k]==v,"aggregate evidence mismatch: "+k)
    require(ev["combined_verified_words"]==s["runtime_words"] and ev["unresolved_pairs"]==0 and ev["generation_required_pairs"]==0,"unresolved audit snapshot")
    print("COMBINED_AUDIT_SNAPSHOT=PASS",ev["combined_verified_pairs"])
    print("SNAPSHOT_UTC="+ev["snapshot_utc"])
    print("LIVE_NAS_VERIFICATION=NOT_PERFORMED")
    print("HISTORICAL_REPORT_DIGESTS=OPERATOR_ATTESTED_NOT_RECOMPUTED")
    print("REMOTE_INDEX_BYTES_NOT_BOUND_TO_HISTORICAL_RECEIPTS")
    print("FULL_HOSTED_MIRROR_VERIFICATION=NOT_PERFORMED")

def strict(s):
    total=sum(r["hosted_missing_pairs"] for r in s["engines"].values())
    print("STRICT_HOSTED_MISSING_PAIRS="+str(total),flush=True)
    require(total==0,"STRICT_HOSTED_BACKUP_INDEX_COVERAGE_INCOMPLETE")
    print("STRICT_HOSTED_BACKUP_INDEX_COVERAGE=PASS")
    print("PHYSICAL_MIRROR_VERIFICATION=NOT_PERFORMED")

if __name__=="__main__":
    ap=argparse.ArgumentParser()
    ap.add_argument("mode",choices=("indexes","snapshot","strict"))
    ap.add_argument("--summary",default="hosted-index-audit.json")
    args=ap.parse_args()
    keys=runtime()
    cats=catalogs()
    if args.mode=="indexes":
        indexes(keys,cats,args.summary)
    else:
        s=checked_summary(keys,cats,args.summary)
        if args.mode=="snapshot":
            snapshot(s)
        else:
            strict(s)

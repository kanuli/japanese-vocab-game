#!/usr/bin/env python3
"""Preserve exact-key editorial provenance without overriding new direct evidence."""
import csv, json
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / 'data/editorial_provenance_manifest.json'

def require(ok, message):
    if not ok: raise RuntimeError(message)

def protect(rows, manifest, repair=False):
    wanted = {(p['reading'],p['display']):p for p in manifest['items']}
    require(len(wanted)==len(manifest['items']), 'EDITORIAL_MANIFEST_DUPLICATES')
    seen=set()
    for r in rows:
        k=(r['reading'],r['display'])
        if k not in wanted: continue
        require(k not in seen, 'EDITORIAL_DUPLICATE '+str(k)); seen.add(k)
        p=wanted[k]
        require(all(r[f]==p[f] for f in ('level','grade','status')), 'EDITORIAL_CLASSIFICATION_REVIEW '+str(k))
        ev=json.loads(r['evidence']); require(isinstance(ev,dict),'EDITORIAL_EVIDENCE_SHAPE '+str(k))
        if repair:
            require(r['basis'] in (p['basis'],'runtime-estimate:legacy-weak-prior-no-direct-evidence'),'EDITORIAL_BASIS_REVIEW '+str(k))
            for f,v in p['evidence'].items():
                require(f not in ev or ev[f]==v,'EDITORIAL_EVIDENCE_CONFLICT '+str(k)+' '+f)
                ev[f]=v
            # The preserved source is contextual editorial evidence, not independent JLPT evidence.
            r['basis']=p['basis']; r['evidence']=json.dumps(ev,ensure_ascii=False,separators=(',',':'))
        else:
            require(r['basis']==p['basis'] and all(ev.get(f)==v for f,v in p['evidence'].items()), 'EDITORIAL_PROVENANCE_LOST '+str(k))
    require(seen==set(wanted),'EDITORIAL_MISSING_KEYS '+str(sorted(set(wanted)-seen)[:8]))
    return len(seen)

def preserve_editorial_rows(rows):
    return protect(rows,json.loads(MANIFEST.read_text(encoding='utf-8')),repair=True)

def verify(ledger, overlay, manifest):
    n=protect(list(csv.DictReader(ledger.splitlines(),delimiter='\t')),manifest)
    tuples=json.JSONDecoder().raw_decode(overlay.split(',T=',1)[1])[0]
    by={r[0]:r for r in tuples}; require(len(by)==len(tuples),'OVERLAY_DUPLICATES')
    for p in manifest['items']:
        k=p['reading']+'|'+p['display']; require(k in by and by[k][1:5]==[p['level'],p['grade'],p['basis'],p['status']],'EDITORIAL_OVERLAY_LOST '+k)
    return n

if __name__=='__main__':
    print('EDITORIAL_PROVENANCE_GUARD='+str(verify((ROOT/'data/jlpt_teacher_audit.tsv').read_text(encoding='utf-8-sig'),(ROOT/'data/vocab_teacher_runtime_overlay.js').read_text(encoding='utf-8'),json.loads(MANIFEST.read_text(encoding='utf-8'))))+' PASS')

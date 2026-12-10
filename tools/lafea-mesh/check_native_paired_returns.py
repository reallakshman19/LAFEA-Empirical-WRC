"""Run production Gmsh shell packet route and measure actual paired return topology."""
import argparse
import json
import math
import subprocess
import sys
from collections import Counter
from pathlib import Path

FAMILIES=('cylinder','elbow','sphere')
INTENTS=('penetration','external')
SIZES=(8,6,4)


def edge_count(bundle, trace, expected):
    counts=Counter(tuple(sorted((a,b))) for tri in bundle['triangles'] for a,b in zip(tri,tri[1:]+tri[:1]))
    ids=trace['nodeIds']
    assert len(ids)==len(set(ids))==24,'Native station identity/count'
    assert all(counts[tuple(sorted((a,b)))]==expected for a,b in zip(ids,ids[1:]+ids[:1])),'Physical trace adjacency differs'
    by_id={r[0]:r[1:] for r in bundle['nodes']}
    stations={r[0]:r[1:] for r in trace['stations']}
    assert set(stations)==set(ids) and all(math.dist(by_id[i],stations[i])<=trace['toleranceMm'] for i in ids),'Actual station coordinates differ'
    return by_id


def audit(packet,batch,index):
    meta=packet['benchmark']; host_id,attachment_id=meta['hostId'],meta['attachmentId']
    assert batch['sourceRevision']==packet['revision'] and batch['sourceBinding']==packet['sourceBinding'],'Source binding mismatch'
    bodies={b['bodyId']:b for b in batch['bundles']}
    assert set(bodies)=={host_id,attachment_id} and len(batch['bundles'])==2,'Missing or duplicated returned body'
    host,attachment=bodies[host_id],bodies[attachment_id]
    assert host['meshSizeMm']==attachment['meshSizeMm']==SIZES[index],'Mixed mesh densities'
    traces=[b['nativeJointTraces'][0] for b in (host,attachment)]
    assert all(t['state']=='native-trace-meshed' and t['commonStationPlan'] for t in traces),'Native station generation unresolved'
    assert traces[0]['traceTopology']==('interior' if meta['intent']=='external' else 'boundary') and traces[1]['traceTopology']=='boundary','Physical topology mismatch'
    hp=edge_count(host,traces[0],2 if meta['intent']=='external' else 1)
    ap=edge_count(attachment,traces[1],1)
    manifest=batch['jointManifest']
    assert len(manifest)==1 and manifest[0]['state']=='paired-native-stations','Actual station pairing unresolved'
    pair=manifest[0]; assert len(pair['pairs'])==24,'Pair count'
    if pair['aBody']==attachment_id: hp,ap=ap,hp
    gap=max(math.dist(hp[a],ap[b]) for a,b in pair['pairs'])
    assert gap<=2.8 and abs(gap-pair['maxOffsetMm'])<1e-8,'Measured native station gap'
    ref={b['id']:b['midwall']['areaMm2'] for b in packet['bodies']}
    area_errors={b['bodyId']:abs(b['importedReferenceAreaMm2']-ref[b['bodyId']])/ref[b['bodyId']] for b in (host,attachment)}
    assert max(area_errors.values())<=.03,'Native host reference area not retained'
    return dict(stationCount=24,maxActualGapMm=gap,hostEdgeAdjacency=2 if meta['intent']=='external' else 1,
                cadAreaRelativeError=area_errors,hostTriangles=len(host['triangles']),attachmentTriangles=len(attachment['triangles']))


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('inputs',type=Path);p.add_argument('output',type=Path)
    a=p.parse_args();a.output.mkdir(parents=True,exist_ok=True)
    rows=[]
    for family in FAMILIES:
        for intent in INTENTS:
            name=family+'-'+intent
            source=a.inputs/(name+'.json');out=a.output/name
            error=None;packet=None
            try:
                packet=json.loads(source.read_text())
                run=subprocess.run([sys.executable,str(Path(__file__).with_name('native_midwall_mesh.py')),str(source),'--output',str(out),'--sizes',*map(str,SIZES),'--area-relative-tolerance','.03','--batch-return'],check=False)
                if run.returncode: error='Native mesher exit '+str(run.returncode)
            except Exception as exc: error=str(exc)
            for i,size in enumerate(SIZES):
                row=dict(family=family,intent=intent,densityIndex=i,meshSizeMm=size,state='unresolved',input=str(source),batch=str(out/f'shell-return-batch-{i:02d}.json'))
                try:
                    if packet is None: raise ValueError(error or 'Source packet unavailable')
                    batch=json.loads(Path(row['batch']).read_text())
                    row.update(audit(packet,batch,i),state='paired')
                except Exception as exc: row['reason']=str(exc)+(('; '+error) if error else '')
                rows.append(row)
                print('actual native paired return '+json.dumps(row),flush=True)
    (a.output/'paired-matrix.json').write_text(json.dumps(rows,indent=2))
    passed=sum(r['state']=='paired' for r in rows)
    print('Native paired returns: '+str(passed)+'/18',flush=True)
    return 0 if passed==18 else 1

if __name__=='__main__': raise SystemExit(main())

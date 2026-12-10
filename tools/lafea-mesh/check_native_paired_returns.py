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


def edge_count(bundle, trace, expected, segments):
    counts=Counter(tuple(sorted((a,b))) for tri in bundle['triangles'] for a,b in zip(tri,tri[1:]+tri[:1]))
    ids=trace['nodeIds']
    assert len(ids)==len(set(ids))==segments,'Native station identity/count'
    assert all(counts[tuple(sorted((a,b)))]==expected for a,b in zip(ids,ids[1:]+ids[:1])),'Physical trace adjacency differs'
    by_id={r[0]:r[1:] for r in bundle['nodes']}
    stations={r[0]:r[1:] for r in trace['stations']}
    assert set(stations)==set(ids) and all(math.dist(by_id[i],stations[i])<=trace['toleranceMm'] for i in ids),'Actual station coordinates differ'
    return by_id


def indexed_batch(output,packet,index):
    """Read the producer's density index, not a guessed filename."""
    output=Path(output)
    manifest=json.loads((output/'shell-return-index.json').read_text())
    if (manifest.get('schema')!='native-shell-return-index/1' or
            manifest.get('sourceRevision')!=packet.get('revision') or
            manifest.get('sourceBinding')!=packet.get('sourceBinding')):
        raise ValueError('Return index belongs to a different CAD source')
    entries=[v for v in manifest['variants'] if v['densityIndex']==index]
    if len(entries)!=1:
        raise ValueError('Expected exactly one returned density index')
    name=entries[0]['file']
    if not isinstance(name,str) or not name or Path(name).name!=name or name in ('.','..'):
        raise ValueError('Invalid indexed return filename')
    path=output/name
    batch=json.loads(path.read_text())
    if (batch.get('schema')!='native-shell-return-batch/1' or batch.get('densityIndex')!=index or
            batch.get('sourceRevision')!=packet.get('revision') or
            batch.get('sourceBinding')!=packet.get('sourceBinding')):
        raise ValueError('Indexed batch identity differs from requested source/density')
    return path,batch


def audit(packet,batch,index,size=None):
    meta=packet['benchmark']; host_id,attachment_id=meta['hostId'],meta['attachmentId']
    assert batch['sourceRevision']==packet['revision'] and batch['sourceBinding']==packet['sourceBinding'],'Source binding mismatch'
    bodies={b['bodyId']:b for b in batch['bundles']}
    assert set(bodies)=={host_id,attachment_id} and len(batch['bundles'])==2,'Missing or duplicated returned body'
    host,attachment=bodies[host_id],bodies[attachment_id]
    size=SIZES[index] if size is None else size
    assert host['meshSizeMm']==attachment['meshSizeMm']==size,'Mixed mesh densities'
    requests=packet['nativeShellJob']['settings']['jointTraces']
    segments=requests[host_id][0]['segments'];limit=requests[host_id][0]['maxOffsetMm']
    assert requests[attachment_id][0]['segments']==segments and requests[attachment_id][0]['maxOffsetMm']==limit,'Conflicting trace settings'
    traces=[b['nativeJointTraces'][0] for b in (host,attachment)]
    assert all(t['state']=='native-trace-meshed' and t['commonStationPlan'] for t in traces),'Native station generation unresolved'
    assert traces[0]['traceTopology']==('interior' if meta['intent']=='external' else 'boundary') and traces[1]['traceTopology']=='boundary','Physical topology mismatch'
    hp=edge_count(host,traces[0],2 if meta['intent']=='external' else 1,segments)
    ap=edge_count(attachment,traces[1],1,segments)
    manifest=batch['jointManifest']
    assert len(manifest)==1 and manifest[0]['state']=='paired-native-stations','Actual station pairing unresolved'
    pair=manifest[0]; assert len(pair['pairs'])==segments,'Pair count'
    if pair['aBody']==attachment_id: hp,ap=ap,hp
    gap=max(math.dist(hp[a],ap[b]) for a,b in pair['pairs'])
    assert gap<=limit and abs(gap-pair['maxOffsetMm'])<1e-8,'Measured native station gap'
    ref={b['id']:b['midwall']['areaMm2'] for b in packet['bodies']}
    area_errors={b['bodyId']:abs(b['importedReferenceAreaMm2']-ref[b['bodyId']])/ref[b['bodyId']] for b in (host,attachment)}
    assert max(area_errors.values())<=.03,'Native host reference area not retained'
    return dict(stationCount=segments,pairingAuthority=pair.get('pairingAuthority','legacy-geometric-phase'),minStationChordMm=min(t['minStationChordMm'] for t in traces),maxActualGapMm=gap,hostEdgeAdjacency=2 if meta['intent']=='external' else 1,
                cadAreaRelativeError=area_errors,hostTriangles=len(host['triangles']),attachmentTriangles=len(attachment['triangles']))


def run_refinement(inputs,output):
    """Explicit 3 host domains x 3 paired joint/surface resolutions per family."""
    rows=[]
    for family in FAMILIES:
        for half in (24,30,36):
            source=inputs/f'{family}-penetration-cut-{half}.json'
            for level,(segments,size) in enumerate(((24,8),(48,4),(96,2))):
                out=output/f'{family}-cut-{half}-stations-{segments}'
                out.mkdir(parents=True,exist_ok=True)
                packet_path=out/'source-packet.json'
                row=dict(family=family,intent='penetration',domainHalfMm=half,densityIndex=level,meshSizeMm=size,stationCount=segments,study=True,state='unresolved',input=str(packet_path),batch=None)
                try:
                    packet=json.loads(source.read_text())
                    if packet['benchmark']['domainHalfMm']!=half:
                        raise ValueError('CAD domain differs from requested benchmark cut')
                    job=packet['nativeShellJob'];job['baseSizeMm']=size
                    for requests in job['settings']['jointTraces'].values():
                        for request in requests:
                            request['segments']=segments
                            request['witnessSamples']=max(request['witnessSamples'],4*segments)
                    packet_path.write_text(json.dumps(packet))
                    run=subprocess.run([sys.executable,str(Path(__file__).with_name('native_midwall_mesh.py')),str(packet_path),'--output',str(out),'--sizes',str(size),'--area-relative-tolerance','.03','--batch-return'],check=False)
                    if run.returncode: raise ValueError('Native mesher exit '+str(run.returncode))
                    path,batch=indexed_batch(out,packet,0)
                    row['batch']=str(path)
                    row.update(audit(packet,batch,0,size),state='paired')
                    if row['pairingAuthority']!='common-cad-station-index':
                        raise ValueError('Native station index authority not present')
                except Exception as exc:
                    row.update(state='unresolved',reason=str(exc))
                rows.append(row)
                print('actual refinement native return '+json.dumps(row),flush=True)
    (output/'paired-matrix.json').write_text(json.dumps(rows,indent=2))
    count=sum(r['state']=='paired' for r in rows)
    print(f'Actual refinement native returns: {count}/{len(rows)}',flush=True)
    return 0 if count==len(rows) else 1


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('inputs',type=Path);p.add_argument('output',type=Path)
    p.add_argument('--refinement-study',action='store_true')
    a=p.parse_args();a.output.mkdir(parents=True,exist_ok=True)
    if a.refinement_study: return run_refinement(a.inputs,a.output)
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
                row=dict(family=family,intent=intent,densityIndex=i,meshSizeMm=size,state='unresolved',input=str(source),batch=None)
                try:
                    if packet is None: raise ValueError(error or 'Source packet unavailable')
                    path,batch=indexed_batch(out,packet,i)
                    row['batch']=str(path)
                    row.update(audit(packet,batch,i),state='paired')
                except Exception as exc: row['reason']=str(exc)+(('; '+error) if error else '')
                rows.append(row)
                print('actual native paired return '+json.dumps(row),flush=True)
    (a.output/'paired-matrix.json').write_text(json.dumps(rows,indent=2))
    passed=sum(r['state']=='paired' for r in rows)
    print('Native paired returns: '+str(passed)+'/18',flush=True)
    return 0 if passed==18 else 1

if __name__=='__main__': raise SystemExit(main())

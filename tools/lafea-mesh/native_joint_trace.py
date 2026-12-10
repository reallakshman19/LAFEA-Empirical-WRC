"""Native closed and composite shell trace selection, common CAD station placement.

Only explicit source-loop witnesses are used. Curves remain native; internal
mesh nodes are placed on their actual CAD parameter domain before 2D meshing.
Post-mesh station and adjacency evidence remain separate from weld mechanics.
"""
import math
import hashlib
import json
import gmsh
from native_station_identity import planned_station_ids
from native_host_imprint import radial_error
from native_trace_return import pair_observed_traces
from native_curve_chain import distance, polygon_distance, ordered_chain, chain_metric, synchronize_chains, single_chain_plan, closed_components, select_native_pair

def validate_trace_request(req):
    points=req.get("points")
    n=req.get("segments")
    tol=req.get("toleranceMm")
    samples=req.get("witnessSamples")
    if not isinstance(n,int) or isinstance(n,bool) or n<3 or not isinstance(samples,int) or isinstance(samples,bool) or samples<3 or not isinstance(tol,(float,int)) or not math.isfinite(tol) or tol<=0:
        raise ValueError("Explicit segment count, witness sample count and positive CAD tolerance required")
    if req.get("selection")=="native-pair":
        return None,n,tol,samples
    if not isinstance(points,list) or len(points)<3 or any(not isinstance(p,list) or len(p)!=3 or any(not isinstance(x,(int,float)) or not math.isfinite(x) for x in p) for p in points):
        raise ValueError("Invalid selected loop witness")
    if any(distance(p,points[(i+1)%len(points)])<=0 for i,p in enumerate(points)):
        raise ValueError("Degenerate selected loop witness")
    return points,n,tol,samples

def native_curve(tag,samples,tol):
    low,high=gmsh.model.getParametrizationBounds(1,tag)
    a,b=float(low[0]),float(high[0])
    params=[a+(b-a)*i/samples for i in range(samples+1)]
    flat=gmsh.model.getValue(1,tag,params)
    points=[list(map(float,flat[3*i:3*i+3])) for i in range(samples+1)]
    ends=sorted({abs(t) for d,t in gmsh.model.getBoundary([(1,tag)],combined=False,oriented=False) if d==0})
    if len(ends)<=1 and distance(points[0],points[-1])<=tol:
        start=end=ends[0] if ends else -tag
    elif len(ends)==2:
        coords={t:gmsh.model.getValue(0,t,[]) for t in ends}
        start=min(ends,key=lambda t:distance(coords[t],points[0]))
        end=next(t for t in ends if t!=start)
        if distance(coords[start],points[0])>tol or distance(coords[end],points[-1])>tol:
            raise ValueError("Native curve endpoints do not match topology")
    else:
        raise ValueError("Native edge endpoint topology unavailable")
    return {"tag":tag,"start":start,"end":end,"parameters":params,"points":points}

def trace_edges(surfaces,req):
    topology=req.get("traceTopology","boundary")
    if topology=="boundary":
        return sorted({abs(t) for d,t in gmsh.model.getBoundary(surfaces,combined=True,oriented=False) if d==1})
    if topology!="interior" or req.get("imprintError") or not req.get("imprintAxis"):
        raise ValueError(req.get("imprintError","Explicit native interior imprint unavailable"))
    ownership={}
    for surface in surfaces:
        for tag in {abs(t) for d,t in gmsh.model.getBoundary([surface],combined=False,oriented=False) if d==1}:
            ownership.setdefault(tag,set()).add(surface[1])
    _,_,tol,samples=validate_trace_request(req)
    edges=[]
    for tag,faces in ownership.items():
        if len(faces)!=2:
            continue
        curve=native_curve(tag,samples,tol)
        if all(radial_error(p,req["imprintAxis"])<=tol for p in curve["points"]):
            edges.append(tag)
    return sorted(edges)

def native_candidate_cycles(surfaces,req):
    _,_,tol,samples=validate_trace_request(req)
    boundary=trace_edges(surfaces,req)
    curves=[]
    for tag in boundary:
        try:
            curves.append(native_curve(tag,samples,tol))
        except Exception as exc:
            raise ValueError("Native boundary curve unavailable: "+str(exc)) from exc
    metrics,unresolved=closed_components(curves,tol)
    if unresolved:
        raise ValueError("Unresolved native boundary topology: "+str(unresolved))
    return metrics

def identify_chain(surfaces,req):
    points,n,tol,samples=validate_trace_request(req)
    boundary=trace_edges(surfaces,req)
    matching=[]
    for tag in boundary:
        try:
            curve=native_curve(tag,samples,tol)
        except ValueError:
            continue
        reverse=max(polygon_distance(p,points) for p in curve["points"])
        if reverse<=tol:
            matching.append(curve)
    chain=ordered_chain(matching,tol)
    for p in points:
        if min(distance(p,gmsh.model.getClosestPoint(1,c["tag"],p)[0][:3]) for c in chain)>tol:
            raise ValueError("Selected loop is not covered by native curve chain")
    return chain_metric(chain)

def chain_signature(metric):
    return [(e["tag"],e["start"],e["end"],e["parameters"],e["points"]) for e in metric["edges"]]

def paired_trace_plans(requests,metrics):
    """Preflight both native bodies, then allocate one shared station domain."""
    grouped={}
    for body,rows in requests.items():
        for req in rows:
            grouped.setdefault(req.get("jointId"),[]).append((body,req))
    plans={}
    for joint,rows in grouped.items():
        try:
            if len(rows)!=2 or rows[0][0]==rows[1][0]:
                raise ValueError("Paired trace needs exactly two different native bodies")
            (a,ra),(b,rb)=rows
            _,n,_,samples=validate_trace_request(ra)
            _,nb,_,sb=validate_trace_request(rb)
            offset=ra.get("maxOffsetMm")
            if n!=nb or samples!=sb or offset!=rb.get("maxOffsetMm") or not isinstance(offset,(int,float)) or not math.isfinite(offset) or offset<=0:
                raise ValueError("Paired bodies require common explicit stations, samples and offset")
            ma,mb=metrics[(a,joint)],metrics[(b,joint)]
            automatic=ra.get("selection")=="native-pair" and rb.get("selection")=="native-pair"
            if automatic:
                ma,mb,common=select_native_pair(ma,mb,n,offset,samples)
            elif ra.get("selection")=="native-pair" or rb.get("selection")=="native-pair":
                raise ValueError("Both bodies must use same native trace selection mode")
            else:
                common=synchronize_chains(ma,mb,n,offset,samples)
            plan_id=hashlib.sha256(json.dumps([joint,a,b,chain_signature(ma),chain_signature(mb),common,offset],sort_keys=True,separators=(",",":"),allow_nan=False).encode()).hexdigest()
            for body,m,key in [(a,ma,"a"),(b,mb,"b")]:
                plans[(body,joint)]={"edges":common[key],"signature":chain_signature(m),"planId":plan_id,"selection":"native-pair" if automatic else "explicit-loop","phase":common["phase"],"direction":common["direction"],"sampledMaxOffsetMm":common["sampledMaxOffsetMm"],"alignedEndpointPairs":common["alignedEndpointPairs"],"maxOffsetMm":offset}
        except Exception as exc:
            for body,_ in rows:
                plans[(body,joint)]={"reason":str(exc)}
    return plans

def prescribe_native_traces(surfaces,requests,plans=None):
    evidence=[];used=set()
    for req in requests:
        row={"jointId":req.get("jointId"),"loopId":req.get("loopId"),"state":"unresolved","traceTopology":req.get("traceTopology","boundary"),"attachmentBodyId":req.get("attachmentBodyId")}
        try:
            _,n,tol,_=validate_trace_request(req)
            planned=(plans or {}).get(req.get("jointId"))
            if planned and "reason" in planned:
                raise ValueError(planned["reason"])
            if req.get("selection")=="native-pair":
                if not planned:
                    raise ValueError("Native body-pair preflight unavailable")
                matches=[m for m in native_candidate_cycles(surfaces,req) if chain_signature(m)==planned["signature"]]
                if len(matches)!=1:
                    raise ValueError("Native selected cycle changed since preflight")
                metric=matches[0]
            else:
                metric=identify_chain(surfaces,req)
            if planned and planned["signature"]!=chain_signature(metric):
                raise ValueError("Native chain changed between paired preflight and mesh generation")
            edges=planned["edges"] if planned else single_chain_plan(metric,n)
            if planned:
                witnesses=[None]*n
                for edge in edges:
                    for i,param in edge["stationParameters"]:
                        if witnesses[i] is not None:
                            raise ValueError("Repeated native CAD station index")
                        witnesses[i]=list(map(float,gmsh.model.getValue(1,edge["tag"],[param])))
                if any(p is None or len(p)!=3 or not all(map(math.isfinite,p)) for p in witnesses):
                    raise ValueError("Incomplete native CAD station witnesses")
                row["commonStationIdentity"]={"planId":planned["planId"],"witnesses":witnesses}
            tags=[p["tag"] for p in edges]
            if any(tag in used for tag in tags):
                raise ValueError("Native curve already assigned")
            for p in edges:
                gmsh.model.mesh.setTransfiniteCurve(p["tag"],p["segments"]+1)
            used.update(tags)
            row.update(state="prescribed",curveTags=tags,requestedSegments=n,toleranceMm=tol,edgePlans=edges,
                       commonStationPlan=bool(planned),selection=req.get("selection","explicit-loop"),maxOffsetMm=planned.get("maxOffsetMm") if planned else None,
                       phase=planned.get("phase") if planned else None,direction=planned.get("direction") if planned else None,
                       alignedEndpointPairs=planned.get("alignedEndpointPairs",[]) if planned else [],
                       sampledMaxOffsetMm=planned.get("sampledMaxOffsetMm") if planned else None)
        except Exception as exc:
            row["reason"]=str(exc)
        evidence.append(row)
    return evidence

def place_native_stations(evidence):
    """Existing 1D mesh topology, exact native curve coordinates at planned parameters."""
    for row in evidence:
        if row["state"]!="prescribed":
            continue
        try:
            expected=[]
            for edge in row["edgePlans"]:
                ids,_,params=gmsh.model.mesh.getNodes(1,edge["tag"],False,True)
                ordered=sorted(zip(params,ids),key=lambda r:r[0])
                if len(ordered)!=len(edge["parameters"]):
                    raise ValueError("Generated native curve interior node count differs")
                for (_,tag),p in zip(ordered,edge["parameters"]):
                    xyz=gmsh.model.getValue(1,edge["tag"],[p])
                    gmsh.model.mesh.setNode(int(tag),xyz,[p])
                    expected.append([int(tag),*map(float,xyz)])
            row["expectedInteriorNodes"]=expected
        except Exception as exc:
            row.update(state="placement-unresolved",reason=str(exc))
    return evidence

def mesh_cycle(edges):
    adjacency={}
    for a,b in edges:
        if a==b or b in adjacency.get(a,[]):
            raise ValueError("Duplicate or degenerate native mesh edge")
        adjacency.setdefault(a,[]).append(b);adjacency.setdefault(b,[]).append(a)
    if not adjacency or any(len(n)!=2 for n in adjacency.values()):
        raise ValueError("Native mesh trace is not one closed cycle")
    start=min(adjacency);cycle=[start];prev=start;v=min(adjacency[start])
    while v!=start:
        if v in cycle:
            raise ValueError("Repeated station before cycle closure")
        cycle.append(v);prev,v=v,next(n for n in adjacency[v] if n!=prev)
    if len(cycle)!=len(adjacency):
        raise ValueError("Disconnected native mesh trace")
    return cycle

def observed_native_traces(evidence):
    for row in evidence:
        if row["state"]!="prescribed":
            continue
        try:
            edges=[]
            for tag in row["curveTags"]:
                types,_,conn=gmsh.model.mesh.getElements(1,tag)
                for typ,flat in zip(types,conn):
                    if int(typ)!=1:
                        raise ValueError("Expected linear native curve elements")
                    edges.extend((int(flat[i]),int(flat[i+1])) for i in range(0,len(flat),2))
            cycle=mesh_cycle(edges)
            actual=[[tag,*map(float,gmsh.model.mesh.getNode(tag)[0])] for tag in cycle]
            by_id={p[0]:p[1:] for p in actual}
            expected=row.pop("expectedInteriorNodes",[])
            residual=max((distance(p[1:],by_id[p[0]]) if p[0] in by_id else math.inf for p in expected),default=0)
            matched=len(edges)==row["requestedSegments"] and len(cycle)==row["requestedSegments"] and residual<=row["toleranceMm"]
            if matched and row.get("commonStationPlan"):
                identity=row["commonStationIdentity"]
                identity["nodeIds"]=planned_station_ids(identity["witnesses"],actual,row["toleranceMm"])
            chords=[distance(p[1:],actual[(i+1)%len(actual)][1:]) for i,p in enumerate(actual)]
            row.update(actualSegments=len(edges),nodeIds=cycle,stations=actual,stationResidualMm=residual if math.isfinite(residual) else None,state="native-trace-meshed" if matched else "station-mismatch",
                       minStationChordMm=min(chords),maxStationChordMm=max(chords),meanStationChordMm=sum(chords)/len(chords))
        except Exception as exc:
            row.update(state="observation-unresolved",reason=str(exc))
    return evidence


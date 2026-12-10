"""Source-bound native shell joint trace discretization.

The explicitly selected old mesh loop identifies a native exterior CAD curve.
Only a unique single closed curve is supported; composite boundaries are left
to ordinary meshing and the browser common-trace proposal. No node movement,
weld inference, or claim of cross-body matching until actual return review.
"""
import math
import gmsh

def distance(a,b):
    return math.dist(a,b)

def segment_distance(p,a,b):
    d=[y-x for x,y in zip(a,b)]
    dd=sum(x*x for x in d)
    t=max(0,min(1,sum((x-y)*z for x,y,z in zip(p,a,d))/dd)) if dd else 0
    return distance(p,[x+t*y for x,y in zip(a,d)])

def polygon_distance(p,points):
    return min(segment_distance(p,a,points[(i+1)%len(points)]) for i,a in enumerate(points))

def validate_trace_request(req):
    points=req.get("points")
    n=req.get("segments")
    tol=req.get("toleranceMm")
    samples=req.get("witnessSamples")
    if not isinstance(n,int) or isinstance(n,bool) or n<3 or not isinstance(samples,int) or isinstance(samples,bool) or samples<3 or not isinstance(tol,(float,int)) or not math.isfinite(tol) or tol<=0:
        raise ValueError("Explicit segment count, witness sample count and positive CAD tolerance required")
    if not isinstance(points,list) or len(points)<3 or any(not isinstance(p,list) or len(p)!=3 or any(not isinstance(x,(int,float)) or not math.isfinite(x) for x in p) for p in points):
        raise ValueError("Invalid selected loop witness")
    if any(distance(p,points[(i+1)%len(points)])<=0 for i,p in enumerate(points)):
        raise ValueError("Degenerate selected loop witness")
    return points,n,tol,samples

def curve_witness(tag,points,tol,samples):
    low,high=gmsh.model.getParametrizationBounds(1,tag)
    a,b=float(low[0]),float(high[0])
    ends=gmsh.model.getValue(1,tag,[a,b])
    if distance(ends[:3],ends[3:])>tol:
        return None
    # Closest native curve points for every original loop vertex.
    for p in points:
        nearest,_=gmsh.model.getClosestPoint(1,tag,p)
        if distance(p,nearest[:3])>tol:
            return None
    # Reverse finite witness guards against matching only part of another curve.
    values=gmsh.model.getValue(1,tag,[a+(b-a)*i/samples for i in range(samples)])
    reverse=max(polygon_distance(values[3*i:3*i+3],points) for i in range(samples))
    return reverse if reverse<=tol else None

def prescribe_native_traces(surfaces,requests):
    boundary=sorted({abs(t) for d,t in gmsh.model.getBoundary(surfaces,combined=True,oriented=False) if d==1})
    evidence=[];used=set()
    for req in requests:
        row={"jointId":req.get("jointId"),"loopId":req.get("loopId"),"state":"unresolved"}
        try:
            points,n,tol,samples=validate_trace_request(req)
            matches=[]
            for tag in boundary:
                witness=curve_witness(tag,points,tol,samples)
                if witness is not None:
                    matches.append((tag,witness))
            if len(matches)!=1:
                raise ValueError("Selected loop does not uniquely identify one closed native exterior curve")
            tag,reverse=matches[0]
            if tag in used:
                raise ValueError("Native curve already assigned")
            gmsh.model.mesh.setTransfiniteCurve(tag,n+1)
            used.add(tag)
            row.update(state="prescribed",curveTag=tag,requestedSegments=n,reverseWitnessMm=reverse,toleranceMm=tol)
        except Exception as exc:
            row["reason"]=str(exc)
        evidence.append(row)
    return evidence

def observed_native_traces(evidence):
    for row in evidence:
        if row["state"]!="prescribed":
            continue
        types,tags,connectivity=gmsh.model.mesh.getElements(1,row["curveTag"])
        count=sum(len(group) for group in tags)
        node_ids=sorted({int(v) for group in connectivity for v in group})
        row.update(actualSegments=count,nodeIds=node_ids,state="native-trace-meshed" if count==row["requestedSegments"] else "count-mismatch")
    return evidence

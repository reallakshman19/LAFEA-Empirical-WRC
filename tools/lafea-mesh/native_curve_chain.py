"""Pure geometric planning of ordered native CAD curve chains and common stations."""
import math
import bisect

EPS=64*math.ulp(1.0)

def distance(a,b):
    return math.dist(a,b)

def lerp(a,b,t):
    return [x+(y-x)*t for x,y in zip(a,b)]

def projection(p,a,b):
    d=[y-x for x,y in zip(a,b)]
    dd=sum(x*x for x in d)
    t=max(0,min(1,sum((x-y)*z for x,y,z in zip(p,a,d))/dd)) if dd else 0
    return t,distance(p,lerp(a,b,t))

def polygon_distance(p,points):
    return min(projection(p,a,points[(i+1)%len(points)])[1] for i,a in enumerate(points))

def ordered_chain(curves,tolerance):
    """Order a single connected degree-two cycle of native topological edges."""
    if not curves:
        raise ValueError("No matching native exterior edges")
    if len(curves)==1:
        c=curves[0]
        if c["start"]!=c["end"] or distance(c["points"][0],c["points"][-1])>tolerance:
            raise ValueError("Native chain is open")
        return [dict(c)]
    adjacency={}
    for c in curves:
        a,b=c["start"],c["end"]
        if a==b:
            raise ValueError("Separate closed curve in composite trace")
        for v in (a,b):
            adjacency.setdefault(v,[]).append(c)
    if any(len(rows)!=2 for rows in adjacency.values()):
        raise ValueError("Native chain branches or is open")
    first=min(curves,key=lambda c:c["tag"])
    start=first["start"];v=start;edge=first;used=set();out=[]
    while edge["tag"] not in used:
        c=dict(edge)
        if c["start"]!=v:
            c.update(start=c["end"],end=c["start"],points=list(reversed(c["points"])),parameters=list(reversed(c["parameters"])))
        if c["start"]!=v:
            raise ValueError("Broken native chain adjacency")
        if out and distance(out[-1]["points"][-1],c["points"][0])>tolerance:
            raise ValueError("Native chain endpoint geometry differs")
        out.append(c);used.add(c["tag"]);v=c["end"]
        if v==start:
            break
        edge=next(e for e in adjacency[v] if e["tag"] not in used)
    if v!=start or len(used)!=len(curves) or distance(out[-1]["points"][-1],out[0]["points"][0])>tolerance:
        raise ValueError("Disconnected native curve cycles")
    return out

def chain_metric(chain):
    edges=[];total=0
    for c in chain:
        s=[0.0]
        for a,b in zip(c["points"],c["points"][1:]):
            s.append(s[-1]+distance(a,b))
        if any(y<=x for x,y in zip(s,s[1:])):
            raise ValueError("Degenerate native curve sampling")
        edges.append(dict(c,startLength=total,length=s[-1],arc=s));total+=s[-1]
    if not math.isfinite(total) or total<=0:
        raise ValueError("Invalid native trace length")
    return {"edges":edges,"length":total}

def wrap(x):
    s=x%1.0
    return 0.0 if s< EPS or s>1-EPS else s

def parameter_at(edge,fraction):
    x=max(0,min(edge["length"],fraction*edge["length"]))
    i=max(0,min(len(edge["arc"])-2,bisect.bisect_right(edge["arc"],x)-1))
    a,b=edge["arc"][i:i+2]
    t=(x-a)/(b-a)
    return edge["parameters"][i]+t*(edge["parameters"][i+1]-edge["parameters"][i])

def point_at(metric,f):
    x=wrap(f)*metric["length"]
    edge=next((e for e in metric["edges"] if x<e["startLength"]+e["length"]),metric["edges"][-1])
    local=x-edge["startLength"]
    i=max(0,min(len(edge["arc"])-2,bisect.bisect_right(edge["arc"],local)-1))
    a,b=edge["arc"][i:i+2]
    return lerp(edge["points"][i],edge["points"][i+1],(local-a)/(b-a))

def phase_at(metric,point):
    rows=[]
    for e in metric["edges"]:
        for i,(a,b) in enumerate(zip(e["points"],e["points"][1:])):
            t,d=projection(point,a,b)
            s=(e["startLength"]+e["arc"][i]+t*(e["arc"][i+1]-e["arc"][i]))/metric["length"]
            rows.append((d,wrap(s)))
    rows.sort()
    d,s=rows[0]
    if any(abs(q-d)<=EPS*max(1,d) and min(abs(f-s),1-abs(f-s))>EPS for q,f in rows[1:]):
        raise ValueError("Ambiguous native phase")
    return s

def allocate_stations(breaks,segments):
    """Retain both sets of native edge endpoints; distribute remaining stations by arc length."""
    raw=sorted([wrap(s) for s in breaks]+[0.0,1.0])
    values=[]
    for s in raw:
        if not values or s-values[-1]>EPS:
            values.append(s)
    if len(values)-1>segments:
        raise ValueError("Segment count below native edge partition count")
    widths=[b-a for a,b in zip(values,values[1:])]
    remaining=segments-len(widths)
    ideal=[remaining*w for w in widths]
    counts=[1+math.floor(x) for x in ideal]
    for i in sorted(range(len(widths)),key=lambda i:(-(ideal[i]-math.floor(ideal[i])),i))[:segments-sum(counts)]:
        counts[i]+=1
    return [a+(b-a)*k/n for a,b,n in zip(values,values[1:],counts) for k in range(n)]

def edge_plan(metric,stations,origin,direction):
    """Map common stations to each native edge's actual parameter interval."""
    indexed=sorted((wrap(origin+direction*s),i) for i,s in enumerate(stations))
    physical=[x for x,_ in indexed]
    plans=[]
    for e in metric["edges"]:
        lo=e["startLength"]/metric["length"];hi=(e["startLength"]+e["length"])/metric["length"]
        inner=[s for s in physical if lo+EPS<s<hi-EPS]
        params=[parameter_at(e,(s-lo)/(hi-lo)) for s in inner]
        indexed_parameters=[[i,parameter_at(e,max(0.0,(x-lo)/(hi-lo)))] for x,i in indexed
                            if abs(x-lo)<=EPS or lo+EPS<x<hi-EPS]
        plans.append({"tag":e["tag"],"parameters":sorted(params),"segments":len(params)+1,"stationParameters":indexed_parameters})
    if sorted(i for p in plans for i,_ in p["stationParameters"])!=list(range(len(stations))):
        raise ValueError("Native station indices do not cover CAD edge partition")
    if sum(p["segments"] for p in plans)!=len(stations):
        raise ValueError("Native edge endpoint stations not reconciled")
    return plans

def periodic_map(value,knots):
    """Monotone degree-one map on a closed normalized arc domain."""
    first_x,first_y=knots[0]
    x=first_x+wrap(value-first_x)
    extended=knots+[(first_x+1,first_y+1)]
    i=max(0,min(len(knots)-1,bisect.bisect_right([p[0] for p in extended],x)-1))
    (a,b),(c,d)=extended[i:i+2]
    return wrap(b+(d-b)*(x-a)/(c-a))


def common_endpoint_alignment(a,b,origin,direction,segments,max_offset):
    """Pair mutually nearest *topological* endpoints within half a nominal interval.

    Preserve each body's actual endpoints; align their station identity through
    an orientation-preserving arc map, never weld, move or delete a CAD vertex.
    Distinct/unmatched endpoints remain mandatory independent stations.
    The proximity scale is derived from the requested segment count, not a new tolerance.
    """
    aa=[wrap(e['startLength']/a['length']) for e in a['edges']]
    bb=[wrap(direction*(e['startLength']/b['length']-origin)) for e in b['edges']]
    signed=lambda x,y:(y-x+.5)%1-.5
    def nearest(x,ys):
        choices=sorted((abs(signed(x,y)),y) for y in ys)
        if len(choices)>1 and choices[1][0]-choices[0][0]<=EPS:
            return None
        return choices[0][1]
    knots=[]
    for x in aa:
        y=nearest(x,bb)
        if y is None or nearest(y,aa)!=x or abs(signed(x,y))>1/(2*segments):
            continue
        if distance(point_at(a,x),point_at(b,origin+direction*y))>max_offset:
            continue
        knots.append((x,x+signed(x,y)))
    knots.sort()
    if not knots or any(v[1]-u[1]<=EPS for u,v in zip(knots,knots[1:])) or knots[-1][1]>=knots[0][1]+1-EPS:
        return []
    return knots


def paired_station_domains(a,b,origin,direction,segments,max_offset,samples):
    """Try seam-aligned mapping; retain prior valid phase if physical gap grows too far."""
    aa=[e['startLength']/a['length'] for e in a['edges']]
    bb=[wrap(direction*(e['startLength']/b['length']-origin)) for e in b['edges']]
    knots=common_endpoint_alignment(a,b,origin,direction,segments,max_offset)
    for alignment in ([knots,[]] if knots else [[]]):
        inverse=[(y,x) for x,y in alignment]
        forward=lambda x:periodic_map(x,alignment) if alignment else wrap(x)
        breaks=aa+[periodic_map(y,inverse) if alignment else y for y in bb]
        try:
            stations=allocate_stations(breaks,segments)
            other=[forward(s) for s in stations]
            witnesses=stations+breaks+[i/samples for i in range(samples)]
            worst=max(distance(point_at(a,x),point_at(b,origin+direction*forward(x))) for x in witnesses)
            if worst>max_offset:
                continue
            pa,pb=edge_plan(a,stations,0.0,1),edge_plan(b,other,origin,direction)
            return pa,pb,stations,alignment,worst
        except ValueError:
            continue
    raise ValueError('No common native station plan within declared offset')

def synchronize_chains(a,b,segments,max_offset,samples):
    """Pair two native sampled arc-length domains, including differing edge seams."""
    origin=phase_at(b,point_at(a,0.0))
    options=[]
    for direction in (1,-1):
        worst=max(distance(point_at(a,i/samples),point_at(b,origin+direction*i/samples)) for i in range(samples))
        if worst<=max_offset:
            options.append((direction,worst))
    if len(options)!=1:
        raise ValueError("Native phase/orientation ambiguous or exceeds declared offset")
    direction,worst=options[0]
    pa,pb,stations,alignment,worst=paired_station_domains(a,b,origin,direction,segments,max_offset,samples)
    return {"a":pa,"b":pb,"stations":stations,"direction":direction,"phase":origin,"sampledMaxOffsetMm":worst,"alignedEndpointPairs":[[x,wrap(y)] for x,y in alignment]}

def single_chain_plan(metric,segments):
    breaks=[e["startLength"]/metric["length"] for e in metric["edges"]]
    return edge_plan(metric,allocate_stations(breaks,segments),0.0,1)

def closed_components(curves,tolerance):
    """Find separate native boundary cycles using topology, never proximity merging."""
    adjacency={}
    for c in curves:
        for v in set([c["start"],c["end"]]):
            adjacency.setdefault(v,[]).append(c)
    remaining={c["tag"]:c for c in curves};metrics=[];unresolved=[]
    while remaining:
        first=next(iter(remaining.values()));stack=[first];group=[]
        while stack:
            c=stack.pop()
            if c["tag"] not in remaining:
                continue
            remaining.pop(c["tag"]);group.append(c)
            for v in (c["start"],c["end"]):
                stack.extend(adjacency[v])
        try:
            metrics.append(chain_metric(ordered_chain(group,tolerance)))
        except ValueError as exc:
            unresolved.append({"tags":[c["tag"] for c in group],"reason":str(exc)})
    return metrics,unresolved

def select_native_pair(a_candidates,b_candidates,segments,max_offset,samples):
    """Unique compatible native cycle pair only; competing candidates remain unresolved."""
    matches=[]
    for a in a_candidates:
        for b in b_candidates:
            try:
                common=synchronize_chains(a,b,segments,max_offset,samples)
                matches.append((a,b,common))
                if len(matches)>1:
                    raise RuntimeError("Multiple compatible native boundary pairs; select explicit mesh loops")
            except ValueError:
                continue
    if len(matches)!=1:
        raise ValueError("No unique compatible native boundary pair")
    return matches[0]

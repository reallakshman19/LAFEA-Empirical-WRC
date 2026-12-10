"""Native reference directors and signed normal offsets in world coordinates."""
import math

def rotate(v,axis,degrees):
    a=math.radians(degrees);c=math.cos(a);s=math.sin(a)
    x,y,z=v;u,w,q=axis;d=u*x+w*y+q*z
    cross=[w*z-q*y,q*x-u*z,u*y-w*x]
    return [v[i]*c+cross[i]*s+axis[i]*d*(1-c) for i in range(3)]

def native_point(point,transform):
    p=list(point);chain=[]
    while transform:
        chain.append(transform);q=transform["params"]
        if transform["op"]=="translate":p=[v-d for v,d in zip(p,q["vector"])]
        elif transform["op"]=="rotate":
            p=[v-d for v,d in zip(p,q["pivot"])]
            p=rotate(p,q["axis"],-q["angle"])
            p=[v+d for v,d in zip(p,q["pivot"])]
        else:raise ValueError("Unsupported shell reference transform")
        transform=transform.get("previous")
    return p,chain

def unit(v):
    n=math.hypot(*v)
    if n<=0 or not math.isfinite(n):raise ValueError("Shell director unavailable")
    return [x/n for x in v]

def normal_properties(midwall,world):
    p,chain=native_point(world,midwall.get("transform"))
    x,y,z=p;r=math.hypot(x,y);src=midwall["source"];kind=src["kind"];family=src.get("family")
    if kind=="annular-sweep":
        if src["path"]["kind"]=="line-path":n=unit([x,y,0])
        else:
            if r<=0:raise ValueError("Bend director unavailable")
            d=r-src["path"]["radius"];n=unit([d*x/r,d*y/r,z])
    elif kind=="sphere-shell":n=unit(p)
    elif family=="cone":
        if r<=0:raise ValueError("Cone director unavailable")
        n=unit([x/r,y/r,-(src["r1"]-src["r0"])/src["length"]])
    elif family=="torisphere":
        K=src["K"]-src["thickness"]/2
        if z<=K*math.sin(src["a"]):
            if r<=0:raise ValueError("Knuckle director unavailable")
            n=unit([(r-src["c"])*x/r,(r-src["c"])*y/r,z])
        else:n=unit([x,y,z+src["d"]])
    elif family=="ellipsoid":
        R=(src["R"]+src["r"])/2;H=(src["H"]+src["h"])/2
        n=unit([x/R**2,y/R**2,z/H**2])
    else:raise ValueError("Unsupported shell reference source")
    if midwall["offsetModel"]=="ellipsoid-normal-intersections":
        def intersect(R,H):
            inv=[1/R**2,1/R**2,1/H**2]
            A=sum(v*v*f for v,f in zip(n,inv));B=2*sum(v*u*f for v,u,f in zip(n,p,inv));C=sum(v*v*f for v,f in zip(p,inv))-1
            D=B*B-4*A*C
            if D<0 or B<=0:raise ValueError("No near normal wall intersection")
            return 2*C/(-B-math.sqrt(D))
        outer=intersect(src["R"],src["H"]);inner=intersect(src["r"],src["h"])
    else:
        t=midwall["thicknessMm"];outer=t/2;inner=-t/2
    if not (math.isfinite(outer) and math.isfinite(inner) and outer>0>inner):
        raise ValueError("Reference not bracketed by source walls")
    for q in reversed(chain):
        if q["op"]=="rotate":n=rotate(n,q["params"]["axis"],q["params"]["angle"])
    return {"director":unit(n),"outerOffsetMm":outer,"innerOffsetMm":inner,"thicknessMm":outer-inner}

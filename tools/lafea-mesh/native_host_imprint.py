"""Explicit external attachment imprint on host reference faces, no material cut."""
import math
from shell_wall_properties import rotate


def world_point(point, transform):
    chain = []
    while transform:
        chain.append(transform)
        transform = transform.get('previous')
    p = list(point)
    for item in reversed(chain):
        q = item['params']
        if item['op'] == 'translate':
            p = [a+b for a,b in zip(p,q['vector'])]
        elif item['op'] == 'rotate':
            pivot=q['pivot']
            p = [a+b for a,b in zip(rotate([a-b for a,b in zip(p,pivot)],q['axis'],q['angle']),pivot)]
        else:
            raise ValueError('Unsupported attachment transform')
    return p


def attachment_axis(midwall, extension):
    src=midwall['source']
    if src['kind']!='annular-sweep' or src['path']['kind']!='line-path':
        raise ValueError('Interior imprint currently needs a straight native annular attachment')
    ri,ro,L=src['section']['inner'],src['section']['outer'],src['path']['length']
    if not all(isinstance(v,(int,float)) and not isinstance(v,bool) and math.isfinite(v) for v in [ri,ro,L,extension]) or not 0<ri<ro or L<=0 or extension<=0:
        raise ValueError('Invalid attachment radii, length or declared offset')
    a=world_point([0,0,-extension],midwall.get('transform'))
    b=world_point([0,0,L+extension],midwall.get('transform'))
    d=[y-x for x,y in zip(a,b)]
    return dict(start=a,vector=d,radius=(ri+ro)/2)


def radial_error(point, axis):
    d=axis['vector']; v=[p-a for p,a in zip(point,axis['start'])]
    q=sum(x*y for x,y in zip(v,d))/sum(x*x for x in d)
    return abs(math.hypot(*[x-q*y for x,y in zip(v,d)])-axis['radius'])


def imprint_host(gmsh, surfaces, axis, relative_tolerance):
    """OCC fragment the reference sheet with a cylindrical tool; keep ALL host faces."""
    if not math.isfinite(relative_tolerance) or relative_tolerance<=0:
        raise ValueError('Explicit positive host area tolerance required')
    occ=gmsh.model.occ
    before=sum(occ.getMass(2,t) for _,t in surfaces)
    if not surfaces or not before>0:
        raise ValueError('No native host reference area')
    tool=occ.addCylinder(*axis['start'],*axis['vector'],axis['radius'])
    _,mapping=occ.fragment(surfaces,[(3,tool)],removeObject=True,removeTool=True)
    occ.synchronize()
    if len(mapping)!=len(surfaces)+1:
        raise ValueError('Native imprint ancestry unavailable')
    host_groups=[{(d,t) for d,t in group if d==2} for group in mapping[:-1]]
    retained=set().union(*host_groups)
    if not all(host_groups) or sum(len(g) for g in host_groups)!=len(retained):
        raise ValueError('Missing or overlapping host reference ownership')
    # The scratch model contains only host sheet and the partitioning tool.
    # Remove tool volumes non-recursively first, then non-host faces. Shared
    # host edges remain owned by the retained surfaces.
    volumes=gmsh.model.getEntities(3)
    if volumes: occ.remove(volumes,recursive=False)
    occ.synchronize()
    extras=[e for e in gmsh.model.getEntities(2) if e not in retained]
    if extras: occ.remove(extras,recursive=True)
    occ.synchronize()
    if set(gmsh.model.getEntities(2))!=retained:
        raise ValueError('Native host face retention differs from fragment ancestry')
    after=sum(occ.getMass(2,t) for _,t in retained)
    if not math.isfinite(after) or abs(after-before)>before*relative_tolerance:
        raise ValueError('Interior imprint changed host reference area')
    return sorted(retained)

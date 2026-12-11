import unittest
from copy import deepcopy
from native_trace_mesh_audit import audit_retained_traces

NODES = {1:[-2,-2,0],2:[2,-2,0],3:[2,2,0],4:[-2,2,0],5:[-4,-4,0],6:[4,-4,0],7:[4,4,0],8:[-4,4,0],9:[0,0,0]}
ANNULUS=[]
FILL=[]
for i in range(1,5):
    j=i%4+1
    ANNULUS.extend([[i,i+4,j+4],[i,j+4,j]])
    FILL.append([9,i,j])

def trace(topology='interior'):
    return dict(jointId='J',state='native-trace-meshed',traceTopology=topology,nodeIds=[1,2,3,4],stations=[[i,*NODES[i]] for i in range(1,5)],requestedSegments=4,actualSegments=4,toleranceMm=.001)

class TraceAudit(unittest.TestCase):
    def assert_unresolved(self,t,mesh,nodes=NODES):
        result=audit_retained_traces([t],nodes,mesh)[0]
        self.assertEqual(result['state'],'retained-topology-unresolved')
        self.assertNotIn('retainedFacetAdjacency',result)
    def test_intact_and_open(self):
        self.assertEqual(audit_retained_traces([trace()],NODES,ANNULUS+FILL)[0]['retainedFacetAdjacency'],2)
        self.assertEqual(audit_retained_traces([trace('boundary')],NODES,ANNULUS)[0]['retainedFacetAdjacency'],1)
    def test_penetration_masquerading_as_intact(self): self.assert_unresolved(trace(),ANNULUS)
    def test_missing_or_nonmanifold_edge(self):
        self.assert_unresolved(trace(),ANNULUS+FILL[1:])
        self.assert_unresolved(trace(),ANNULUS+FILL+[FILL[0]])
    def test_false_station(self):
        t=trace();t['stations'][0][1]+=1;self.assert_unresolved(t,ANNULUS+FILL)
    def test_missing_identity(self):
        nodes=deepcopy(NODES);del nodes[1];self.assert_unresolved(trace(),ANNULUS+FILL,nodes)
    def test_reverse_and_shuffle(self):
        t=trace();t['nodeIds'].reverse();t['stations'].reverse()
        self.assertEqual(audit_retained_traces([t],NODES,list(reversed(ANNULUS+FILL)))[0]['retainedFacetAdjacency'],2)
    def test_other_unresolved_trace_retained(self):
        t={'state':'unresolved','reason':'CAD trace missing'}
        self.assertEqual(audit_retained_traces([t],NODES,ANNULUS),[t])

if __name__=='__main__': unittest.main(verbosity=2)

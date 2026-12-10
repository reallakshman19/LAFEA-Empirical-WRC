"""Actual OCC/Gmsh single closed exterior curve challenge (not a mocked mesher)."""
import math
import unittest
import gmsh
from native_joint_trace import prescribe_native_traces, observed_native_traces

class NativeJointTrace(unittest.TestCase):
    def setUp(self):
        gmsh.initialize()
        gmsh.option.setNumber("General.Terminal",0)
        gmsh.model.add("native-joint-trace")
    def tearDown(self):
        gmsh.finalize()
    def test_closed_curve_discretization(self):
        tag=gmsh.model.occ.addDisk(0,0,0,10,10)
        gmsh.model.occ.synchronize()
        pts=[[10*math.cos(2*math.pi*i/64),10*math.sin(2*math.pi*i/64),0] for i in range(64)]
        req={"jointId":"joint","loopId":"loop","points":pts,"segments":24,"toleranceMm":.05,"witnessSamples":128}
        rows=prescribe_native_traces([(2,tag)],[req,{**req,"jointId":"duplicate"},{**req,"jointId":"foreign","points":[[x+100,y,z] for x,y,z in pts]}])
        self.assertEqual(rows[0]["state"],"prescribed")
        self.assertEqual(rows[1]["state"],"unresolved")
        self.assertEqual(rows[2]["state"],"unresolved")
        gmsh.option.setNumber("Mesh.ElementOrder",1)
        gmsh.model.mesh.generate(2)
        observed_native_traces(rows)
        self.assertEqual(rows[0]["actualSegments"],24)
        self.assertEqual(len(rows[0]["nodeIds"]),24)
        self.assertEqual(rows[0]["state"],"native-trace-meshed")
if __name__=="__main__":
    unittest.main()

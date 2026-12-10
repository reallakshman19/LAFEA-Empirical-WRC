"""Actual OCC/Gmsh single closed exterior curve challenge (not a mocked mesher)."""
import math
import unittest
import gmsh
from native_joint_trace import native_candidate_cycles, identify_chain, paired_trace_plans, prescribe_native_traces, place_native_stations, observed_native_traces, pair_observed_traces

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
    def test_composite_common_native_stations(self):
        def geometry(z,composite):
            gmsh.clear()
            gmsh.model.add("composite")
            if not composite:
                tag=gmsh.model.occ.addDisk(0,0,z,10,10)
            else:
                center=gmsh.model.occ.addPoint(0,0,z)
                pts=[gmsh.model.occ.addPoint(10*math.cos(i*math.pi/2),10*math.sin(i*math.pi/2),z) for i in range(4)]
                arcs=[gmsh.model.occ.addCircleArc(pts[i],center,pts[(i+1)%4]) for i in range(4)]
                tag=gmsh.model.occ.addPlaneSurface([gmsh.model.occ.addCurveLoop(arcs)])
            gmsh.model.occ.synchronize()
            return [(2,tag)]
        def request(z):
            return {"jointId":"J","loopId":"L","points":[[10*math.cos(2*math.pi*i/128),10*math.sin(2*math.pi*i/128),z] for i in range(128)],"segments":32,"witnessSamples":128,"toleranceMm":.05,"maxOffsetMm":.75}
        requests={"host":[request(0)],"attachment":[request(.5)]}
        metrics={}
        for body,z,composite in [("host",0,False),("attachment",.5,True)]:
            metrics[(body,"J")]=identify_chain(geometry(z,composite),requests[body][0])
        plans=paired_trace_plans(requests,metrics)
        self.assertNotIn("reason",plans[("host","J")])
        self.assertEqual(len(plans[("attachment","J")]["edges"]),4)
        returns=[]
        for body,z,composite in [("host",0,False),("attachment",.5,True)]:
            rows=prescribe_native_traces(geometry(z,composite),requests[body],{"J":plans[(body,"J")]})
            self.assertEqual(rows[0]["state"],"prescribed",rows)
            gmsh.option.setNumber("Mesh.ElementOrder",1)
            gmsh.model.mesh.generate(1)
            place_native_stations(rows)
            gmsh.model.mesh.generate(2)
            observed_native_traces(rows)
            self.assertEqual(rows[0]["state"],"native-trace-meshed",rows)
            self.assertEqual(rows[0]["actualSegments"],32)
            returns.append({"bodyId":body,"state":"meshed","nativeJointTraces":rows})
        result=pair_observed_traces(returns)[0]
        self.assertEqual(result["state"],"paired-native-stations",result)
        self.assertEqual(len(result["pairs"]),32)
        self.assertLessEqual(result["maxOffsetMm"],.75)
    def test_nearby_native_seams_do_not_force_sliver_station(self):
        def geometry(z,angle):
            gmsh.clear()
            gmsh.model.add("near-seam")
            surface=gmsh.model.occ.addDisk(0,0,z,10,10)
            gmsh.model.occ.rotate([(2,surface)],0,0,z,0,0,1,angle)
            gmsh.model.occ.synchronize()
            return [(2,surface)]
        req={"jointId":"seams","loopId":None,"selection":"native-pair","segments":24,"witnessSamples":192,"toleranceMm":.03,"maxOffsetMm":.75}
        settings={"host":[req],"attachment":[req]}
        metrics={}
        for body,z,angle in [("host",0,0),("attachment",.5,.002)]:
            metrics[(body,"seams")]=native_candidate_cycles(geometry(z,angle),req)
        plans=paired_trace_plans(settings,metrics)
        self.assertNotIn("reason",plans[("host","seams")])
        self.assertTrue(plans[("host","seams")]["alignedEndpointPairs"])
        returns=[]
        for body,z,angle in [("host",0,0),("attachment",.5,.002)]:
            rows=prescribe_native_traces(geometry(z,angle),[req],{"seams":plans[(body,"seams")]})
            gmsh.option.setNumber("Mesh.ElementOrder",1)
            gmsh.model.mesh.generate(1)
            place_native_stations(rows)
            gmsh.model.mesh.generate(2)
            observed_native_traces(rows)
            self.assertEqual(rows[0]["state"],"native-trace-meshed",rows)
            self.assertEqual(rows[0]["actualSegments"],24)
            self.assertGreater(rows[0]["minStationChordMm"],1.0)
            returns.append({"bodyId":body,"state":"meshed","nativeJointTraces":rows})
        pair=pair_observed_traces(returns)[0]
        self.assertEqual(pair["state"],"paired-native-stations",pair)
        self.assertLessEqual(pair["maxOffsetMm"],.75)
    def test_dense_common_station_identity(self):
        for count in (48,96):
            def geometry(z):
                gmsh.clear()
                gmsh.model.add("dense-pair")
                surface=gmsh.model.occ.addDisk(0,0,z,10,10)
                gmsh.model.occ.synchronize()
                return [(2,surface)]
            req={"jointId":"dense","loopId":None,"selection":"native-pair","segments":count,"witnessSamples":192,"toleranceMm":.03,"maxOffsetMm":1.8}
            metrics={(body,"dense"):native_candidate_cycles(geometry(z),req) for body,z in [("host",0),("attachment",.5)]}
            plans=paired_trace_plans({"host":[req],"attachment":[req]},metrics)
            returns=[]
            for body,z in [("host",0),("attachment",.5)]:
                rows=prescribe_native_traces(geometry(z),[req],{"dense":plans[(body,"dense")]})
                gmsh.model.mesh.generate(1)
                place_native_stations(rows)
                gmsh.model.mesh.generate(2)
                observed_native_traces(rows)
                self.assertEqual(rows[0]["state"],"native-trace-meshed",rows)
                self.assertEqual(len(rows[0]["commonStationIdentity"]["nodeIds"]),count)
                returns.append({"bodyId":body,"state":"meshed","nativeJointTraces":rows})
            pair=pair_observed_traces(returns)[0]
            self.assertEqual(pair["state"],"paired-native-stations",pair)
            self.assertEqual(pair["pairingAuthority"],"common-cad-station-index")
            self.assertAlmostEqual(pair["maxOffsetMm"],.5,places=6)
            t=returns[1]["nativeJointTraces"][0]["commonStationIdentity"]
            t["nodeIds"]=t["nodeIds"][1:]+t["nodeIds"][:1]
            self.assertEqual(pair_observed_traces(returns)[0]["state"],"unresolved")
    def test_first_mesh_body_pair(self):
        def geometry(z):
            gmsh.clear()
            gmsh.model.add("first-mesh")
            surface=gmsh.model.occ.addDisk(0,0,z,10,10)
            remote=gmsh.model.occ.addDisk(100+z*50,0,z,8,8)
            gmsh.model.occ.synchronize()
            return [(2,surface),(2,remote)]
        req={"jointId":"first","loopId":None,"selection":"native-pair","segments":24,"witnessSamples":96,"toleranceMm":.05,"maxOffsetMm":.75}
        requests={"a":[req],"b":[req]}
        metrics={}
        for body,z in [("a",0),("b",.5)]:
            metrics[(body,"first")]=native_candidate_cycles(geometry(z),req)
        plans=paired_trace_plans(requests,metrics)
        self.assertNotIn("reason",plans[("a","first")])
        results=[]
        for body,z in [("a",0),("b",.5)]:
            rows=prescribe_native_traces(geometry(z),[req],{"first":plans[(body,"first")]})
            self.assertEqual(rows[0]["state"],"prescribed",rows)
            gmsh.model.mesh.generate(1)
            place_native_stations(rows)
            gmsh.model.mesh.generate(2)
            observed_native_traces(rows)
            self.assertEqual(rows[0]["state"],"native-trace-meshed",rows)
            results.append({"bodyId":body,"state":"meshed","nativeJointTraces":rows})
        self.assertEqual(pair_observed_traces(results)[0]["state"],"paired-native-stations")
if __name__=="__main__":
    unittest.main()

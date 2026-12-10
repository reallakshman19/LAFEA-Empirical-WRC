"""Native Gmsh planar trim challenge plus fragment accounting, no mock CAD."""
import math
from pathlib import Path
import tempfile
import unittest
import gmsh
from native_trim_witness import native_region_witness, fragment_common_area

class NativeTrim(unittest.TestCase):
    def test_fragment_accounting(self):
        values={1:4.,2:6.,3:4.}
        match=fragment_common_area([{1,2}],[{1},{2}],values.__getitem__,10.,10.,1e-6)
        self.assertEqual(match["state"],"corroborated")
        wrong=fragment_common_area([{1,2}],[{2,3}],values.__getitem__,10.,10.,1e-6)
        self.assertEqual(wrong["state"],"mismatch")
        self.assertEqual(wrong["missingAreaMm2"],4.)
        self.assertEqual(wrong["extraAreaMm2"],4.)
        with self.assertRaises(ValueError):
            fragment_common_area([{1,2},{2}],[{1,2}],values.__getitem__,16.,10.,1e-6)

    def test_actual_trimmed_faces(self):
        gmsh.initialize()
        try:
            gmsh.option.setNumber("General.Terminal",0)
            def plate(name,x):
                gmsh.model.add(name)
                a=gmsh.model.occ.addRectangle(0,0,0,100,100)
                b=gmsh.model.occ.addDisk(x,10,0,4,4)
                result,_=gmsh.model.occ.cut([(2,a)],[(2,b)])
                gmsh.model.occ.synchronize()
                return result[0][1]
            with tempfile.TemporaryDirectory() as td:
                source=plate("source",10)
                area=gmsh.model.occ.getMass(2,source)
                path=Path(td)/"source.step"
                gmsh.write(str(path))
                refs=[{"step":path.read_text()}]
                gmsh.model.remove()
                self.assertAlmostEqual(area,10000-math.pi*16,places=5)
                for name,x,state in [("same",10,"corroborated"),("wrong",90,"mismatch")]:
                    tag=plate(name,x)
                    witness=native_region_witness(refs,[tag],area,1e-3,1e-4,name)
                    self.assertEqual(witness["state"],state,str(witness))
                    self.assertEqual(gmsh.model.getCurrent(),name)
                    gmsh.model.remove()
        finally:
            gmsh.finalize()

if __name__=="__main__":
    unittest.main()

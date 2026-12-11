import unittest
from fragment_face_history import descendant_boundary_tags, native_face_history, region_history_candidates, require_history_selection
from region_union import require_area_closure


class FragmentFaceHistory(unittest.TestCase):
    def test_split_merge(self):
        for i in range(1,101):
            a,b,c,d=4*i,4*i+1,4*i+2,4*i+3
            history=native_face_history([a,b],[[(2,a),(2,c)],[(2,c),(2,d),(3,1000)]])
            self.assertEqual(descendant_boundary_tags([a,b],history,{a,c,d}),[a,c,d])
            self.assertEqual(require_area_closure(4,[1,1,2],1e-6),4)
        with self.assertRaisesRegex(ValueError,"Missing native fragment history"):
            descendant_boundary_tags([1,2],{1:{3}},{3,4})
        with self.assertRaisesRegex(ValueError,"outside original material"):
            descendant_boundary_tags([1],{1:{3,4}},{3})
        with self.assertRaisesRegex(ValueError,"duplicate original"):
            descendant_boundary_tags([1,1],{1:{3}},{3})
        with self.assertRaisesRegex(ValueError,"Ambiguous native"):
            native_face_history([1,1],[[(2,3)],[(2,4)]])
        with self.assertRaisesRegex(ValueError,"Ambiguous native"):
            native_face_history([1,2],[[(2,3)]])
        with self.assertRaisesRegex(ValueError,"Missing native fragment"):
            descendant_boundary_tags([1],native_face_history([1],[[(3,3)]]),{3})
        with self.assertRaisesRegex(ValueError,"does not close"):
            require_area_closure(173437.65406914463,[185689.95841527826],1e-4)

    def test_partial_history(self):
        for i in range(1,101):
            a,b,c,d=4*i,4*i+1,4*i+2,4*i+3
            boundary={c,d}
            full=region_history_candidates([a,b],{a:{c},b:{d}},boundary)
            self.assertEqual(full["mode"],"native-fragment-history")
            self.assertEqual(full["candidates"],[c,d])
            self.assertEqual(require_history_selection(full,[c,d]),[c,d])
            partial=region_history_candidates([a,b],{b:{d}},boundary)
            self.assertEqual(partial["mode"],"partial-history-geometric")
            self.assertEqual(partial["required"],[d])
            self.assertIsNone(partial["candidates"])
            self.assertEqual(partial["missing"],[a])
            self.assertEqual(require_history_selection(partial,[c,d]),[c,d])
            none=region_history_candidates([a,b],{},boundary)
            self.assertEqual(none["mode"],"sampled-union")
            self.assertEqual(none["missing"],[a,b])
        with self.assertRaisesRegex(ValueError,"outside original material"):
            region_history_candidates([1,2],{2:{99}},{3,4})
        with self.assertRaisesRegex(ValueError,"omits known"):
            require_history_selection(region_history_candidates([1,2],{2:{3}},{3,4}),[4])
        with self.assertRaisesRegex(ValueError,"changes complete"):
            require_history_selection(region_history_candidates([1],{1:{3}},{3,4}),[3,4])
        with self.assertRaisesRegex(ValueError,"duplicate original"):
            region_history_candidates([1,1],{1:{3}},{3})
        with self.assertRaisesRegex(ValueError,"duplicate selected"):
            require_history_selection(region_history_candidates([1],{}, {3}),[3,3])
        with self.assertRaisesRegex(ValueError,"Missing or duplicate selected"):
            require_history_selection(region_history_candidates([1],{}, {3}),[])

if __name__ == "__main__":
    unittest.main()

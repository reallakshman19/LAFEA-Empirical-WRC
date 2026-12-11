import unittest
from region_union import covered_by_union, require_area_closure, point_groups

class RegionUnion(unittest.TestCase):
    def test_cross_partition(self):
        # Exact analytic planar rectangle, [-1,1] x [-1,1], split at x=0 in source and y=0 in target.
        def source(tag, p):
            x,y,z=p
            return z==0 and -1<=y<=1 and (-1<=x<=0 if tag=='left' else 0<=x<=1)
        def target(tag, p):
            x,y,z=p
            return z==0 and -1<=x<=1 and (-1<=y<=0 if tag=='bottom' else 0<=y<=1)
        for i in range(1,101):
            u=i/101
            self.assertTrue(covered_by_union([-u,u,0,u,u,0], ['left','right'],source))
            self.assertTrue(covered_by_union([-u,-u,0,-u,u,0], ['bottom','top'],target))
            self.assertFalse(covered_by_union([-u,u,0,u,u,0], ['left'],source))
            self.assertFalse(covered_by_union([-u,u,0,u,u,1], ['left','right'],source))
        self.assertFalse(covered_by_union([0,0,0], [],source))
        self.assertEqual(require_area_closure(4,[2,2],1e-6),4)
        with self.assertRaisesRegex(ValueError,'does not close'): require_area_closure(4,[2,3],1e-6)
        with self.assertRaisesRegex(ValueError,'does not close'): require_area_closure(4,[2],1e-6)
        with self.assertRaisesRegex(ValueError,'Invalid'): require_area_closure(4,[4,-1],1e-6)
        with self.assertRaisesRegex(ValueError,'Invalid'): require_area_closure(4,[4],0)
        with self.assertRaisesRegex(ValueError,'invalid'): point_groups([0,0])
        with self.assertRaisesRegex(ValueError,'invalid'): point_groups([])

if __name__ == '__main__': unittest.main()

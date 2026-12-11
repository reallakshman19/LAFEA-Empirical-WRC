"""File serialization and actual station correspondence, no synthetic FE solver."""
import tempfile
import json
import unittest
from pathlib import Path
from shell_return_variants import density_variants, variant_rows, write_shell_return_batches
from native_trace_return import pair_observed_traces


def body(name, density, size, z=0, shift=0, limit=1, order=(1,2,3,4)):
    points = [[1,shift,0,z],[2,4+shift,0,z],[3,4+shift,4,z],[4,shift,4,z]]
    trace = dict(jointId='J',state='native-trace-meshed',commonStationPlan=True,
                 nodeIds=list(order),stations=points,maxOffsetMm=limit,requestedSegments=4,actualSegments=4)
    return dict(bodyId=name,densityIndex=density,meshSizeMm=size,state='meshed',nativeJointTraces=[trace])


class Variants(unittest.TestCase):
    def test_three_levels_and_fixed_body(self):
        bodies = [{'id': x, 'midwall': {'state':'exported'}} for x in ['host','attachment']]
        levels = density_variants(bodies,[4,2,1],{'host':3})
        self.assertEqual(levels,[0,1,2])
        with tempfile.TemporaryDirectory() as td:
            output=Path(td)
            rows=[body('host',None,3),*[body('attachment',i,s,.5) for i,s in enumerate([4,2,1])]]
            for r in rows:
                name=f"{r['bodyId']}-{r['densityIndex']}.json"; r['returnFile']=name
                (output/name).write_text(json.dumps({'bodyId':r['bodyId'],'meshSizeMm':r['meshSizeMm']}))
            result=write_shell_return_batches(output,{'revision':7,'sourceBinding':'source'},rows,levels)
            self.assertEqual([r['densityIndex'] for r in result],[0,1,2])
            self.assertTrue(all(r['state']=='paired-native-stations' and r['maxOffsetMm']==.5 for r in result))
            for i,size in enumerate([4,2,1]):
                batch=json.loads((output/f'shell-return-batch-{i:02d}.json').read_text())
                self.assertEqual(batch['sourceRevision'],7); self.assertEqual(batch['sourceBinding'],'source')
                self.assertEqual([x['meshSizeMm'] for x in batch['bundles']],[3,size])
                self.assertEqual(batch['jointManifest'][0]['pairs'],[[1,1],[2,2],[3,3],[4,4]])
            self.assertFalse((output/'shell-return-batch.json').exists())
    def test_no_density_substitution_and_duplicates(self):
        a=body('a',0,4); b=body('b',1,2,.5)
        self.assertEqual(variant_rows([a,b],0),[a]); self.assertEqual(variant_rows([a,b],1),[b])
        self.assertEqual(pair_observed_traces(variant_rows([a,b],0))[0]['state'],'unresolved')
        with self.assertRaisesRegex(ValueError,'Duplicate'): variant_rows([a,dict(a)],0)
    def test_partial_and_single_name(self):
        with tempfile.TemporaryDirectory() as td:
            output=Path(td); (output/'a.json').write_text('{"bodyId":"a"}')
            rows=[dict(bodyId='a',densityIndex=None,state='meshed',returnFile='a.json'),dict(bodyId='b',densityIndex=None,state='unresolved',reason='geometry unavailable')]
            write_shell_return_batches(output,{},rows,[0])
            self.assertEqual(len(json.loads((output/'shell-return-batch.json').read_text())['bundles']),1)
            self.assertEqual(json.loads((output/'shell-return-index.json').read_text())['variants'][0]['bodies'][1]['reason'],'geometry unavailable')
            self.assertEqual(density_variants([{'id':'a','midwall':{'state':'exported'}}],[4,2,1],{'a':3}),[0])
    def test_physical_pair_falsifiers(self):
        a=body('a',0,4); b=body('b',0,4,.5)
        self.assertEqual(pair_observed_traces([a,b])[0]['state'],'paired-native-stations')
        for wrong in [body('b',0,4,.5,shift=10),body('b',0,4,.5,limit=2),body('b',0,4,.5,order=(1,1,3,4))]:
            self.assertEqual(pair_observed_traces([a,wrong])[0]['state'],'unresolved')
        b['nativeJointTraces'][0]['actualSegments']=8
        self.assertEqual(pair_observed_traces([a,b])[0]['state'],'unresolved')
        b=body('b',0,4,.5,order=(3,2,1,4))
        self.assertEqual(pair_observed_traces([a,b])[0]['pairs'],[[1,1],[2,2],[3,3],[4,4]])
        b['nativeJointTraces'][0]['stations'].reverse()
        self.assertEqual(pair_observed_traces([a,b])[0]['pairs'],[[1,1],[2,2],[3,3],[4,4]])

if __name__=='__main__': unittest.main(verbosity=2)

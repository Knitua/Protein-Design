"""Construct the eight EGFR/VHH inputs with the server's installed RFD4 and AtomWorks."""
import hashlib
import json
import os
from pathlib import Path

import numpy as np
from atomworks.io import parse
from atomworks.io.transforms.atom_array import add_id_and_entity_annotations, add_iid_annotations
from atomworks.io.utils.annotator import ensure_annotations
from atomworks.io.utils.atom_array_plus import concatenate_atom_array_plus
from atomworks.io.utils.io_utils import to_cif_file
from atomworks.ml.conditions import C_SEQ
from rfproteina.conditions import C_CRD, C_CRDGRP, C_HOT
from rfproteina.conditions_reporting import run_pipeline_validation, check_index_group_molecule_consistency, check_index_group_res_id_gaps
from rfproteina.transforms.hotspot_sampling import SampleNearbyHotspots
from rfproteina.transforms.utils.conditioning_utils import set_absolute_coordinate_conditioning
from rfproteina.utils.parse_presets import ANNOTATED_CIF

ROOT = Path(__file__).resolve().parents[1]
REPO = Path(os.environ['PROJECT_ROOT'])
PATCHES = {'A': [(74, 'GLN', 'NE2'), (99, 'HIS', 'NE2')], 'B': [(144, 'LYS', 'NZ'), (150, 'SER', 'OG')]}
def read(path):
    return parse(str(path), config=ANNOTATED_CIF)['assemblies']['1'][0]
def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
def keys(a):
    return [(int(r), str(n)) for r,n in zip(a.res_id,a.atom_name)]
def compare_chain(old,new):
    pos={key:i for i,key in enumerate(keys(new))}
    assert len(pos)==len(old)==len(new)
    ix=[pos[k] for k in keys(old)]
    for name in old.get_annotation_categories():
        if name.startswith(('condition_', 'annotation_expseg')) or name in ['res_name','charge']:
            v=old.get_annotation(name);w=new.get_annotation(name)[ix]
            if np.issubdtype(v.dtype,np.floating): np.testing.assert_allclose(v,w,atol=0.002,equal_nan=True)
            else: np.testing.assert_array_equal(v,w)
    np.testing.assert_allclose(old.coord,new.coord[ix],atol=0.002)
    def bondset(arr):
        ids=keys(arr)
        return {(tuple(sorted((ids[i],ids[j]))),int(kind)) for i,j,kind in arr.bonds.as_array()}
    assert bondset(old)==bondset(new),'Intra-chain bonds changed'
def validate(a):
    for test in (run_pipeline_validation,check_index_group_molecule_consistency,check_index_group_res_id_gaps):
        problems=test(a)
        if problems: raise ValueError(f'{test.__name__}: {problems}')
def main():
    crop=ROOT/'materials/EGFR_6ARU_A_U335-535.cif'
    target=read(crop)
    assert set(target.chain_id)=={'A'} and set(target.res_id)==set(range(1,202))
    bb=np.isin(target.atom_name,['N','CA','C','O'])
    assert bb.sum()==201*4
    C_SEQ.set_annotation_from_ground_truth(target,np.ones(len(target),dtype=bool))
    set_absolute_coordinate_conditioning(target,np.flatnonzero(bb),True)
    assert np.all(C_CRDGRP.annotation(target)[bb]==0)
    assert np.all(np.isfinite(C_CRD.annotation(target)[bb]))
    report=[]
    for tpl in sorted((REPO/'examples/antibody_design/structures/vhh').glob('mzb1*')):
        fw=tpl.name.split('__')[1].split('_cdr123')[0]
        source=read(tpl)
        binder=source[source.chain_id=='H'].copy()
        seg=binder.annotation_expsegmin_1_residue>0
        assert len(set(binder.res_id[seg]))==3
        for region,seeds in PATCHES.items():
            t=target.copy()
            mask=np.zeros(len(t),dtype=bool)
            for n,aa,atom in seeds:
                one=(t.res_id==n)&(t.res_name==aa)&(t.atom_name==atom)
                assert one.sum()==1
                mask|=one
            C_HOT.set_annotation(t,mask)
            h=binder.copy()
            for col in set(t.get_annotation_categories())|set(h.get_annotation_categories()):
                if col.startswith(('condition_', 'annotation_expseg')):
                    ensure_annotations(t,col);ensure_annotations(h,col)
            combo=concatenate_atom_array_plus([h,t])
            combo=add_id_and_entity_annotations(combo,overwrite=True)
            combo=add_iid_annotations(combo,overwrite=True)
            validate(combo)
            name=f'EGFR_{region}__{fw}'
            path=ROOT/'inputs'/(name+'.cif')
            to_cif_file(combo,str(path),save_standard_annotations=True,chain_disambiguation='chain_iid')
            check=read(path);validate(check)
            assert set(check.chain_id)=={'A','H'}
            compare_chain(h,check[check.chain_id=='H']);compare_chain(t,check[check.chain_id=='A'])
            np.random.seed(42)
            for count in (2,3):
                sampled=SampleNearbyHotspots(num_hotspots=(count,)).forward({'atom_array':check})['atom_array']
                hot=sampled[C_HOT.mask(sampled,default='generate')]
                assert len(hot)==count and set(hot.chain_id)=={'A'} and not set(hot.res_id)&{s[0] for s in seeds}
            row=dict(input=name,region=region,scaffold=fw,seeds=seeds,crop_sha256=digest(crop),template=tpl.name,template_sha256=digest(tpl),sha256=digest(path))
            report.append(row);print('VALIDATED',name,flush=True)
    assert len(report)==8
    (ROOT/'inputs.json').write_text(json.dumps(report,indent=2)+'\n')
if __name__=='__main__': main()

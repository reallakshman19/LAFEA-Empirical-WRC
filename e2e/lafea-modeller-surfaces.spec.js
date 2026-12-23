import {test,expect} from '@playwright/test';
test('six curved-host exterior attachment constructions with real OCCT',async ({page})=>{
  test.setTimeout(180000);
  await page.goto('/modeller.html');
  const result=await page.evaluate(async()=>{
    const [{createDocument,createEvaluator},{operations},{kernelPlan},{createKernelClient},{regionPlan}]=await Promise.all([
      import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),
      import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/kernel-client.js'),import('/src/app/modeller/engineering-regions.js')]);
    const fs=[],cases=[],openings=[];
    const add=(id,op,params={},inputs=[])=>{fs.push({id,op,params,inputs});return id;};
    add('section','annulus',{outerRadius:100,thickness:10});
    add('path','line-path',{length:500});
    add('arc','arc-path',{radius:300,angle:90});
    add('pipe','sweep-annulus',{},['section','path']);
    add('elbow','sweep-annulus',{},['section','arc']);
    add('sphere','sphere-shell',{outerRadius:200,thickness:10});
    add('tube-section','annulus',{outerRadius:10,thickness:2});
    add('tube-path','line-path',{length:70});
    add('tube','sweep-annulus',{},['tube-section','tube-path']);
    add('plate','solid-box',{x:15,y:8,z:65});
    add('bore','solid-cylinder',{radius:8,length:70});
    for(const [id,host,body,azimuth] of [['pipe-nozzle','pipe','tube',30],['elbow-trunnion','elbow','tube',0],['sphere-nozzle','sphere','tube',30],['pipe-lug','pipe','plate',90],['sphere-lug','sphere','plate',180],['elbow-bracket','elbow','plate',90]]){
      const placed=add(id+'-placed','place-on-surface',{station:0.5,azimuth,offset:-25,inclination:0,roll:0},[body,host]);
      add(id,'trim-exterior',{},[placed,host]);cases.push({id,host,placed});
      if(id.endsWith('-nozzle')){
        const tool=add(id+'-bore','place-on-surface',{station:0.5,azimuth,offset:-25,inclination:0,roll:0},['bore',host]);
        add(id+'-opening','subtract',{},[host,tool]);
        add(id+'-removed','intersect',{},[host,tool]);
        openings.push({host,cut:id+'-opening',removed:id+'-removed'});
      }
    }
    add('elbow-weld','weld-interface',{intent:'external',weldType:'fillet',size:4,tolerance:0.001},['elbow-trunnion','elbow']);
    add('pipe-weld','weld-interface',{intent:'penetrating',weldType:'groove',size:4,tolerance:0.001},['pipe-nozzle','pipe-nozzle-opening']);
    const doc=createDocument(fs,0),values=createEvaluator(operations).evaluate(doc);
    const result=await new Promise((resolve,reject)=>{
      const client=createKernelClient(r=>{client.destroy();resolve(r);},e=>{client.destroy();reject(new Error(e));});
      client.submit({solids:kernelPlan(doc,values.values),regions:regionPlan(doc,values.values),tolerance:0.1,angularTolerance:0.12,volumeTolerance:1e-5});
    });
    return {cases,openings,regions:result.regions,diagnostics:[...values.diagnostics,...result.diagnostics],results:result.results.map(([id,v])=>({id,volume:v.volume,vertices:Array.from(v.mesh.vertices)}))};
  });
  expect(result.diagnostics).toEqual([]);
  const byId=new Map(result.results.map(v=>[v.id,v]));
  for(const c of result.cases){
    const trim=byId.get(c.id),placed=byId.get(c.placed);
    expect(trim,c.id).toBeTruthy();
    expect(trim.volume).toBeGreaterThan(0);
    expect(trim.volume).toBeLessThan(placed.volume);
    // Independent analytic signed-distance oracle checks each tessellated vertex.
    // Stations are remote from end caps; this checks that no residual body lies in the bore.
    for(let i=0;i<trim.vertices.length;i+=3){
      const [x,y,z]=trim.vertices.slice(i,i+3),r=Math.hypot(x,y);
      const clearance=c.host==='pipe'?r-100:c.host==='sphere'?Math.hypot(x,y,z)-200:Math.hypot(r-300,z)-100;
      expect(clearance,c.id+' exterior vertex').toBeGreaterThanOrEqual(-0.25);
      if(c.id==='elbow-trunnion')expect(r,'trunnion must lie outside bend centreline').toBeGreaterThan(300);
    }
  }
  expect(result.cases).toHaveLength(6);
  expect(result.openings).toHaveLength(2);
  const interfaces=new Map(result.regions);
  const external=interfaces.get('elbow-weld'),nozzle=interfaces.get('pipe-weld');
  console.log('weld interface evidence '+JSON.stringify(result.regions));
  expect(external.state,JSON.stringify(external)).toBe('footprint');
  expect(nozzle.state,JSON.stringify(nozzle)).toBe('candidate');
  for(const [id,connection] of [['elbow-weld',external],['pipe-weld',nozzle]]){
    // Keep original physical bounds; add identity and raw values to failure output.
    console.log(id+' area='+connection.area+' trace='+connection.traceLength+' faces='+connection.faceCount);
    expect(connection.area,id+' full annular footprint').toBeGreaterThanOrEqual(Math.PI*(10**2-8**2)-0.01);
    expect(connection.area,id+' footprint upper bound').toBeLessThan(Math.PI*(10**2-8**2)*1.05);
    expect(connection.traceLength,id+' complete outer trace').toBeGreaterThanOrEqual(2*Math.PI*10-0.01);
    expect(connection.traceLength,id+' trace upper bound').toBeLessThan(2*Math.PI*10*1.05);
    expect(connection.structuralConnectivity).toBe('not-verified');
  }
  for(const o of result.openings){
    const original=byId.get(o.host).volume,cut=byId.get(o.cut).volume,removed=byId.get(o.removed).volume;
    expect(cut).toBeGreaterThan(0);
    expect(removed).toBeGreaterThan(0);
    expect(Math.abs(original-cut-removed)/original).toBeLessThan(1e-6);
  }
  expect(byId.get('pipe').volume).toBeCloseTo(Math.PI*(100**2-90**2)*500,3);
  expect(byId.get('elbow').volume).toBeCloseTo(Math.PI*(100**2-90**2)*300*Math.PI/2,3);
  expect(byId.get('sphere').volume).toBeCloseTo(4*Math.PI/3*(200**3-190**3),3);
});

test('place and trim a trunnion through the native property editor',async ({page})=>{
  test.setTimeout(120000);
  await page.goto('/modeller.html');
  const add=async(id,op,params={},refs={})=>{
    await page.getByRole('button',{name:'New feature'}).click();
    await page.getByLabel('Feature name').fill(id);
    await page.getByLabel('Operation').selectOption(op);
    for(const [label,v] of Object.entries(params))await page.getByLabel(label,{exact:true}).fill(String(v));
    for(const [label,v] of Object.entries(refs))await page.getByLabel(label,{exact:true}).selectOption(v);
    await page.getByRole('button',{name:'Apply feature'}).click();
  };
  await add('section','annulus',{'Outer radius (mm)':100,'Thickness (mm)':10});
  await add('bend','arc-path',{'Bend radius (mm)':300,'Bend angle (degrees)':90});
  await add('elbow','sweep-annulus',{}, {Section:'section',Path:'bend'});
  await add('tube-section','annulus',{'Outer radius (mm)':10,'Thickness (mm)':2});
  await add('tube-path','line-path',{'Length (mm)':70});
  await add('tube','sweep-annulus',{}, {Section:'tube-section',Path:'tube-path'});

  await page.getByRole('button',{name:'New feature'}).click();
  await page.getByLabel('Feature name').fill('position');
  await page.getByLabel('Operation').selectOption('place-on-surface');
  for(const [label,v] of Object.entries({'Host station (0–1)':0.5,'Normal offset (mm)':-25,'Inclination (degrees)':0,'Roll (degrees)':0}))await page.getByLabel(label,{exact:true}).fill(String(v));
  await page.getByLabel('Attachment body',{exact:true}).selectOption('tube');
  await page.getByLabel('Host shell',{exact:true}).selectOption('elbow');
  const clock=page.getByLabel('Elbow attachment position',{exact:true});
  const azimuth=page.getByLabel('Azimuth (degrees)',{exact:true});
  await expect(clock).toBeVisible();
  await expect(clock).toHaveValue('');
  await clock.selectOption({label:'Extrados (outer bend)'});
  await expect(azimuth).toHaveValue('0');
  await azimuth.fill('180');
  await expect(clock).toHaveValue('180');
  await clock.selectOption({label:'Extrados (outer bend)'});
  await expect(azimuth).toHaveValue('0');
  await page.getByRole('button',{name:'Apply feature'}).click();
  await add('trunnion','trim-exterior',{}, {'Attachment body':'position','Host shell':'elbow'});
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
  const actual=await page.locator('[data-kernel-feature="trunnion"]').getAttribute('data-volume');
  expect(Number(actual)).toBeGreaterThan(0);
  expect(Number(actual)).toBeLessThan(Math.PI*(10**2-8**2)*70);
  const centroid=async()=>JSON.parse(await page.locator('[data-kernel-feature="trunnion"]').getAttribute('data-centroid'));
  const [cx,cy]=await centroid();
  expect(Math.hypot(cx,cy)).toBeGreaterThan(400);
  await page.getByRole('button',{name:'position — Place on host surface'}).click();
  await expect(page.getByLabel('Elbow attachment position',{exact:true})).toHaveValue('0');
  await page.getByRole('button',{name:'bend — Circular path'}).click();
  await page.getByLabel('Bend radius (mm)').fill('350');
  await page.getByRole('button',{name:'Apply feature'}).click();
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
  expect(Number(await page.locator('[data-kernel-feature="trunnion"]').getAttribute('data-volume'))).toBeGreaterThan(0);
  const [rx,ry]=await centroid();
  expect(Math.hypot(rx,ry)).toBeGreaterThan(450);
  await page.getByRole('button',{name:'New feature'}).click();
  await page.getByLabel('Feature name').fill('weld');
  await page.getByLabel('Operation').selectOption('weld-interface');
  await page.getByLabel('Attachment intent',{exact:true}).selectOption('external');
  await page.getByLabel('Weld type',{exact:true}).selectOption('fillet');
  await page.getByLabel('Weld size (mm)',{exact:true}).fill('4');
  await page.getByLabel('Geometry tolerance (mm)',{exact:true}).fill('0.001');
  await page.getByLabel('Trimmed attachment',{exact:true}).selectOption('trunnion');
  await page.getByLabel('Physical host',{exact:true}).selectOption('elbow');
  await page.getByRole('button',{name:'Apply feature'}).click();
  const weld=page.locator('[data-region="weld"]');
  await expect(weld).not.toHaveAttribute('data-state','pending',{timeout:60000});
  console.log('resized weld state '+await weld.textContent());
  await expect(weld).toHaveAttribute('data-state','footprint');
  const footprint=Number(await weld.getAttribute('data-area')),trace=Number(await weld.getAttribute('data-trace-length'));
  console.log('resized extrados footprint='+footprint+' trace='+trace);
  expect(footprint).toBeGreaterThanOrEqual(Math.PI*(10**2-8**2)-0.01);
  expect(footprint).toBeLessThan(Math.PI*(10**2-8**2)*1.05);
  expect(trace).toBeGreaterThan(2*Math.PI*10-0.01);
  expect(trace).toBeLessThan(2*Math.PI*10*1.05);
  await expect(weld).toContainText('weld strength is not checked');
  await page.getByRole('button',{name:'New feature'}).click();
  await page.getByLabel('Feature name').fill('load');
  await page.getByLabel('Operation').selectOption('local-load');
  await page.getByLabel('Axes of the load, typed as CAESAR II reports it (on the pipe)',{exact:true}).selectOption('attachment');
  await page.getByLabel('Force unit',{exact:true}).selectOption('kN');
  await page.getByLabel('Moment unit',{exact:true}).selectOption('N·mm');
  for(const [label,v] of Object.entries({Fx:10,Fy:0,Fz:0,Mx:0,My:0,Mz:0,'Application offset local X (mm)':0,'Application offset local Y (mm)':0,'Application offset local Z (mm)':200}))await page.getByLabel(label,{exact:true}).fill(String(v));
  await page.getByLabel('Weld reference',{exact:true}).selectOption('weld');
  await page.getByRole('button',{name:'Apply feature'}).click();
  const mapped=page.locator('[data-local-load="load"]');
  await expect(mapped).toHaveAttribute('data-state','mapped');
  const local=JSON.parse(await mapped.getAttribute('data-host-local'));
  expect(local.Fx).toBeCloseTo(10000,6);
  expect(local.My).toBeCloseTo(2000000,6);
  await expect(mapped).toHaveAttribute('data-wrc','null');
  await page.reload();
  await expect(mapped).toHaveAttribute('data-state','mapped');
  expect(JSON.parse(await mapped.getAttribute('data-host-local')).My).toBeCloseTo(2000000,6);
});


test('priority matrix: five local assembly families with six geometric variants each',async ({page})=>{
  test.setTimeout(240000);
  await page.goto('/modeller.html');
  const result=await page.evaluate(async()=>{
    const [{createDocument,createEvaluator},{operations},{kernelPlan},{createKernelClient}]=await Promise.all([
      import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/kernel-client.js')]);
    const fs=[],cases=[];
    const add=(id,op,params={},inputs=[])=>{fs.push({id,op,params,inputs});return id;};
    add('section','annulus',{outerRadius:100,thickness:10});add('path','line-path',{length:500});add('arc','arc-path',{radius:300,angle:90});
    add('pipe','sweep-annulus',{},['section','path']);add('elbow','sweep-annulus',{},['section','arc']);add('sphere','sphere-shell',{outerRadius:200,thickness:10});
    for(let i=0;i<6;i++){
      const radius=8+i,depth=75+i*2,station=0.35+i*0.06,azimuth=15+i*10;
      const sec=add('ts'+i,'annulus',{outerRadius:radius,thickness:2}),path=add('tp'+i,'line-path',{length:depth});
      const tube=add('tube'+i,'sweep-annulus',{},[sec,path]),tool=add('bore'+i,'solid-cylinder',{radius:radius-2,length:depth});
      const lugPoints=[[0,0],[radius,0],[radius,3],[3,3],[3,8],[0,8]];
      const lug=add('lug'+i,'polygon-extrude',{points:JSON.stringify(lugPoints),depth});
      for(const [family,host,body,clock,penetrating] of [['cylinder-nozzle','pipe',tube,azimuth,true],['elbow-trunnion','elbow',tube,0,false],['pipe-trunnion','pipe',tube,azimuth,false],['sphere-nozzle','sphere',tube,azimuth,true],['shell-lug','pipe',lug,azimuth,false]]){
        const id=family+'-'+i,params={station,azimuth:clock,offset:-30,inclination:0,roll:0};
        const placed=add(id+'-placed','place-on-surface',params,[body,host]);add(id,'trim-exterior',{},[placed,host]);
        const c={id,host,body,placed,penetrating,expectedBody:family==='shell-lug'?(3*radius+15)*depth:Math.PI*(radius**2-(radius-2)**2)*depth};
        if(penetrating){const bore=add(id+'-bore','place-on-surface',params,[tool,host]);c.cut=add(id+'-cut','subtract',{},[host,bore]);c.removed=add(id+'-removed','intersect',{},[host,bore]);}cases.push(c);
      }
    }
    const doc=createDocument(fs,0),evaluated=createEvaluator(operations).evaluate(doc);
    const actual=await new Promise((resolve,reject)=>{const client=createKernelClient(r=>{client.destroy();resolve(r);},e=>{client.destroy();reject(new Error(e));});client.submit({solids:kernelPlan(doc,evaluated.values),tolerance:0.1,angularTolerance:0.12,volumeTolerance:1e-5});});
    return {cases,diagnostics:[...evaluated.diagnostics,...actual.diagnostics],results:actual.results.map(([id,v])=>({id,volume:v.volume,vertices:Array.from(v.mesh.vertices),faceCount:v.mesh.faceGroups.length,edgeCount:v.mesh.edgeGroups.length}))};
  });
  expect(result.diagnostics).toEqual([]);
  expect(result.cases).toHaveLength(30);
  const byId=new Map(result.results.map(v=>[v.id,v]));
  for(const c of result.cases){
    const body=byId.get(c.body),placed=byId.get(c.placed),trim=byId.get(c.id),host=byId.get(c.host);
    expect(Math.abs(body.volume-c.expectedBody)/c.expectedBody,c.id+' independent volume').toBeLessThan(1e-5);
    expect(Math.abs(placed.volume-body.volume)/body.volume,c.id+' placement volume').toBeLessThan(1e-5);
    expect(trim.volume,c.id).toBeGreaterThan(0);expect(trim.volume,c.id).toBeLessThan(placed.volume);
    expect(trim.faceCount,c.id+' native faces').toBeGreaterThan(0);
    for(let j=0;j<trim.vertices.length;j+=3){const [x,y,z]=trim.vertices.slice(j,j+3),r=Math.hypot(x,y),d=c.host==='sphere'?Math.hypot(x,y,z)-200:c.host==='elbow'?Math.hypot(r-300,z)-100:r-100;expect(d,c.id+' exterior').toBeGreaterThanOrEqual(-0.25);if(c.host==='elbow')expect(r,c.id+' extrados').toBeGreaterThan(300);}
    if(c.penetrating){const cut=byId.get(c.cut),removed=byId.get(c.removed);expect(removed.volume,c.id+' actual opening').toBeGreaterThan(0);expect(cut.volume).toBeGreaterThan(0);expect(Math.abs(host.volume-cut.volume-removed.volume)/host.volume).toBeLessThan(1e-6);}
    console.log('priority geometry '+JSON.stringify({id:c.id,body:body.volume,trim:trim.volume,host:host.volume,cut:c.cut?byId.get(c.cut).volume:null,faces:trim.faceCount,edges:trim.edgeCount}));
  }
});

test('consolidated recipes and revolution use native OCCT and ordinary editable features',async ({page})=>{
  test.setTimeout(240000);
  await page.goto('/modeller.html');
  const result=await page.evaluate(async()=>{
    const [{createDocument,createEvaluator,createHistory},{operations},{kernelPlan},{createKernelClient},{buildAssembly},{engineeringSnapshot}]=await Promise.all([
      import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/kernel-client.js'),import('/src/app/modeller/assembly-recipes.js'),import('/src/app/modeller/engineering-ownership.js')]);
    const features=[{id:'section',op:'annulus',params:{outerRadius:100,thickness:10},inputs:[]},{id:'line',op:'line-path',params:{length:500},inputs:[]},{id:'arc',op:'arc-path',params:{radius:300,angle:90},inputs:[]},{id:'pipe',op:'sweep-annulus',params:{},inputs:['section','line']},{id:'elbow',op:'sweep-annulus',params:{},inputs:['section','arc']},{id:'sphere',op:'sphere-shell',params:{outerRadius:200,thickness:10},inputs:[]},{id:'revolution',op:'polygon-revolve',params:{points:'[[10,0],[12,0],[12,30],[10,30]]',angle:360},inputs:[]}];
    const history=createHistory(createDocument(features,0),100),engine=createEvaluator(operations);
    const cases=[];
    for(const [kind,host] of [['cylinder-nozzle','pipe'],['elbow-trunnion','elbow'],['pipe-trunnion','pipe'],['sphere-nozzle','sphere'],['shell-lug','pipe']]){
      const recipe=buildAssembly({kind,host,prefix:kind,station:0.5,azimuth:0,offset:-25,inclination:0,roll:0,radius:10,length:70,thickness:2,section:'hollow',points:'[[-10,0],[10,0],[10,70],[-10,70]]',plateThickness:4,hole:'yes',holeX:0,holeY:50,holeRadius:3},history.current().features,engine.evaluate(history.current()).values);
      history.apply(recipe.features.map(feature=>({type:'put',feature})));cases.push({kind,...recipe,original:host});
    }
    history.apply([{type:'put',feature:{id:'material',op:'engineering-assignment',params:{material:'SA-106 B',thickness:10},inputs:['pipe']}}]);
    const doc=history.current(),evaluated=engine.evaluate(doc),snapshot=engineeringSnapshot(doc,evaluated.values);
    const actual=await new Promise((resolve,reject)=>{const client=createKernelClient(r=>{client.destroy();resolve(r);},e=>{client.destroy();reject(new Error(e));});client.submit({solids:kernelPlan(doc,evaluated.values),tolerance:0.1,angularTolerance:0.12,volumeTolerance:1e-5});});
    return {cases,revision:doc.revision,assignments:snapshot.assignments,diagnostics:[...evaluated.diagnostics,...actual.diagnostics],results:actual.results.map(([id,v])=>({id,volume:v.volume,vertices:Array.from(v.mesh.vertices)}))};
  });
  expect(result.diagnostics).toEqual([]);
  expect(result.revision).toBe(6);
  expect(result.assignments).toEqual([{id:'material',target:'pipe',material:'SA-106 B',thicknessMm:10}]);
  const solids=new Map(result.results.map(v=>[v.id,v]));
  expect(solids.get('revolution').volume).toBeCloseTo(Math.PI*(12**2-10**2)*30,5);
  expect(solids.get('shell-lug-plate-hole').volume).toBeCloseTo((20*70-Math.PI*3**2)*4,5);
  for(const c of result.cases){
    const trim=solids.get(c.attachment);expect(trim.volume,c.kind).toBeGreaterThan(0);
    if(c.intent==='penetrating')expect(solids.get(c.host).volume,c.kind).toBeLessThan(solids.get(c.original).volume);
    else expect(c.host).toBe(c.original);
    for(let i=0;i<trim.vertices.length;i+=3){const [x,y,z]=trim.vertices.slice(i,i+3),r=Math.hypot(x,y);const gap=c.original==='sphere'?Math.hypot(x,y,z)-200:c.original==='elbow'?Math.hypot(r-300,z)-100:r-100;expect(gap,c.kind).toBeGreaterThanOrEqual(-0.25);if(c.original==='elbow')expect(r).toBeGreaterThan(300);}
    console.log('consolidated recipe '+JSON.stringify({kind:c.kind,volume:trim.volume,host:solids.get(c.host).volume}));
  }
});

test('30 expanded priority variants: inclined nozzle, solid trunnion, reinforcement and lug hole',async ({page})=>{
  test.setTimeout(240000);await page.goto('/modeller.html');
  const rows=await page.evaluate(async()=>{
    const [{createDocument,createEvaluator},{operations},{kernelPlan},{createKernelClient},{buildAssembly}]=await Promise.all([
      import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/kernel-client.js'),import('/src/app/modeller/assembly-recipes.js')]);
    const base=[{id:'section',op:'annulus',params:{outerRadius:100,thickness:10},inputs:[]},{id:'path',op:'line-path',params:{length:500},inputs:[]},{id:'arc',op:'arc-path',params:{radius:300,angle:90},inputs:[]},{id:'pipe',op:'sweep-annulus',params:{},inputs:['section','path']},{id:'elbow',op:'sweep-annulus',params:{},inputs:['section','arc']},{id:'sphere',op:'sphere-shell',params:{outerRadius:200,thickness:10},inputs:[]}];
    const out=[];
    for(let i=0;i<6;i++){
      const features=[...base],cases=[],engine=createEvaluator(operations);
      for(const [kind,host] of [['cylinder-nozzle','pipe'],['elbow-trunnion','elbow'],['pipe-trunnion','pipe'],['sphere-nozzle','sphere'],['shell-lug','pipe']]){
        const prefix=kind+'-'+i,values=engine.evaluate(createDocument(features,0)).values;
        const spec={kind,host,prefix,station:0.4+i*.04,azimuth:kind==='elbow-trunnion'?0:15+i*10,offset:-30,inclination:kind==='shell-lug'?0:(i%3)*10,roll:0,radius:10,length:85,thickness:2,section:i%2?'solid':'hollow',points:'[[-10,0],[10,0],[10,75],[-10,75]]',plateThickness:4+i*.2,hole:i%2?'yes':'no',holeX:0,holeY:55,holeRadius:3,pad:kind==='shell-lug'?'no':i>=3?'yes':'no',padOuterRadius:17,padThickness:3};
        const a=buildAssembly(spec,features,values);features.push(...a.features);cases.push({kind,original:host,...a,spec});
      }
      const doc=createDocument(features,0),evaluated=engine.evaluate(doc);
      const actual=await new Promise((resolve,reject)=>{const client=createKernelClient(r=>{client.destroy();resolve(r);},e=>{client.destroy();reject(new Error(e));});client.submit({solids:kernelPlan(doc,evaluated.values),tolerance:0.1,angularTolerance:0.12,volumeTolerance:1e-5});});
      const solids=new Map(actual.results);
      const data=id=>{const v=solids.get(id);return v?{volume:v.volume,vertices:Array.from(v.mesh.vertices)}:null;};
      out.push({diagnostics:[...evaluated.diagnostics,...actual.diagnostics],cases:cases.map(c=>({kind:c.kind,original:c.original,intent:c.intent,spec:c.spec,attachment:data(c.attachment),pad:c.pad?data(c.pad):null,host:data(c.host)?.volume,originalVolume:data(c.original)?.volume}))});
    }
    return out;
  });
  let count=0,pads=0;
  for(const row of rows){expect(row.diagnostics).toEqual([]);for(const c of row.cases){
    count++;expect(c.attachment?.volume,c.spec.prefix).toBeGreaterThan(0);
    const clearance=([x,y,z])=>{const r=Math.hypot(x,y);return c.original==='sphere'?Math.hypot(x,y,z)-200:c.original==='elbow'?Math.hypot(r-300,z)-100:r-100;};
    for(let i=0;i<c.attachment.vertices.length;i+=3){const p=c.attachment.vertices.slice(i,i+3);expect(clearance(p),c.spec.prefix).toBeGreaterThanOrEqual(-.25);if(c.original==='elbow')expect(Math.hypot(p[0],p[1])).toBeGreaterThan(300);}
    if(c.intent==='penetrating')expect(c.host).toBeLessThan(c.originalVolume);else expect(c.host).toBe(c.originalVolume);
    if(c.spec.pad==='yes'){pads++;expect(c.pad?.volume,c.spec.prefix).toBeGreaterThan(0);for(let i=0;i<c.pad.vertices.length;i+=3){const d=clearance(c.pad.vertices.slice(i,i+3));expect(d,c.spec.prefix+' pad inside').toBeGreaterThanOrEqual(-.25);expect(d,c.spec.prefix+' pad outside').toBeLessThanOrEqual(3.25);}}
    console.log('expanded priority '+JSON.stringify({id:c.spec.prefix,attachment:c.attachment.volume,host:c.host,pad:c.pad?.volume??null}));
  }}
  expect(count).toBe(30);expect(pads).toBe(12);
});

test('12 extended host constructions in native OCCT',async ({page})=>{
  test.setTimeout(180000);await page.goto('/modeller.html');
  const data=await page.evaluate(async()=>{
    const [{createDocument,createEvaluator},{operations},{kernelPlan},{createKernelClient}]=await Promise.all([import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/kernel-client.js')]);
    const features=[],cases=[],add=(id,op,params={},inputs=[])=>{features.push({id,op,params,inputs});return id;};
    add('tube','solid-cylinder',{radius:5,length:40});
    for(let i=0;i<3;i++){
      const a=100+10*i,b=65+5*i,L=150+10*i,t=5+i,gap=t*Math.hypot(1,(b-a)/L),R=100+10*i,H=50+5*i,r=R-5,h=H-5;
      const rim=100+5*i,C=190+10*i,K=15+i,thickness=4+i*.25,center=rim-K,depth=Math.sqrt((C-K)**2-center**2),alpha=Math.atan2(depth,center);
      const numeric=(rc,rk)=>{let v=0;for(const [lo,hi,rad,origin] of [[0,alpha,rk,center],[alpha,Math.PI/2,rc,0]]){const d=(hi-lo)/20000;for(let j=0;j<20000;j++){const q=lo+(j+.5)*d;v+=Math.PI*(origin+rad*Math.cos(q))**2*rad*Math.cos(q)*d;}}return v;};
      for(const [op,p,expected] of [['cone-shell',{startRadius:a,endRadius:b,length:L,thickness:t},Math.PI*L*(gap*(a+b)-gap*gap)],['ellipsoid-head',{outerRadius:R,outerDepth:H,innerRadius:r,innerDepth:h},2*Math.PI/3*(R**2*H-r**2*h)],['torisphere-head',{rimRadius:rim,crownRadius:C,knuckleRadius:K,thickness},numeric(C,K)-numeric(C-thickness,K-thickness)]]){
        const id=add(op+'-'+i,op,p),placed=add(id+'-placed','place-on-surface',{station:.4,azimuth:35,offset:-15,inclination:0,roll:0},['tube',id]),trim=add(id+'-trim','trim-exterior',{},[placed,id]);cases.push({id,trim,expected});
      }
      const p=add('plate-'+i,'solid-box',{x:80,y:60,z:8+i}),pos=add(p+'-placed','translate',{dx:40,dy:30,dz:3+i},['tube']),trim=add(p+'-trim','trim',{},[pos,p]);cases.push({id:p,trim,expected:80*60*(8+i),trimExpected:35*Math.PI*25});
    }
    const doc=createDocument(features,0),e=createEvaluator(operations).evaluate(doc);
    const actual=await new Promise((resolve,reject)=>{const client=createKernelClient(r=>{client.destroy();resolve(r);},e=>{client.destroy();reject(new Error(e));});client.submit({solids:kernelPlan(doc,e.values),tolerance:.1,angularTolerance:.12,volumeTolerance:1e-5});});
    const byId=new Map(actual.results);
    return {diagnostics:[...e.diagnostics,...actual.diagnostics],cases:cases.map(c=>({...c,volume:byId.get(c.id)?.volume,attachment:byId.get(c.trim)?.volume}))};
  });
  expect(data.diagnostics).toEqual([]);expect(data.cases).toHaveLength(12);
  for(const c of data.cases){expect(Math.abs(c.volume-c.expected)/c.expected,c.id+' shell volume').toBeLessThan(1e-5);expect(c.attachment,c.id+' attachment').toBeGreaterThan(0);expect(c.attachment,c.id+' trim').toBeLessThan(40*Math.PI*25);if(c.trimExpected)expect(c.attachment).toBeCloseTo(c.trimExpected,5);console.log('extended host '+JSON.stringify(c));}
});
test('native noncircular lug contact boundary is an explicit candidate',async ({page})=>{
  test.setTimeout(120000);await page.goto('/modeller.html');
  const result=await page.evaluate(async()=>{
    const [{createDocument,createEvaluator},{operations},{kernelPlan},{createKernelClient},{regionPlan},{buildAssembly}]=await Promise.all([import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/kernel-client.js'),import('/src/app/modeller/engineering-regions.js'),import('/src/app/modeller/assembly-recipes.js')]);
    const features=[{id:'section',op:'annulus',params:{outerRadius:100,thickness:10},inputs:[]},{id:'path',op:'line-path',params:{length:500},inputs:[]},{id:'pipe',op:'sweep-annulus',params:{},inputs:['section','path']}];
    const engine=createEvaluator(operations),root=createDocument(features,0),a=buildAssembly({kind:'shell-lug',host:'pipe',prefix:'lug',station:.5,azimuth:45,offset:-25,inclination:0,roll:0,points:'[[-10,0],[10,0],[10,70],[-10,70]]',plateThickness:4,hole:'no'},features,engine.evaluate(root).values);
    features.push(...a.features,{id:'weld',op:'weld-interface',params:{intent:'external',weldType:'fillet',size:4,tolerance:.001},inputs:[a.attachment,a.host]});
    const doc=createDocument(features,0),e=engine.evaluate(doc);
    return new Promise((resolve,reject)=>{const client=createKernelClient(r=>{client.destroy();resolve({regions:r.regions,diagnostics:[...e.diagnostics,...r.diagnostics]});},e=>{client.destroy();reject(new Error(e));});client.submit({solids:kernelPlan(doc,e.values),regions:regionPlan(doc,e.values),tolerance:.1,angularTolerance:.12,volumeTolerance:1e-5});});
  });
  expect(result.diagnostics).toEqual([]);const w=new Map(result.regions).get('weld');console.log('noncircular lug contact '+JSON.stringify(w));
  expect(w.state).toBe('candidate');expect(w.structuralConnectivity).toBe('not-verified');expect(w.loops).toBe(1);expect(w.area).toBeGreaterThanOrEqual(79.99);expect(w.area).toBeLessThan(81);expect(w.traceLength).toBeGreaterThanOrEqual(47.99);expect(w.traceLength).toBeLessThan(49);
});

test('12 native noncircular lug footprints match independent cylinder strip geometry',async ({page})=>{
  test.setTimeout(180000);await page.goto('/modeller.html');
  const result=await page.evaluate(async()=>{
    const [{createDocument,createEvaluator},{operations},{kernelPlan},{createKernelClient},{regionPlan},{buildAssembly}]=await Promise.all([import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/kernel-client.js'),import('/src/app/modeller/engineering-regions.js'),import('/src/app/modeller/assembly-recipes.js')]);
    const features=[{id:'section',op:'annulus',params:{outerRadius:100,thickness:10},inputs:[]},{id:'path',op:'line-path',params:{length:500},inputs:[]},{id:'pipe',op:'sweep-annulus',params:{},inputs:['section','path']}],cases=[];
    const engine=createEvaluator(operations);
    for(let i=0;i<12;i++){
      const width=16+i,thickness=3+i*.25,roll=i%2?90:0,span=roll?width:thickness,axial=roll?thickness:width,prefix='lug-'+i;
      const a=buildAssembly({kind:'shell-lug',host:'pipe',prefix,station:.3+.03*i,azimuth:15+20*i,offset:-25,inclination:0,roll,points:JSON.stringify([[-width/2,0],[width/2,0],[width/2,75],[-width/2,75]]),plateThickness:thickness,hole:i%2?'yes':'no',holeX:0,holeY:55,holeRadius:3},features,engine.evaluate(createDocument(features,0)).values);
      features.push(...a.features,{id:prefix+'-weld',op:'weld-interface',params:{intent:'external',weldType:'fillet',size:4,tolerance:.001},inputs:[a.attachment,a.host]});
      const arc=200*Math.asin(span/200);cases.push({id:prefix+'-weld',area:axial*arc,trace:2*(axial+arc)});
    }
    const doc=createDocument(features,0),e=engine.evaluate(doc);
    return new Promise((resolve,reject)=>{const client=createKernelClient(r=>{client.destroy();resolve({cases,regions:r.regions,diagnostics:[...e.diagnostics,...r.diagnostics]});},e=>{client.destroy();reject(new Error(e));});client.submit({solids:kernelPlan(doc,e.values),regions:regionPlan(doc,e.values),tolerance:.1,angularTolerance:.12,volumeTolerance:1e-5});});
  });
  expect(result.diagnostics).toEqual([]);expect(result.cases).toHaveLength(12);const regions=new Map(result.regions);
  for(const c of result.cases){const r=regions.get(c.id);expect(r.state,c.id).toBe('candidate');expect(r.loops,c.id).toBe(1);expect(Math.abs(r.area-c.area)/c.area,c.id).toBeLessThan(1e-4);expect(Math.abs(r.traceLength-c.trace)/c.trace,c.id).toBeLessThan(1e-4);console.log('lug footprint '+JSON.stringify({id:c.id,actual:r,expected:c}));}
});
test('20 associative box-face placements through dimensional edits and 3 native worker workloads',async ({page})=>{
  test.setTimeout(180000);await page.goto('/modeller.html');
  const rows=await page.evaluate(async()=>{
    const [{createDocument,createEvaluator},{operations},{kernelPlan},{createKernelClient}]=await Promise.all([import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/kernel-client.js')]);
    const engine=createEvaluator(operations),features=[{id:'box',op:'solid-box',params:{x:20,y:30,z:40},inputs:[]},{id:'source',op:'solid-cylinder',params:{radius:2,length:8},inputs:[]}];
    for(let i=0;i<20;i++)features.push({id:'face-'+i,op:'place-on-box-face',params:{role:['x-','x+','y-','y+','z-','z+'][i%6],u:0,v:0,offset:5},inputs:['source','box']});
    let client,complete,fail;client=createKernelClient(r=>complete(r),e=>fail(new Error(e)));
    const run=(features,revision)=>new Promise((resolve,reject)=>{complete=resolve;fail=reject;const doc=createDocument(features,revision),e=engine.evaluate(doc);client.submit({solids:kernelPlan(doc,e.values),tolerance:.1,angularTolerance:.12,volumeTolerance:1e-5});});
    try{
      const initial=await run(features,0),edited=features.map(f=>f.id==='box'?{...f,params:{x:50,y:60,z:70}}:f),next=await run(edited,1);
      const collect=r=>({diagnostics:r.diagnostics,results:r.results.filter(([id])=>id.startsWith('face-')).map(([id,v])=>({id,centroid:v.centroid,volume:v.volume}))});
      const workloads=[];
      for(const n of [10,30,100]){
        const bodies=Array.from({length:n},(_,i)=>({id:'work-'+i,op:'solid-box',params:{x:10+i,y:20,z:30},inputs:[]}));
        const t=performance.now(),cold=await run(bodies,2),coldMs=performance.now()-t,changed=bodies.map((b,i)=>i===0?{...b,params:{...b.params,x:11}}:b);
        const t2=performance.now(),warm=await run(changed,3),warmMs=performance.now()-t2;
        workloads.push({n,coldMs,warmMs,constructed:warm.constructed,reused:warm.reused,diagnostics:[...cold.diagnostics,...warm.diagnostics],meshBytes:warm.results.reduce((s,[,v])=>s+v.mesh.vertices.byteLength+v.mesh.normals.byteLength+v.mesh.triangles.byteLength+v.mesh.edgeLines.byteLength,0)});
      }
      return {initial:collect(initial),next:collect(next),workloads};
    }finally{client.destroy();}
  });
  for(const [r,dims] of [[rows.initial,[20,30,40]],[rows.next,[50,60,70]]]){
    expect(r.diagnostics).toEqual([]);expect(r.results).toHaveLength(20);
    for(const [i,v] of r.results.entries()){const role=['x-','x+','y-','y+','z-','z+'][i%6],axis='xyz'.indexOf(role[0]),expected=dims.map(n=>n/2);expected[axis]=role[1]==='+'?dims[axis]+9:-9;for(let j=0;j<3;j++)expect(v.centroid[j],v.id).toBeCloseTo(expected[j],6);expect(v.volume).toBeCloseTo(32*Math.PI,6);}
  }
  for(const w of rows.workloads){expect(w.diagnostics).toEqual([]);expect(w.constructed).toBe(1);expect(w.reused).toBe(w.n-1);console.log('native geometry workload '+JSON.stringify(w));}
});

test('native connection witnesses: six bores, six pads and three split lug footprints',async ({page})=>{
  test.setTimeout(180000);await page.goto('/modeller.html');
  const result=await page.evaluate(async()=>{
    const [{createDocument,createEvaluator},{operations},{kernelPlan},{createKernelClient},{regionPlan},{buildAssembly}]=await Promise.all([import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/kernel-client.js'),import('/src/app/modeller/engineering-regions.js'),import('/src/app/modeller/assembly-recipes.js')]);
    const features=[{id:'section',op:'annulus',params:{outerRadius:100,thickness:10},inputs:[]},{id:'path',op:'line-path',params:{length:500},inputs:[]},{id:'pipe',op:'sweep-annulus',params:{},inputs:['section','path']}],cases=[],engine=createEvaluator(operations);
    const add=(id,op,params,inputs)=>features.push({id,op,params,inputs});
    for(let i=0;i<6;i++){
      const prefix='nozzle'+i,valid=i<3;
      const a=buildAssembly({kind:'cylinder-nozzle',host:'pipe',prefix,station:.4+i*.03,azimuth:20*i,offset:valid?-25:-5,inclination:0,roll:0,radius:10,length:70,thickness:2},features,engine.evaluate(createDocument(features,0)).values);
      features.push(...a.features);add(prefix+'-check','bore-inspection',{tolerance:.001,volumeTolerance:.01,probeLength:2},[a.host,a.attachment]);
      // Independent integration in transverse coordinates: y=8 sin(theta),
      // axial width=16 cos(theta), radial wall interval from inner/outer cylinder.
      let removed=0;const n=20000,d=Math.PI/n,offset=valid?-25:-5;
      for(let j=0;j<n;j++){const t=-Math.PI/2+(j+.5)*d,y=8*Math.sin(t),outer=Math.sqrt(100**2-y*y),inner=Math.sqrt(90**2-y*y);removed+=128*Math.cos(t)**2*Math.max(0,outer-Math.max(inner,100+offset))*d;}
      cases.push({id:prefix+'-check',state:valid?'measured':'warning',removed});
      const b=buildAssembly({kind:'pipe-trunnion',host:'pipe',prefix:'pad'+i,station:.4+i*.03,azimuth:20*i,offset:-25,inclination:0,roll:0,radius:10,length:70,thickness:2,section:'hollow',pad:'yes',padOuterRadius:17,padThickness:3},features,engine.evaluate(createDocument(features,0)).values);
      if(!valid){const ring=b.features.find(f=>f.id==='pad'+i+'-pad-section');ring.params.thickness=9;}
      features.push(...b.features);add('pad'+i+'-check','pad-inspection',{tolerance:.001,volumeTolerance:.01},[b.pad,b.attachment]);cases.push({id:'pad'+i+'-check',state:valid?'measured':'warning'});
    }
    for(let i=0;i<3;i++){
      const prefix='split'+i,thickness=4+i,leg=10+i,halfGap=5,halfWidth=halfGap+leg;
      const outline=[[-halfWidth,0],[-halfGap,0],[-halfGap,45],[halfGap,45],[halfGap,0],[halfWidth,0],[halfWidth,75],[-halfWidth,75]];
      const a=buildAssembly({kind:'shell-lug',host:'pipe',prefix,station:.4+i*.05,azimuth:45+20*i,offset:-25,inclination:0,roll:0,points:JSON.stringify(outline),plateThickness:thickness,hole:'no'},features,engine.evaluate(createDocument(features,0)).values);
      features.push(...a.features);add(prefix+'-check','weld-interface',{intent:'external',weldType:'fillet',size:4,tolerance:.001},[a.attachment,a.host]);const arc=200*Math.asin(thickness/200);cases.push({id:prefix+'-check',state:'candidate',loops:2,area:2*leg*arc,trace:4*(leg+arc)});
    }
    const doc=createDocument(features,0),e=engine.evaluate(doc);
    return new Promise((resolve,reject)=>{const client=createKernelClient(r=>{client.destroy();resolve({cases,regions:r.regions,diagnostics:[...e.diagnostics,...r.diagnostics]});},e=>{client.destroy();reject(new Error(e));});client.submit({solids:kernelPlan(doc,e.values),regions:regionPlan(doc,e.values),tolerance:.1,angularTolerance:.12,volumeTolerance:1e-5});});
  });
  expect(result.diagnostics).toEqual([]);const regions=new Map(result.regions);
  for(const c of result.cases)console.log('connection witness '+JSON.stringify({expected:c,actual:regions.get(c.id)}));
  for(const c of result.cases){const r=regions.get(c.id);expect.soft(r.state,c.id).toBe(c.state);expect.soft(r.structuralConnectivity,c.id).toBe('not-verified');if(c.loops){expect.soft(r.loops,c.id).toBe(c.loops);expect.soft(r.area,c.id).toBeCloseTo(c.area,4);expect.soft(r.traceLength,c.id).toBeCloseTo(c.trace,4);}else{expect.soft(r.measurements,c.id).toBeTruthy();if(c.removed!==undefined&&r.measurements){expect.soft(Math.abs(r.measurements.removed-c.removed),c.id+' independent removed volume').toBeLessThan(.01);expect.soft(Math.abs(r.measurements.nativeVolume-r.measurements.openedVolume-r.measurements.removed),c.id+' conservation').toBeLessThanOrEqual(.01);}}}
});
test('20 persistent box regions through native split cuts and 12 exact rounded profiles',async ({page})=>{
  test.setTimeout(180000);await page.goto('/modeller.html');
  const result=await page.evaluate(async()=>{
    const [{createDocument,createEvaluator},{operations},{kernelPlan},{createKernelClient},{regionPlan}]=await Promise.all([import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/kernel-client.js'),import('/src/app/modeller/engineering-regions.js')]);
    const features=[],regions=[],rounds=[],add=(id,op,params={},inputs=[])=>{features.push({id,op,params,inputs});return id;};
    for(let i=0;i<10;i++){
      const w=30+i,h=40+i,z=20+i,slot=2+i*.2,b=add('box'+i,'solid-box',{x:w,y:h,z}),tool=add('tool'+i,'solid-box',{x:slot,y:h+2,z:z}),shift=add('shift'+i,'translate',{dx:(w-slot)/2,dy:-1,dz:z/2},[tool]),cut=add('cut'+i,'subtract',{},[b,shift]),moved=add('move'+i,'translate',{dx:15,dy:25,dz:35},[cut]);
      regions.push({id:add('top'+i,'box-face-region',{role:'z+',tolerance:.001},[moved,b]),area:(w-slot)*h,faces:2},{id:add('bottom'+i,'box-face-region',{role:'z-',tolerance:.001},[moved,b]),area:w*h,faces:1});
    }
    for(let i=0;i<12;i++){const width=20+i,height=30+i,radius=2+i/4,depth=5;rounds.push({id:add('round'+i,'rounded-rectangle-extrude',{width,height,radius,depth}),volume:((width-2*radius)*height+2*radius*(height-2*radius)+Math.PI*radius**2)*depth});}
    const doc=createDocument(features,0),e=createEvaluator(operations).evaluate(doc);
    return new Promise((resolve,reject)=>{const client=createKernelClient(r=>{client.destroy();resolve({regions,rounds,actual:r.regions,volumes:r.results.map(([id,v])=>[id,v.volume]),diagnostics:[...e.diagnostics,...r.diagnostics]});},e=>{client.destroy();reject(new Error(e));});client.submit({solids:kernelPlan(doc,e.values),regions:regionPlan(doc,e.values),tolerance:.1,angularTolerance:.12,volumeTolerance:1e-5});});
  });
  expect(result.diagnostics).toEqual([]);const r=new Map(result.actual),v=new Map(result.volumes);
  for(const c of result.regions){const a=r.get(c.id);expect(a.state,c.id).toBe('resolved');expect(a.faceCount,c.id).toBe(c.faces);expect(a.area,c.id).toBeCloseTo(c.area,5);}
  for(const c of result.rounds)expect(v.get(c.id),c.id).toBeCloseTo(c.volume,5);
  console.log('20 split support regions and 12 radius-constrained native solids passed');
});

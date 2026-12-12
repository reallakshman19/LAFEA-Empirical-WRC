import { expect, test } from '@playwright/test';

test('construct and edit a local hollow pipe then persist the feature document', async ({page})=>{
  test.setTimeout(120000);
  await page.goto('/index.html#EMPIRICAL');
  await page.getByRole('link',{name:'3D Model/Mesh/View Result'}).click();
  await expect(page).toHaveURL(/modeller\.html/u);
  await expect(page.locator('#canvas canvas')).toBeVisible();
  const add=async(id,op,params)=>{
    await page.getByRole('button',{name:'New feature'}).click();
    await page.getByLabel('Feature name').fill(id);
    await page.getByLabel('Operation').selectOption(op);
    for (const [label,value] of params) await page.getByLabel(label,{exact:true}).fill(value);
    await page.getByRole('button',{name:'Apply feature'}).click();
  };
  await add('section','annulus',[['Outer radius (mm)','100'],['Thickness (mm)','10']]);
  await add('path','line-path',[['Length (mm)','500']]);
  await page.getByRole('button',{name:'New feature'}).click();
  await page.getByLabel('Feature name').fill('pipe');
  await page.getByLabel('Operation').selectOption('sweep-annulus');
  await page.getByLabel('Section',{exact:true}).selectOption('section');
  await page.getByLabel('Path',{exact:true}).selectOption('path');
  await page.getByRole('button',{name:'Apply feature'}).click();
  await expect(page.locator('#model-summary')).toContainText('2,984,513.021');
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
  const exact=Number(await page.locator('[data-kernel-feature="pipe"]').getAttribute('data-volume'));
  expect(Math.abs(exact-2984513.0209103036)/2984513.0209103036).toBeLessThan(1e-5);
  await page.getByRole('button',{name:'section — Annular section'}).click();
  await page.getByLabel('Thickness (mm)').fill('12');
  await page.getByRole('button',{name:'Apply feature'}).click();
  await expect(page.locator('#model-status')).toContainText('2 evaluated · 1 reused');
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await expect(page.locator('#model-summary')).toContainText('2,984,513.021');
  const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Save model'}).click()]);
  const file=await download.path();
  await page.reload();
  await page.getByLabel('Open model').setInputFiles(file);
  await expect(page.locator('#model-summary')).toContainText('2,984,513.021');
});

test('curved elbow and spherical shell use reusable feature operations',async ({page})=>{
  test.setTimeout(120000);
  await page.goto('/modeller.html');
  await expect(page.locator('#canvas canvas')).toBeVisible();
  const begin=async(id,op)=>{
    await page.getByRole('button',{name:'New feature'}).click();
    await page.getByLabel('Feature name').fill(id);
    await page.getByLabel('Operation').selectOption(op);
  };
  const apply=()=>page.getByRole('button',{name:'Apply feature'}).click();
  await begin('section','annulus');
  await page.getByLabel('Outer radius (mm)').fill('100');
  await page.getByLabel('Thickness (mm)').fill('10');
  await apply();
  await begin('bend','arc-path');
  await page.getByLabel('Bend radius (mm)').fill('300');
  await page.getByLabel('Bend angle (degrees)').fill('90');
  await apply();
  await begin('elbow','sweep-annulus');
  await page.getByLabel('Section',{exact:true}).selectOption('section');
  await page.getByLabel('Path',{exact:true}).selectOption('bend');
  await apply();
  await expect(page.locator('#model-summary')).toContainText('2,812,837.254');
  await begin('sphere','sphere-shell');
  await page.getByLabel('Outer radius (mm)').fill('200');
  await page.getByLabel('Thickness (mm)').fill('10');
  await apply();
  const sphereVolume=4*Math.PI/3*(200**3-190**3);
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
  for (const [id,expected] of [['elbow',2812837.2543104673],['sphere',sphereVolume]]) {
    const actual=Number(await page.locator('[data-kernel-feature="'+id+'"]').getAttribute('data-volume'));
    expect(Math.abs(actual-expected)/expected).toBeLessThan(1e-5);
  }
  const volume=sphereVolume.toLocaleString('en-US',{maximumFractionDigits:3});
  await expect(page.locator('#model-summary')).toContainText(volume);
  await page.getByRole('button',{name:'Fit',exact:true}).click();
  await page.getByRole('button',{name:'bend — Circular path'}).click();
  await page.getByLabel('Bend radius (mm)').fill('350');
  await apply();
  await expect(page.locator('#model-status')).toContainText('2 evaluated · 2 reused');
  await expect(page.locator('#model-status')).not.toContainText('Display error');
});

test('compose a cut through the actual modeller property UI',async ({page})=>{
  test.setTimeout(120000);
  await page.goto('/modeller.html');
  const add=async(id,op,params,refs=[])=>{
    await page.getByRole('button',{name:'New feature'}).click();
    await page.getByLabel('Feature name').fill(id);
    await page.getByLabel('Operation').selectOption(op);
    for(const [label,value] of params)await page.getByLabel(label,{exact:true}).fill(value);
    for(const [label,value] of refs)await page.getByLabel(label,{exact:true}).selectOption(value);
    await page.getByRole('button',{name:'Apply feature'}).click();
  };
  await add('host','solid-box',[['X length (mm)','10'],['Y length (mm)','20'],['Z length (mm)','30']]);
  await add('tool','translate',[['X displacement (mm)','4'],['Y displacement (mm)','0'],['Z displacement (mm)','0']],[['Source body','host']]);
  await add('cut','subtract',[],[['Target body','host'],['Tool body','tool']]);
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
  expect(Number(await page.locator('[data-kernel-feature="cut"]').getAttribute('data-volume'))).toBeCloseTo(2400,5);
  await page.getByLabel('Show construction bodies').check();
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await expect(page.locator('[data-feature="cut"]')).toHaveCount(0);
  await page.getByRole('button',{name:'Redo',exact:true}).click();
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
  expect(Number(await page.locator('[data-kernel-feature="cut"]').getAttribute('data-volume'))).toBeCloseTo(2400,5);
});


test('native face pick identifies the actual box face and clears after regeneration',async ({page})=>{
  test.setTimeout(120000);
  await page.goto('/modeller.html');
  await page.getByRole('button',{name:'New feature'}).click();
  await page.getByLabel('Feature name').fill('box');
  await page.getByLabel('Operation').selectOption('solid-box');
  for(const [label,value] of [['X length (mm)','10'],['Y length (mm)','20'],['Z length (mm)','30']])await page.getByLabel(label,{exact:true}).fill(value);
  await page.getByRole('button',{name:'Apply feature'}).click();
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
  await page.getByRole('button',{name:'Fit',exact:true}).click();
  await page.getByLabel('Pick native faces').check();
  const canvas=page.locator('#canvas canvas'),info=page.locator('#native-face-info');
  await canvas.click();
  await expect(info).toHaveAttribute('data-state','selected');
  await expect(info).toHaveAttribute('data-feature','box');
  await expect(info).toHaveAttribute('data-surface','PLANE');
  const area=Number(await info.getAttribute('data-area'));
  expect([200,300,600].some(a=>Math.abs(a-area)<1e-7)).toBe(true);
  if(!await page.locator('#raw-feature-editor').evaluate(e=>e.open))await page.locator('#raw-feature-editor > summary').click();
  await page.getByLabel('X length (mm)',{exact:true}).fill('15');
  await page.getByRole('button',{name:'Apply feature'}).click();
  await expect(info).toHaveAttribute('data-state','none');
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
  await page.getByRole('button',{name:'Fit',exact:true}).click();
  await canvas.click();
  await expect(info).toHaveAttribute('data-state','selected');
  const changedArea=Number(await info.getAttribute('data-area'));
  expect([300,450,600].some(a=>Math.abs(a-changedArea)<1e-7)).toBe(true);
  await page.getByLabel('Pick native faces').uncheck();
  await expect(info).toHaveAttribute('data-state','none');
});


test('custom profile extrusion and native edge inspection in the property editor',async ({page})=>{
  test.setTimeout(120000);
  await page.goto('/modeller.html');
  await page.getByRole('button',{name:'New feature'}).click();
  await page.getByLabel('Feature name').fill('lug');
  await page.getByLabel('Operation').selectOption('polygon-extrude');
  await page.getByLabel('Closed XY profile points (JSON, mm)').fill('[[0,0],[8,0],[8,2],[2,2],[2,5],[0,5]]');
  await page.getByLabel('Extrusion depth (mm)').fill('10');
  await page.getByRole('button',{name:'Apply feature'}).click();
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
  expect(Number(await page.locator('[data-kernel-feature="lug"]').getAttribute('data-volume'))).toBeCloseTo(220,6);
  const edges=page.getByLabel('Native edge of selected body'),info=page.locator('#native-edge-info');
  await expect(edges.locator('option')).toHaveCount(19);
  await edges.selectOption({index:1});
  await expect(info).toHaveAttribute('data-state','selected');
  const length=Number(await info.getAttribute('data-length'));
  expect([2,3,5,6,8,10].some(n=>Math.abs(n-length)<1e-8)).toBe(true);
  await page.getByLabel('Extrusion depth (mm)').fill('12');
  await page.getByRole('button',{name:'Apply feature'}).click();
  await expect(info).toHaveAttribute('data-state','none');
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
  expect(Number(await page.locator('[data-kernel-feature="lug"]').getAttribute('data-volume'))).toBeCloseTo(264,6);
});

test('editable profile vertices, assembly recipe transaction and engineering export',async ({page})=>{
  test.setTimeout(120000);
  await page.goto('/modeller.html');
  const add=async(id,op,params={},refs={})=>{await page.getByRole('button',{name:'New feature'}).click();await page.getByLabel('Feature name').fill(id);await page.getByLabel('Operation').selectOption(op);for(const [name,value] of Object.entries(params))await page.getByLabel(name,{exact:true}).fill(String(value));for(const [name,value] of Object.entries(refs))await page.getByLabel(name,{exact:true}).selectOption(value);await page.getByRole('button',{name:'Apply feature'}).click();};
  await add('sec','annulus',{'Outer radius (mm)':100,'Thickness (mm)':10});
  await add('path','line-path',{'Length (mm)':500});
  await add('pipe','sweep-annulus',{}, {Section:'sec',Path:'path'});
  await page.locator('#assembly-tools summary').click();
  await page.getByLabel('Assembly configuration').selectOption('pipe-trunnion');
  await page.getByLabel('Assembly host',{exact:true}).selectOption('pipe');
  for(const [name,value] of Object.entries({'Assembly feature prefix':'support','Assembly host station (0–1)':0.5,'Assembly azimuth (degrees; extrados = 0)':0,'Assembly overlap offset (mm)':-25,'Assembly inclination (degrees)':0,'Assembly roll (degrees)':0,'Attachment outer radius (mm)':10,'Attachment length (mm)':70}))await page.getByLabel(name,{exact:true}).fill(String(value));
  await page.getByLabel('Trunnion section').selectOption('hollow');
  await page.getByLabel('Attachment thickness (mm)').fill('2');
  await page.getByRole('button',{name:'Create editable assembly'}).click();
  await expect(page.locator('[data-feature="support-attachment"]')).toHaveCount(1);
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await expect(page.locator('[data-feature="support-attachment"]')).toHaveCount(0);
  await page.getByRole('button',{name:'Redo',exact:true}).click();
  await expect(page.locator('[data-feature="support-attachment"]')).toHaveCount(1);
  await add('material','engineering-assignment',{'Material identifier (explicit)':'SA-106 B','Engineering thickness (mm)':10},{'Engineering target':'pipe'});
  await expect(page.locator('[data-engineering-assignment="material"]')).toContainText('SA-106 B');
  const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Export engineering model'}).click()]);
  const stream=await download.createReadStream();let content='';for await(const chunk of stream)content+=chunk.toString();const exported=JSON.parse(content);
  expect(exported.assignments).toEqual([{id:'material',target:'pipe',material:'SA-106 B',thicknessMm:10}]);
  await page.getByRole('button',{name:'New feature'}).click();await page.getByLabel('Feature name').fill('ring');await page.getByLabel('Operation').selectOption('polygon-revolve');
  await page.getByLabel('Closed XY profile points (JSON, mm)').fill('[[10,0],[12,0],[12,30],[10,30]]');
  await page.getByLabel('Vertex 2 X',{exact:true}).fill('13');await page.getByLabel('Vertex 2 X',{exact:true}).press('Tab');
  await expect(page.getByLabel('Closed XY profile points (JSON, mm)')).toHaveValue('[[10,0],[13,0],[12,30],[10,30]]');
  await page.getByLabel('Revolution angle (degrees)').fill('180');await page.getByRole('button',{name:'Apply feature'}).click();
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
});

test('native sector, explicit workplane, orthographic edge hit and engineering mismatch',async ({page})=>{
  test.setTimeout(120000);await page.goto('/modeller.html');
  const add=async(id,op,params={},refs={})=>{await page.getByRole('button',{name:'New feature'}).click();await page.getByLabel('Feature name').fill(id);await page.getByLabel('Operation').selectOption(op);for(const [name,value] of Object.entries(params))await page.getByLabel(name,{exact:true}).fill(String(value));for(const [name,value] of Object.entries(refs))await page.getByLabel(name,{exact:true}).selectOption(value);await page.getByRole('button',{name:'Apply feature'}).click();};
  await add('sector','sector-extrude',{'Sector radius (mm)':10,'Sector angle (degrees)':90,'Extrusion depth (mm)':20});
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
  expect(Number(await page.locator('[data-kernel-feature="sector"]').getAttribute('data-volume'))).toBeCloseTo(500*Math.PI,5);
  await add('positioned','place-in-frame',{'Plane origin X (mm)':30,'Plane origin Y (mm)':40,'Plane origin Z (mm)':50,'Plane X direction X':0,'Plane X direction Y':1,'Plane X direction Z':0,'Plane normal X':1,'Plane normal Y':0,'Plane normal Z':0},{'Source body':'sector'});
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
  const centroid=JSON.parse(await page.locator('[data-kernel-feature="positioned"]').getAttribute('data-centroid'));
  expect(centroid[0]).toBeCloseTo(40,5);expect(centroid[1]).toBeCloseTo(40+40/(3*Math.PI),5);expect(centroid[2]).toBeCloseTo(50+40/(3*Math.PI),5);
  await page.getByRole('button',{name:'New model (clear current)'}).click();
  await add('box','solid-box',{'X length (mm)':20,'Y length (mm)':10,'Z length (mm)':30});
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
  await page.getByLabel('Projection',{exact:true}).selectOption('orthographic');await page.getByLabel('Aligned view',{exact:true}).selectOption('front');
  await page.getByLabel('Pick native edges on canvas').check();
  const canvas=page.locator('#canvas canvas'),rect=await canvas.boundingBox(),half=Math.hypot(20,10,30)/2*1.15*Math.max(1,rect.height/rect.width);
  await canvas.click({position:{x:rect.width/2,y:rect.height/2-15/half*rect.height/2}});
  const info=page.locator('#native-edge-info');await expect(info).toHaveAttribute('data-state','selected');expect(Number(await info.getAttribute('data-length'))).toBeCloseTo(20,7);
  await page.getByRole('button',{name:'New model (clear current)'}).click();await add('sphere','sphere-shell',{'Outer radius (mm)':100,'Thickness (mm)':10});
  await add('assignment','engineering-assignment',{'Material identifier (explicit)':'SA-106 B','Engineering thickness (mm)':8},{'Engineering target':'sphere'});
  await expect(page.locator('#model-summary')).toContainText('assigned thickness differs from native wall');
});

test('native planar workplane snapshot and advisory profile checks',async ({page})=>{
  test.setTimeout(120000);await page.goto('/modeller.html');
  const add=async(id,op,params={},refs={})=>{await page.getByRole('button',{name:'New feature'}).click();await page.getByLabel('Feature name').fill(id);await page.getByLabel('Operation').selectOption(op);for(const [name,value] of Object.entries(params))await page.getByLabel(name,{exact:true}).fill(String(value));for(const [name,value] of Object.entries(refs))await page.getByLabel(name,{exact:true}).selectOption(value);await page.getByRole('button',{name:'Apply feature'}).click();};
  await add('box','solid-box',{'X length (mm)':20,'Y length (mm)':10,'Z length (mm)':30});
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
  await page.getByLabel('Projection',{exact:true}).selectOption('orthographic');await page.getByLabel('Aligned view',{exact:true}).selectOption('top');await page.getByLabel('Pick native faces').check();
  await page.locator('#canvas canvas').click();
  await expect(page.locator('#native-face-info')).toHaveAttribute('data-state','selected');await page.getByRole('button',{name:'Use planar face as workplane'}).click();
  await expect(page.getByLabel('Operation')).toHaveValue('place-in-frame');expect(Number(await page.getByLabel('Plane origin Z (mm)',{exact:true}).inputValue())).toBeCloseTo(30,7);expect(Math.abs(Number(await page.getByLabel('Plane normal Z',{exact:true}).inputValue()))).toBeCloseTo(1,7);
  await page.getByLabel('Section offset (mm)').fill('15');await page.locator('#section-axis').selectOption('z');await page.locator('#section-axis').selectOption('');
  await add('profile','polygon-extrude',{'Closed XY profile points (JSON, mm)':'[[0,0],[3,0],[3,4],[0,4]]','Extrusion depth (mm)':5});
  await add('checks','profile-check',{'Constraint checks (JSON; zero-based vertices)':'[{"kind":"distance","a":0,"b":2,"value":6}]','Constraint residual tolerance (mm)':.001},{'Profile body':'profile'});
  await expect(page.locator('[data-profile-check="checks"]')).toHaveAttribute('data-state','warning');
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});expect(Number(await page.locator('[data-kernel-feature="profile"]').getAttribute('data-volume'))).toBeCloseTo(60,7);
});

test('dimensioned polygon solves a rectangle and retains valid seed on contradiction',async ({page})=>{
  test.setTimeout(120000);await page.goto('/modeller.html');
  await page.getByRole('button',{name:'New feature'}).click();await page.getByLabel('Feature name').fill('dimensioned');await page.getByLabel('Operation').selectOption('dimensioned-extrude');
  await page.getByLabel('Closed XY profile points (JSON, mm)').fill('[[0,0],[9,0],[9,19],[0,19]]');
  const constraints=[{kind:'fixed',a:0,x:0,y:0},{kind:'horizontal',a:0,b:1},{kind:'vertical',a:1,b:2},{kind:'horizontal',a:2,b:3},{kind:'vertical',a:3,b:0},{kind:'distance',a:0,b:1,value:10},{kind:'distance',a:1,b:2,value:20}];
  await page.getByLabel('Dimension constraints (JSON)').fill(JSON.stringify(constraints));await page.getByLabel('Solve tolerance (mm)').fill('0.00000001');await page.getByLabel('Solve iteration limit').fill('500');await page.getByLabel('Extrusion depth (mm)').fill('5');
  await page.getByRole('button',{name:'Apply feature'}).click();await expect(page.locator('[data-dimension-solve="dimensioned"]')).toHaveAttribute('data-state','solved');await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});expect(Number(await page.locator('[data-kernel-feature="dimensioned"]').getAttribute('data-volume'))).toBeCloseTo(1000,4);
  constraints.push({kind:'fixed',a:1,x:9,y:0});await page.getByLabel('Dimension constraints (JSON)').fill(JSON.stringify(constraints));await page.getByRole('button',{name:'Apply feature'}).click();
  await expect(page.locator('[data-dimension-solve="dimensioned"]')).toHaveAttribute('data-state','warning');await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});expect(Number(await page.locator('[data-kernel-feature="dimensioned"]').getAttribute('data-volume'))).toBeCloseTo(855,5);
});

test('profile vertex direct manipulation writes the editable coordinate source',async ({page})=>{
  await page.goto('/modeller.html');await page.getByRole('button',{name:'New feature'}).click();await page.getByLabel('Feature name').fill('drag');await page.getByLabel('Operation').selectOption('polygon-extrude');
  const input=page.getByLabel('Closed XY profile points (JSON, mm)');await input.fill('[[0,0],[10,0],[10,20],[0,20]]');
  const point=page.locator('svg[aria-label="Profile preview"] [data-vertex="2"]'),b=await point.boundingBox();
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2+12,b.y+b.height/2-8,{steps:4});await page.mouse.up();
  const p=JSON.parse(await input.inputValue());expect(p[2][0]).toBeGreaterThan(10);expect(p[2][1]).toBeGreaterThan(20);expect(p[0]).toEqual([0,0]);
});

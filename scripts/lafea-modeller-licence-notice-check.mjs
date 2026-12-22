/**
 * The modeller page's licence notice (roadmap 2.5) against what the page ships:
 *  1. The kernel file is the one the notice names: package version, SHA-256 and the version OCCT writes in it.
 *  2. Every package the page bundles is named with its installed version and licence, and its licence text is included.
 *  3. The LGPL 2.1 and Open CASCADE exception texts are complete, and the page loads the notice.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {KERNEL,OFFER,PARTS,SOURCES} from '../src/app/modeller/licences/notice.js';

const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url)),text=path=>read(path).toString('utf8').replace(/\r\n/gu,'\n');
const sha=data=>createHash('sha256').update(data).digest('hex');
const pkg=name=>JSON.parse(text(`node_modules/${name}/package.json`));

const wasm=read(`node_modules/${KERNEL.package}/src/${KERNEL.file}`);
assert.equal(pkg(KERNEL.package).version,KERNEL.version,'the notice names the installed kernel version');
assert.equal(sha(wasm),KERNEL.sha256,'the kernel file is the one the notice was written for');
assert.ok(wasm.includes('Open CASCADE Technology '+KERNEL.occt.split('.').slice(0,2).join('.')),'the kernel file names this OCCT version');
assert.ok(SOURCES[0][2].endsWith('/'+KERNEL.commit)&&SOURCES[0][0].endsWith(KERNEL.occt));

const texts=text('src/app/modeller/licences/texts.js'),named=new Map(PARTS.map(([name,version,licence])=>[name,{version,licence}]));
for(const [name,{version,licence}] of named){
  const p=pkg(name);
  assert.equal(p.version,version,name+' version');assert.equal(p.license,licence,name+' licence');
  const file=texts.match(new RegExp(`node_modules/${name.replaceAll('.','\\.')}/(LICENSE[\\w.-]*)\\?raw`,'u'))?.[1];
  assert.ok(file,name+' licence text is on the page');
  assert.ok(text(`node_modules/${name}/${file}`).includes('opyright'),name+' licence text has its copyright line');
}
// The packages the page's own code imports, and what they need at run time, are all named.
const files=fs.readdirSync(new URL('../src/app/modeller',import.meta.url)).filter(f=>f.endsWith('.js'));
const used=new Set(files.flatMap(f=>[...text('src/app/modeller/'+f).matchAll(/(?:from|import)\s*\(?\s*['"]([\w@][\w@./-]*)['"]/gu)].map(m=>m[1].split('/')[0])));
for(const name of used)for(const dep of Object.keys(pkg(name).dependencies??{}))if(!dep.startsWith('@types/'))used.add(dep);
assert.ok(used.has('three')&&used.has('replicad')&&used.has('flatqueue'),'the scan finds the known packages');
assert.deepEqual([...used].sort(),[...named.keys()].sort(),'every bundled package is named, and nothing else');

assert.equal(sha(text('src/app/modeller/licences/LGPL-2.1.txt')),'e237fa56668030e928551ddd60f05df5fe957f75eab874bbd017e085ed722e7c');
assert.equal(sha(text('src/app/modeller/licences/OCCT-exception-1.0.txt')),'04580a884ea6cea294402649ff7b5cbb167d47462d1340a4ed33e550db10a81b');
assert.match(OFFER,/at least three years/u);
assert.ok(text('modeller.html').includes('./src/app/modeller/licences/licences.js'),'the page loads the notice');
console.log('lafea-modeller-licence-notice-check: PASS (kernel file, '+named.size+' packages, both licence texts)');

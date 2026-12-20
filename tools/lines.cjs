'use strict';
// Run with cwd = directory containing dist. No changes to the viewer.
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const source = name => fs.readFileSync('dist/'+name+'.js','utf8');
const box = vm.createContext({});
box.window=box;
for (const name of ['points','terrain']) vm.runInContext(source(name), box);
const {points,anchors}=box;
assert.equal(anchors.length,points.length);
// Expose the private catalog only in memory, to include all prewritten answers.
const raw=source('dialogue');
const script=new vm.Script(raw.replace('window.guide=','window.catalog={history,short,compare,unknown,card,visited,covered,nextCard};window.guide='));
const fresh=()=>{script.runInContext(box);return box.guide;};
const out=new Set(), count={};
let tag='initial';
function add(s){
  if(typeof s!=='string') s=s.text;
  assert.equal(typeof s,'string');
  assert(s.trim()&&!/undefined|NaN|\[object Object\]/.test(s));
  if(!out.has(s)) count[tag]=(count[tag]||0)+1;
  out.add(s);
}
const g=fresh(), c=box.catalog, indices=Array.from(points.keys());
for (const field of ['intro','why','detail','look']) {
  tag='point.'+field;
  for (const p of points) add(p[field]);
}
tag='history';
for(const [text] of Object.values(c.history)) add(text);
tag='short';
for (const i of indices) add(c.short(i));
tag='fixed';
for (const q of ['', 'ありがとう','なるほど','すごい','高低差','比べて','さっきは','行き方','読み方','新府城を簡単に','今は','真田昌幸','犬はいますか','三の丸']) add(g.ask(q));
for (const i of indices) {
  for (const q of ['何て読む','何が出た？','真っ直ぐ進める？','区切りは？','由来は？','全体の広さは？','大きさは？','天守閣があった？','地図を購入したい']) {
    g.select(i);
    add(g.ask(q));
  }
}
for(const match of raw.matchAll(/\bsay\('([^'\n]+[。？])'(?=[,)])/g))add(match[1]);
tag='comparisons';
for(const i of indices) for(const j of indices) if(i!==j) add(c.compare(i,j));
tag='next';
for (const i of indices) for (const j of indices) if(i!==j) {
  g.select(i);
  c.visited.clear();
  for (const k of indices) if(k!==j)c.visited.add(k);
  for (const key of ['why','detail','look']) c.card(key);
  const reply=c.nextCard();
  assert(reply.text.includes(points[i].name)&&reply.text.includes(points[j].name));
  add(reply);
}
// Use the exact grid sampling and height rounding expressions in terrain.js.
const m=source('terrain').match(/p\.y=(grid\[[^\n]+?\])\s*points\[i\]\.elevation=([^;\n]+)/);
assert(m,'terrain pin sampling changed');
const sample=vm.runInContext('((p,grid,k)=>{p.y='+m[1]+';return '+m[2]+'})',box);
for (const k of [1,2]) {
  const buf=fs.readFileSync('dist/surface'+k+'.bin');
  const grid=new Float32Array(buf.buffer,buf.byteOffset,buf.byteLength/4);
  assert.equal(grid.length,(800*k+1)*(600*k+1));
  for(const i of indices){
    const [x,north]=anchors[i];
    points[i].elevation=sample({x,z:-north},grid,k);
    assert(Number.isFinite(points[i].elevation));
  }
  console.log(1/k+'m',points.map(p=>p.elevation).join(' '));
  tag=(1/k)+'m.single';
  add(fresh().ask('高低差'));
  const used=new Set();
  for(const i of indices){
    g.select(i);const a=g.ask('標高は？');assert(a.text.includes(points[i].name)&&a.text.includes(String(points[i].elevation)));add(a);
  }
  tag=(1/k)+'m.pair';
  for(const i of indices) for(const j of indices)if(i!==j){
    g.select(j);g.select(i);const a=g.ask('さっきとの高低差');
    assert.equal(a.pair[0],i);assert.equal(a.pair[1],j);
    add(a);used.add(a.text);
  }
  assert.equal(used.size,indices.length*(indices.length-1));
}
fs.writeFileSync(process.argv[2] || '/tmp/shinpu-lines.json',JSON.stringify([...out],null,2)+'\n');
console.log(count,out.size,Array.from(out).join('').length+' characters');

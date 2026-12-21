import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const window = {}
for (const file of ['geo', 'terrain', 'landmarks', 'shrine']) {
  runInNewContext(readFileSync(new URL('../dist/'+file+'.js',import.meta.url),'utf8'), {window})
}
const {toLocal,toGPS,isOffSite} = window.ShinpuGeo

// Independent GDAL references. Reproduce with
// echo "-6790 -29350" | gdaltransform -s_srs EPSG:6676 -t_srs EPSG:4326
// for the first pin (410,350). Always use longitude first.
const refs = [
  [0,0,138.4204054157009,35.7322744915122],
  [800,0,138.4292492519819,35.7322800166013],
  [800,600,138.4292444681013,35.7376881950392],
  [0,600,138.4204000338372,35.7376826688566],
  [410,350,138.4249349210102,35.7354321753666],
  [460,370,138.4254875146467,35.7356127915304],
  [570,95,138.4267058642262,35.7331347899096],
  [574,69,138.4267502984846,35.7329004623743],
  [-20,-50,138.4201847694949,35.7318236633939],
  [1000,700,138.4314548045150,35.7385908376423]
]
for (const [x,n,lon,lat] of refs) {
  const [a,b] = toLocal(lon,lat)
  assert(Math.hypot(a-x,b-n)<0.001)
  const [u,v] = toGPS(x,n)
  assert(Math.hypot((u-lon)*91000,(v-lat)*111000)<0.001)
}
for (const [x,n] of window.anchors) {
  const [a,b] = toLocal(...toGPS(x,n))
  assert.equal(a,x)
  assert.equal(b,n)
}
for (const bad of [null,undefined,NaN,Infinity,-Infinity,'0']) {
  assert.equal(toLocal(bad,35.735),null)
  assert.equal(toLocal(138.425,bad),null)
  assert.equal(toGPS(bad,300),null)
  assert.equal(toGPS(400,bad),null)
  assert.equal(isOffSite(bad,35,10),false)
  assert.equal(isOffSite(139,bad,10),false)
  assert.equal(isOffSite(139,35,bad),false)
}
assert.equal(toLocal(35.735,138.425),null)
assert.equal(toLocal(139.767,35.681),null)
assert.equal(toLocal(-41.575,-35.735),null)
assert.equal(toGPS(30000,400),null)
for (const [x,n] of [[400,300],[0,0],[800,600],[800,250]]) {
  assert.equal(isOffSite(...toGPS(x,n),0),false)
}
for (const [x,n] of [[-10,300],[810,100],[20,-10],[0,610],[-6,608],[806,-8]]) {
  const gps = toGPS(x,n)
  assert.equal(isOffSite(...gps,9),true)
  assert.equal(isOffSite(...gps,10),false) // tangent to the site
  assert.equal(isOffSite(...gps,15),false)
}
assert.equal(isOffSite(139.767,35.681,5000),true)
assert.equal(isOffSite(139.767,35.681,200000),false)
assert.equal(isOffSite(-122.4,37.8,100000),true)
assert.equal(isOffSite(-41.575,-35.735,5000),true)
assert.equal(isOffSite(181,0,5),false)
assert.equal(isOffSite(0,-91,5),false)
assert.equal(isOffSite(139,35,-1),false)
console.log('GPS projection OK: GDAL references, pin round trips, off-site circles and invalid fixes')

// The illustration, the stone steps and all 15 pins share the GPS grid.
const {roads,buildings,areas,lines}=window.shinpuLand
const inside=([x,n])=>x>=0&&x<=800&&n>=0&&n<=600
for(const path of [...buildings,...[...roads,...lines,...areas].map(r=>r.path),...areas.flatMap(r=>r.holes??[])]){
  assert(path.length>=2&&path.every(inside),'geometry outside the terrain')
}
assert(roads.some(r=>r.kind==='steps'&&r.path.some(([x,n])=>Math.hypot(x-579,n-412)<5)))
assert(buildings.some(path=>path.some(([x,n])=>Math.hypot(x-456,n-395)<5)))
assert(lines.some(r=>r.kind==='embankment'))
assert(areas.some(r=>r.kind==='water'))
const grid=new Float32Array(readFileSync(new URL('../dist/surface1.bin',import.meta.url)).buffer)
const height=(x,n)=>grid[Math.round(n)*801+Math.round(x)]
let shrine=false,torii=false
window.shinpuShrine({height,triangle(a,b,c,color){
  assert.match(color,/^#[\da-f]{6}$/i)
  for(const p of [a,b,c]){
    const [x,n,z]=p
    assert(inside(p)&&Math.abs(height(x,n)-z)<25)
    if(Math.hypot(x-456,n-395)<10)shrine=true
    if(Math.hypot(x-579,n-412)<10)torii=true
  }
}})
assert(shrine&&torii)
console.log('Illustrated map geometry, shrine and torii align with the terrain grid')

import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const window = {}
for (const file of ['geo', 'terrain']) {
  runInNewContext(readFileSync(new URL('../dist/'+file+'.js',import.meta.url),'utf8'), {window})
}
const {toLocal,toGPS} = window.ShinpuGeo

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
}
assert.equal(toLocal(35.735,138.425),null)
assert.equal(toLocal(139.767,35.681),null)
assert.equal(toLocal(-41.575,-35.735),null)
assert.equal(toGPS(30000,400),null)
console.log('GPS projection OK: GDAL references, pin round trips, off-map and invalid fixes')

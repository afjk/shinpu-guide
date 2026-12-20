// Browser coordinates are WGS84 degrees. Terrain metres are JGD2011 Zone VIII
// (EPSG:6676) with x = easting + 7200 and north = northing + 29700.
// Local quadratic approximation only. Checked to <1 mm on the 800 x 600 m
// model against GDAL, which does not imply that level of GPS or pin accuracy.
window.ShinpuGeo = (() => {
  const lon0 = 138.42482479227368, lat0 = 35.734981424870476
  const eastScale = 90.4553702921, northScale = 110.943030717

  // u and v are millidegrees from the centre. Coefficients are the central
  // differences of EPSG:4326 -> 6676 on the surrounding 3 x 3 millidegree grid.
  function grid(u, v) {
    return [
      400 + eastScale*u + 0.08501441646*v - 0.00000033218*u*u - 0.00113088563*u*v + 0.0000010382*v*v,
      300 - 0.06931494881*u + northScale*v + 0.00046102317*u*u - 0.00000081469*u*v + 0.00000923595*v*v
    ]
  }

  // Keep nearby off-map fixes outside the terrain. Never clamp to an edge.
  function toLocal(longitude, latitude) {
    if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) return null
    const u = (longitude-lon0)*1000, v = (latitude-lat0)*1000
    if (Math.abs(u) > 30 || Math.abs(v) > 30) return null
    return grid(u,v).map(m => Math.round(m*10000)/10000)
  }

  // Invert the same projection for synthetic fixes. The small cross-axis
  // corrections converge in four iterations within 2 km of the model centre.
  function toGPS(x, north) {
    if (!Number.isFinite(x) || !Number.isFinite(north)) return null
    if (Math.abs(x-400) > 2000 || Math.abs(north-300) > 2000) return null
    let u = 0, v = 0
    for (let i=0; i<4; i++) {
      const [e,n] = grid(u,v)
      u += (x-e)/eastScale
      v += (north-n)/northScale
    }
    return [lon0+u/1000, lat0+v/1000]
  }

  // True only when the reported accuracy circle misses the entire terrain.
  function isOffSite(longitude, latitude, accuracy) {
    if (!Number.isFinite(longitude) || Math.abs(longitude)>180 ||
        !Number.isFinite(latitude) || Math.abs(latitude)>90 ||
        !Number.isFinite(accuracy) || accuracy<0) return false
    const point = toLocal(longitude,latitude)
    if (point) {
      const [x,n] = point
      const dx = Math.max(0,-x,x-800), dn = Math.max(0,-n,n-600)
      return Math.hypot(dx,dn) > accuracy + 0.001
    }
    // Far away, compare a conservative great-circle distance to a circle
    // covering the site (500 m half-diagonal plus a metre for grid scale).
    const rad = Math.PI/180
    const h = Math.sin((latitude-lat0)*rad/2)**2 +
      Math.cos(latitude*rad)*Math.cos(lat0*rad)*Math.sin((longitude-lon0)*rad/2)**2
    const distance = 2*6330000*Math.asin(Math.min(1,Math.sqrt(h)))
    return distance > accuracy + 501
  }

  return {toLocal, toGPS, isOffSite}
})()

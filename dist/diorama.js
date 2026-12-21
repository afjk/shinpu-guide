// A present-day visitor map. All artwork and sampling use local east/north
// metres, with the south edge at row zero just like the survey grid.
window.shinpuDiorama=function(aerial){
  const {areas,lines,roads,buildings}=shinpuLand
  const {min,max,round,hypot,floor}=Math
  const canvas=(w,h)=>{
    const c=document.createElement('canvas')
    c.width=w;c.height=h
    return c.getContext('2d',{willReadFrequently:true})
  }
  const mask=canvas(800,600)
  mask.drawImage(aerial,0,0,800,600)
  const photo=mask.getImageData(0,0,800,600).data
  mask.clearRect(0,0,800,600)
  function trace(g,path){
    g.moveTo(...path[0])
    for(let j=1;j<path.length;j++)g.lineTo(...path[j])
  }
  function fill(g,path,color,holes=[]){
    g.beginPath();trace(g,path)
    for(const hole of holes)trace(g,hole)
    g.fillStyle=color;g.fill('evenodd')
  }
  function stroke(g,path,color,width){
    g.beginPath();trace(g,path)
    g.lineJoin=g.lineCap='round';g.strokeStyle=color;g.lineWidth=width;g.stroke()
  }
  for(const a of areas)if(a.kind==='wood')fill(mask,a.path,'#ff0000',a.holes)
  // Open the canopy over the main earthworks to make the relief legible.
  // These clearings are drawing masks, not excavation boundaries.
  const clearings=[
    [[318,267],[361,282],[351,344],[314,355],[283,322],[281,274]],
    [[310,234],[340,190],[409,199],[409,233],[367,256]],
    [[422,171],[470,139],[531,153],[557,208],[491,245],[429,241]],
    [[111,416],[122,443],[173,445],[225,428],[212,398],[132,410]],
    [[524,67],[552,42],[611,56],[616,113],[593,168],[568,177],[545,142]],
    [[375,285],[387,427],[421,457],[478,427],[502,330],[476,306]]
  ]
  for(const p of clearings)fill(mask,p,'#00ff00')
  for(const a of areas)if(a.kind==='water')fill(mask,a.path,'#0000ff')
  const cover=mask.getImageData(0,0,800,600).data
  const width={primary:8,service:5,unclassified:4.5,residential:4,track:3,path:3.6,steps:4,walk:5.4}
  const paths=roads.filter(r=>r.kind!=='path'&&r.kind!=='steps')
  const walks=shinpuTrails.courses.map(c=>c.path.map(p=>[p.x,p.north]))
  for(const path of walks)paths.push({kind:'walk',path})
  // Split at intersections. If two alignments describe the same trail,
  // retain the course. Connect a distinct side path at its mapped junction
  // even when the two sources put that junction a few metres apart.
  const seen=new Set(),junctions=new Set()
  for(const r of roads)for(const p of r.path){
    const id=p.join(',')
    if(seen.has(id))junctions.add(id)
    seen.add(id)
  }
  function nearestWalk([x,n]){
    let distance=Infinity,point
    for(const path of walks)for(let i=1;i<path.length;i++){
      const [a,b]=path[i-1],u=path[i][0]-a,v=path[i][1]-b
      const t=min(1,max(0,((x-a)*u+(n-b)*v)/(u*u+v*v||1)))
      const p=a+u*t,q=b+v*t,d=hypot(x-p,n-q)
      if(d<distance){distance=d;point=[p,q]}
    }
    return {distance,point}
  }
  for(const r of roads){
    if(r.kind==='steps'){paths.push(r);continue}
    if(r.kind!=='path')continue
    let section=[],distinct=false
    for(const p of r.path){
      const {distance,point}=nearestWalk(p)
      const joins=distance<4||(junctions.has(p.join(','))&&distance<12)
      const end=joins?point:p
      section.push(end)
      if(distance>19)distinct=true
      if(joins||p===r.path.at(-1)){
        if(distinct&&section.length>1)paths.push({kind:'path',path:section})
        section=[end];distinct=false
      }
    }
  }
  mask.clearRect(0,0,800,600)
  for(const r of paths)stroke(mask,r.path,'#000',width[r.kind]+11)
  for(const a of areas)if(a.kind==='water')fill(mask,a.path,'#000')
  for(const l of lines)stroke(mask,l.path,'#000',11)
  for(const p of buildings){fill(mask,p,'#000');stroke(mask,p,'#000',12)}
  for(const [x,n] of anchors){mask.beginPath();mask.arc(x,n,13,0,Math.PI*2);mask.fill()}
  const exclude=mask.getImageData(0,0,800,600).data
  // The low-pass filter smooths shadows, bare branches and individual roofs.
  const forest=new Float32Array(800*600)
  for(let i=0;i<forest.length;i++){
    const p=4*i,r=photo[p],g=photo[p+1],b=photo[p+2]
    const dark=max(0,min(1,(139-g)*.012+(g-r)*.024+(g-b)*.007))
    forest[i]=min(1,dark*.69+cover[p]*.00205)*(1-cover[p+1]/286)
  }
  function blur(step){
    const temp=forest.slice()
    for(let n=6;n<594;n++)for(let x=6;x<794;x++){
      const i=n*800+x
      forest[i]=(temp[i]*4+temp[i-step]+temp[i+step]+temp[i-3*step]+temp[i+3*step])/8
    }
  }
  for(const step of [1,800,2,1600])blur(step)
  const atlases=new Map()
  let last
  return (grid,k,season,contours)=>{
    if(!last||last.grid!==grid)last=paint(grid,k)
    if(!atlases.has(season))atlases.set(season,shinpuCanopy(season))
    if(contours&&!last.contours)last.contours=drawContours(grid,k,last.img)
    return {img:contours?last.contours:last.img,
      art:{trees:last.trees,faces:last.faces,atlas:atlases.get(season)}}
  }
  function paint(grid,k){
    let seed=1581
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
    const clamp=t=>max(0,min(1,t))
    const h=(x,n)=>grid[max(0,min(600*k,round(n*k)))*(800*k+1)+max(0,min(800*k,round(x*k)))]
    const g=canvas(1600,1200),base=canvas(800,600),pixels=base.createImageData(800,600)
    const data=pixels.data,rough=new Float32Array(800*600)
    // Ink wash on level ground, deeper greens on wooded slopes, exposed
    // ochre on the steepest scarps. Enhance banks using local convexity.
    for(let n=0;n<600;n++)for(let x=0;x<800;x++){
      const i=n*800+x,j=i*4
      const a=h(x+5,n),b=h(x-5,n),c=h(x,n+5),d=h(x,n-5)
      const grade=rough[i]=hypot(a-b,c-d)*.1
      const ridge=max(-1,min(1,h(x,n)-(a+b+c+d)*.25))
      const t=clamp(forest[i]*.74+grade*.21-ridge*.105)
      const rock=clamp((grade-.68)*1.45)
      const fleck=rand()*10-5+ridge*12
      data[j]=(212-128*t)*(1-rock)+rock*185+fleck
      data[j+1]=(226-72*t)*(1-rock)+rock*158+fleck
      data[j+2]=(149-55*t)*(1-rock)+rock*107+fleck
      data[j+3]=255
    }
    base.putImageData(pixels,0,0)
    g.scale(2,2);g.drawImage(base.canvas,0,0)
    // Small stipples and grass bunches are fixed to the surface as it turns.
    for(let i=0;i<20500;i++){
      const x=rand()*800,n=rand()*600
      g.fillStyle=rand()<.54?'#f7f6aa49':'#37673923'
      g.fillRect(x,n,.4+rand()*1.9,.4+rand()*.7)
    }
    for(const a of areas)if(a.kind==='water'){
      stroke(g,a.path,'#718758',3);stroke(g,a.path,'#d4d891',1.9)
      fill(g,a.path,'#69ada4')
      g.save();g.clip()
      for(let j=0;j<520;j++){
        g.fillStyle=j%2?'#c4e4bd99':'#428a864a'
        g.fillRect(115+rand()*208,436+rand()*110,1+rand()*5,.65)
      }
      g.restore()
    }
    for(const l of lines){
      if(l.kind==='stream'){
        stroke(g,l.path,'#618963',4);stroke(g,l.path,'#7bb8a1',2.7)
      }else if(l.kind==='embankment'){
        stroke(g,l.path,'#53753358',5)
        stroke(g,l.path,'#dce692ac',2.5)
      }
    }
    for(const a of areas)if(a.kind==='parking')fill(g,a.path,'#c9c1a8')
    for(const r of paths)stroke(g,r.path,'#857850a8',width[r.kind]+1.9)
    for(const r of paths){
      const lane=['walk','path','steps'].includes(r.kind)
      stroke(g,r.path,lane?'#fff2cf':'#ded5ba',width[r.kind])
      if(r.kind==='steps'){
        g.setLineDash([.6,1.15]);stroke(g,r.path,'#ae9978',width.steps);g.setLineDash([])
      }
    }
    const faces=[],trees=[]
    const triangle=(a,b,c,color)=>faces.push([a,b,c,color])
    // Small neighbouring buildings based on mapped footprints. Raise the
    // eaves from the highest corner to keep walls embedded on tilted land.
    for(const p of buildings){
      const ring=p.slice(0,-1),len=ring.length
      if(len<3)continue
      const x=ring.reduce((s,q)=>s+q[0],0)/len,n=ring.reduce((s,q)=>s+q[1],0)/len
      if(x>440&&x<466&&n>387&&n<403)continue
      const z=max(...ring.map(q=>h(...q)))+4.5
      const peak=[x,n,z+2.9]
      fill(g,ring.map(([x,n])=>[x+4,n-3]),'#3947285e')
      for(let i=0;i<len;i++){
        const a=ring[i],b=ring[(i+1)%len],u=[...a,z],v=[...b,z]
        const l=[...a,h(...a)-1.2],r=[...b,h(...b)-1.2]
        const color=(b[0]-a[0])+(b[1]-a[1])>0
        triangle(l,u,v,color?'#f0e2be':'#b59d79');triangle(l,r,v,color?'#f0e2be':'#b59d79')
        triangle(u,v,peak,color?'#8a8f84':'#5b6666')
      }
    }
    shinpuShrine({height:h,triangle})
    const shade=canvas(80,80),gradient=shade.createRadialGradient(40,40,0,40,40,40)
    gradient.addColorStop(0,'#123e24a8');gradient.addColorStop(.54,'#123e245a');gradient.addColorStop(1,'#143f2400')
    shade.fillStyle=gradient;shade.fillRect(0,0,80,80)
    function shadow(x,n,w){g.drawImage(shade.canvas,x-w*.43,n-w*.57,w*1.27,w)}
    shadow(456,395,34);shadow(447,395,22);shadow(579,412,12)
    // Jittered sampling is deterministic. Density comes from the orthoimage
    // and mapped wooded areas. Reserve space for paths, earthworks and pins.
    for(let n=8;n<598;n+=11)for(let x=8;x<798;x+=11){
      const a=round(x+rand()*9-4.5),b=round(n+rand()*9-4.5)
      if(a<4||a>796||b<4||b>596)continue
      const j=b*800+a,t=forest[j]
      const size=11+rand()*9
      const chance=clamp(t*1.22-.19)*clamp(1.5-rough[j]*1.14)
      if(exclude[j*4+3]||rand()>chance)continue
      const blossom=rand()<.14&&rough[j]<.4
      const slot=(blossom?7:floor(rand()*7))+8*floor(rand()*4)
      trees.push([a,b,h(a,b),size,slot]);shadow(a,b,size)
    }
    return {grid,trees,faces,img:g.canvas}
  }
  // Distances to 5 m isolines measured on the same two triangles as the DEM.
  function drawContours(grid,k,img){
    const g=canvas(1600,1200)
    g.drawImage(img,0,0)
    const p=g.getImageData(0,0,1600,1200),w=800*k+1
    for(let j=0;j<1200;j++)for(let i=0;i<1600;i++){
      const x=(i+.5)*k/2,y=(j+.5)*k/2,a=floor(x),b=floor(y),u=x-a,v=y-b,t=b*w+a
      const h=grid[t],e=grid[t+1],n=grid[t+w],d=grid[t+w+1]
      const z=396.5+(u+v<=1?h+(e-h)*u+(n-h)*v:d+(n-d)*(1-u)+(e-d)*(1-v))
      const iso=round(z/5),range=Math.abs(iso*5-z)
      const slope=hypot(e-h+d-n,n-h+d-e)*.5*k
      const factor=max(0,1-range/max(.005,slope*(iso%5?.66:1.28)))*(iso%5?.46:.72)
      const idx=(j*1600+i)*4
      for(let a=0;a<3;a++)p.data[idx+a]+=(55-p.data[idx+a])*factor
    }
    g.putImageData(p,0,0);return g.canvas
  }
}

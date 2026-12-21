// Eight crown types × four silhouettes, rooted at (64,119) in each 128 px tile.
// The seed belongs to the individual tree so its shape survives a season change.
window.shinpuCanopy=function(season){
  const atlas=document.createElement('canvas')
  atlas.width=1024;atlas.height=512
  const g=atlas.getContext('2d'),tau=Math.PI*2
  const colours={
    spring:['27634a','26745a','508957','6d9c4d','9bbe4d','acc94f','80ad4a','f5b8bf'],
    summer:['1d503e','1f634b','317654','418047','6c9e49','83ab43','508e41','629b4b'],
    autumn:['24543d','336a54','578347','a79c32','d67c27','edb334','d35424','bc4132'],
    winter:['234e43','3c6658','577d69','8d7654','a07d4b','94965b','917354','977258']
  }
  const palette=colours[season]||colours.spring
  g.lineCap='round'
  for(let col=0;col<8;col++)for(let row=0;row<4;row++){
    let seed=70123+1399*row+5167*col
    const rand=()=>((seed=seed*16807%2147483647)/2147483647)
    const bare=season==='winter'&&(col===3||col===6)
    const rgb=palette[col].match(/../g).map(s=>parseInt(s,16))
    // A cool dark underside, with warm sunlight from the upper left.
    const ramp=Array.from({length:81},(_,i)=>{
      const mix=i/40-1,target=mix>0?[255,252,col===7&&season==='spring'?250:194]:[15,39,35]
      return 'rgb('+rgb.map((v,j)=>Math.round(v+(target[j]-v)*Math.abs(mix))).join(',')+')'
    })
    const tone=t=>ramp[Math.max(0,Math.min(80,40+Math.round(t*40)))]
    g.save()
    g.translate(col*128+64,row*128)
    g.beginPath();g.rect(-60,4,120,119);g.clip()

    // A forked trunk, exposed in winter. Small twigs occupy the same space
    // as the broadleaf crown, while evergreens keep their narrower silhouette.
    function branch(x,y,length,angle,width,depth){
      const X=x+Math.sin(angle)*length,Y=y-Math.cos(angle)*length
      g.beginPath();g.moveTo(x,y);g.lineTo(X,Y)
      g.lineWidth=width;g.strokeStyle=depth>1?'#554336':'#79634a';g.stroke()
      if(depth>0)for(const side of [-1,1]){
        const a=angle*.76+side*(.31+rand()*.46)
        branch(X,Y,length*(.64+rand()*.18),a,width*.73,depth-1)
      }
    }
    if(bare)g.scale(.81,1)
    branch(0,117,24,rand()*.2-.1,4.7,bare?7:3)
    if(bare){
      for(const side of [-1,1])branch(0,90,26,side*.96,3.2,5)
      g.restore();continue
    }
    // Scalloped clumps overlap like washes of colour. Group the leaf flecks
    // by shade to keep the atlas cheap to regenerate on a phone.
    function clump(x,y,r,light){
      const grad=g.createLinearGradient(x-r*.55,y-r*.84,x+r*.55,y+r*.84)
      grad.addColorStop(0,tone(light+.38))
      grad.addColorStop(.47,tone(light+.04))
      grad.addColorStop(1,tone(light-.42))
      g.fillStyle=grad;g.beginPath();g.arc(x,y,r*.87,0,tau)
      for(let i=0;i<10;i++){
        const angle=tau*(i+rand()*.6)/10
        const px=x+r*.74*Math.cos(angle),py=y+r*.74*Math.sin(angle)
        const size=r*(.18+rand()*.18)
        g.moveTo(px+size,py);g.arc(px,py,size,0,tau)
      }
      g.fill()
      g.globalAlpha=.52
      for(const shade of [-.21,.12,.4,.6]){
        g.fillStyle=tone(light+shade);g.beginPath()
        for(let i=0;i<6;i++){
          const a=tau*rand(),d=r*.73*Math.sqrt(rand())
          const px=x+d*Math.cos(a)-shade*r*.32,py=y+d*Math.sin(a)-shade*r*.63
          const size=r*(.04+rand()*.1)
          g.moveTo(px+size,py);g.arc(px,py,size,0,tau)
        }
        g.fill()
      }
      g.globalAlpha=1
    }
    if(col===0){
      // A tall cedar, tiered from the widest boughs towards the tip.
      for(let i=0;i<7;i++){
        const r=19-i*2
        for(const side of [1,-1,0])
          clump(side*(r*1.1+rand()*3),91-i*12+Math.abs(side)*5+rand()*3,r,.035*i-side*.13-.15)
      }
    }else{
      const rx=(col===5?23:31)+rand()*4,ry=(col===1?21:26)+rand()*4
      const cx=rand()*7-3.5,cy=55+rand()*5
      g.fillStyle=tone(-.59);g.beginPath();g.ellipse(cx,cy,rx+8,ry+8,0,0,tau);g.fill()
      for(let i=0;i<17;i++){
        const a=i*2.4+row,d=i<11?.88+rand()*.21:rand()*.68
        const x=rx*d*Math.cos(a),y=ry*d*Math.sin(a)
        clump(cx+x,cy+y,15+rand()*8,-x*.005-y*.009+rand()*.13-.07)
      }
    }
    g.restore()
  }
  return atlas
}

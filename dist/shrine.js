// Miniature landmarks on the present-day approach. Locations and proportions
// are illustrative. Arguments and output use east, north, height in metres.
window.shinpuShrine=function({height,triangle}){
  const stone=['#c8c4b1','#a99e8a','#887f70'],wood=['#d49356','#a75832','#723822']
  const cream=['#ffebbe','#f8deb1','#d6bc92'],dark=['#815139','#58382c','#422f29']
  const copper=['#86afa0','#568980','#3d6564'],ridge=['#536f6b','#354f50','#223c42']
  const red=['#ff8145','#e64322','#a72417']
  // Set the foundation below the floor to meet the slope on all sides.
  function frame(x,n,slope=0){
    const h=height(x,n)
    const p=(u,v,z)=>[x+u-slope*v,n+v+slope*u,h+z]
    function face(a,b,c,d,color){
      triangle(a,b,c,color)
      triangle(a,c,d,color)
    }
    function box(u,v,b,w,l,t,colors){
      const corners=z=>[p(u-w/2,v-l/2,z),p(u+w/2,v-l/2,z),p(u+w/2,v+l/2,z),p(u-w/2,v+l/2,z)]
      const a=corners(b),d=corners(t)
      face(...d,colors[0])
      for(let i=0;i<4;i++){
        const j=(i+1)%4
        face(a[i],a[j],d[j],d[i],colors[i<2?2:1])
      }
    }
    return {p,face,box}
  }
  function hall(x,main){
    const {p,face,box}=frame(x,395)
    const w=main?5.8:4.55,l=main?8:5.4,eave=main?6.1:6.7
    box(0,0,-1.8,w*1.84,l*1.82,1,stone)
    box(0,0,1,w*1.76,l*1.74,1.55,dark)
    box(0,0,1.55,w*1.33,l*1.34,eave,cream)
    for(const u of [-1,1])for(const v of [-1,-.34,.34,1]){
      box(u*w*.69,v*l*.69,1.55,.52,.52,eave,wood)
    }
    box(0,0,1.58,w*1.39,l*1.4,2.4,wood)
    box(0,0,eave-1.1,w*1.5,l*1.49,eave,dark)
    box(w*.68,0,1.55,.36,l*.4,eave-.9,dark)
    box(w*.72,0,1.55,.09,.17,eave-.9,wood)
    // Sloping copper panels with rising corners and a short gable above each hip.
    const span=l-w*.48,peak=eave+w*.76
    for(const side of [-1,1]){
      const edge=(t,z)=>p(side*w,t*l,eave+.63*t*t+z)
      const mid=t=>p(side*w*.52,t*span,eave+w*.23+.2*t*t)
      for(let i=-4;i<4;i++){
        const a=i/4,b=(i+1)/4
        face(edge(a,0),edge(b,0),mid(b),mid(a),side<0?'#87afa1':'#59877c')
        face(mid(a),mid(b),p(0,b*span,peak),p(0,a*span,peak),side<0?'#729e94':'#406e6b')
        face(edge(a,-.52),edge(b,-.52),edge(b,0),edge(a,0),ridge[2])
        face(edge(a,-.52),edge(b,-.52),p(0,b*span,eave),p(0,a*span,eave),dark[2])
        const end=(t,z)=>p(t*w,side*l,eave+.63*t*t+z)
        face(end(a,0),end(b,0),p(b*w*.52,side*span,eave+w*.23+.2),
          p(a*w*.52,side*span,eave+w*.23+.2),side>0?copper[0]:copper[1])
        face(end(a,-.52),end(b,-.52),end(b,0),end(a,0),ridge[2])
        face(end(a,-.52),end(b,-.52),p(b*w*.52,side*span,eave),p(a*w*.52,side*span,eave),dark[2])
      }
      triangle(p(0,side*span,peak),p(w*.52,side*span,eave+w*.23+.2),
        p(-w*.52,side*span,eave+w*.23+.2),dark[0])
    }
    box(0,0,peak-.26,.67,2*span+.9,peak+.43,ridge)
    if(!main)return
    // The curved canopy projects east, over the entrance steps.
    for(let i=0;i<5;i++)box(8.8-i*.65,0,-1,.7,5,-.25+i*.43,stone)
    for(const side of [-1,1])box(7.15,side*2.25,-.65,.54,.54,5.6,wood)
    box(7.15,0,4.75,.79,6,5.3,dark)
    const arch=(u,v,z=0)=>p(u,v,5.25+.45*(8-u)+1.3*Math.exp(-v*v*.44)+z)
    for(let i=-6;i<6;i++){
      const a=i*.55,b=a+.55
      face(arch(2,a),arch(2,b),arch(8,b),arch(8,a),copper[i<0?1:2])
      face(arch(8,a),arch(8,b),arch(8,b,-.38),arch(8,a,-.38),wood[0])
      face(arch(2,a,-.38),arch(2,b,-.38),arch(8,b,-.38),arch(8,a,-.38),dark[2])
    }
  }
  hall(445,false)
  hall(456,true)
  const {p,box,face}=frame(579,412,.14)
  for(const v of [-4.1,4.1]){
    box(0,v,-1,1.8,1.8,.65,stone)
    box(0,v,.65,1.17,1.17,9.06,red)
    box(0,v,8.58,1.56,1.62,9.15,dark)
    for(const side of [-1,1]){
      box(side*1.82,v,-1.1,.59,.59,4.2,red)
      box(side*1.82,v,4.2,.78,.78,4.5,ridge)
    }
    box(0,v,3.42,5,.52,3.92,red)
  }
  box(0,0,6.27,.72,11.58,7.05,red)
  box(0,0,7.02,.95,1.43,9.23,wood)
  box(.5,0,7.15,.07,1.07,8.92,ridge)
  for(let i=-4;i<4;i++){
    const cap=(side,t,z)=>p(side,t*6.75,9.1+.86*t*t+z)
    const a=i/4,b=a+.25
    for(const side of [-1,1]){
      face(cap(side*.7,a,-.42),cap(side*.7,b,-.42),cap(side*.7,b,.25),cap(side*.7,a,.25),red[1])
      face(cap(side*.9,a,.25),cap(side*.9,b,.25),cap(side*.9,b,.65),cap(side*.9,a,.65),ridge[2])
    }
    face(cap(-.9,a,.65),cap(.9,a,.65),cap(.9,b,.65),cap(-.9,b,.65),ridge[1])
    face(cap(-.9,a,.25),cap(.9,a,.25),cap(.9,b,.25),cap(-.9,b,.25),ridge[2])
    face(cap(-.7,a,-.42),cap(.7,a,-.42),cap(.7,b,-.42),cap(-.7,b,-.42),red[2])
  }
}

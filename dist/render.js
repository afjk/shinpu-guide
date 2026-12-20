// All coordinates are in metres, Y up, -Z north. Grid row 0 is the south edge.
function groundRenderer(canvas){
 const gl=canvas.getContext('webgl2',{antialias:true,alpha:true})
 if(!gl)return softwareRenderer(canvas)
 const prog=gl.createProgram()
 function add(kind,src){
  const s=gl.createShader(kind);gl.shaderSource(s,src);gl.compileShader(s)
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s))
  gl.attachShader(prog,s)
 }
 add(gl.VERTEX_SHADER,`#version 300 es
 precision highp float;
 uniform highp sampler2D elevation;
 uniform vec4 angle;
 uniform vec3 center;
 uniform vec2 scale;
 uniform int k;
 out vec2 uv;
 out float light;
 flat out float side;
 float heightAt(ivec2 xy) {
   return texelFetch(elevation,clamp(xy,ivec2(0),ivec2(800,600)*k),0).r;
 }
 void main(){
   int w=800*k+1; int ix=gl_VertexID%(w*(600*k+1));
   ivec2 grid=ivec2(ix%w,ix/w);
   vec2 pos=vec2(grid)/float(k);
   uv=pos/vec2(800.,600.);
   bool skirt=gl_VertexID!=ix;
   float h=skirt ? -10. : heightAt(grid);
   vec3 a=vec3(pos.x,h,-pos.y)-center;
   float d=angle.x*a.x+angle.y*a.z;
   gl_Position=vec4(scale.x*(angle.y*a.x-angle.x*a.z),scale.y*(angle.w*a.y-angle.z*d)-.02,-(d*angle.w+a.y*angle.z)/1400.,1.);
   vec2 delta=vec2(heightAt(grid+ivec2(k,0))-heightAt(grid-ivec2(k,0)), heightAt(grid+ivec2(0,k))-heightAt(grid-ivec2(0,k)))*.5;
   light=clamp(.49+.63*dot(normalize(vec3(-delta,1.)),normalize(vec3(-.58,.42,1.))),.46,1.19);
   side=skirt ? 1. : 0.;
 }`)
 add(gl.FRAGMENT_SHADER,`#version 300 es
 precision highp float;
 uniform sampler2D surface;
 uniform bool wall;
 uniform bool photo;
 in vec2 uv;
 in float light;
 out vec4 color;
 void main(){
   vec3 c=texture(surface,uv).rgb;
   color=vec4(wall ? vec3(.49,.42,.31)*(.88+.13*light) : c*light*(photo?1.15:1.),1.);
 }`)
 gl.linkProgram(prog)
 if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog))
 gl.useProgram(prog);gl.enable(gl.DEPTH_TEST)
 const loc=n=>gl.getUniformLocation(prog,n)
 function texture(id,name,filter){
   gl.activeTexture(gl.TEXTURE0+id);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter)
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter===gl.NEAREST?filter:gl.LINEAR)
   gl.uniform1i(loc(name),id)
 }
 texture(0,'elevation',gl.NEAREST);texture(1,'surface',gl.LINEAR_MIPMAP_LINEAR)
 let k=0,grid,tex
 const buffers=new Map()
 function geometry(step){
   if(buffers.has(step))return buffers.get(step)
   const nx=800*k,ny=600*k,w=nx+1,count=w*(ny+1)
   const idx=new Uint32Array(ny/step*(2*(nx/step+1)+1)+4*(nx+ny)+12)
   let n=0
   // Front-to-back row strips use exactly the same diagonal as the source glTF.
   for(let j=0;j<ny;j+=step){
    for(let i=0;i<=nx;i+=step){idx[n++]=j*w+i;idx[n++]=(j+step)*w+i}
    idx[n++]=0xffffffff
   }
   let top=n
   for(let [p,d,len] of [[0,1,nx],[ny*w,1,nx],[0,w,ny],[nx,w,ny]]){
     for(let i=0;i<=len;i++){idx[n++]=p;idx[n++]=p+count;p+=d}
     idx[n++]=0xffffffff
   }
   const b=gl.createBuffer()
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,b);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,idx,gl.STATIC_DRAW)
   const geo={b,top,walls:n-top};buffers.set(step,geo);return geo
 }
 return (d,v,W,H,S,fast)=>{
   if(grid!==d.grid){
    for(let geo of buffers.values())gl.deleteBuffer(geo.b)
    buffers.clear();grid=d.grid;k=d.k
    gl.activeTexture(gl.TEXTURE0);gl.texImage2D(gl.TEXTURE_2D,0,gl.R32F,800*k+1,600*k+1,0,gl.RED,gl.FLOAT,grid)
    gl.uniform1i(loc('k'),k)
   }
   if(tex!==d.img){
    tex=d.img;gl.activeTexture(gl.TEXTURE1);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,tex)
    gl.generateMipmap(gl.TEXTURE_2D)
   }
   const geo=geometry(fast&&S<4?k*2:1)
   gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
   gl.uniform4f(loc('angle'),Math.sin(v.yaw),Math.cos(v.yaw),Math.sin(v.tilt),Math.cos(v.tilt))
   gl.uniform2f(loc('scale'),2*S/W,2*S/H);gl.uniform3f(loc('center'),v.x,v.h,v.z)
   gl.uniform1i(loc('photo'),d.photo);gl.uniform1i(loc('wall'),0)
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,geo.b)
   gl.drawElements(gl.TRIANGLE_STRIP,geo.top,gl.UNSIGNED_INT,0)
   gl.uniform1i(loc('wall'),1);gl.drawElements(gl.TRIANGLE_STRIP,geo.walls,gl.UNSIGNED_INT,geo.top*4)
 }
}

// Orthographic scan conversion for browsers without WebGL2. Render front
// to back along each screen column, clipping hidden spans at the skyline.
function softwareRenderer(canvas){
 const ctx=canvas.getContext('2d'),buf=document.createElement('canvas'),scratch=buf.getContext('2d',{willReadFrequently:true})
 const {cos,sin,max,min,ceil,floor,abs}=Math
 let old,rgba,tw,th,pixels
 return ({grid,k,img,photo},v,W,H,S,fast)=>{
   if(old!==img){
    old=img;tw=buf.width=img.naturalWidth;th=buf.height=img.naturalHeight
    scratch.drawImage(img,0,0);rgba=scratch.getImageData(0,0,tw,th).data;buf.width=1;buf.height=1
   }
   const scale=fast?min(.8,650/W):min(canvas.width/W,1700/W)
   const w=max(1,Math.round(W*scale)),h=max(1,Math.round(H*scale))
   if(!pixels||pixels.width!==w||pixels.height!==h){pixels=ctx.createImageData(w,h);canvas.width=w;canvas.height=h}
   const out=pixels.data;out.fill(0)
   const cy=cos(v.yaw),sy=sin(v.yaw),ct=cos(v.tilt),st=sin(v.tilt)
   const s=S*scale,n=800*k+1,du=(abs(sy)<1e-8?1e8:1/sy),dv=(abs(cy)<1e-8?1e8:1/cy)
   const inc=(fast?1.12:.57)/s
   for(let px=0;px<w;px++){
    const u=(px+.5-w/2)/s,x0=v.x+cy*u,z0=v.z-sy*u
    const ax=-x0*du,bx=(800-x0)*du,az=-z0*dv,bz=(-600-z0)*dv
    const start=min(max(ax,bx),max(az,bz),((h*.5)/s+(131-v.h)*ct)/st+inc)
    const end=max(min(ax,bx),min(az,bz),(-h*.52/s+(-10-v.h)*ct)/st-inc)
    if(start<end)continue
    let last=min(h,ceil(h*.51+s*(st*start+ct*(10+v.h))))
    let edge=true
    for(let d=start;d>=end&&last>0;d-=inc){
     const x=min(800*k-.0001,max(0,(x0+sy*d)*k)),r=min(600*k-.0001,max(0,-(z0+cy*d)*k))
     const ix=floor(x),ir=floor(r),i=ir*n+ix,fx=x-ix,fy=r-ir
     const a=grid[i],b=grid[i+1],c=grid[i+n],e=grid[i+n+1]
     const y=fx+fy<=1?a+(b-a)*fx+(c-a)*fy:e+(c-e)*(1-fx)+(b-e)*(1-fy)
     const top=max(0,ceil(h*.51+s*(st*d-ct*(y-v.h))))
     if(top<last){
       const z=(floor(r*th/(600*k))*tw+floor(x*tw/(800*k)))*4
       const dx=(b-a+c*-1+e)*k*.5,dy=(c-a+e-b)*k*.5
       const f=(photo?1.15:1)*max(.46,min(1.19,.49+.51*(1+.58*dx-.42*dy)/Math.sqrt(1+dx*dx+dy*dy)))
       for(let j=top,p=(top*w+px)*4;j<last;j++,p+=w*4){
         if(edge&&j>top){out[p]=129;out[p+1]=111;out[p+2]=83}
         else{out[p]=rgba[z]*f;out[p+1]=rgba[z+1]*f;out[p+2]=rgba[z+2]*f}
         out[p+3]=255
       }
       last=top
     }
     edge=false
    }
   }
   ctx.putImageData(pixels,0,0)
 }
}

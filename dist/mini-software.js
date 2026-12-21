// Only the illustrated view needs a depth buffer. Larger values are closer
// to the camera, matching the orthographic terrain pass in render.js.
window.shinpuMiniSoftware=function(){
  let atlas,leaves
  const {min,max,ceil,floor,cos,sin}=Math
  return function({faces,trees,atlas:sheet},out,depth,v,w,h,s){
    if(sheet!==atlas){
      leaves=sheet.getContext('2d').getImageData(0,0,sheet.width,sheet.height).data
      atlas=sheet
    }
    const cy=cos(v.yaw),sy=sin(v.yaw),ct=cos(v.tilt),st=sin(v.tilt)
    function project([x,n,y]){
      const dx=x-v.x,dz=-n-v.z,dy=y-v.h,d=sy*dx+cy*dz
      return [w*.5+s*(cy*dx-sy*dz),h*.51+s*(st*d-ct*dy),ct*d+st*dy]
    }
    // The shrine and torii use small flat-colour triangles. Test depth at
    // each pixel so a roof can obscure the posts even from a low viewpoint.
    for(const [a,b,c,hex] of faces){
      const [x0,y0,z0]=project(a),[x1,y1,z1]=project(b),[x2,y2,z2]=project(c)
      const left=max(0,floor(min(x0,x1,x2))),right=min(w,ceil(max(x0,x1,x2)))
      const top=max(0,floor(min(y0,y1,y2))),bottom=min(h,ceil(max(y0,y1,y2)))
      if(left>=right||top>=bottom)continue
      const det=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2)
      if(Math.abs(det)<1e-6)continue
      const rgb=parseInt(hex.slice(1),16)
      for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
        const dx=x+.5-x2,dy=y+.5-y2
        const u=((y1-y2)*dx+(x2-x1)*dy)/det
        const t=((y2-y0)*dx+(x0-x2)*dy)/det
        if(u<0||t<0||u+t>1)continue
        const i=y*w+x,z=z2+u*(z0-z2)+t*(z1-z2)
        if(depth[i]>=z)continue
        depth[i]=z
        out[i*4]=rgb>>16;out[i*4+1]=(rgb>>8)&255;out[i*4+2]=rgb&255;out[i*4+3]=255
      }
    }
    for(const [x,n,height,width,slot] of trees){
      const [cx,cy,z]=project([x,n,height+width*.42])
      const size=width*s,x0=cx-size/2,y0=cy-size/2
      const left=max(0,ceil(x0-.5)),right=min(w,ceil(x0+size-.5))
      const top=max(0,ceil(y0-.5)),bottom=min(h,ceil(y0+size-.5))
      if(left>=right||top>=bottom)continue
      const step=128/size,ax=128*(slot%8),ay=128*floor(slot/8)
      for(let py=top;py<bottom;py++){
        const row=(ay+floor((py+.5-y0)*step))*atlas.width+ax
        for(let px=left,i=py*w+left;px<right;px++,i++){
          if(depth[i]>=z)continue
          const j=(row+floor((px+.5-x0)*step))*4
          if(leaves[j+3]<90)continue
          depth[i]=z
          out[4*i]=leaves[j];out[4*i+1]=leaves[j+1];out[4*i+2]=leaves[j+2];out[4*i+3]=255
        }
      }
    }
  }
}

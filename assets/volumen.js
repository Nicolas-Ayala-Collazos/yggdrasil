/* Geometry, camera and two local rendering backends. World coordinates are shared
   by the GPU, CPU fallback and interactive markers, never projected from a bitmap. */
const YggVolume=(()=>{
  const {sin,cos,abs,PI,sqrt,min,max,pow,floor}=Math;
  const TAU=2*PI, phi=2.39996323;
  const amber=[1,.48,.125], straw=[1,.83,.51], aqua=[.14,.85,.79], mint=[.17,1,.63],
        azure=[.24,.57,1], cold=[.62,.83,1], ivory=[1,.97,.8];
  const plus=(p,q)=>[p[0]+q[0],p[1]+q[1],p[2]+q[2]];
  const diff=(p,q)=>[p[0]-q[0],p[1]-q[1],p[2]-q[2]];
  const times=(p,s)=>[p[0]*s,p[1]*s,p[2]*s];
  const mix=(p,q,f)=>plus(p,times(diff(q,p),f));
  const radial=(a,r,y)=>[cos(a)*r,y,sin(a)*r];
  const bezier=(a,b,c,d,f)=>{
    const u=1-f;
    return a.map((v,k)=>u*u*u*v+3*u*u*f*b[k]+3*u*f*f*c[k]+f*f*f*d[k]);
  };
  function geometry(route,tree){
    const lines=[],stars=[],markers=[];
    let seed=tree?7021:19169;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const value=(l,r)=>l+rand()*(r-l);
    const fuzz=r=>[value(-r,r),value(-r,r),value(-r,r)];
    const put=(buf,p,c,a,size,born,group,type)=>buf.push(p[0],p[1],p[2],c[0],c[1],c[2],a,size,born,group,type);
    const particle=(p,c,a,size,born=-2,group=-4,kind=1)=>put(stars,p,c,a,size,born,group,kind);
    const segment=(p,q,c,a,born=-2,group=-4,next=born)=>{
      put(lines,p,c,a,0,born,group,0);put(lines,q,c,a,0,next,group,0);
    };
    const arc=(fn,steps,c,a,group=-4,begin=-2,end=begin)=>{
      let last=fn(0);
      for(let i=1;i<=steps;i++){
        const t=i/steps,pt=fn(t);
        segment(last,pt,c,a,begin+(end-begin)*(i-1)/steps,group,begin+(end-begin)*t);
        last=pt;
      }
    };
    const total=route.length;
    const ratio=i=>total===1?.5:i/(total-1);
    const axis=t=>tree
      ?[.135*sin(9*t-.4)+.052*sin(20*t),-1.27+2.75*t,.22*sin(8*t+.8)]
      :[-3.18+6.36*t,.165*sin(t*10)+.13*cos(t*4),.49*sin(t*6.5-.5)];
    const around=(p,theta,r)=>plus(p,tree?radial(theta,r,0):[0,cos(theta)*r,sin(theta)*r]);
    // A distant star shell gives parallax as the camera orbits or enters a branch.
    for(let i=0;i<14500;i++){
      const y=value(-1,1),r=value(9.8,41);
      const p=radial(rand()*TAU,r*sqrt(1-y*y),y*r);
      const c=i%8===0?straw:i%3?cold:aqua;
      const bright=pow(rand(),8);
      particle(p,c,value(.12,.64),value(.65,1.95)+bright*2.55,-2,-5,2);
      if(bright>.87)particle(p,c,.16,9+bright*7,-2,-5,1);
    }
    // Reference rings are on the horizontal plane, independent of camera rotation.
    if(tree){
      for(const r of [.55,1.3,1.42,1.95,2.35,2.42,2.87]){
        arc(t=>radial(t*TAU,r,-1.69),190,r<1.6?amber:aqua,.115);
        for(let k=0;k<120;k++){
          if(k%5&&r!==2.42)continue;
          const a=TAU*k/120;
          segment(radial(a,r,-1.69),radial(a,r+(k%5?.027:.075),-1.69),aqua,k%5?.22:.4);
        }
      }
      const base=axis(0);
      for(let j=0;j<86;j++){
        const a=j*phi,r=value(.58,2.88),fall=value(-1.81,-1.55),sway=value(-.5,.5);
        const q=radial(a,r,fall),b=radial(a+sway,.22,-1.56),c=radial(a-sway,r*.41,value(-1.76,-1.4));
        const root=t=>bezier(base,b,c,q,t),col=j%7===0?aqua:j%3?amber:straw;
        arc(root,30,col,value(.1,.57));
        for(let k=0;k<5;k++){
          const p=root(value(.18,.79)),x=plus(p,radial(a+value(-.8,.8),r*.18,value(-.2,.08)));
          const y=plus(x,radial(a+value(-.6,.6),r*.12,value(-.12,.06)));
          arc(t=>bezier(p,mix(p,x,.3),x,y,t),7,col,.105);
        }
        for(let k=0;k<28;k++){
          const t=rand();
          particle(plus(root(t),fuzz(.04)),col,.72,value(.4,2.1));
          if(k%6===0)particle(root(t),col,.06,19);
        }
      }
      particle(base,amber,.37,150);
    }else{
      for(let k=0;k<6;k++){
        const x=-3.35+k*1.34;
        arc(t=>[x,cos(t*TAU)*1.61,sin(t*TAU)*1.61],116,azure,.09);
      }
      for(const sign of [-1,1]){
        const t=sign>0?1:0,p=axis(t);
        for(let j=0;j<16;j++){
          const angle=rand()*TAU;
          arc(x=>around(plus(p,[sign*x*1.32,0,0]),angle+3*x,.2*x),20,amber,.09,-3,sign<0?-2:total-1);
        }
      }
    }
    // A braiding of continuous 3D filaments surrounds the selected route.
    const span=max(1,total-1);
    const when=t=>total===1?0:floor(t*span)+.69+(t*span%1)*.31;
    const steps=max(120,total*6);
    for(let j=0;j<41;j++){
      const f=value(6,20),angle=rand()*TAU,amp=(j===0?0:pow(rand(),1.4)*.14);
      const col=j%11===3?mint:j%3?amber:straw;
      const point=t=>around(axis(t),angle+f*t+.7*sin(12*t+angle),amp*(1+.35*cos(t*17-angle)));
      let p=point(0);
      for(let k=1;k<=steps;k++){
        const t=k/steps,q=point(t);
        const born=total===1?0:when((k-.5)/steps);
        segment(p,q,col,j===0?.98:.22,born,-3);
        if(j%9===0)particle(q,col,.065,24,born,-3);
        if(rand()<.32)particle(plus(q,fuzz(.045)),col,.73,value(.5,2.8),born,-3);
        p=q;
      }
    }
    // Each actual restriction alone can originate an interactive alternate family.
    let branch=0;
    for(const [i,item] of route.entries()){
      const t=ratio(i),p=axis(t);
      markers.push({p,i,alt:false});
      particle(p,straw,.26,36,i,-3);
      if(!item.alt)continue;
      const theta=.36+phi*branch++;
      const hue=item.alt.opt.accion==="Aceptar"?aqua:azure;
      const col=branch%4? hue:mint;
      const r=2.91*pow(1.04-.89*t,.41);
      const target=tree?radial(theta,r,.26+1.32*t+.15*cos(2*theta))
        :plus(p,[.56-.32*t,1.49*cos(theta),1.75*sin(theta)]);
      const b=tree?plus(p,radial(theta-.5,.28,.62*(target[1]-p[1]))):plus(p,[.39,.08*cos(theta),.19*sin(theta)]);
      const c=tree?radial(theta+.14,r*.57,target[1]-.29+.23*sin(theta*3))
        :plus(target,[-.24,-.56*cos(theta+.45),-.57*sin(theta+.45)]);
      const anchor=x=>bezier(p,b,c,target,x);
      const light=i+.04;
      markers.push({p:target,i,alt:true,col});
      const density=total>42?5:15;
      for(let k=0;k<density;k++){
        const a=rand()*TAU,v=value(4,15),amp=k?value(.009,.14):0;
        const cord=x=>around(anchor(x),a+x*v,sin(x*PI)*amp);
        arc(cord,33,col,k?.22:.9,i,light,light+.36);
        for(let l=0;l<12;l++){
          const x=rand(),q=cord(x);
          particle(plus(q,fuzz(.055)),col,value(.28,.93),value(.45,2.4),light+x*.36,i);
          if(k%4===0)particle(q,col,.065,20,light+x*.36,i);
        }
      }
      // Recursively fork decorative veins around each family; no extra decision IDs.
      function frond(start,direction,depth,birth){
        const tip=plus(start,direction);
        const joint=plus(mix(start,tip,.5),fuzz(.029));
        segment(start,joint,col,.12+.04*depth,birth,i,birth+.01);
        segment(joint,tip,col,.12+.04*depth,birth+.01,i,birth+.02);
        if(depth>0){
          const nudge=fuzz(.045+depth*.02);
          frond(tip,plus(times(direction,.61),nudge),depth-1,birth+.02);
          frond(tip,diff(times(direction,.57),nudge),depth-1,birth+.02);
        }else{
          particle(tip,col,value(.25,.94),value(.9,3.2),birth+.02,i);
          if(rand()<.2)particle(tip,col,.115,11,birth+.02,i);
        }
      }
      for(let j=0;j<(total>42?4:12);j++){
        const a=value(.47,.97),start=anchor(a);
        const vec=plus(times(diff(anchor(a+.043),start),1.25),fuzz(.155));
        frond(start,vec,3,light+.36*a);
      }
      particle(target,col,.24,103,i+.4,i);
      particle(target,col,.76,36,i+.4,i);
      particle(target,ivory,1,7,i+.4,i,2);
      const clouds=total>42?45:172;
      for(let j=0;j<clouds;j++){
        const q=plus(target,times(fuzz(.33),pow(rand(),.64)));
        particle(q,j%6?col:cold,value(.2,.86),value(.62,2.7),i+.43+rand()*.12,i);
      }
    }
    return {lines:new Float32Array(lines),stars:new Float32Array(stars),markers,axis};
  }
  function camera(view,width,height,tree){
    const {yaw,pitch,zoom,center}=view;
    const right=[cos(yaw),0,-sin(yaw)],up=[-sin(yaw)*sin(pitch),cos(pitch),-cos(yaw)*sin(pitch)];
    const front=[sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch)];
    const focal=height*1.52;
    const fit=Math.max(6.72, (tree?10.15:11.08)*height/width);
    const distance=fit/zoom;
    function project(p){
      const x=p[0]-center[0],y=p[1]-center[1],z=p[2]-center[2];
      const d=distance-x*front[0]-y*front[1]-z*front[2];
      const size=focal/d;
      return {x:width/2+size*(x*right[0]+z*right[2]),
              y:height/2-size*(x*up[0]+y*up[1]+z*up[2]),d,size};
    }
    return {right,up,front,center,focal,width,height,distance,project};
  }

  const vertex=`#version 300 es
  precision highp float;
  layout(location=0) in vec3 p;
  layout(location=1) in vec4 color;
  layout(location=2) in vec4 info;
  uniform vec3 center, rightAxis, upAxis, front;
  uniform vec4 camera; // distance, focal length, width, height
  uniform vec4 state;  // time, hovered or active family, pixel scale, animation
  out vec4 ink;
  flat out float style;
  void main(){
    vec3 delta=p-center;
    float depth=camera.x-dot(front,delta);
    vec2 xy=vec2(dot(rightAxis,delta),dot(upAxis,delta));
    gl_Position=vec4(xy*2.*camera.y/camera.zw,depth*1.0008-.08,depth);
    float shown=smoothstep(info.y-.015,info.y+.035,state.x);
    float size=info.x;
    float unit=clamp(camera.y/max(depth,.11)/105.,.32,3.6);
    bool backdrop=info.z < -4.5;
    float scale=backdrop?1.:(.23+.77*unit);
    float alpha=shown*color.a;
    if(!backdrop)alpha*=clamp(unit*1.18,.28,1.11)*smoothstep(.15,1.,depth);
    if(info.z==state.y)alpha*=1.95;
    if(info.z>=0. && info.z!=state.y)alpha*=.78;
    if(info.z>=0. && info.w<.5)alpha*=.83+.17*cos(16.*info.y-3.*state.w);
    gl_PointSize=clamp(size*state.z*scale,1.,340.);
    ink=vec4(color.rgb,alpha);style=info.w;
    if(depth<=.045||shown==0.)gl_Position=vec4(-2.,-2.,-2.,1.);
  }`;
  const fragment=`#version 300 es
  precision highp float;
  in vec4 ink;
  flat in float style;
  out vec4 result;
  void main(){
    float gain=1.;
    if(style>.5){
      vec2 d=gl_PointCoord*2.-1.;
      float q=dot(d,d);
      if(q>1.)discard;
      gain=style>1.5?1.-smoothstep(.0,1.,q):exp(-q*5.)*(1.-q);
    }
    result=vec4(ink.rgb,gain*ink.a);
  }`;
  function gpu(canvas){
    const gl=canvas.getContext("webgl2",{alpha:false,antialias:true,depth:false,stencil:false});
    if(!gl)return null;
    const program=gl.createProgram();
    function shader(type,source){
      const s=gl.createShader(type);
      gl.shaderSource(s,source);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(program,s);gl.deleteShader(s);
    }
    shader(gl.VERTEX_SHADER,vertex);shader(gl.FRAGMENT_SHADER,fragment);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const uniforms={};
    for(const name of ["center","rightAxis","upAxis","front","camera","state"])uniforms[name]=gl.getUniformLocation(program,name);
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);
    gl.clearColor(.013,.033,.055,1);
    const buffers=[gl.createBuffer(),gl.createBuffer()];
    const info=gl.getExtension("WEBGL_debug_renderer_info");
    const slow=info&&/SwiftShader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
    let current=null;
    return {name:"WebGL 2",slow,draw(data,cam,time,focus,t,dpr){
      if(gl.isContextLost())return;
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform3fv(uniforms.center,cam.center);
      gl.uniform3fv(uniforms.rightAxis,cam.right);
      gl.uniform3fv(uniforms.upAxis,cam.up);
      gl.uniform3fv(uniforms.front,cam.front);
      gl.uniform4f(uniforms.camera,cam.distance,cam.focal,cam.width,cam.height);
      gl.uniform4f(uniforms.state,time,focus,dpr,t);
      [data.lines,data.stars].forEach((arr,k)=>{
        gl.bindBuffer(gl.ARRAY_BUFFER,buffers[k]);
        if(current!==data)gl.bufferData(gl.ARRAY_BUFFER,arr,gl.STATIC_DRAW);
        [3,4,4].forEach((size,i)=>{
          gl.enableVertexAttribArray(i);
          gl.vertexAttribPointer(i,size,gl.FLOAT,false,44,[0,12,28][i]);
        });
        gl.drawArrays(k?gl.POINTS:gl.LINES,0,arr.length/11);
      });
      current=data;
    }};
  }
  // Fallback still computes true 3D perspective with the same camera and chronology.
  function software(canvas){
    const ctx=canvas.getContext("2d",{alpha:false});
    const glowCache=new Map();
    function colour(data,i){return "rgb("+[3,4,5].map(k=>Math.floor(data[i+k]*255)).join(",")+")";}
    function glow(c){
      if(glowCache.has(c))return glowCache.get(c);
      const src=document.createElement("canvas");src.width=src.height=48;
      const brush=src.getContext("2d"),grad=brush.createRadialGradient(24,24,0,24,24,24);
      grad.addColorStop(0,c);grad.addColorStop(1,c.replace("rgb(","rgba(").replace(")",",0)"));
      brush.fillStyle=grad;brush.fillRect(0,0,48,48);
      glowCache.set(c,src);return src;
    }
    return {name:"Perspectiva CPU",slow:true,draw(data,cam,time,focus,t,dpr){
      const w=cam.width,h=cam.height;
      ctx.setTransform(dpr,0,0,dpr,0,0);
      ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";
      ctx.fillStyle="#040a12";ctx.fillRect(0,0,w,h);ctx.globalCompositeOperation="lighter";
      for(const [kind,arr] of [data.lines,data.stars].entries()){
        const skip=kind?3:1;
        let prev=null;
        for(let i=0;i<arr.length;i+=11*(kind?skip:2)){
          if(arr[i+8]>time)continue;
          const a=cam.project(arr.subarray(i,i+3));
          if(a.d<.25||a.x<-70||a.y<-70||a.x>w+70||a.y>h+70)continue;
          const color=colour(arr,i);
          const alpha=min(1,arr[i+6]*(arr[i+9]===focus?1.75:.8));
          if(kind){
            const width=min(160,arr[i+7]*(arr[i+9]===-5?1:min(2,max(.4,a.size/105))));
            ctx.globalAlpha=alpha;
            if(width>4)ctx.drawImage(glow(color),a.x-width/2,a.y-width/2,width,width);
            else{ctx.fillStyle=color;ctx.fillRect(a.x,a.y,width*.72,width*.72);}
          }else{
            const b=cam.project(arr.subarray(i+11,i+14));
            if(b.d<.25)continue;
            const tag=color+alpha;
            if(prev!==tag){
              if(prev!==null)ctx.stroke();
              ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=.82;ctx.globalAlpha=alpha;
              prev=tag;
            }
            ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
          }
        }
        if(prev!==null)ctx.stroke();
      }
    }};
  }
  return {geometry,camera,gpu,software,mix,plus,diff,times};
})();

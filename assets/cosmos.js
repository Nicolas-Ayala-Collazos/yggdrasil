/* Original generative artwork. A selectable tip represents one sibling family.
   Fine filaments and stars are visual texture, never additional decisions. */
function drawCosmos(canvas, route, at, tree) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return [];
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const g = canvas.getContext("2d", {alpha:false});
  g.scale(dpr, dpr);
  let seed = tree ? 7493 : 8323;
  const rng = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  const rand = (a,b) => a + rng()*(b-a);
  const {sin,cos,PI,pow,min,max,abs,sqrt} = Math;
  const TAU = 2*PI, mobile = w < 550, count = route.length;
  const gold = [255,174,74], sun = [255,230,166], mint = [81,236,184], blue = [85,182,251];
  const rgba = (c, a) => "rgba("+c.join(",")+","+a+")";
  const dot=(x,y,r,c,a=1)=>{
    g.fillStyle=rgba(c,a); g.beginPath(); g.arc(x,y,r,0,TAU); g.fill();
  };
  function glow(x,y,rx,ry,c,a,angle=0) {
    g.save();g.translate(x,y);g.rotate(angle);g.scale(max(.1,rx),max(.1,ry));
    const gradient=g.createRadialGradient(0,0,0,0,0,1);
    gradient.addColorStop(0,rgba(c,a));
    gradient.addColorStop(.27,rgba(c,a*.62));
    gradient.addColorStop(.7,rgba(c,a*.13));
    gradient.addColorStop(1,rgba(c,0));
    g.fillStyle=gradient;g.fillRect(-1,-1,2,2);g.restore();
  }
  function star(x,y,r,c){
    glow(x,y,r*9,r*9,c,.24);
    glow(x,y,r*11,r*.47,c,.8);
    glow(x,y,r*.5,r*6,c,.63);
    dot(x,y,r,c,.95);
  }
  function ring(x,y,r,alpha,colour,dashes=[]){
    g.setLineDash(dashes);g.strokeStyle=rgba(colour,alpha);g.lineWidth=.78;
    g.beginPath();g.arc(x,y,r,0,TAU);g.stroke();g.setLineDash([]);
  }
  function stroke(points,c,alpha,weight){
    g.strokeStyle=Array.isArray(c)?rgba(c,alpha):c;
    g.lineWidth=weight;g.beginPath();g.moveTo(...points[0]);
    for(let i=1;i<points.length;i++)g.lineTo(...points[i]);
    g.stroke();
  }
  function sample(curve,n){
    return Array.from({length:n+1},(_,i)=>curve(i/n));
  }
  function cubic(p,c1,c2,q,t) {
    const a=1-t;
    return [0,1].map(k=>a*a*a*p[k]+3*t*a*a*c1[k]+3*t*t*a*c2[k]+t*t*t*q[k]);
  }
  function ribbon(curve,colour,scale,n,amplitude,vertical=false,force=1) {
    const size=54;
    const base=sample(curve,size);
    const length=Math.hypot(base[size][0]-base[0][0],base[size][1]-base[0][1]);
    const strength=min(1,length/65)*force;
    for(const [k,alpha] of [[23,.026],[12,.042],[6,.085],[2.3,.27],[1,.81]]){
      stroke(base,colour,alpha*strength,scale*k);
    }
    for(let j=0;j<n;j++){
      const a=rand(0,TAU),b=rand(2,7),f=rand(6,16);
      const spread=amplitude*pow(rng(),1.1), side=rng()>.5?1:-1;
      const points=base.map(([x,y],i)=>{
        const t=i/size;
        const v=sin(t*PI)*spread*(.7*sin(a+t*b)+.32*cos(f*t+a)+.6*side);
        return vertical?[x+v,y+v*.12]:[x+.15*v,y+v];
      });
      stroke(points,colour,rand(.08,.45)*strength,rand(.24,.98)*scale);
      for(let k=0;k<4;k++){
        const [x,y]=points[Math.floor(rng()*size)];
        dot(x+rand(-2,2),y+rand(-2,2),rand(.18,.94),colour,rand(.1,.62)*strength);
      }
    }
  }
  // Dust and gaseous light behind the actual paths.
  g.fillStyle="#060e15";g.fillRect(0,0,w,h);
  g.globalCompositeOperation="lighter";
  glow(w*.5,h*.54,w*.65,h*.57,[9,37,49],.85);
  for(let i=0;i<125;i++){
    const x=rng(), y=tree?.45+.07*sin(8*x):.57+.18*sin(5*x);
    glow(x*w,(y+rand(-.19,.19))*h,w*rand(.035,.24),h*rand(.014,.15),
      x<.52?[34,92,111]:[16,107,98],rand(.016,.075),rand(-.45,.18));
  }
  for(let i=0;i<w*h/144;i++){
    const x=rng()*w,y=rng()*h,r=pow(rng(),4)*.77+.18;
    const c=rng()>.3?[165,224,253]:sun;
    if(rng()<.006)star(x,y,rand(.44,1.35),c);
    else dot(x,y,r,c,rand(.1,.67));
  }
  const pos = [],tips=[], visible = [], focus=route[at];
  const cy=h*.54;
  const timeline = t => [w*(.055+.89*t), cy+h*(.024*sin(t*PI*3.2-.5)+.012*cos(t*PI*5.4))];
  const trunk = t => [w*(.5+.022*sin(5.2*t+.1)+.012*sin(9.3*t-.7)),h*(.782-.634*t)];
  const point = tree?trunk:timeline;
  const ratio=i=>count===1?.5:i/(count-1);
  for(let i=0;i<count;i++) {
    const t=ratio(i), [x,y]=point(t);
    pos.push({x,y,i,alt:false});
    if(route[i].alt) visible.push(i);
  }
  const core = pos[at];
  const diameter=min(w,h);
  if(tree) {
    const cx=w/2,centerY=h*.47;
    for(const m of [.245,.355,.427,.44]) ring(cx,centerY,diameter*m,.21,[108,173,158],m===.427?[1,6]:[]);
    glow(cx,h*.36,w*.48,h*.36,mint,.095);
    const base=trunk(0);
    // Luminous roots all converge at the unique origin.
    for(let j=0;j<61;j++){
      const side=j%2?1:-1, d=rand(.03,.53);
      const rootEnd=[w*(.5+side*d), h*(1.09-d*.35+rand(-.13,.07))];
      const bend1=[base[0]+side*w*rand(0,.045),h*rand(.895,.942)];
      const bend2=[w*(.5+side*d*.49),h*rand(.74,1.09)];
      const f=t=>cubic(base,bend1,bend2,rootEnd,t);
      const colour=j%3?gold:mint;
      ribbon(f,colour,rand(.35,.86),6,rand(5,17),false,.56);
      for(let k=0;k<5;k++){
        const origin=f(rand(.24,.9)),len=rand(24,w*.12),hue=k%3?colour:sun;
        const r1=[origin[0]+len*side*.37,origin[1]+rand(-10,6)];
        const r2=[origin[0]+len*side*.42,origin[1]+rand(2,32)];
        const r3=[origin[0]+len*side,origin[1]+rand(12,60)];
        stroke(sample(t=>cubic(origin,r1,r2,r3,t),16),hue,rand(.13,.42),rand(.36,1.08));
      }
    }
    // A canopy of fine luminous tips; it does not add decision points.
    function twig(x,y,heading,len,depth,colour){
      const theta=heading+rand(-.2,.2);
      const dx=cos(theta)*len,dy=sin(theta)*len;
      const end=[x+dx,y+dy];
      const l=rand(-.32,.32);
      const c1=[x+dx*.36-dy*l,y+dy*.36+dx*l];
      const c2=[x+dx*.74+dy*l*.63,y+dy*.74-dx*l*.63];
      g.strokeStyle=rgba(colour,.13+depth*.055);
      g.lineWidth=.25+depth*.14;g.beginPath();g.moveTo(x,y);g.bezierCurveTo(...c1,...c2,...end);g.stroke();
      if(depth>0){
        const k=rand(.29,.77);
        twig(...end,theta+k,len*rand(.52,.8),depth-1,colour);
        twig(...end,theta-k,len*rand(.48,.78),depth-1,colour);
      }else{
        dot(...end,rand(.35,1.18),colour,rand(.2,.85));
        if(rng()<.05)star(...end,rand(.38,.8),colour);
      }
    }
    for(let j=0;j<72;j++){
      const theta=rand(.05,PI-.05), rad=rand(.65,.94);
      const x=w*(.5+.423*rad*cos(theta)),y=h*(.53-.405*rad*sin(theta));
      const c=j%4===0?blue:j%11===0?gold:mint;
      const start=trunk(rand(.25,.55)),end=[x,y];
      const c1=[start[0]+cos(theta)*w*.09,start[1]-rand(.08,.22)*h];
      const c2=[x-cos(theta)*w*.14,y+rand(.02,.11)*h];
      const f=t=>cubic(start,c1,c2,end,t);
      stroke(sample(f,30),c,.25,.66);
      twig(x,y,-theta,rand(10,diameter*.08),5,c);
      if(j%2)twig(...f(.8),-theta-.3,rand(7,diameter*.066),4,c);
    }
    // An outer canopy of fine leaf veins for small numbers of decisions as well.
    for(let j=0;j<48;j++){
      const side=j%2?-1:1, a=rand(.12,1.54);
      const start=trunk(rand(.26,.49));
      const end=[w*(.5+side*.456*cos(a)*rand(.81,1.03)),h*(.5-.404*sin(a)+rand(-.052,.08))];
      const c1=[start[0]+side*w*.067,start[1]-h*rand(.1,.26)];
      const c2=[end[0]-side*w*rand(.02,.19),end[1]+h*rand(-.05,.18)];
      ribbon(t=>cubic(start,c1,c2,end,t),j%4?mint:blue,.45,4,14,true,.33);
    }
  } else {
    for(const r of [.18,.275,.44])ring(core.x,core.y,r*h,.16,sun,r===.275?[1,6]:[]);
    for(let i=0;i<22;i++){
      const k=rand(2,7), phase=rand(0,TAU),freq=rand(5,13),amp=rand(.06,.48);
      const curve=t=>[t*w,cy+(sin(k*t+phase)+.35*cos(freq*t+phase))*amp*h];
      stroke(sample(curve,84),i%3?blue:mint,rand(.03,.14),rand(.4,.95));
    }
    glow(w*.51,cy,w*.69,h*.24,gold,.07);
  }
  // For dense calendars show a bounded subset of families plus the active one.
  const stride=max(1,Math.ceil(visible.length/(mobile?12:26)));
  const displayed=visible.filter((i,j)=>j%stride===0||i===at);
  for(const [j,index] of displayed.entries()){
    const {x,y}=pos[index], t=ratio(index), from=[x,y];
    const side=j%2?1:-1;
    let to,b1,b2,colour=j%4===1||j%5===2?blue:mint;
    const active=index===at;
    if(tree) {
      const row=Math.floor(j/2), total=Math.ceil(displayed.length/2);
      const angle=total===1?.72:.08+1.31*row/(total-1);
      const radius=.436;
      const off=.031*sin(j*37.3);
      to=[w*(.5+side*(radius+off)*cos(angle)),h*(.56-.41*sin(angle)+off)];
      if(mobile && (to[0]<154||to[0]>w-99))to[1]=max(85,to[1]);
      b1=[x+side*w*rand(.012,.07),y-h*rand(.04,.20)];
      b2=[to[0]-side*w*rand(.062,.18),to[1]+h*rand(-.06,.145)];
    } else {
      const top=side<0;
      const safe=top&&t<.18;
      const lift=(j%4<2?.26:.365)+(j%3)*.012;
      to=[min(w-22,x+16+(w-x)*.15),cy+side*h*(safe?.211:lift)];
      if(top&&(to[0]>w-154||to[0]<(mobile?184:215)))to[1]=max(to[1],mobile?102:111);
      b1=[x+(to[0]-x)*.42,y+side*h*.025];
      b2=[x+(to[0]-x)*.47,to[1]-side*h*.09];
    }
    const curve=t=>cubic(from,b1,b2,to,t);
    if(!tree){
      const far=to[0]+max(48,(w-to[0])*.64);
      const k=rand(.06,.17);
      const end=[far,to[1]+side*h*k];
      const a=[to[0]+(to[0]-b2[0])*.55,to[1]+side*h*.07],b=[far-25,end[1]-side*h*.07];
      ribbon(t=>cubic(to,a,b,end,t),colour,.64,7,17,false,.49);
    }
    ribbon(curve,colour,active?1.48:.88,active?22:13,tree?28:17,tree,active?1.1:.70);
    for(let k=0;k<(tree?12:5);k++) {
      const a=curve(rand(.32,.88)), b=[to[0]+rand(-.064,.064)*w,to[1]+rand(-.11,.09)*h];
      const v=[(a[0]+b[0])/2+rand(-10,10),a[1]+rand(-15,15)];
      const z=[b[0]+rand(-12,12),(a[1]+b[1])/2];
      const branch=s=>cubic(a,v,z,b,s);
      stroke(sample(branch,19),colour,rand(.13,.51),rand(.4,1));
      for(let s=0;s<13;s++){
        const [px,py]=branch(rand(.28,1));
        dot(px+rand(-4,4),py+rand(-5,5),rand(.25,1.25),colour,rand(.14,.78));
      }
    }
    const [tx,ty]=to;
    glow(tx,ty,24,24,colour,active?.42:.225);
    star(tx,ty,active?2.55:1.75,colour);
    ring(tx,ty,active?7:4.3,.79,colour);
    tips.push({i:index,x:tx,y:ty,alt:true,side,active});
  }
  // Golden selected path braided through each actual chronological checkpoint.
  if(!tree){
    for(let end of [0,1]){
      const anchor=timeline(end);
      const far=[end?w+10:-10,anchor[1]];
      ribbon(t=>cubic(anchor,anchor,far,far,t),gold,1.45,20,12);
    }
  }
  const coreCurve = sample(point,145);
  for(const [k,a] of [[80,.015],[43,.034],[25,.047],[11,.13],[6,.29],[2.9,.82]]){
    stroke(coreCurve,gold,a,tree?k*1.19:k);
  }
  for(let strand=0;strand<95;strand++){
    const a=rand(0,TAU), b=rand(8,24), k=rand(1,7);
    const spread=pow(rng(),2)*(tree?min(w*.07,59):h*.098)+2;
    const curve = t=>{
      const [x,y]=point(t);
      let delta=(.69*sin(b*t+a)+.31*cos(k*t+a))*spread;
      if(tree)delta*=.68+.33*cos(t*TAU)+.31*sin(t*15);
      return tree?[x+delta,y]:[x,y+delta*(.6+.4*sin(9*t+a))];
    };
    const colour=strand%7===0?mint:strand%3?gold:sun;
    stroke(sample(curve,110),colour,rand(.055,.42),rand(.27,1.09));
    for(let j=0;j<12;j++){
      const [x,y]=curve(rng());
      dot(x+rand(-3,3),y+rand(-4,4),rand(.15,.94),colour,rand(.14,.85));
    }
  }
  stroke(coreCurve,sun,.97,1.58);
  glow(core.x,core.y,tree?48:98,tree?75:45,gold,.35);
  // Markers are distinct from decorative particles.
  g.globalCompositeOperation="source-over";
  const step=(tree?h*.697:w*.89)/max(1,count-1);
  const gap=max(1,Math.ceil((tree?16:17)/step));
  const visiblePos = pos.filter(p=>p.i===at||(p.i%gap===0&&abs(p.i-at)*step>17));
  for (const p of visiblePos) {
    const {x,y,i}=p, active=i===at, fork=!!route[i].alt;
    const r=active?7:fork?4.7:3.4;
    g.save();g.translate(x,y);g.rotate(PI/4);
    g.strokeStyle=active?"#fff4d2":fork?"#ffd5a5":"#ffd690";
    g.lineWidth=active?2:1.35;
    g.fillStyle=active?"#ffd493":fork?"#aa5427":"#153137";
    g.beginPath();
    if(fork)g.rect(-r,-r,2*r,2*r);else g.arc(0,0,r,0,TAU);
    g.fill();g.stroke();g.restore();
  }
  // A soft edge shade separates labels from decorative stars.
  const shade=g.createLinearGradient(0,0,0,h);
  shade.addColorStop(0,"rgba(6,14,21,.84)");shade.addColorStop(.13,"rgba(6,14,21,0)");
  shade.addColorStop(.94,"rgba(6,14,21,0)");shade.addColorStop(1,"rgba(6,14,21,.83)");
  g.fillStyle=shade;g.fillRect(0,0,w,h);
  dot(core.x,core.y,2.7,[255,255,245]);
  return [...tips,...visiblePos];
}

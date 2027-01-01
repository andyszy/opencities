import * as T from 'three';
import {buildCity} from './packages/opencities/src/engine/build.ts';
import {HOURS} from './packages/opencities/src/engine/light.ts';
import {solid} from './packages/opencities/src/engine/solid.ts';
import {buildingFragment} from './packages/opencities/src/engine/shaders.ts';

const $=id=>document.getElementById(id), now=()=>performance.now(), raf=()=>new Promise(r=>requestAnimationFrame(r));
const local=location.origin==='http://127.0.0.1:38427';
const params=new URLSearchParams(location.search);
const diag=local&&params.has('bench');
const probe=diag&&params.has('gpu');
const status=text=>$('status').textContent=text;
const range=matchMedia('(dynamic-range: high)'), small=matchMedia('(pointer:coarse)').matches||innerWidth<700;
const W=diag?Number(params.get('w')||480):small?640:960,H=W*9/16;
const canvas=$('scene'),plate=$('plate');
const renderer=new T.WebGLRenderer({canvas,antialias:true,stencil:true,powerPreference:'high-performance'});
renderer.setSize(W,H,false);
renderer.outputColorSpace=T.LinearSRGBColorSpace;
renderer.setClearAlpha(1);
T.ColorManagement.enabled=false;
renderer.debug.onShaderError=(g,p,v,f)=>{throw Error([g.getProgramInfoLog(p),g.getShaderInfoLog(v),g.getShaderInfoLog(f)].join('\n'))};
const gl=renderer.getContext(),attr=gl.getContextAttributes();
const response=await fetch('/city');
if(!response.ok)throw Error('Map could not be loaded: '+response.status);
const {base,tiles,look,center,focus}=await response.json();
const city=await buildCity(base,look,{base:'/places/us/chicago',photos:null,style:'chicago',country:'us',latitude:center[0],zero:0},async()=>{});
const pieces=[];
for(const [spot,rows] of tiles)for(const step of city.square(spot,rows,false,false,pieces))step();
const mesh=pieces.find(p=>p.model===focus)?.solid;
if(!mesh||mesh.material.fragmentShader!==buildingFragment)throw Error('Required OpenCities glass material unavailable');
const stock=mesh.material;
const camera=new T.PerspectiveCamera(36.4,W/H,.15,60000),target=new T.Vector3();
city.scale.value=H/(2*Math.tan(camera.fov*Math.PI/360));
city.far.value=3200;
city.update(0);
city.setTime({...HOURS.afternoon,sun:[.48,.285,-1],disc:[.48,.285,-1]});
function pose(q){
  camera.position.set(115+72*q,118+30*q,-243+36*q);
  target.set(216,170+30*q,-96);camera.lookAt(target);
  city.follow(camera.position,target,140);
}
pose(.46);
await city.surfaces.load('/packages/opencities/src/engine',()=>{});
for(let i=0;i<300;i++){
  city.settle(1);city.pictures.update(renderer,.05,center[0],true,()=>{});city.breathe(city.pictures.uniforms);city.before(renderer);
  if(i>4&&city.light.uAir.value)break;
  await raf();
}
if(!city.light.uAir.value)throw Error('Sky failed to initialize');
let glint=null,mode='base',playing=false,check=false,busy=false,q=.46,dir=1,previous=0,backing=null,activeSource='';
let fail='',setup=0,preparation=null,compiled=0;
let lost=false;
canvas.addEventListener('webglcontextlost',()=>{
  lost=true;playing=false;plate.hidden=true;discard();sync();
});
const supported=attr.alpha&&attr.premultipliedAlpha;
const single=new Uint8Array(4);
function fence(){
  gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,single);
  if(gl.getError()||gl.isContextLost())throw Error('WebGL read failed');
}
function material(){
  if(glint)return glint;
  let source=stock.fragmentShader;
  const insert=(anchor,extra)=>{
    if(source.split(anchor).length!==2)throw Error('Building shader input changed');
    source=source.replace(anchor,anchor+extra);
  };
  insert('vec3 seen = vec3(0.0);','\n    float solar = 0.0;');
  insert('vec3 out2 = reflect(-eye, normalize(n + (over2 * lean.x + vec3(0.0, lean.y, 0.0)) * near));',`
      if (front && pane > 0.0 && sun > 0.0) {
        vec3 ray = out2 - uDisc;
        float e = dot(ray, ray);
        if (e < 0.028) solar = pane * (1.0-uStorm) * (1.0-uNight) * open *
            (1.13 * exp2(-1640.0*e) + 0.27 * exp2(-315.0*e));
      }`);
  insert('gl_FragColor = vec4(haze(lit, vDist, vPos) + lamps * (1.0 - smoothstep(uFar * 0.5, uFar * 1.6, vDist)), uShow);',`
    if (solar > 0.001) {
      float coverage = 1.0 - smoothstep(0.16, 1.05, solar);
      vec3 color = min(vec3(1.0), gl_FragColor.rgb + solar * vec3(1.55, 1.34, 0.94));
      gl_FragColor = vec4(color * coverage, coverage);
    }`);
  glint=new T.ShaderMaterial({defines:{...stock.defines},uniforms:stock.uniforms,vertexShader:stock.vertexShader,
    fragmentShader:source,side:stock.side,blending:T.NoBlending});
  return glint;
}
function prepare(){
  if(!preparation){
    const started=now(),proxy=new T.Mesh(mesh.geometry,material());
    preparation=renderer.compileAsync(proxy,camera,city.scene).then(()=>{compiled=now()-started});
  }
  return preparation;
}
function draw(position=q,raw=false){
  if(lost||gl.isContextLost())throw Error('WebGL context lost. Reload to restart.');
  pose(position);
  mesh.material=mode==='base'?stock:material();
  renderer.render(city.scene,camera);
  if(mode==='base'&&!raw)solid(renderer);
  if(check){
    const w=Math.round(W*.106);
    renderer.setScissorTest(true);
    for(const [x,a] of [[.4,1],[.6,mode==='base'?1:0]]){
      renderer.setScissor(Math.round(W*x-w/2),Math.round((H-w)/2),w,w);
      renderer.setClearColor(a?0xffffff:0,a);
      renderer.clear(true,false,false);
    }
    renderer.setClearColor(0,1);renderer.setScissorTest(false);
  }
}
function discard(){
  const old=backing;backing=null;
  if(old?.stop)old.stop();
  plate.replaceChildren();activeSource='';
}
async function gpuPlate(){
  if(!navigator.gpu)throw Error('WebGPU unavailable');
  const adapter=await navigator.gpu.requestAdapter({powerPreference:'low-power'});
  if(!adapter)throw Error('No WebGPU adapter');
  const node=document.createElement('canvas');node.width=node.height=16;
  const context=node.getContext('webgpu');
  if(!context?.getConfiguration)throw Error('Canvas configuration not detectable');
  const device=await adapter.requestDevice();
  try{
    device.pushErrorScope('validation');
    context.configure({device,format:'rgba16float',colorSpace:'srgb',alphaMode:'opaque',toneMapping:{mode:'extended'},
      usage:GPUTextureUsage.RENDER_ATTACHMENT|(probe?GPUTextureUsage.COPY_SRC:0)});
    const cfg=context.getConfiguration();
    if(cfg?.toneMapping?.mode!=='extended'||cfg.format!=='rgba16float')throw Error('Extended tone mapping not accepted');
    plate.replaceChildren(node);
    const encoder=device.createCommandEncoder(),texture=context.getCurrentTexture();
    const pass=encoder.beginRenderPass({colorAttachments:[{view:texture.createView(),
      loadOp:'clear',storeOp:'store',clearValue:{r:1.86,g:1.86,b:1.86,a:1}}]});
    pass.end();
    let read;
    if(probe){
      read=device.createBuffer({size:256,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
      encoder.copyTextureToBuffer({texture},{buffer:read,bytesPerRow:256},[1,1]);
    }
    device.queue.submit([encoder.finish()]);
    const problem=await device.popErrorScope();
    if(problem)throw Error(problem.message);
    await device.queue.onSubmittedWorkDone();
    const out={node,name:'WebGPU · extended RGBA16F',stop:()=>{context.unconfigure();device.destroy()}};
    if(read){
      await read.mapAsync(GPUMapMode.READ);
      out.pixel=Array.from(new Uint16Array(read.getMappedRange(),0,4),T.DataUtils.fromHalfFloat);
      read.unmap();read.destroy();
      if(out.pixel[0]<1.8)throw Error('WebGPU source was clamped');
    }
    device.lost.then(()=>{if(backing===out)revert('WebGPU device lost')});
    return out;
  }catch(e){context.unconfigure();device.destroy();throw e}
}
async function videoPlate(){
  const node=document.createElement('video');
  if(!node.canPlayType('video/mp4; codecs="hvc1.2.4.L120.B0"'))throw Error('HEVC Main 10 unavailable');
  node.muted=true;node.playsInline=true;node.loop=true;node.disablePictureInPicture=true;
  node.src='./plate.mp4';node.setAttribute('aria-hidden','true');
  const stop=()=>{node.pause();node.removeAttribute('src');node.load();node.remove()};
  plate.replaceChildren(node);
  let timer;
  try{
    await Promise.race([node.play(),new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Error('HDR10 video did not start')),6000);
    })]);
    const out={node,name:'HEVC · 800-nit source',stop};
    node.onerror=()=>{if(backing===out)revert('HDR10 playback failed')};
    return out;
  }catch(e){stop();throw e}
  finally{clearTimeout(timer)}
}
function sync(){
  for(const id of ['base','cap','hdr','source','check','play','range','cost'])$(id).disabled=busy||lost;
  if(lost){status('WebGL context lost. Reload to restart.');return}
  for(const id of ['base','cap','hdr'])$(id).setAttribute('aria-pressed',mode===id);
  $('check').setAttribute('aria-pressed',check);
  $('play').textContent=playing?'Pause':'Play sweep';
  $('cap').disabled=$('cost').disabled=busy||!supported;
  $('hdr').disabled=$('source').disabled=busy||!supported||!range.matches;
  if(probe&&!range.matches)status('SDR cloud diagnostic · Testing the light source, not the display.');
  else if(!supported)status('SDR only · Alpha compositing is unavailable.');
  else if(mode==='hdr')status(`${activeSource} requested · ${check?'Right square brighter? If not, this is SDR.':'Use Display check to verify the output.'}`);
  else status(`SDR · ${mode==='base'?'Stock renderer':'White-capped glint'} · ${fail||(!range.matches?'Display reports standard range.':'Try HDR to check this display.')}`);
}
function switchTo(next){
  mode=next;plate.hidden=next==='base';
  if(backing)backing.node.style.visibility=next==='hdr'?'visible':'hidden';
  if(backing?.node.tagName==='VIDEO'){
    if(next==='hdr'&&backing.node.paused)backing.node.play().catch(e=>revert(e.message));
    else if(next!=='hdr')backing.node.pause();
  }
}
function revert(why){
  discard();fail=why;switchTo('base');check=false;busy=false;
  if(!lost&&!gl.isContextLost())draw();
  sync();
}
async function change(next){
  if(busy)return;
  fail='';
  if(next==='base'){check=false;switchTo('base');discard();setup=0;draw();sync();return}
  if(next==='cap'){
    check=false;busy=true;sync();status('Preparing glass…');
    try{await prepare();switchTo('cap');draw()}
    catch(e){revert(e.message)}
    finally{busy=false;sync()}
    return;
  }
  if(!supported||(!range.matches&&!probe))return;
  busy=true;sync();status('Checking extended output…');
  const start=now();
  try{
    if(!backing){
      plate.hidden=false;
      const pref=$('source').value;
      if(pref==='video')backing=await videoPlate();
      else if(pref==='gpu')backing=await gpuPlate();
      else{
        try{backing=await videoPlate()}
        catch(v){
          try{backing=await gpuPlate()}catch(e){throw Error(`${v.message}; ${e.message}`)}
        }
      }
      if(!range.matches&&!probe)throw Error('Display moved to SDR');
      if(backing.node.parentElement!==plate)plate.replaceChildren(backing.node);
      activeSource=backing.name;playing=false;check=true;setup=now()-start;
    }
    await prepare();
    if(!backing||lost)throw Error('Extended source no longer available.');
    switchTo('hdr');draw();
  }catch(e){revert(e.message)}
  finally{busy=false;sync()}
}
const round=n=>Math.round(n*100)/100;
function stats(a){
  const b=[...a].sort((x,y)=>x-y);
  return {median:round((b[Math.floor((b.length-1)/2)]+b[Math.floor(b.length/2)])/2),p95:round(b[Math.ceil(b.length*.95)-1])};
}
function alpha(){
  const bytes=new Uint8Array(W*H*4);
  gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
  let clear=0,x=0,weight=0,peak=0;
  for(let i=3;i<bytes.length;i+=4){
    const v=255-bytes[i];if(!v)continue;
    peak=Math.max(peak,v);if(v>63)clear++;
    weight+=v;x+=v*((i>>2)%W);
  }
  return {clear,peak,coverage:Math.round(weight/255),x:weight?round(x/weight):null};
}
const original=now();draw();if(diag)fence();const boot=now()-original;
if(probe){$('source').value='gpu';await change('hdr')}
sync();
async function bench(){
  if(busy)return;
  busy=true;playing=false;
  const was=mode,shown=check,extra=mode==='hdr'?'hdr':'cap',n=diag?16:24;
  check=false;sync();
  const data={w:W,h:H,plate:activeSource||'SDR only',sourceSetupMs:round(setup),high:range.matches,alpha:attr.alpha,samples:gl.getParameter(gl.SAMPLES),firstBase:diag?round(boot):null,three:T.REVISION,sourcePixel:backing?.pixel,error:fail};
  const times={base:[],[extra]:[]},cadence={base:[],[extra]:[]};
  try{
    data.mask=[];
    for(const name of ['base',extra]){
      switchTo(name);
      const cold=!glint;
      if(name!=='base')await prepare();
      const start=now();
      draw(.46);fence();
      if(name!=='base'){
        data.firstEffect=round(now()-start);data.cold=cold;data.prepareMs=round(compiled);
      }
      data[name]={calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,textures:renderer.info.memory.textures};
      if(!diag)continue;
      for(const p of [0,.25,.5,.75,1]){
        if(name==='base'&&diag){
          draw(p,true);
          (data.rawOpacity??=[]).push(alpha().coverage);
        }
        draw(p);
        data.mask.push({name,p,...alpha()});
        if(diag&&name!=='base'&&p===.5){
          const c=document.createElement('canvas');c.width=W;c.height=H;
          const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,W,H);ctx.drawImage(canvas,0,0);
          const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.94));
          await fetch('/frame',{method:'POST',body:blob});
        }
        await raf();
      }
    }
    for(const [b,name] of ['base',extra,extra,'base'].entries()){
      status(`Measuring ${b+1}/4 · ${name} · keep this tab visible`);
      switchTo(name);draw(0);fence();await raf();
      for(let i=0;i<n;i++){
        if(document.hidden)throw Error('Tab hidden; repeat with this page visible');
        const p=(b<2?i:n-1-i)/(n-1),a=now();
        draw(p);fence();times[name].push(now()-a);
        await raf();cadence[name].push(now()-a);
      }
    }
    const lines=[];
    for(const name of ['base',extra]){
      const s=data[name],cost=stats(times[name]),interval=stats(cadence[name]);
      Object.assign(s,{cost,interval,count:times[name].length});
      lines.push(`${name==='base'?'Original':'Glint '+name}    ${cost.median} / ${cost.p95} ms · interval ${interval.median} / ${interval.p95} ms`);
    }
    if(diag&&!data.mask.some(m=>m.clear>0))throw Error('No mask in this view');
    data.extraBufferBytes=extra==='hdr'&&backing?.node.tagName==='CANVAS'?16*16*8:0;
    $('results').textContent=[`${W} × ${H} · ${2*n} samples each · median / p95`,...lines,
      `${data.base.calls} → ${data[extra].calls} draws · ${data.base.textures} → ${data[extra].textures} engine textures`,
      `Shader preparation ${data.prepareMs} ms · ${data.cold?'first':'warm'} draw ${data.firstEffect} ms · source setup ${data.sourceSetupMs} ms`,
      extra==='hdr'?`${data.plate} · compositor and decoder memory unknown`:'SDR comparison only · no active HDR source'].join('\n');
    if(diag){
      switchTo(extra);check=true;draw();
      data.displayMask=[.4,.6].map(x=>{gl.readPixels(Math.round(x*W),Math.round(H/2),1,1,gl.RGBA,gl.UNSIGNED_BYTE,single);return Array.from(single)});
      await fetch('/report',{method:'POST',body:JSON.stringify({...data,times,cadence})});
    }
  }finally{
    if(was!=='hdr'||backing){switchTo(was);check=shown}
    busy=false;if(!lost)draw();sync();
  }
}
function move(v){
  if(busy)return;
  q=Math.max(0,Math.min(1,v));$('range').value=Math.round(q*1000);
  draw();
}
function tick(ts){
  if(!playing)return;
  if(!busy){
    if(q>=1)dir=-1;else if(q<=0)dir=1;
    move(q+dir*Math.min(150,ts-previous)/6800);
  }
  previous=ts;requestAnimationFrame(tick);
}
function manual(pos){playing=false;check=false;move(pos);sync()}
$('play').onclick=()=>{playing=!playing;check=false;draw();sync();if(playing){previous=now();requestAnimationFrame(tick)}};
$('range').oninput=e=>manual(e.target.valueAsNumber/1000);
let drag;
canvas.onpointerdown=e=>{if(!busy){drag={x:e.clientX,q};canvas.setPointerCapture(e.pointerId)}};
canvas.onpointermove=e=>{if(drag&&!busy)manual(drag.q+(e.clientX-drag.x)/canvas.clientWidth*1.4)};
canvas.onlostpointercapture=()=>{drag=null};
for(const id of ['cap','base','hdr'])$(id).onclick=()=>change(id);
$('source').onchange=()=>{discard();change('hdr')};
$('check').onclick=()=>{check=!check;draw();sync()};
$('cost').onclick=()=>bench().catch(e=>status(e.message));
range.addEventListener('change',()=>revert('Display capability changed'));
if(diag)await bench();

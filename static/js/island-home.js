(()=>{
 'use strict';
 const root=document.querySelector('.island-home'),canvas=document.getElementById('island-home-canvas');if(!root||!canvas)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),choices=[...root.querySelectorAll('.island-choice')],status=document.getElementById('island-preview-status'),enter=document.getElementById('island-enter');
 const activate=document.getElementById('island-start-3d');
 const shortcutMenu=root.querySelector('.island-shortcut-menu');
 const touch=matchMedia('(hover: none) and (pointer: coarse)').matches;
 shortcutMenu.open=false;

 function fallback(message, retry=true){
  root.dataset.scene='fallback';
  root.classList.remove('is-focused','is-entering');
  canvas.tabIndex=-1;
  shortcutMenu.open=false;
  status.textContent=message;
  activate.hidden=!retry;
  activate.textContent='重试 3D';
  activate.onclick=()=>{
   const url=new URL(location.href);
   url.searchParams.set('view','3d');
   location.replace(url);
  };
 }

 function start(){
 if(root.dataset.scene!=='poster')return;
 root.dataset.scene='loading';
 activate.hidden=true;
 status.textContent='正在加载 3D · 0/5，可直接进入小岛';
 let renderer;
 try{renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'});}catch(e){fallback('三维画面暂不可用，可直接进入小岛',false);return;}
 window.PaitWebCompat?.prepareRenderer(renderer);renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));renderer.outputEncoding=THREE.sRGBEncoding;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.06;
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(40,1,.15,1140);scene.fog=new THREE.Fog(0xa3abc1,72,230);
 const environment=new HomeAtmosphere.Environment(THREE,scene,{lightweight:touch,backdrop:ArchipelagoAtmosphere.build,onPaint:()=>invalidate()}),resident=new HomeResident.Resident(THREE,SelectedAssets,root.dataset.version,{room:root.dataset.catModel});
 scene.add(new THREE.HemisphereLight(0xd5e6ff,0x544660,.92));
 const sun=new THREE.DirectionalLight(0xffd3a1,2.46);
 sun.position.set(-43,30,-38);
 sun.target.position.set(0,-2,-6);
 scene.add(sun,sun.target);
 if(!touch){
  sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-48,right:48,top:42,bottom:-42,near:1,far:130});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias=-.00018;
  sun.shadow.normalBias=.045;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.autoUpdate=false;
 }
 const fill=new THREE.DirectionalLight(0xbfdaff,.64);fill.position.set(29,17,38);scene.add(fill);
 const bounce=new THREE.DirectionalLight(0xf7ceb1,.27);bounce.position.set(0,-12,18);scene.add(bounce);
 const controls=new THREE.OrbitControls(camera,canvas);controls.enableDamping=true;controls.dampingFactor=.075;controls.enablePan=false;controls.minDistance=11;controls.maxDistance=100;controls.minPolarAngle=.12;controls.maxPolarAngle=Math.PI*.49;controls.rotateSpeed=.6;controls.zoomSpeed=.8;controls.autoRotateSpeed=.35;
 const islandLayout=[
  {position:[-22,1,-2],span:14.5,angle:.48},
  {position:[-12,8,-18],span:14.8,angle:.34},
  {position:[8,6,-24],span:16,angle:.24},
  {position:[22,.6,-3],span:14.2,angle:-.45},
  {position:[0,-1.2,10],span:24,angle:.42}
 ];
 const loader=new SelectedAssets.Loader(new THREE.GLTFLoader()),ticket=loader.begin(),ray=new THREE.Raycaster(),pointer=new THREE.Vector2(),projected=new THREE.Vector3();
 const tourButton=document.getElementById('island-tour'),tourCaption=document.getElementById('island-tour-caption');
 let navigationTimer=null,tourTimer=null,touring=false;
 let selected=-1,flight=null,entering=false,gesture=null,loaded=0,failed=0,width=0,height=0,last=0,raf=0,dirty=true;
 const isInteractive=()=>root.dataset.scene==='ready';
 const views=choices.map((choice,i)=>{
  const {position,span}=islandLayout[i];
  const group=new THREE.Group();group.position.set(...position);group.userData.island=i;scene.add(group);
  const label=document.createElement('button');label.type='button';label.className='island-world-label';label.textContent=choice.dataset.title;label.hidden=true;label.setAttribute('aria-pressed','false');document.querySelector('.island-world-labels').append(label);
  const ring=new THREE.Mesh(new THREE.RingGeometry(4.85,4.89,100),new THREE.MeshBasicMaterial({color:0xb7d8cf,transparent:true,opacity:.27,side:THREE.DoubleSide,depthWrite:false}));ring.rotation.x=-Math.PI/2;ring.position.y=-3.4;group.add(ring);
  const pickArea=new THREE.Mesh(new THREE.CylinderGeometry(span*.52,span*.52,12,22),new THREE.MeshBasicMaterial({visible:false,side:THREE.DoubleSide}));group.add(pickArea);
  ring.visible=false;
  const view={choice,group,label,ring,pickArea,object:null};
  choice.addEventListener('click',e=>{if(!isInteractive()||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;e.preventDefault();if(selected===i)navigate(choice.href);else select(i);});label.onclick=()=>select(i);
  (choice.dataset.theme==='park'?PetParkScene.load(THREE,{tier:'preview',loader,ticket,version:root.dataset.version,quiet:true}):loader.glb('/static/models/home-islands/'+choice.dataset.theme+'.glb?v='+encodeURIComponent(root.dataset.version),ticket,{quiet:true})).then(gltf=>{
   const object=gltf.scene,box=new THREE.Box3().setFromObject(object),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());object.position.sub(center);const scale=span/Math.max(size.x,size.z);object.scale.setScalar(scale);object.position.multiplyScalar(scale);group.add(object);view.object=object;environment.addIsland(choice.dataset.theme,group);
   if(!touch)object.traverse(mesh=>{
    if(!mesh.isMesh)return;
    mesh.receiveShadow=true;
    mesh.castShadow=!(Array.isArray(mesh.material)?mesh.material:[mesh.material]).some(material=>material?.transparent);
   });
   object.traverse(o=>{if(!o.isMesh||!o.geometry.attributes.uv||!/waterfall|silver_water/i.test(o.material?.name||''))return;o.material.onBeforeCompile=shader=>{shader.uniforms.uIslandTime=environment.time;shader.vertexShader='uniform float uIslandTime;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n transformed.x += sin(uv.y*24.-uIslandTime*2.)*.025;');};});
   loaded++;dirty=true;label.hidden=false;if(choice.dataset.theme==='park')root.dataset.parkScene='preview';report();if(selected===i&&choice.dataset.theme!=='park')resident.select(choice.dataset.theme,view);
  }).catch(()=>{failed++;report();});
  return view;
 });
 function report(){
  if(loaded===choices.length){renderer.shadowMap.needsUpdate=true;invalidate();}
  if(root.dataset.scene!=='loading')return;
  if(loaded+failed===choices.length&&failed){
   stop();
   fallback('部分岛屿加载失败，可重试 3D 或直接进入');
   return;
  }
  status.textContent='正在加载 3D · '+loaded+'/'+choices.length+'，可直接进入小岛';
 }
 function move(to,target,duration=1500,done=null){flight={from:camera.position.clone(),fromTarget:controls.target.clone(),to,target,start:performance.now(),duration:reduced.matches?0:duration,arc:duration>=900&&!reduced.matches?Math.min(6.5,camera.position.distanceTo(to)*.08):0,done};invalidate();controls.autoRotate=false;document.getElementById('island-rotate').setAttribute('aria-pressed','false');}
 function overviewPose(){
  const aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight),portrait=aspect<1;
  const target=new THREE.Vector3(portrait?0:-4,.15,-7);
  const fit=Math.max(1,(portrait?.91:1.32)/Math.max(.24,aspect));
  const to=new THREE.Vector3(portrait?0:-3,portrait?57:19,portrait?76:64).sub(target).multiplyScalar(fit).add(target);
  return {to,target};
 }
 function shot(i,wide=false){
  const {group}=views[i],{span,angle}=islandLayout[i],portrait=canvas.clientWidth<canvas.clientHeight;
  const target=group.position.clone().add(new THREE.Vector3(.1,.7,0));
  const distance=span*(portrait?2.65:wide?1.65:1.55);
  const to=target.clone().add(new THREE.Vector3(distance*Math.sin(angle),span*(portrait?.70:.46),distance*Math.cos(angle)));
  return {to,target};
 }
 function overview(animate=true){const {to,target}=overviewPose();
 controls.maxDistance=Math.max(112,to.distanceTo(target)*1.12);selected=-1;resident.clear();root.classList.remove('is-focused');shortcutMenu.open=false;mark();if(animate)move(to,target);else{camera.position.copy(to);controls.target.copy(target);controls.update();}document.getElementById('island-kicker').textContent='四座生活岛 · 一座公共乐园';document.getElementById('island-name').textContent='先四处看看吧';document.getElementById('island-description').textContent='拖动环绕 · 滚轮缩放 · 点击岛屿近看';enter.href=choices[0].href;enter.innerHTML='去见球球 <span>↗</span>';}
 function mark(){views.forEach((v,i)=>{v.choice.setAttribute('aria-current',String(i===selected));v.label.setAttribute('aria-pressed',String(i===selected));v.ring.material.opacity=i===selected?.8:.27;});}
 function select(i){if(!isInteractive()||entering)return;if(touring)stopTour(false);selected=i;const v=views[i];root.classList.add('is-focused');root.querySelector('.island-shortcut-menu').open=false;if(v.choice.dataset.theme==='park')resident.clear();else resident.select(v.choice.dataset.theme,v).then(()=>invalidate());mark();const {to,target}=shot(i);move(to,target,1250);document.getElementById('island-kicker').textContent=v.choice.dataset.pet;document.getElementById('island-name').textContent=v.choice.dataset.title;document.getElementById('island-description').textContent=v.choice.dataset.description;enter.href=v.choice.href;enter.innerHTML=v.choice.dataset.theme==='park'?'进入乐园 <span>↗</span>':'进入小岛 <span>↗</span>';}
 function navigate(url){if(!isInteractive()||entering)return;entering=true;window.PaitLoading?.start('正在穿过云海，进入小岛',{timeout:30000});controls.enabled=false;root.classList.add('is-entering');const target=selected>=0?views[selected].group.position.clone():controls.target.clone();let finished=false;const finish=()=>{if(finished)return;finished=true;clearTimeout(navigationTimer);location.assign(url);};navigationTimer=setTimeout(finish,reduced.matches?0:460);move(target.clone().add(new THREE.Vector3(0,2,5)),target,400,finish);}
 enter.addEventListener('click',e=>{if(!isInteractive()||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;e.preventDefault();navigate(enter.href);});
 function pick(e){const r=canvas.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);ray.setFromCamera(pointer,camera);const hit=ray.intersectObjects(views.filter(v=>v.object).map(v=>v.pickArea),false)[0];if(!hit)return -1;let o=hit.object;while(o&&o.userData.island===undefined)o=o.parent;return o?o.userData.island:-1;}
 const activePointers=new Set();
 canvas.addEventListener('pointerdown',e=>{activePointers.add(e.pointerId);if(activePointers.size>1){gesture=null;return;}if(!e.isPrimary||e.button!==0)return;gesture={id:e.pointerId,x:e.clientX,y:e.clientY,distance:0};});
 canvas.addEventListener('pointermove',e=>{if(gesture?.id===e.pointerId)gesture.distance=Math.max(gesture.distance,Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y));});
 canvas.addEventListener('pointerup',e=>{activePointers.delete(e.pointerId);const g=gesture;gesture=null;if(!g||g.id!==e.pointerId||g.distance>6||Math.hypot(e.clientX-g.x,e.clientY-g.y)>6||entering)return;const i=pick(e);if(i>=0)select(i);});
 canvas.addEventListener('pointercancel',e=>{activePointers.delete(e.pointerId);gesture=null;});
 canvas.addEventListener('dblclick',e=>{if(entering)return;const i=pick(e);if(i>=0){selected=i;navigate(views[i].choice.href);}});
 controls.addEventListener('start',()=>{if(touring)stopTour(false);if(!entering)flight=null;});
 const tourShots=[0,1,2,3,4,-1];
 function stopTour(restore=true){
  if(!touring)return;
  touring=false;clearTimeout(tourTimer);flight=null;
  if(document.fullscreenElement===root)document.exitFullscreen?.().catch(()=>{});
  root.classList.remove('is-touring');
  tourCaption.hidden=true;
  tourButton.textContent='沉浸巡游';tourButton.setAttribute('aria-pressed','false');
  if(restore)overview();
  invalidate();
 }
 function tourStep(index){
  if(!touring)return;
  const island=tourShots[index];
  const {to,target}=island<0?overviewPose():shot(island,true);
  tourCaption.textContent=island<0?'云端群岛':views[island].choice.dataset.title;
  const travel=reduced.matches?0:(index===0?2600:3100);
  move(to,target,travel);
  tourTimer=setTimeout(()=>{
   if(index===tourShots.length-1)stopTour(false);
   else tourStep(index+1);
  },travel+(island<0?2100:2400));
 }
 tourButton.addEventListener('click',()=>{
  if(touring){stopTour();return;}
  if(!isInteractive()||entering)return;
  overview(false);
  touring=true;root.classList.add('is-touring');
  if(!touch)root.requestFullscreen?.().catch(()=>{});
  tourCaption.hidden=false;tourButton.textContent='结束巡游';tourButton.setAttribute('aria-pressed','true');
  tourStep(0);
 });
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&touring)stopTour();});
 document.addEventListener('fullscreenchange',()=>{if(touring&&!document.fullscreenElement&&!touch)stopTour();});
 root.querySelector('.island-shortcut-menu').addEventListener('keydown',e=>{if(e.key==='Escape'&&root.classList.contains('is-focused')){e.currentTarget.open=false;e.currentTarget.querySelector('summary').focus();}});
 document.getElementById('island-overview').onclick=()=>{if(!entering)overview();};
 document.getElementById('island-rotate').onclick=function(){if(entering)return;flight=null;controls.autoRotate=!controls.autoRotate;this.setAttribute('aria-pressed',String(controls.autoRotate));invalidate();};
 function zoom(factor){if(entering)return;const offset=camera.position.clone().sub(controls.target);offset.multiplyScalar(factor);offset.setLength(THREE.MathUtils.clamp(offset.length(),controls.minDistance,controls.maxDistance));move(controls.target.clone().add(offset),controls.target.clone(),300);}
 document.getElementById('island-zoom-in').onclick=()=>zoom(.8);document.getElementById('island-zoom-out').onclick=()=>zoom(1.25);
 canvas.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key)||entering)return;e.preventDefault();flight=null;if(e.key==='Home'){overview();return;}const offset=camera.position.clone().sub(controls.target),s=new THREE.Spherical().setFromVector3(offset);if(e.key==='ArrowLeft')s.theta-=.15;if(e.key==='ArrowRight')s.theta+=.15;if(e.key==='ArrowUp')s.phi-=.1;if(e.key==='ArrowDown')s.phi+=.1;s.phi=THREE.MathUtils.clamp(s.phi,controls.minPolarAngle,controls.maxPolarAngle);camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(s));controls.update();});
 overview(false);
 function stop(){cancelAnimationFrame(raf);raf=0;last=0;}
 function schedule(){
  if(!raf&&!document.hidden&&root.dataset.scene!=='fallback')raf=requestAnimationFrame(frame);
 }
 function invalidate(){dirty=true;schedule();}
 controls.addEventListener('change',invalidate);
 window.addEventListener('resize',()=>{
  if(selected===-1&&!touring&&!entering)overview(false);
  invalidate();
 });
 reduced.addEventListener?.('change',invalidate);
 document.addEventListener('visibilitychange',()=>{if(document.hidden){stopTour(false);stop();}else invalidate();});
 function frame(now){
  raf=0;
  if(document.hidden||root.dataset.scene==='fallback')return;
  if(!isInteractive()&&loaded!==choices.length)return;
  const animate=!reduced.matches;
  const moving=animate||flight||controls.autoRotate;
  if(moving&&last&&now-last<30){schedule();return;}
  if(!dirty&&!moving)return;
  dirty=false;
  const dt=last?Math.min((now-last)/1000,.1):0;last=now;
  environment.update(now/1000,!animate);
  resident.update(animate?dt:0);
  if(width!==canvas.clientWidth||height!==canvas.clientHeight){width=canvas.clientWidth;height=canvas.clientHeight;if(!width||!height)return;renderer.setPixelRatio(Math.min(devicePixelRatio,touch?1:1.25,Math.sqrt(2200000/(width*height))));renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();}
  if(flight){const f=flight,t=f.duration?Math.min(1,(now-f.start)/f.duration):1,k=t*t*(3-2*t);camera.position.lerpVectors(f.from,f.to,k);camera.position.y+=Math.sin(t*Math.PI)*f.arc;controls.target.lerpVectors(f.fromTarget,f.target,k);if(t===1){flight=null;f.done?.();}}
  controls.update();
  views.forEach((v,i)=>{
   if(!v.object)return;
   v.group.position.y=islandLayout[i].position[1]+(animate?Math.sin(now*.0004+i)*.045:0);
   projected.copy(v.group.position);projected.y+=islandLayout[i].span*.29;projected.project(camera);
   const x=(projected.x*.5+.5)*width,y=(-projected.y*.5+.5)*height;
   const hidden=projected.z>1||projected.z< -1||x<0||x>width||y<0||y>height-90;
   if(v.label.hidden!==hidden)v.label.hidden=hidden;
   if(!hidden)v.label.style.transform='translate3d('+Math.round(x)+'px,'+Math.round(y)+'px,0) translate(-50%,-50%)';
  });
  renderer.render(scene,camera);
  if(!isInteractive()){
   root.dataset.scene='ready';canvas.tabIndex=0;
   status.textContent='拖动自由旋转 · 滚轮 / 双指缩放 · 双击岛屿进入';
  }
  if(moving||dirty)schedule();
 }
 canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault();stopTour(false);stop();ticket.abort();resident.clear();
  fallback('三维画面已暂停，可重试 3D 或直接进入');
 });
 addEventListener('pagehide',()=>{stopTour(false);stop();});
 addEventListener('pageshow',event=>{
  if(!event.persisted)return;
  clearTimeout(navigationTimer);entering=false;flight=null;controls.enabled=true;
  root.classList.remove('is-entering');invalidate();
 });
 }

 if(touch||navigator.connection?.saveData){
  activate.hidden=false;
  activate.onclick=start;
  if(new URLSearchParams(location.search).get('view')==='3d')start();
 }else start();
})();

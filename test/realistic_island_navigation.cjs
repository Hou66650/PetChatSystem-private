const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const THREE=require('../static/js/vendor/three.min.js');
const layouts=require('../static/js/den/realistic-island-layouts');
const {Navigation}=require('../static/js/den/scene-navigation');
const {Controller}=require('../static/js/den/pet-locomotion');
const Toys=require('../static/js/den/toy-workshop');
vm.runInNewContext(fs.readFileSync('static/js/vendor/GLTFLoader.js','utf8'),{THREE,console,TextDecoder,URL,Blob,self:{URL},setTimeout,clearTimeout});
// Test exported geometry with the production loader; real texture decoding is checked in the browser.
THREE.TextureLoader.prototype.load=function(url,onLoad){const t=new THREE.Texture();queueMicrotask(()=>onLoad(t));return t;};
const parse=p=>new Promise((resolve,reject)=>{const b=fs.readFileSync(p);new THREE.GLTFLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'',resolve,reject);});
(async()=>{
 const page=fs.readFileSync('templates/den.html','utf8');
 for(const [theme,model,height] of [['sakura','petchat-shiba-v4/qiuqiu',.95],['snow','petchat-husky-v3/xueqiu',1.05],['camp','petchat-shepherd-v2/shepherd',1.12]]){
  const path='static/models/petchat-realistic-islands-v1/'+theme+'.glb';
  const stage=await parse(path),pet=await parse('static/models/'+model+'.glb');
  stage.scene.updateMatrixWorld(true);pet.scene.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(pet.scene),size=box.getSize(new THREE.Vector3());
  const radius=Math.hypot(size.x,size.z)*height/size.y/2+.015;
  const l=layouts[theme],nav=new Navigation({...Toys.navigation(theme,l),bodyRadius:radius});
  assert(nav.isWalkable({x:0,z:0}),theme+' spawn');assert(nav.isWalkable(l.ball),theme+' floor ball reachable');
  for(const p of [{x:3,z:l.water[0].z},{x:-3,z:l.water[0].z},{x:l.radius,z:0},l.building,Toys.positions[theme],...l.trees,...l.benches,...l.lanterns,l.hero,l.tower,l.pond].filter(Boolean))assert(!nav.isWalkable(p),theme+' forbidden feature '+JSON.stringify(p));
  const from={x:0,z:0},to={x:0,z:4.2};
  for(const [a,b] of [[from,to],[to,from]]){
   const route=nav.route(a,b);assert(route,theme+' actual pet fits bridge');
   let previous=a;for(const point of route){assert(nav.segmentClear(previous,point));previous=point;}
  }
  for(const p of [from,{x:0,z:l.water[0].z},to]){
   const ray=new THREE.Raycaster(new THREE.Vector3(p.x,1,p.z),new THREE.Vector3(0,-1,0));
   const hits=ray.intersectObject(stage.scene,true);assert(hits.length);
   assert(Math.abs(hits[0].point.y-nav.surfaceHeight(p))<.012,theme+' authored deck/ground agree with contact height');
  }
  // Production controller traverses both banks and stops without touching the channel.
  const moving={position:{x:0,y:.035,z:0},rotation:{y:0}};
  const ctrl=new Controller({navigation:nav,model:moving,animate(){},rest(){},speed:.8,strideSpeed:.8});ctrl.enabled=false;
  for(const destination of [to,from]){
   assert(ctrl.goTo(destination));
   for(let i=0;i<2200&&ctrl.path.length;i++){ctrl.update(1/60);assert(nav.isWalkable(moving.position));}
   assert(!ctrl.path.length,theme+' motion reaches bank');
  }
  let seed=143,a=from;const random=()=>((seed=(1664525*seed+1013904223)>>>0)/2**32);
  for(let i=0;i<12;i++){
   const route=nav.randomDestination(a,random);assert(route);
   for(const b of route){assert(nav.segmentClear(a,b));a=b;}
  }
  let triangles=0,meshes=0,textured=0,falls=0,balls=0;
  stage.scene.traverse(o=>{
   if(o.userData.toy_id==='ball'){balls++;const bb=new THREE.Box3().setFromObject(o),center=bb.getCenter(new THREE.Vector3());assert(Math.abs(center.x-l.ball.x)<.001&&Math.abs(center.z-l.ball.z)<.001);assert(Math.abs(bb.min.y-l.rug.base)<.002,'ball rests on dry ground');}
   if(!o.isMesh)return;meshes++;triangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;
   assert([...o.geometry.attributes.position.array].every(Number.isFinite));
   if(o.material.map){textured++;assert(o.geometry.attributes.uv,'mapped surface has UVs');}
   if(o.userData.waterfall_role==='curtain'){falls++;assert(o.material.transparent&&o.material.opacity<1);assert(o.geometry.attributes.uv);}
  });
  assert.equal(falls,2);assert.equal(balls,1);assert(textured>=3);assert(meshes<=25);assert(triangles<600000);assert(fs.statSync(path).size<45*1024*1024);
  assert(page.includes('/'+path+'?v={{ app_version }}'));
  assert(page.includes(`ToyWorkshop.navigation('${theme}',RealisticIslandLayouts.${theme})`));
  console.log(JSON.stringify({theme,actualBodyRadius:radius,triangles,meshes,textured,bridge:'both directions verified',waterAndProps:'excluded'}));
 }
 console.log('PASS all three actual rebuilt islands, real dog clearances, contact surfaces, walking controller, safe roaming, pickable ball, waterfall alpha/UVs and GPU budgets');
})().catch(e=>{console.error(e);process.exitCode=1;});

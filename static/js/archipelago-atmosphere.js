/* Layered sunrise around the five real-time island models. */
(function(root){
 'use strict';
 const sunDirection=[-.51,.16,-.845];
 const worldVertex=
  'varying vec3 vWorld;void main(){vec4 p=modelMatrix*vec4(position,1.);vWorld=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}';

 function sky(T,group,sun,onPaint){
  const backdrop=new T.DataTexture(new Uint8Array([4,8,14,255]),1,1);
  backdrop.needsUpdate=true;
  const material=new T.ShaderMaterial({
   side:T.BackSide,depthWrite:false,
   uniforms:{uSun:{value:sun},uBackdrop:{value:backdrop},uReady:{value:0}},
   vertexShader:worldVertex,
   fragmentShader:[
    'varying vec3 vWorld;uniform vec3 uSun;uniform sampler2D uBackdrop;uniform float uReady;',
    'void main(){',
    ' vec3 d=normalize(vWorld);',
    ' float altitude=max(d.y,0.);',
    ' float towardSun=max(dot(d,uSun),0.);',
    ' float belt=exp(-abs(d.y-.055)*8.0);',
    ' vec3 color=mix(vec3(.34,.46,.62),vec3(.075,.155,.30),smoothstep(0.,.66,altitude));',
    ' color=mix(color,vec3(.81,.71,.66),belt*.78);',
    ' color=mix(color,vec3(.98,.68,.46),pow(towardSun,9.)*belt*.65);',
    ' color+=vec3(.31,.20,.107)*pow(towardSun,36.);',
    ' color+=vec3(.32,.20,.10)*pow(towardSun,200.);',
    ' float disc=smoothstep(.99963,.99980,towardSun);',
    ' color=mix(color,vec3(1.,.955,.79),disc);',
    ' float latitude=asin(clamp(d.y,-.9999,.9999));',
    ' vec2 uv=vec2(fract(atan(d.x,-d.z)/6.2831853+.375),.509+latitude/3.1415927);',
    ' vec3 image=texture2D(uBackdrop,uv).rgb;',
    ' float seam=smoothstep(0.,.055,min(uv.x,1.-uv.x));',
    ' image=mix(texture2D(uBackdrop,vec2(1.-uv.x,uv.y)).rgb,image,.5+.5*seam);',
    ' float pole=smoothstep(.89,.995,abs(d.y));',
    ' color=mix(color,image,uReady*(1.-pole));',
    ' gl_FragColor=vec4(color,1.);',
    '}'
   ].join('\n')
  });
  const dome=new T.Mesh(new T.SphereGeometry(720,36,20),material);
  dome.renderOrder=-10;
  group.add(dome);
  new T.TextureLoader().load('/static/textures/archipelago/dawn-panorama.webp',texture=>{
   texture.wrapS=T.RepeatWrapping;
   texture.anisotropy=4;
   material.uniforms.uBackdrop.value=texture;
   material.uniforms.uReady.value=1;
   backdrop.dispose();
   onPaint?.();
  },undefined,()=>{});
 }

 function cloudLayer(T,group,noise,time,sun,layer,index){
  const material=new T.ShaderMaterial({
   side:T.DoubleSide,depthWrite:false,transparent:true,
   uniforms:{
    uNoise:{value:noise},uTime:time,uSun:{value:sun},
    uLayer:{value:index},uOpacity:{value:layer.opacity}
   },
   vertexShader:worldVertex,
   fragmentShader:[
    'varying vec3 vWorld;uniform sampler2D uNoise;uniform float uTime,uLayer,uOpacity;uniform vec3 uSun;',
    'void main(){',
    ' vec2 p=vWorld.xz*.009+vec2(uLayer*.271,-uLayer*.133)+vec2(uTime*.001,-uTime*.00055);',
    ' float low=texture2D(uNoise,p*.56).r;',
    ' float billow=texture2D(uNoise,p).g;',
    ' float detail=texture2D(uNoise,p*2.17+vec2(.11,.31)).b;',
    ' float field=low*.52+billow*.35+detail*.13;',
    ' float shape=smoothstep(.47,.64,field);',
    ' float shifted=texture2D(uNoise,p+uSun.xz*.015).g;',
    ' float highlight=clamp(.56+(shifted-billow)*4.2+shape*.16,0.,1.);',
    ' vec3 shadow=vec3(.27,.40,.57);',
    ' vec3 tops=vec3(.85,.86,.89);',
    ' vec3 color=mix(shadow,tops,highlight);',
    ' vec3 view=normalize(vWorld-cameraPosition);',
    ' float warm=pow(max(dot(view,uSun),0.),3.);',
    ' color=mix(color,vec3(1.,.773,.57),warm*(.15+highlight*.27));',
    ' float distanceToCamera=distance(cameraPosition,vWorld);',
    ' color=mix(color,vec3(.69,.71,.77),smoothstep(65.,390.,distanceToCamera)*.67);',
    ' float edge=1.-smoothstep(110.,235.,length(vWorld.xz));',
    ' float viewDepth=1.-smoothstep(.05,.66,abs(view.y));',
    ' float alpha=clamp(pow(shape,1.55)*uOpacity*(.8+viewDepth*.2)*edge,0.,.94);',
    ' gl_FragColor=vec4(color,alpha);',
    '}'
   ].join('\n')
  });
  const cloud=new T.Mesh(new T.PlaneGeometry(1200,1200),material);
  cloud.rotation.x=-Math.PI*.5;
  cloud.position.y=layer.y;
  cloud.renderOrder=-4+index;
  group.add(cloud);
 }

 function build(T,environment,lightweight,onPaint){
  const {group,time}=environment;
  const sun=new T.Vector3(...sunDirection).normalize();
  sky(T,group,sun,onPaint);

  // The mesh fields share a seamless density map. Each layer moves in world space.
  const fallback=new T.DataTexture(new Uint8Array([129,125,134,255]),1,1);
  fallback.needsUpdate=true;
  const first=group.children.length;
  const layers=[{y:-20,opacity:.52},{y:-8,opacity:.54}];
  if(!lightweight)layers.splice(1,0,{y:-13,opacity:.39});
  layers.forEach((layer,index)=>cloudLayer(T,group,fallback,time,sun,layer,index));
  new T.TextureLoader().load('/static/textures/archipelago/cloud-density.png',texture=>{
   texture.wrapS=texture.wrapT=T.RepeatWrapping;
   texture.anisotropy=4;
   for(const cloud of group.children.slice(first))cloud.material.uniforms.uNoise.value=texture;
   fallback.dispose();
   onPaint?.();
  });
 }
 root.ArchipelagoAtmosphere={build,sunDirection};
})(window);

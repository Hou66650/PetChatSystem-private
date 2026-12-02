/* The sky and distant silhouettes are visual scenery. The v3 island and its
 * navigation retain their original world coordinates. */
(function (global) {
    'use strict';

    const dawnDirection = [-.38, .1, -.925];
    const ridgeColors = [
        { near: 0x45638a, lit: 0x8291ac },
        { near: 0x607394, lit: 0xa2a9bd },
        { near: 0x8b93aa, lit: 0xb4b9c6 },
    ];
    const cloudVertex = 'varying vec3 vWorld;void main(){vec4 p=modelMatrix*vec4(position,1.);vWorld=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}';

    function sky(T, sun, shared) {
        const material = new T.ShaderMaterial({
            side: T.BackSide,
            depthWrite: false,
            uniforms: { uSun: { value: sun }, uPanorama: shared.panorama, uHasPanorama: shared.hasPanorama },
            vertexShader: 'varying vec3 vWorld;void main(){vWorld=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
            fragmentShader: String.raw`
                varying vec3 vWorld;
                uniform vec3 uSun;
                uniform sampler2D uPanorama;
                uniform float uHasPanorama;
                void main(){
                    vec3 d=normalize(vWorld);
                    float y=d.y;
                    float glow=dot(d,uSun);
                    float sunrise=pow(max(0.,glow),9.);
                    float horizon=exp(-abs(y)*5.);
                    vec3 blue=mix(vec3(.37,.49,.63),vec3(.20,.30,.49),smoothstep(0.,.65,y));
                    vec3 lower=vec3(.49,.62,.75);
                    vec3 color=mix(lower,blue,smoothstep(-.24,.07,y));
                    color=mix(color,vec3(.78,.80,.84),horizon*.7);
                    color=mix(color,vec3(1.,.77,.53),sunrise*exp(-abs(y-.072)*6.)*.73);
                    color+=vec3(.18,.12,.075)*pow(max(0.,glow),100.);
                    color=mix(color,vec3(1.,.95,.82),smoothstep(.9995,.99989,glow));
                    vec2 uv=vec2(fract(atan(d.x,-d.z)/6.2831853+.375),.509+asin(y)/3.14159);
                    vec3 painted=texture2D(uPanorama,uv).rgb;
                    painted=mix(painted,vec3(dot(painted,vec3(.27,.56,.17))),.07);
                    float seam=smoothstep(0.,.08,min(uv.x,1.-uv.x));
                    color=mix(color,painted,seam*uHasPanorama*.98);
                    gl_FragColor=vec4(color,1.);
                }`,
        });
        const shell = new T.Mesh(new T.SphereGeometry(550, 48, 24), material);
        shell.renderOrder = -20;
        return shell;
    }

    function ridgeline(T, tier) {
        const positions = [], colors = [], indices = [];
        const radius = [100, 184, 295][tier];
        const height = [10, 15, 23][tier];
        const segments = 256;
        const base = new T.Color(ridgeColors[tier].near);
        const top = new T.Color(ridgeColors[tier].lit);
        const haze = new T.Color(0xa2b6cc);
        for (let i = 0; i <= segments; i++) {
            const a = i / segments * Math.PI * 2;
            const ridge = Math.pow(Math.max(0, Math.sin(a * 5 + tier * 1.7)), 1.7);
            const peaks = .23 * Math.sin(a * 15 + tier) + .14 * Math.sin(a * 37 - tier) + .06 * Math.sin(a * 71);
            const depth = ridge * .74 + peaks + .21;
            const d = radius * (1 + .15 * Math.sin(a * 7 - tier));
            const tip = -14 + depth * height;
            const smooth = .5 + Math.sin(a * 9 - tier) * .5;
            const peakColor = base.clone().lerp(top, .15 + smooth * .32);
            positions.push(Math.cos(a) * (d - 14), -28, Math.sin(a) * (d - 14));
            positions.push(Math.cos(a) * d, tip, Math.sin(a) * d);
            positions.push(Math.cos(a) * (d + 13), -27, Math.sin(a) * (d + 13));
            colors.push(haze.r, haze.g, haze.b, peakColor.r, peakColor.g, peakColor.b, base.r, base.g, base.b);
            if (i === segments) continue;
            const k = i * 3;
            indices.push(k, k + 3, k + 1, k + 1, k + 3, k + 4, k + 1, k + 4, k + 2, k + 2, k + 4, k + 5);
        }
        const geometry = new T.BufferGeometry();
        geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
        geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
        geometry.setIndex(indices);
        const material = new T.ShaderMaterial({
            side: T.DoubleSide,
            vertexColors: true,
            transparent: true,
            depthWrite: false,
            vertexShader: 'varying vec3 c;varying vec3 p;void main(){c=color;p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
            fragmentShader: 'varying vec3 c;varying vec3 p;void main(){float morning=dot(normalize(p.xz),normalize(vec2(-.49,-.87)));float alpha=smoothstep(-24.,2.,p.y)*mix(.36,.05,smoothstep(.1,.84,morning));gl_FragColor=vec4(c,alpha);}',
        });
        const ridge = new T.Mesh(geometry, material);
        ridge.renderOrder = 6 - tier;
        return ridge;
    }

    function cloudDeck(T, time, sun, shared, layer) {
        const material = new T.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            side: T.DoubleSide,
            uniforms: {
                uTime: time,
                uDensity: shared.density,
                uHasTexture: shared.hasTexture,
                uLayer: { value: layer },
                uSun: { value: sun },
            },
            vertexShader: cloudVertex,
            fragmentShader: String.raw`
                varying vec3 vWorld;
                uniform float uTime;
                uniform float uLayer;
                uniform float uHasTexture;
                uniform sampler2D uDensity;
                uniform vec3 uSun;
                float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
                float noise2(vec2 p){
                    vec2 i=floor(p),f=fract(p);
                    f=f*f*(3.-2.*f);
                    return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);
                }
                float density(vec2 p){
                    if(uHasTexture>.5){
                        vec3 t=texture2D(uDensity,p).rgb;
                        return dot(t,vec3(.66,.24,.10));
                    }
                    return noise2(p*8.)*.67+noise2(p*22.)*.23+noise2(p*53.)*.10;
                }
                void main(){
                    float a=uLayer;
                    vec2 p=vWorld.xz*(.0063+a*.0011)+vec2(-uTime*.0023,uTime*.0012)+vec2(.276,.741)*a;
                    float n=density(p);
                    float rim=density(p+uSun.xz*.021)-n;
                    vec3 viewRay=normalize(vWorld-cameraPosition);
                    float dawn=pow(max(0.,dot(viewRay,uSun)),4.);
                    float dist=length(vWorld-cameraPosition);
                    float soft=smoothstep(.28,.66,n);
                    float haze=smoothstep(45.,270.,dist);
                    vec3 dark=mix(vec3(.34,.44,.60),vec3(.61,.54,.62),dawn);
                    vec3 light=mix(vec3(.83,.88,.95),vec3(1.,.85,.70),dawn);
                    vec3 color=mix(dark,light,clamp(.02+n*.83+rim*3.8,0.,1.));
                    color=mix(color,mix(vec3(.67,.75,.83),vec3(.93,.76,.64),dawn),haze*.65);
                    float edge=1.-smoothstep(220.,410.,length(vWorld.xz));
                    float densityAlpha=mix(smoothstep(.42,.68,n)*.5,soft*.72,min(a,1.));
                    densityAlpha=max(densityAlpha,smoothstep(70.,280.,dist)*.35);
                    gl_FragColor=vec4(color,densityAlpha*edge*.72);
                }`,
        });
        const cloud = new T.Mesh(new T.PlaneGeometry(840, 840), material);
        cloud.rotation.x = -Math.PI / 2;
        cloud.position.y = [-6.8, -13, -24][layer];
        cloud.renderOrder = 12 - layer;
        return cloud;
    }

    class Environment {
        constructor(T, scene, { lightweight = false, version = '', redraw = ()=>{} } = {}) {
            this.time = { value: 0 };
            this.sun = new T.Vector3(...dawnDirection).normalize();
            this.group = new T.Group();
            this.disposed = false;
            const placeholder = new T.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
            placeholder.needsUpdate = true;
            const shared = {
                density: { value: placeholder },
                hasTexture: { value: 0 },
                panorama: { value: placeholder },
                hasPanorama: { value: 0 },
            };
            this.group.add(sky(T, this.sun, shared));
            for (let i = 0; i < 3; i++) this.group.add(ridgeline(T, i));
            this.clouds = (lightweight ? [0, 2] : [0, 1, 2]).map(i => cloudDeck(T, this.time, this.sun, shared, i));
            this.group.add(...this.clouds);
            scene.add(this.group);
            this.placeholder = placeholder;
            const loader = new T.TextureLoader();
            this.panorama = loader.load('/static/textures/archipelago/dawn-panorama.webp?v=' + encodeURIComponent(version), texture => {
                if (this.disposed) { texture.dispose(); return; }
                shared.panorama.value = texture;
                shared.hasPanorama.value = 1;
                redraw();
            });
            this.texture = loader.load('/static/textures/archipelago/cloud-density.png?v=' + encodeURIComponent(version), texture => {
                if (this.disposed) { texture.dispose(); return; }
                texture.wrapS = texture.wrapT = T.RepeatWrapping;
                texture.anisotropy = lightweight ? 1 : 4;
                texture.needsUpdate = true;
                shared.density.value = texture;
                shared.hasTexture.value = 1;
                redraw();
            });
        }

        update(seconds, reduced) {
            this.time.value = reduced ? 0 : seconds;
        }

        dispose(disposeTree) {
            this.disposed = true;
            this.placeholder.dispose();
            this.texture.dispose();
            this.panorama.dispose();
            disposeTree(this.group);
        }
    }

    global.ParkHorizon = { Environment };
})(window);

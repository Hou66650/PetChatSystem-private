/* Authored light and cloud layers for the four life islands. */
(function(root){
    'use strict';

    const islands = {
        sakura: {
            target: [0, -1.55, 0], eye: [8.3, 8.5, 22.8],
            sky: '/static/textures/realistic-sakura-sky-v1',
            key: 0xffd0a4, fill: 0xc9dcfa, bounce: 0x967669, rim: 0xf5d5ff,
            direction: [-12, 8, 6], edge: [7.8, 6.7], mist: 0xffe7df,
            fog: 0xd7bac4, grade: '#f8c6af22', strength: 1.26, exposure: 1.04,
        },
        snow: {
            target: [0, -1.55, 0], eye: [7.8, 9.4, 23],
            sky: '/static/textures/realistic-snow-sky-v1',
            key: 0xf0e5cf, fill: 0xbcd9ff, bounce: 0x7089af, rim: 0xcfedff,
            direction: [-11, 11, -8], edge: [7.8, 6.7], mist: 0xe5f1ff,
            fog: 0xb8cce0, grade: '#aad7ff27', strength: 1.27, exposure: 1.02,
        },
        room: {
            target: [2, -0.55, 3], eye: [18, 20, 38],
            sky: '/static/textures/mistwood-sky-v1',
            key: 0xffe2af, fill: 0xb8ddd9, bounce: 0x78855c, rim: 0xa4dbec,
            direction: [13, 15, -12], edge: [19, 13], mist: 0xe3f5ed,
            fog: 0xc1d9d1, grade: '#b6eccb26', strength: 1.23, exposure: 0.98,
        },
        camp: {
            target: [0, -1.6, 0], eye: [11.4, 8.5, 23.2],
            sky: '/static/textures/alpine-sky-v1',
            key: 0xffcc91, fill: 0xc3d5e5, bounce: 0x8f7155, rim: 0xf4e5ba,
            direction: [-10, 8, -7], edge: [8.9, 7.2], mist: 0xffecd5,
            fog: 0xdad0bb, grade: '#ffc58129', strength: 1.32, exposure: 1.04,
        },
    };

    const periods = {
        morning: { key: 0xffceba, fill: 0xd6e0ff, fog: 0xffe8d7, sky: 0xeacdc7, contrast: 1.08, exposure: 1 },
        day: { key: 0xffffff, fill: 0xe7f1ff, fog: 0xd8e6ef, sky: 0xc5dfef, contrast: 1, exposure: 1 },
        dusk: { key: 0xffad7b, fill: 0xa5adda, fog: 0xf1c1b4, sky: 0xbf938d, contrast: .69, exposure: .94 },
        night: { key: 0xa9bfec, fill: 0x8aadea, fog: 0x57719b, sky: 0x263a5f, contrast: .31, exposure: .91 },
    };

    const vertex = 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
    const fragment = [
        'varying vec2 vUv;',
        'uniform vec3 color;',
        'uniform float time;',
        'uniform float seed;',
        'uniform float opacity;',
        'float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
        'float noise(vec2 p){vec2 i=floor(p), f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}',
        'void main(){',
        ' vec2 uv=vUv*2.-1.;',
        ' float edges=max(0.,1.-dot(uv,uv));',
        ' vec2 p=vUv*vec2(9.,4.)+vec2(seed+time*.023,seed*.6);',
        ' float body=noise(p)*.68+noise(p*2.15+1.4)*.22+noise(p*4.4)*.1;',
        ' float cloud=smoothstep(.2,.82,body)*edges*edges;',
        ' gl_FragColor=vec4(color,mix(0.,opacity,cloud));',
        ' #include <tonemapping_fragment>',
        ' #include <encodings_fragment>',
        '}',
    ].join('\n');

    function setLinear(color, hex) {
        return color.setHex(hex).convertSRGBToLinear();
    }

    class Atmosphere {
        constructor(THREE, scene, wrap, lights, renderer) {
            this.THREE = THREE;
            this.scene = scene;
            this.wrap = wrap;
            this.lights = lights;
            this.renderer = renderer;
            this.clock = { value: 0 };
            this.fog = new THREE.Fog(0xc2ced8, 36, 110);
            this.profile = islands.sakura;
            this.group = new THREE.Group();
            this.group.name = 'Island low cloud strata';
            scene.add(this.group);
            this.group.visible = false;
            const geometry = new THREE.PlaneGeometry(1, 1);
            const layouts = [
                [-1.5, -4.4, -1.05, 3.85, 1.9, .62],
                [1.35, -5.1, -.4, 4.1, 2.45, .64],
                [-.45, -5.9, 1.15, 4.75, 2.4, .78],
                [.45, -8.9, 1.5, 5.9, 3.5, .61],
            ];
            this.banks = layouts.map(([x, y, z, width, depth, opacity], index) => {
                const material = new THREE.ShaderMaterial({
                    uniforms: {
                        color: { value: new THREE.Color(0xffffff) },
                        time: this.clock,
                        seed: { value: 7.3 * (index + 1) },
                        opacity: { value: opacity },
                    },
                    vertexShader: vertex, fragmentShader: fragment,
                    transparent: true, depthWrite: false, side: THREE.DoubleSide,
                });
                const bank = new THREE.Mesh(geometry, material);
                bank.rotation.x = -Math.PI / 2;
                bank.rotation.z = index % 2 ? -.23 : .28;
                // A cloud bank is only an atmosphere layer and never receives pointer events.
                bank.raycast = () => {};
                this.group.add(bank);
                return { bank, x, y, z, width, depth, opacity };
            });
            this.tint = new THREE.Color();
        }

        set(theme, period) {
            const profile = this.profile = islands[theme] || islands.sakura;
            const tone = periods[period];
            const { sun, hemi, rim } = this.lights;
            const night = period === 'night';
            const [edgeX, edgeZ] = profile.edge;
            this.wrap.style.setProperty('--den-light-leak', night ? '#8cabee1c' : profile.grade);
            sun.position.set(...profile.direction);
            sun.position.y *= period === 'dusk' || period === 'morning' ? .65 : 1;
            setLinear(sun.color, profile.key).lerp(setLinear(this.tint, tone.key), .38);
            sun.intensity = profile.strength * tone.contrast;
            setLinear(hemi.color, profile.fill).lerp(setLinear(this.tint, tone.fill), .3);
            setLinear(hemi.groundColor, profile.bounce);
            // A steady cool fill holds detail on the animals even with a low directional key.
            hemi.intensity = night ? .87 : .90;
            setLinear(rim.color, profile.rim).lerp(setLinear(this.tint, tone.fill), .26);
            rim.position.set(-sun.position.x, Math.max(4, sun.position.y * .6), -sun.position.z);
            rim.intensity = night ? .65 : .75;
            this.renderer.toneMappingExposure = profile.exposure * tone.exposure;
            setLinear(this.fog.color, profile.fog).lerp(setLinear(this.tint, tone.fog), night ? .80 : .38);
            this.scene.fog = this.fog;
            this.group.visible = true;
            for (const { bank, x, y, z, width, depth, opacity } of this.banks) {
                bank.position.set(profile.target[0] + x * edgeX, y * (theme === 'room' ? .88 : 1), z * edgeZ);
                bank.scale.set(width * edgeX, depth * edgeZ, 1);
                // Keep clouds below the playable surface in every layout and time of day.
                setLinear(bank.material.uniforms.color.value, profile.mist)
                    .lerp(setLinear(this.tint, tone.fog), night ? .87 : .18);
                bank.material.uniforms.opacity.value = opacity * (night ? .43 : 1);
            }
            return { sky: profile.sky, fallback: tone.sky, night };
        }

        update(seconds, cameraDistance, reduced) {
            this.clock.value = reduced ? 0 : seconds;
            this.fog.near = cameraDistance + Math.max(...this.profile.edge) * .76;
            this.fog.far = this.fog.near + Math.max(...this.profile.edge) * 4.2;
        }
    }

    function overview(THREE, theme, aspect) {
        const profile = islands[theme] || islands.sakura;
        const fit = Math.max(1, .94 / Math.max(.28, aspect));
        const target = new THREE.Vector3(...profile.target);
        const position = new THREE.Vector3(...profile.eye).multiplyScalar(fit).add(target);
        return { position, target };
    }

    root.DenCinematics = { Atmosphere, overview };
})(window);

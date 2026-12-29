import * as THREE from 'three';

// A single scene target + one full-screen grade: no extra scene or shadow renders.
export function createCinematicPass(renderer) {
  if (!renderer || !renderer.extensions.has('EXT_color_buffer_float')) return null;
  const target = new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,
    minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,depthBuffer:true});
  target.texture.colorSpace=THREE.LinearSRGBColorSpace;
  const passScene=new THREE.Scene();
  const passCamera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const material=new THREE.ShaderMaterial({
    uniforms:{uScene:{value:target.texture},uAltitude:{value:0}},
    depthTest:false,depthWrite:false,toneMapped:true,
    vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',
    fragmentShader:`
      uniform sampler2D uScene;
      uniform float uAltitude;
      varying vec2 vUv;
      void main(){
        vec3 c=max(vec3(0.0),texture2D(uScene,vUv).rgb);
        float l=dot(c,vec3(0.2126,0.7152,0.0722));
        vec3 cool=vec3(0.94,1.00,1.07);
        vec3 warm=mix(vec3(1.06,1.015,0.94),vec3(1.10,0.99,0.96),uAltitude);
        c*=mix(cool,warm,smoothstep(0.08,0.85,l));
        c=mix(vec3(l),c,1.11);
        float r=length((vUv-0.5)*vec2(1.20,1.0));
        c*=1.0-0.115*smoothstep(0.29,0.76,r);
        gl_FragColor=vec4(max(c,vec3(0.0)),1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material);
  quad.frustumCulled=false;passScene.add(quad);
  const size=new THREE.Vector2();
  return {
    resize(){
      renderer.getDrawingBufferSize(size);
      // Cap the shaded scene's pixel cost; HUD and final grading stay full resolution.
      const scale=Math.min(1,Math.sqrt(850000/(size.x*size.y)));
      target.setSize(Math.max(1,Math.round(size.x*scale)),Math.max(1,Math.round(size.y*scale)));
    },
    render(scene,camera,altitude){
      material.uniforms.uAltitude.value=altitude;
      renderer.setRenderTarget(target);renderer.render(scene,camera);
      renderer.setRenderTarget(null);renderer.render(passScene,passCamera);
    }
  };
}

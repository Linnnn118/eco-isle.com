(() => {
  const T=window.THREE;
  window.createGlobeOilPass=function(renderer) {
    const target=new T.WebGLRenderTarget(1,1,{depthBuffer:true});
    target.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);
    const quad=new T.PlaneGeometry(2,2);
    const uniforms={
      sceneColor:{value:target.texture},sceneDepth:{value:target.depthTexture},
      pixel:{value:new T.Vector2()},focus:{value:34},lens:{value:.4},nearClip:{value:.3},
      farClip:{value:1800},grainTime:{value:0},paperColor:{value:new T.Color('#f5efe5')}
    };
    const result=new T.ShaderMaterial({
      name:'Globe · lightweight tilt-shift, grain and vignette',
      uniforms,depthTest:false,depthWrite:false,
      vertexShader:`
        varying vec2 frameUV;
        void main(){frameUV=uv;gl_Position=vec4(position.xy,0.,1.);}
      `,
      fragmentShader:`
        varying vec2 frameUV;
        uniform sampler2D sceneColor,sceneDepth;
        uniform vec2 pixel;
        uniform float focus,lens,nearClip,farClip,grainTime;
        uniform vec3 paperColor;
        float cameraDepth(float z){
          return nearClip*farClip/(farClip-z*(farClip-nearClip));
        }
        float grain(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
        void main(){
          vec2 uv=frameUV;
          vec3 raw=texture2D(sceneColor,uv).rgb;
          vec3 color=raw;
          float depth=texture2D(sceneDepth,uv).r;
          float viewDepth=cameraDepth(depth);
          float depthOffset=(viewDepth-focus)/max(viewDepth,1.);
          float background=clamp(depthOffset*1.65,0.,1.);
          float foreground=clamp(-depthOffset*1.24,0.,1.);
          float blur=clamp((background+foreground)*lens*7.,0.,4.6);
          if(blur>1.05){
            vec3 soft=color;float total=1.;
            for(int i=0;i<8;i++){
              float a=float(i)*2.39996+.56;
              vec2 point=uv+vec2(cos(a),sin(a))*pixel*blur*sqrt((float(i)+.5)/8.);
              float neighbor=cameraDepth(texture2D(sceneDepth,point).r);
              float weight=smoothstep(-.17,.02,(neighbor-viewDepth)/max(viewDepth,1.));
              soft+=texture2D(sceneColor,point).rgb*weight;
              total+=weight;
            }
            color=mix(color,soft/total,smoothstep(1.,3.6,blur)*.94);
          }
          float edge=length((uv-.5)*vec2(1.,1.15));
          color*=1.-smoothstep(.28,.75,edge)*.13;
          color+=(grain(gl_FragCoord.xy+grainTime)-.5)*.004;
          gl_FragColor=vec4(max(color,vec3(0.)),1.);
          #include <tonemapping_fragment>
          #if defined(TONE_MAPPING)
            if(depth>.999999)gl_FragColor.rgb+=paperColor-toneMapping(paperColor);
          #endif
          #include <colorspace_fragment>
        }
      `
    });
    const overlay=new T.Scene(), flat=new T.Camera();
    const surface=new T.Mesh(quad,result);
    surface.frustumCulled=false;
    overlay.add(surface);
    return {
      resize(w,h,quality=1) {
        const scale=Math.min(renderer.getPixelRatio(),1680/Math.max(w,h))*quality;
        const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
        target.setSize(width,height);uniforms.pixel.value.set(1/width,1/height);
      },
      render(scene,camera,focusDistance,zoom,seconds) {
        uniforms.focus.value=focusDistance;
        uniforms.lens.value=.10+zoom*zoom*.88;
        uniforms.grainTime.value=Math.floor(seconds*8)%53;
        renderer.setRenderTarget(target);
        renderer.render(scene,camera);
        renderer.setRenderTarget(null);
        renderer.render(overlay,flat);
      },
      dispose() {
        target.dispose();
        target.depthTexture.dispose();
        quad.dispose();
        result.dispose();
      }
    };
  };
})();

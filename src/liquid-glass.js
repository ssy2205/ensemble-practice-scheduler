/*
 * ENSEMBLE · optical glass study
 * Dependency-free WebGL1 art. The colored objects and glass are rendered,
 * rather than fetched images. This is a web interpretation of an optical
 * material, not Apple's proprietary Liquid Glass renderer.
 *
 * EnsembleGlass.mount(canvas, { maxDpr: 1.65, maxPixels: 500000, fps: 60 })
 *   returns { pause(), resume(), destroy(), mode }
 */
var EnsembleGlass = (function () {
  'use strict';

  var VERTEX = 'attribute vec2 aPosition; varying vec2 vUv; void main(){vUv=aPosition*.5+.5;gl_Position=vec4(aPosition,0.,1.);}';
  var FRAGMENT = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    uniform vec2 uResolution;
    uniform vec2 uPointer;
    uniform float uTime;
    varying vec2 vUv;

    float aa(){return 1.55/min(uResolution.x,uResolution.y);}
    mat2 rotate2(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
    float roundedBox(vec2 p,vec2 halfSize,float r){
      vec2 q=abs(p)-halfSize+vec2(r);
      return min(max(q.x,q.y),0.)+length(max(q,0.))-r;
    }
    vec2 capsuleLocal(vec2 p,vec2 a,vec2 b){
      vec2 ab=b-a;
      return p-a-ab*clamp(dot(p-a,ab)/max(dot(ab,ab),.00001),0.,1.);
    }
    float capsuleDistance(vec2 p,vec2 a,vec2 b,float r){return length(capsuleLocal(p,a,b))-r;}
    vec3 lightDirection(){return normalize(vec3(-.54+uPointer.x*.24,.74+uPointer.y*.18,1.25));}

    vec3 capsule(vec2 p,vec2 a,vec2 b,float r,vec3 pigment,vec3 below){
      // Colored translucent rods: a rounded volume, a soft contact shadow,
      // a long softbox reflection, and a narrow bright optical edge.
      vec2 q=capsuleLocal(p,a,b);
      float sd=length(q)-r;
      float shadow=capsuleDistance(p-vec2(.012,-.030),a,b,r);
      below*=1.-.13*exp(-max(shadow,0.)*48.);
      float coverage=1.-smoothstep(-aa(),aa(),sd);
      if(coverage<.001)return below;
      vec2 xy=q/r;
      float z=sqrt(max(0.,1.-dot(xy,xy)));
      vec3 n=normalize(vec3(xy,z));
      float lambert=max(0.,dot(n,lightDirection()));
      float thickness=.77+.16*z;
      vec3 surface=mix(below,pigment,thickness)*(.67+.28*z+.22*lambert);
      float broad=pow(max(dot(n,normalize(vec3(-.45,.9,1.65))),0.),13.);
      float sharp=pow(max(dot(n,lightDirection()),0.),115.);
      surface=mix(surface,vec3(1.),broad*.23+sharp*.48);
      float rim=exp(-pow((sd+.004)/.005,2.));
      float rimLight=clamp(.54+.65*n.y-.35*n.x,0.,1.);
      surface=mix(surface,vec3(.99,1.,1.),rim*rimLight*.69);
      surface*=1.-.16*rim*(1.-rimLight);
      return mix(below,surface,coverage);
    }

    vec3 baseScene(vec2 p){
      vec3 color=vec3(.968,.975,.986);
      color+=.012*exp(-dot(p-vec2(-.3,.3),p-vec2(-.3,.3))*3.5);
      float drift=sin(uTime*.35)*.007;
      // Deliberately saturated primaries behind nearly colorless glass.
      color=capsule(p,vec2(-.385,-.275),vec2(.125,-.195),.143,vec3(.005,.235,1.),color);
      color=capsule(p,vec2(.145,.327+drift),vec2(.360,.222+drift),.111,vec3(1.,.075,.13),color);
      color=capsule(p,vec2(.358,.050),vec2(.346,-.190),.137,vec3(1.,.790,.005),color);
      color=capsule(p,vec2(-.326,.258-drift),vec2(-.090,.309-drift),.126,vec3(.025,.800,.17),color);
      return color;
    }

    vec3 refractedColor(vec2 p,vec3 n,float depth){
      vec3 ray=refract(vec3(0.,0.,-1.),n,1./1.46);
      vec2 delta=ray.xy/max(abs(ray.z),.2)*depth;
      // A subtle dispersion is visible at saturated edges, never on text.
      return vec3(baseScene(p+delta*.975).r,baseScene(p+delta).g,baseScene(p+delta*1.025).b);
    }

    vec3 glassSurface(vec2 p,vec3 n,float signedDistance,float depth,vec3 beneath){
      vec3 transmission=refractedColor(p,n,depth);
      float fresnel=.028+.972*pow(1.-n.z,5.);
      float softbox=pow(max(dot(n,lightDirection()),0.),52.);
      float reflectedBand=pow(max(dot(n,normalize(vec3(.72,.5,.92))),0.),36.);
      vec3 glass=mix(transmission,vec3(.93,.965,1.),.025);
      glass=mix(glass,vec3(1.),softbox*.52+reflectedBand*.095);
      float darkSide=clamp(.18+n.x*.38-n.y*.34,0.,.65);
      glass=mix(glass,vec3(.64,.70,.79),fresnel*darkSide*.57);
      glass=mix(glass,vec3(1.),fresnel*(1.-darkSide)*.42);
      float outer=exp(-pow((signedDistance+.0018)/.0028,2.));
      float inner=exp(-pow((signedDistance+.0135)/.0044,2.));
      float edgeLight=clamp(.52+n.y*.65-n.x*.5,0.,1.);
      glass=mix(glass,vec3(1.),outer*(.27+.7*edgeLight));
      glass=mix(glass,vec3(.69,.77,.88),inner*.12*(1.-edgeLight));
      // The next internal reflection gives a thick, polished edge.
      glass+=vec3(.015,.023,.035)*inner*edgeLight;
      float coverage=1.-smoothstep(-aa(),aa(),signedDistance);
      return mix(beneath,glass,coverage);
    }

    vec3 glassPillow(vec2 p,vec3 beneath){
      float angle=-.145+sin(uTime*.24)*.012+uPointer.x*.017;
      vec2 center=vec2(-.045,.012)+vec2(sin(uTime*.29),cos(uTime*.31))*.005;
      vec2 q=rotate2(angle)*(p-center);
      vec2 halfSize=vec2(.321,.270);
      float d=roundedBox(q,halfSize,.145);
      float shadow=roundedBox(rotate2(angle)*(p-center-vec2(.013,-.041)),halfSize,.145);
      beneath*=1.-.095*exp(-max(shadow,0.)*37.);
      if(d>aa())return beneath;
      float e=.0007;
      vec2 gradient=vec2(
        roundedBox(q+vec2(e,0.),halfSize,.145)-roundedBox(q-vec2(e,0.),halfSize,.145),
        roundedBox(q+vec2(0.,e),halfSize,.145)-roundedBox(q-vec2(0.,e),halfSize,.145)
      );
      gradient=normalize(gradient+vec2(.000001));
      float bevel=1.-pow(clamp(-d/.077,0.,1.),.48);
      vec2 slope=gradient*bevel*.985+q*.09;
      float slopeLength=min(length(slope),.997);
      slope=normalize(slope+vec2(.000001))*slopeLength;
      vec2 normalXY=rotate2(-angle)*slope;
      vec3 n=vec3(normalXY,sqrt(max(0.,1.-dot(normalXY,normalXY))));
      return glassSurface(p,n,d,.16,beneath);
    }

    vec3 glassOrb(vec2 p,vec2 center,float radius,vec3 beneath,float opacity){
      vec2 q=p-center;
      float d=length(q)-radius;
      float shadow=length(p-center-vec2(.014,-.027))-radius;
      beneath*=1.-.10*exp(-max(shadow,0.)*46.);
      if(d>aa())return beneath;
      vec2 xy=q/radius;
      float z=sqrt(max(0.,1.-dot(xy,xy)));
      vec3 n=normalize(vec3(xy,z));
      vec3 result=glassSurface(p,n,d,radius*.83,beneath);
      return mix(beneath,result,opacity);
    }

    void main(){
      vec2 p=(vUv-.5)*uResolution/min(uResolution.x,uResolution.y);
      p/=1.055;
      p-=uPointer*vec2(.009,.007);
      vec3 color=baseScene(p);
      color=glassPillow(p,color);
      color=glassOrb(p,vec2(-.266,.357)+vec2(sin(uTime*.38),cos(uTime*.34))*.006,.101,color,1.);
      color=glassOrb(p,vec2(.239,-.245)+vec2(cos(uTime*.28),sin(uTime*.30))*.007,.176,color,1.);
      // Fade the pale studio surface into the host page, not a hard canvas box.
      float fade=1.-smoothstep(.45,.65,length(p*vec2(.9,1.)));
      gl_FragColor=vec4(clamp(color,0.,1.),fade);
    }
  `;

  function fallbackSvg() {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 620"><defs>'+
      '<linearGradient id="blue" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#50aeff"/><stop offset=".48" stop-color="#0067ff"/><stop offset="1" stop-color="#0035d4"/></linearGradient>'+
      '<linearGradient id="green" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#8cff94"/><stop offset=".35" stop-color="#16d74c"/><stop offset="1" stop-color="#00a527"/></linearGradient>'+
      '<linearGradient id="red" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffa5b0"/><stop offset=".4" stop-color="#ff3049"/><stop offset="1" stop-color="#e90027"/></linearGradient>'+
      '<linearGradient id="yellow" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff79b"/><stop offset=".5" stop-color="#ffd600"/><stop offset="1" stop-color="#ff9e00"/></linearGradient>'+
      '<linearGradient id="clear" x1="0" y1="0" x2="1" y2="1"><stop stop-color="white" stop-opacity=".58"/><stop offset=".25" stop-color="white" stop-opacity=".07"/><stop offset=".7" stop-color="#d5e6ff" stop-opacity=".05"/><stop offset="1" stop-color="white" stop-opacity=".4"/></linearGradient>'+
      '<linearGradient id="edge" x1="0" y1="0" x2="1" y2="1"><stop stop-color="white"/><stop offset=".4" stop-color="#fff" stop-opacity=".6"/><stop offset=".8" stop-color="#7690ad" stop-opacity=".35"/><stop offset="1" stop-color="white"/></linearGradient>'+
      '<radialGradient id="orb" cx="30%" cy="20%" r="80%"><stop stop-color="white" stop-opacity=".75"/><stop offset=".33" stop-color="white" stop-opacity=".04"/><stop offset=".76" stop-color="#bbd2eb" stop-opacity=".07"/><stop offset=".96" stop-color="#b3c3db" stop-opacity=".37"/><stop offset="1" stop-color="white" stop-opacity=".8"/></radialGradient>'+
      '<filter id="shadow"><feDropShadow dx="4" dy="17" stdDeviation="12" flood-color="#1f3266" flood-opacity=".13"/></filter></defs>'+
      '<g filter="url(#shadow)"><rect x="110" y="405" width="360" height="155" rx="77" fill="url(#blue)" transform="rotate(-9 290 480)"/>'+
      '<rect x="139" y="79" width="235" height="130" rx="65" fill="url(#green)" transform="rotate(-12 256 145)"/>'+
      '<rect x="379" y="98" width="203" height="117" rx="58" fill="url(#red)" transform="rotate(23 480 156)"/>'+
      '<rect x="500" y="227" width="125" height="224" rx="62" fill="url(#yellow)" transform="rotate(-4 562 340)"/>'+
      '<rect x="146" y="151" width="377" height="316" rx="90" fill="url(#clear)" stroke="url(#edge)" stroke-width="3" transform="rotate(8 335 309)"/>'+
      '<rect x="154" y="159" width="361" height="300" rx="82" fill="none" stroke="white" stroke-opacity=".26" transform="rotate(8 335 309)"/>'+
      '<circle cx="207" cy="111" r="57" fill="url(#orb)" stroke="url(#edge)" stroke-width="2"/>'+
      '<circle cx="479" cy="451" r="103" fill="url(#orb)" stroke="url(#edge)" stroke-width="3"/>'+
      '<path d="M408 407a88 88 0 0 1 89-39" fill="none" stroke="white" stroke-opacity=".7" stroke-width="3" stroke-linecap="round"/></g></svg>';
  }

  function mount(canvas, options) {
    if (!canvas || !canvas.getContext) return { pause:function(){}, resume:function(){}, destroy:function(){}, mode:'unavailable' };
    options=options||{};
    var gl=null,program=null,buffer=null,uniforms={},raf=0,destroyed=false,paused=false,visible=true;
    var mode='webgl',nextFrame=null,time=0,previousTime=null;
    var frameRate=Math.max(15,Math.min(120,Number(options.fps)||60));
    var pointer={x:0,y:0},target={x:0,y:0};
    var reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    var oldBackground=canvas.style.backgroundImage;
    var oldBackgroundSize=canvas.style.backgroundSize;
    var oldBackgroundPosition=canvas.style.backgroundPosition;
    var oldBackgroundRepeat=canvas.style.backgroundRepeat;

    function fallback() {
      mode='fallback'; canvas.dataset.glassMode='fallback';
      canvas.style.backgroundImage='url("data:image/svg+xml;charset=utf-8,'+encodeURIComponent(fallbackSvg())+'")';
      canvas.style.backgroundSize='contain';canvas.style.backgroundPosition='center';canvas.style.backgroundRepeat='no-repeat';
      cancelAnimationFrame(raf);raf=0;
      if(typeof options.onMode==='function')options.onMode(mode);
    }
    function shader(type,source) {
      var item=gl.createShader(type);gl.shaderSource(item,source);gl.compileShader(item);
      if(!gl.getShaderParameter(item,gl.COMPILE_STATUS)){var message=gl.getShaderInfoLog(item);gl.deleteShader(item);throw new Error(message||'Shader compilation failed');}
      return item;
    }
    function setup() {
      try {
        gl=canvas.getContext('webgl',{alpha:true,antialias:false,depth:false,stencil:false,premultipliedAlpha:false,powerPreference:'low-power'});
        if(!gl)throw new Error('WebGL unavailable');
        var vertex=shader(gl.VERTEX_SHADER,VERTEX),fragment=shader(gl.FRAGMENT_SHADER,FRAGMENT);
        program=gl.createProgram();gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);
        gl.deleteShader(vertex);gl.deleteShader(fragment);
        if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error('Program link failed');
        gl.useProgram(program);buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
        gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
        var position=gl.getAttribLocation(program,'aPosition');gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
        ['uResolution','uPointer','uTime'].forEach(function(name){uniforms[name]=gl.getUniformLocation(program,name);});
        gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
        mode='webgl';canvas.dataset.glassMode=mode;canvas.style.backgroundImage=oldBackground;
        if(typeof options.onMode==='function')options.onMode(mode);
        resize();
      }catch(error){fallback();}
    }
    function resize() {
      if(destroyed||mode!=='webgl')return;
      var rect=canvas.getBoundingClientRect();
      if(rect.width<2||rect.height<2)return;
      var ratio=Math.min(window.devicePixelRatio||1,options.maxDpr||1.65);
      var budget=options.maxPixels||500000;
      ratio=Math.min(ratio,Math.sqrt(budget/(rect.width*rect.height)));
      var width=Math.max(2,Math.round(rect.width*ratio)),height=Math.max(2,Math.round(rect.height*ratio));
      if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;gl.viewport(0,0,width,height);}
      if(!paused&&visible&&!document.hidden)draw();
      schedule();
    }
    function draw() {
      if(destroyed||mode!=='webgl'||!program)return;
      gl.useProgram(program);
      gl.uniform2f(uniforms.uResolution,canvas.width,canvas.height);
      gl.uniform2f(uniforms.uPointer,reduced.matches?0:pointer.x,reduced.matches?0:pointer.y);
      gl.uniform1f(uniforms.uTime,reduced.matches?0:time);
      gl.drawArrays(gl.TRIANGLES,0,6);
    }
    function tick(now) {
      raf=0;
      if(destroyed||paused||!visible||document.hidden||mode!=='webgl')return;
      // Advance motion with elapsed time, not the number of rendered frames.
      // A short cap avoids a visible leap after a long foreground frame.
      var elapsed=previousTime===null?0:Math.max(0,Math.min((now-previousTime)*.001,.05));
      previousTime=now;time+=elapsed;
      var blend=1.-Math.exp(-elapsed/.18);
      pointer.x+=(target.x-pointer.x)*blend;pointer.y+=(target.y-pointer.y)*blend;
      var interval=1000/frameRate;
      // Keep the deadline's phase. Resetting it to `now` on every frame can
      // accidentally halve 60 fps when requestAnimationFrame has small jitter.
      if(nextFrame===null||now+.8>=nextFrame){
        draw();
        nextFrame=nextFrame===null?now+interval:nextFrame+interval;
        if(nextFrame<=now)nextFrame=now+interval;
      }
      schedule();
    }
    function resetClock(){previousTime=null;nextFrame=null;}
    function schedule() {
      if(!raf&&!destroyed&&!paused&&visible&&!document.hidden&&mode==='webgl'&&!reduced.matches)raf=requestAnimationFrame(tick);
    }
    function move(event) {
      if(reduced.matches)return;
      var rect=canvas.getBoundingClientRect();
      target.x=Math.max(-1,Math.min(1,(event.clientX-rect.left)/Math.max(rect.width,1)*2-1));
      target.y=Math.max(-1,Math.min(1,1-(event.clientY-rect.top)/Math.max(rect.height,1)*2));
      schedule();
    }
    function leave(){target.x=0;target.y=0;}
    function visibility(){resetClock();if(document.hidden){cancelAnimationFrame(raf);raf=0;}else schedule();}
    function motion(){resetClock();if(reduced.matches){cancelAnimationFrame(raf);raf=0;if(!paused&&visible&&!document.hidden)draw();}else schedule();}
    function lost(event){event.preventDefault();fallback();}
    function restored(){if(!destroyed)setup();}
    canvas.addEventListener('pointermove',move,{passive:true});
    canvas.addEventListener('pointerleave',leave,{passive:true});
    canvas.addEventListener('webglcontextlost',lost);
    canvas.addEventListener('webglcontextrestored',restored);
    document.addEventListener('visibilitychange',visibility);
    if(reduced.addEventListener)reduced.addEventListener('change',motion);else if(reduced.addListener)reduced.addListener(motion);
    var ro=typeof ResizeObserver!=='undefined'?new ResizeObserver(resize):null;
    if(ro)ro.observe(canvas);else window.addEventListener('resize',resize);
    var io=typeof IntersectionObserver!=='undefined'?new IntersectionObserver(function(entries){visible=entries[0].isIntersecting;resetClock();if(visible){resize();schedule();}else{cancelAnimationFrame(raf);raf=0;}},{threshold:0}):null;
    if(io)io.observe(canvas);
    setup();schedule();

    return {
      get mode(){return mode;},
      pause:function(){paused=true;resetClock();cancelAnimationFrame(raf);raf=0;},
      resume:function(){if(destroyed)return;paused=false;resetClock();resize();schedule();},
      destroy:function(){
        destroyed=true;cancelAnimationFrame(raf);raf=0;
        canvas.removeEventListener('pointermove',move);canvas.removeEventListener('pointerleave',leave);
        canvas.removeEventListener('webglcontextlost',lost);canvas.removeEventListener('webglcontextrestored',restored);
        document.removeEventListener('visibilitychange',visibility);
        if(reduced.removeEventListener)reduced.removeEventListener('change',motion);else if(reduced.removeListener)reduced.removeListener(motion);
        if(ro)ro.disconnect();else window.removeEventListener('resize',resize);if(io)io.disconnect();
        if(gl){if(buffer)gl.deleteBuffer(buffer);if(program)gl.deleteProgram(program);}
        canvas.style.backgroundImage=oldBackground;canvas.style.backgroundSize=oldBackgroundSize;
        canvas.style.backgroundPosition=oldBackgroundPosition;canvas.style.backgroundRepeat=oldBackgroundRepeat;
        delete canvas.dataset.glassMode;
      }
    };
  }
  return {mount:mount};
})();

/* The homepage's horizon of light (assets/home.js), alone and still, behind the account page.
   The same picture as the homepage's first screen, drawn once and again when the window changes:
   no particles, no opening. Without WebGL the words stand on the space (home.css, .no-gl). */
(function () {
  var cv = document.getElementById("scene"), gl = cv && cv.getContext("webgl", { antialias: false, alpha: false });
  if (!gl) { document.documentElement.classList.add("no-gl"); return; }
  var VS = "attribute vec2 aQ; void main(){ gl_Position=vec4(aQ*2.0-1.0,0.0,1.0); }";
  var FS = ["precision highp float;",
    "uniform vec2 uRes,uC,uH; uniform float uAspect,uR;",
    "float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }",
    "void main(){",
    "  vec2 uv=gl_FragCoord.xy/uRes*2.0-1.0; vec2 p=vec2(uv.x*uAspect,uv.y);",
    "  vec3 col=vec3(0.016)*exp(-length(vec2((uv.x-uC.x)*uAspect*0.6,(uv.y-uC.y)*0.9))*1.9);",
    "  vec2 c=vec2(uH.x*uAspect,uH.y-uR); float dist=length(p-c)-uR; float ax=abs(p.x-uH.x*uAspect);",
    "  float reach=uAspect*1.25+0.4; float lit=1.0-smoothstep(reach*0.72,reach+0.001,ax);",
    "  float fall=exp(-ax*0.85); float line=exp(-abs(dist)*260.0)*(0.16+0.62*fall)+exp(-abs(dist)*60.0)*0.10*fall;",
    "  float atm=dist>0.0?exp(-dist*6.5)*0.17*fall:exp(dist*13.0)*0.085*fall;",
    "  float core=exp(-length(vec2(ax*4.2,(p.y-uH.y)*8.0)))*0.42; float streak=exp(-ax*55.0)*exp(-abs(p.y-uH.y)*2.4)*0.16;",
    "  if(dist<0.0) col*=0.12;",
    "  col+=vec3(1.0)*((line+atm)*lit+core+streak);",
    "  col*=1.0-0.28*dot(uv*vec2(0.8,0.92),uv*vec2(0.8,0.92));",
    "  col+=(hash(gl_FragCoord.xy)-0.5)*0.005;",
    "  gl_FragColor=vec4(col,1.0); }"].join("\n");
  function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }
  var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { document.documentElement.classList.add("no-gl"); return; }
  gl.useProgram(pr);
  var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  var a = gl.getAttribLocation(pr, "aQ"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  function u(n) { return gl.getUniformLocation(pr, n); }
  function draw() {
    var W = cv.clientWidth, H = cv.clientHeight, d = Math.min(2, window.devicePixelRatio || 1);
    if (!W || !H) return;
    cv.width = Math.round(W * d); cv.height = Math.round(H * d); gl.viewport(0, 0, cv.width, cv.height);
    // the measures of the homepage's first screen: where its light and its horizon sit
    var asp = W / H, port = asp < 0.85, ox = port ? 0 : Math.min(0.8, asp * 0.43) * 0.86, oy = port ? 0.4 : 0.06;
    gl.uniform2f(u("uRes"), cv.width, cv.height); gl.uniform1f(u("uAspect"), asp);
    gl.uniform2f(u("uC"), ox * 2.75 / 3.4 / asp, oy * 2.75 / 3.4);
    // "Your profile." has more on it than the other screens of the account: its horizon sits lower (html.acct-low)
    var low = document.documentElement.classList.contains("acct-low");
    gl.uniform2f(u("uH"), 0, (port ? -0.12 : -0.3) - (low ? (port ? 0.5 : 0.36) : 0)); gl.uniform1f(u("uR"), port ? 2.2 : 3.4);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  draw(); addEventListener("resize", draw); window.AndraHorizon = { draw: draw };
})();

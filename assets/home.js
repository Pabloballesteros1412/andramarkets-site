/* Andra Markets homepage (owner-approved, 30 Dec 2026: docs/proposals/home-idea.html): the phone menu, then one fixed stage where
   seven scenes cross in place while the page scrolls under them. Each picture wears away into fine dust and the dust settles as the
   next one. DESIGN.md, Homepage, says what each scene is; the pictures are in assets/home/. */
(function () {
  var b = document.getElementById("menu-btn"),
    s = document.getElementById("sheet");
  if (!b || !s) return;
  function set(o) {
    s.classList.toggle("open", o);
    b.setAttribute("aria-expanded", o);
    b.textContent = o ? "Close" : "Menu";
  }
  b.addEventListener("click", function () {
    set(!s.classList.contains("open"));
  });
  s.addEventListener("click", function (e) {
    if (e.target.closest("a")) set(false);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") set(false);
  });
})();
(function () {
  "use strict";
  var FF = '"Inter","Helvetica Neue",Arial,sans-serif',
    LG = document.documentElement.lang || "en",
    DATA = JSON.parse(document.getElementById("home-data").textContent);
  var $ = function (s) {
      return document.querySelector(s);
    },
    $$ = function (s) {
      return [].slice.call(document.querySelectorAll(s));
    },
    calm = matchMedia("(prefers-reduced-motion: reduce)").matches,
    DPR = Math.min(2, devicePixelRatio || 1),
    FD_ = Math.min(1.25, devicePixelRatio || 1),
    cl = function (v) {
      return v < 0 ? 0 : v > 1 ? 1 : v;
    };
  /* shaders compile off to one side: nothing asks for the result until the browser says it is there, so the page never waits for them.
     list: [vertex, fragment, attribute names]; then: called with the programs, each with its uniforms' places */
  function compile(g, list, then) {
    var x = g.getExtension("KHR_parallel_shader_compile"),
      n = 0,
      ps = list.map(function (e) {
        var p = g.createProgram();
        [g.VERTEX_SHADER, g.FRAGMENT_SHADER].forEach(function (k, i) {
          var s = g.createShader(k);
          g.shaderSource(s, e[i]);
          g.compileShader(s);
          g.attachShader(p, s);
        });
        e[2].forEach(function (a, i) {
          g.bindAttribLocation(p, i, a);
        });
        g.linkProgram(p);
        return p;
      });
    (function look() {
      if (g.isContextLost()) return;
      var wait = x
        ? !ps.every(function (p) {
            return g.getProgramParameter(p, x.COMPLETION_STATUS_KHR);
          })
        : n < 6;
      if (wait && n++ < 200) return void setTimeout(look, 50);
      var out = [];
      for (var k = 0; k < ps.length; k++) {
        if (!g.getProgramParameter(ps[k], g.LINK_STATUS)) return;
        var o = { p: ps[k] };
        for (var i = 0, m = g.getProgramParameter(ps[k], g.ACTIVE_UNIFORMS); i < m; i++) {
          var a = g.getActiveUniform(ps[k], i).name;
          o[a] = g.getUniformLocation(ps[k], a);
        }
        out.push(o);
      }
      then(out);
    })();
  }
  /* the strait */
  var V = DATA.strait,
    I0 = DATA.from,
    A = V.map(function (_, i) {
      var a = V.slice(Math.max(0, i - 6), i + 1);
      return (
        a.reduce(function (s, v) {
          return s + v;
        }, 0) / a.length
      );
    }).slice(I0),
    N = A.length,
    MN = [11, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(function (m) {
      return new Intl.DateTimeFormat(LG, { month: "short" }).format(new Date(2026, m, 15));
    }),
    MD = [31, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 20],
    hz = $("#hz"),
    x = hz.getContext("2d"),
    W = 0,
    H = 0,
    last = -1;
  var DF = new Intl.DateTimeFormat(LG, { day: "numeric", month: "short", year: "numeric" });
  function day(i) {
    return DF.format(new Date(2025, 11, 1 + i));
  }
  function draw(p) {
    var ph = W <= 860,
      lo = H < 560,
      sm = H < 660 && W < H,
      L = ph && !lo ? 20 : Math.max(20, Math.min(96, W * 0.05)),
      R = W - (ph ? (lo ? 42 : 20) : Math.min(118, W * 0.075)),
      B = H - (lo ? 54 : ph ? 100 : 78),
      T = lo ? H * 0.24 : sm ? H * 0.6 : ph ? H * 0.54 : H * 0.3,
      e = (N - 1) * p,
      k = Math.floor(e),
      X = function (i) {
        return L + ((R - L) * i) / (N - 1);
      },
      Y = function (v) {
        return B - ((B - T) * v) / 112;
      },
      i;
    x.clearRect(0, 0, W, H);
    x.lineJoin = "round";
    x.font = "400 11px " + FF;
    x.fillStyle = "#a2a8ac";
    x.textAlign = "left";
    var d = 0;
    for (var m = 0; m < 13; m++) {
      if (m % 3 === 0) {
        x.globalAlpha = cl((e - d) / 12);
        x.fillText(MN[m] + (m === 0 ? " 2025" : ""), X(d), B + 22);
        if (m && !ph) x.fillRect(X(d), B, 1, 5);
      }
      d += MD[m];
    }
    x.globalAlpha = 1;
    x.fillStyle = "rgba(242,243,243,.22)";
    x.fillRect(L, B, R - L, 1);
    var tip = e >= N - 1 ? A[N - 1] : A[k] + (A[k + 1] - A[k]) * (e - k),
      tx = X(e),
      ty = Y(tip);
    function path() {
      x.beginPath();
      x.moveTo(X(0), Y(A[0]));
      for (i = 1; i <= k; i++) x.lineTo(X(i), Y(A[i]));
      x.lineTo(tx, ty);
    }
    path();
    x.lineTo(tx, B);
    x.lineTo(L, B);
    x.closePath();
    var g = x.createLinearGradient(0, T, 0, B);
    g.addColorStop(0, "rgba(190,220,255,.34)");
    g.addColorStop(1, "rgba(190,220,255,0)");
    x.fillStyle = g;
    x.fill();
    path();
    x.strokeStyle = "rgba(170,208,255,.16)";
    x.lineWidth = 8;
    x.stroke();
    x.strokeStyle = "#fff";
    x.lineWidth = 1.5;
    x.stroke();
    x.fillStyle = "rgba(255,255,255,.3)";
    x.fillRect(tx, ty, 1, B - ty);
    var f = x.createRadialGradient(tx, ty, 0, tx, ty, 34);
    f.addColorStop(0, "rgba(255,255,255,1)");
    f.addColorStop(0.09, "rgba(255,255,255,.75)");
    f.addColorStop(0.2, "rgba(180,214,255,.25)");
    f.addColorStop(1, "rgba(180,214,255,0)");
    x.fillStyle = f;
    x.fillRect(tx - 34, ty - 34, 68, 68);
    var rt = tx > R - (ph ? 110 : 150),
      ox = tx + (rt ? 0 : 18);
    x.textAlign = rt ? "right" : "left";
    x.fillStyle = "#fff";
    x.font = "700 " + (ph ? 28 : 42) + "px " + FF;
    x.fillText(Math.round(tip), ox, ty - (rt || tip < 30 ? 34 : 4));
    x.font = "400 11px " + FF;
    x.fillStyle = "#c3c9cd";
    x.fillText((innerWidth < 360 ? "" : hz.dataset.title + ", ") + day(Math.min(N - 1, Math.round(e))), ox, ty - (rt || tip < 30 ? 18 : -14));
  }
  /* the globe: every point is one of ours */
  function globe(P) {
    var c = $("#gl"),
      g = c.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: true });
    if (!g) return null;
    var b = [],
      n = 0;
    /* P: the points as 16-bit pairs, longitude and latitude by 50, one kind after another (DATA.points says how many of each) */
    DATA.points.forEach(function (m, j) {
      for (var i = 0; i < m; i++) {
        b.push(P[n * 2] / 50, P[n * 2 + 1] / 50, j, ((i * 2 * 7919) % 997) / 997);
        n++;
      }
    });
    function pr(v, f) {
      var p = g.createProgram();
      [
        [g.VERTEX_SHADER, v],
        [g.FRAGMENT_SHADER, f],
      ].forEach(function (q) {
        var s = g.createShader(q[0]);
        g.shaderSource(s, q[1]);
        g.compileShader(s);
        if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(s));
        g.attachShader(p, s);
      });
      g.linkProgram(p);
      return p;
    }
    var vs =
        "attribute vec4 a;uniform vec4 u;uniform vec3 v;uniform vec4 q;uniform float r;varying vec4 c;void main(){float X=q.w;float o=radians(a.x)+u.x,l=radians(a.y);vec3 p=vec3(cos(l)*sin(o),sin(l),cos(l)*cos(o));float ct=cos(u.y),st=sin(u.y);p=vec3(p.x,p.y*ct-p.z*st,p.y*st+p.z*ct);{float w=X*(.5+a.w)*1.1,cw=cos(w),sw=sin(w);p.xy=mat2(cw,sw,-sw,cw)*p.xy*(1.+X*(.15+a.w*1.9));}float t=a.z;float air=t==2.||t==4.?1.012:1.;gl_Position=vec4(p.x*air*u.z*v.x+v.y,p.y*air*u.z+v.z,0.,1.);float f=mix(smoothstep(-.02,.22,p.z),1.,X),e=1.-p.z;vec3 k;float s,al;if(t<.5){k=vec3(.42,.62,.92);s=2.6;al=.85;}else if(t<1.5){k=vec3(1.,.58,.26);s=2.5+a.w*1.6;al=.62*q.x;}else if(t<2.5){k=vec3(.92,.95,1.);s=1.35;al=.34*q.z;}else if(t<3.5){k=vec3(.16,.52,1.);s=2.7;al=.85*q.y;}else{k=vec3(1.);s=3.2;al=.95*q.z;}al*=f*(1.-X*X);al*=.8+.2*sin(u.w*1.6+a.w*40.);gl_PointSize=s*r*(t<.5?1.15:1.45);c=vec4(k*al,al);}",
      fs =
        "precision mediump float;varying vec4 c;void main(){float d=length(gl_PointCoord-.5)*2.;float m=exp(-d*d*3.2)*step(d,1.);gl_FragColor=vec4(c.rgb*m,c.a*m*.35);}",
      vb = "attribute vec4 a;varying vec2 p;void main(){p=a.xy;gl_Position=vec4(a.xy,0.,1.);}",
      fb =
        "precision highp float;varying vec2 p;uniform vec3 v;uniform float z;uniform float k;void main(){vec2 q=vec2((p.x-v.y)/v.x,p.y-v.z)/z;float r=length(q),s=clamp(.5+.62*dot(normalize(q+1e-4),normalize(vec2(-.5,.85))),0.,1.);vec3 c=vec3(0.);float a=0.;if(r<1.){float m=sqrt(1.-r*r);float f=pow(1.-m,3.2);c=vec3(.012,.022,.038)+vec3(.20,.42,.78)*f*(.10+.75*s*s);a=1.;}float h=max(r-1.,0.);float g=exp(-h*26.)*.55+exp(-h*7.)*.14;if(r>=1.){c=vec3(.28,.54,1.)*g*(.06+.94*s*s);a=g*.6;}float e=smoothstep(1.006,.998,r)*smoothstep(.988,1.,r);c+=vec3(.55,.76,1.)*e*.7*s*s;float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5)-.5;gl_FragColor=vec4(c+n/255.,a)*k;}";
    var p1 = pr(vs, fs),
      p2 = pr(vb, fb),
      B1 = g.createBuffer(),
      B2 = g.createBuffer();
    g.bindBuffer(g.ARRAY_BUFFER, B1);
    g.bufferData(g.ARRAY_BUFFER, new Float32Array(b), g.STATIC_DRAW);
    g.bindBuffer(g.ARRAY_BUFFER, B2);
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 0, 0, 1, -1, 0, 0, -1, 1, 0, 0, 1, 1, 0, 0]), g.STATIC_DRAW);
    g.enableVertexAttribArray(0);
    g.bindAttribLocation(p1, 0, "a");
    g.linkProgram(p1);
    g.bindAttribLocation(p2, 0, "a");
    g.linkProgram(p2);
    var U = function (p, k) {
        return g.getUniformLocation(p, k);
      },
      u1 = { u: U(p1, "u"), v: U(p1, "v"), q: U(p1, "q"), r: U(p1, "r") },
      u2 = { v: U(p2, "v"), z: U(p2, "z"), k: U(p2, "k") },
      w = 0,
      h = 0,
      rot = 0.55,
      vel = 0,
      drag = null,
      f = [1, 1, 1],
      to = [1, 1, 1];
    c.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "touch") return;
      drag = e.clientX;
      c.setPointerCapture(e.pointerId);
    });
    c.addEventListener("pointermove", function (e) {
      if (drag !== null) {
        var d = (e.clientX - drag) * 0.004;
        rot += d;
        vel = d;
        drag = e.clientX;
      }
    });
    c.addEventListener("pointerup", function () {
      drag = null;
    });
    c.style.cursor = "grab";
    var hfa = $$(".hf a"),
      held = false,
      step = 0,
      nx = 0;
    function show(l) {
      to = l === "fire" ? [1.6, 0.12, 0.1] : l === "ship" ? [0.12, 1.6, 0.1] : l === "jet" ? [0.1, 0.12, 1.8] : [1, 1, 1];
      hfa.forEach(function (e) {
        e.classList.toggle("on", !!l && e.dataset.l === l);
      });
    }
    $$(".hf a").forEach(function (a) {
      var l = a.dataset.l;
      function on() {
        held = true;
        show(l);
      }
      function off() {
        held = false;
        nx = 0;
        step = 0;
        show("");
      }
      a.addEventListener("pointerenter", on);
      a.addEventListener("focus", on);
      a.addEventListener("pointerleave", off);
      a.addEventListener("blur", off);
    });
    return {
      size: function () {
        w = c.clientWidth;
        h = c.clientHeight;
        c.width = w * DPR;
        c.height = h * DPR;
      },
      draw: function (t, dt, near, boom) {
        if (!calm && !held && dt > 0 && t > nx) {
          nx = t + 3.4;
          show(["", "ship", "fire", "jet"][step++ % 4]);
        }
        if (!calm && drag === null) {
          rot += dt * 0.045 + vel;
          vel *= 0.94;
        }
        for (var i = 0; i < 3; i++) f[i] += ((boom > 0.02 ? 1.5 : to[i]) - f[i]) * Math.min(1, dt * 6);
        var wide = innerWidth > 860 || innerHeight < 560,
          big = innerWidth > 860 && innerHeight > 560,
          z = big ? Math.min(0.84, (0.6 * w) / h) : wide ? 0.9 : Math.min(0.86, (0.92 * w) / h),
          v = [h / w, big ? 0 : wide ? 0.2 : 0, big ? -0.62 : wide ? 0 : 0.02];
        z *= near;
        g.viewport(0, 0, c.width, c.height);
        g.clearColor(0, 0, 0, 0);
        g.clear(g.COLOR_BUFFER_BIT);
        g.enable(g.BLEND);
        g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
        g.useProgram(p2);
        g.bindBuffer(g.ARRAY_BUFFER, B2);
        g.vertexAttribPointer(0, 4, g.FLOAT, false, 0, 0);
        g.uniform3f(u2.v, v[0], v[1], v[2]);
        g.uniform1f(u2.z, z);
        g.uniform1f(u2.k, Math.max(0, 1 - boom * 1.7));
        g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
        g.blendFunc(g.ONE, g.ONE);
        g.useProgram(p1);
        g.bindBuffer(g.ARRAY_BUFFER, B1);
        g.vertexAttribPointer(0, 4, g.FLOAT, false, 0, 0);
        g.uniform4f(u1.u, rot, 0.42, z, t);
        g.uniform3f(u1.v, v[0], v[1], v[2]);
        g.uniform4f(u1.q, f[0], f[1], f[2], boom);
        g.uniform1f(u1.r, DPR * Math.max(0.8, Math.min(1.5, h / 900)));
        g.drawArrays(g.POINTS, 0, n);
      },
    };
  }
  var G = null;
  /* one stage: scenes cross in place while the page scrolls under them. Transforms and opacity only */
  /* the finest dust of the live site: thousands of points in depth, drifting behind everything */
  var AM = (function () {
    var c = $("#am"),
      g = c && c.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: true });
    if (!g) return null;
    var n = innerWidth <= 860 ? 1500 : 4800,
      d = new Float32Array(n * 4),
      born = 0,
      ok = false,
      U,
      Q,
      w = 0,
      h = 0,
      i;
    for (i = 0; i < n; i++) {
      d[i * 4] = (Math.random() - 0.5) * 6.4;
      d[i * 4 + 1] = (Math.random() - 0.5) * 3.4;
      d[i * 4 + 2] = -2.6 + Math.random() * 4.6;
      d[i * 4 + 3] = Math.random();
    }
    compile(
      g,
      [
        [
          "precision highp float;attribute vec4 a;uniform vec4 u;uniform vec2 q;varying float v;vec3 nz(vec3 p){return vec3(sin(p.y*2.1+p.z*1.3)+sin(p.z*3.7+p.x*1.9),sin(p.z*2.3+p.x*1.7)+sin(p.x*3.1+p.y*2.9),sin(p.x*2.7+p.y*1.1)+sin(p.y*3.3+p.z*2.2));}void main(){vec3 p=a.xyz;p.x=mod(p.x-u.x*.02+3.2,6.4)-3.2;p+=nz(p*1.3+u.x*.06+a.w*6.)*.05;p.xy+=q*.06*(p.z+.6);float z=3.4-p.z;vec2 s=p.xy/z*2.75;gl_Position=vec4(s.x/u.y,s.y,0.,1.);float k=abs(p.z)*1.6,w=(a.w*.6+.42)*u.z*(3.4/z)*(1.6+k*2.6);v=.15*min(1.,w*w)/(1.+k*k*18.)*u.w;gl_PointSize=clamp(w,1.,40.);}",
          "precision mediump float;varying float v;void main(){vec2 d=gl_PointCoord-.5;float m=(1.-smoothstep(0.,1.,dot(d,d)*4.))*v;gl_FragColor=vec4(vec3(m),0.);}",
          ["a"],
        ],
      ],
      function (ps) {
        g.useProgram(ps[0].p);
        g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
        g.bufferData(g.ARRAY_BUFFER, d, g.STATIC_DRAW);
        g.enableVertexAttribArray(0);
        g.vertexAttribPointer(0, 4, g.FLOAT, false, 0, 0);
        g.enable(g.BLEND);
        g.blendFunc(g.ONE, g.ONE);
        U = ps[0].u;
        Q = ps[0].q;
        ok = true;
      },
    );
    return {
      size: function () {
        w = c.clientWidth;
        h = c.clientHeight;
        c.width = w * FD_;
        c.height = h * FD_;
        g.viewport(0, 0, c.width, c.height);
      },
      draw: function (t, x, y) {
        if (!ok) return;
        if (!born) born = t || 1;
        g.clearColor(0, 0, 0, 0);
        g.clear(g.COLOR_BUFFER_BIT);
        g.uniform4f(U, t, w / h, (FD_ * h) / 900, calm ? 1.6 : 1.6 * sm(0, 2.5, t - born));
        g.uniform2f(Q, x, -y);
        g.drawArrays(g.POINTS, 0, n);
      },
    };
  })();
  var secs = $$(".s"),
    pins = secs.map(function (s) {
      return s.querySelector(".pin");
    }),
    wd = $$(".st1 .w"),
    st = $(".dive"),
    lv = $$(".lv img"),
    sh = [$(".sh0"), $(".sh1"), $(".sh2")],
    t0 = $(".t0"),
    t1 = $(".t1"),
    here = $(".here"),
    src = $(".dive .src"),
    tools = $(".tools"),
    ti = $$(".scr video"),
    vs = -1,
    tl = $$(".tl li"),
    pos = [],
    lit = -1,
    tn = 0,
    hov = -1,
    act = -1,
    lt = 0,
    Y0 = scrollY,
    sy = scrollY,
    done = "",
    vh = innerHeight,
    T = 1,
    F0 = [0.4, 0.4];
  var say = $(".say .state"),
    hm = $(".hero .mid"),
    tp = $(".tp"),
    hb = $$(".hero .bg"),
    dt_ = $(".hfd .tx"),
    gal = $(".lib .bg img"),
    lt_ = $(".lib .tx"),
    scr = $(".scr"),
    tt = $(".tools .tx"),
    eb = $(".end .bg"),
    em = $(".end .mid"),
    ef = $(".end .foot");
  var sm = function (a, b, v) {
      v = cl((v - a) / (b - a));
      return v * v * (3 - 2 * v);
    },
    so = function (e, v) {
      v = v.toFixed(3);
      if (e.__o !== v) {
        e.__o = v;
        e.style.opacity = v;
        e.style.visibility = v === "0.000" ? "hidden" : "visible";
      }
    },
    op = function (e, v) {
      v = v.toFixed(3);
      if (e.__p !== v) {
        e.__p = v;
        e.style.opacity = v;
      }
    },
    mv = function (e, v) {
      if (calm) return;
      if (e.__m !== v) {
        e.__m = v;
        e.style.transform = v;
      }
    },
    up = function (e, px) {
      if (calm) return;
      px = "0 " + px.toFixed(1) + "px";
      if (e.__u !== px) {
        e.__u = px;
        e.style.translate = px;
      }
    };
  $$(".tx,.end .mid").forEach(function (e) {
    if (e.id !== "strait")
      [].slice.call(e.children).forEach(function (c, i) {
        c.classList.add("rv");
        c.style.transitionDelay = i * 80 + "ms";
      });
  });
  tl.forEach(function (l, i) {
    l.addEventListener("pointerenter", function () {
      hov = i;
    });
    l.addEventListener("pointerleave", function () {
      hov = -1;
    });
  });
  function size() {
    vh = innerHeight;
    T = vh * 0.9;
    W = hz.clientWidth;
    H = hz.clientHeight;
    hz.width = W * DPR;
    hz.height = H * DPR;
    x.setTransform(DPR, 0, 0, DPR, 0, 0);
    last = -1;
    done = "";
    var hs = getComputedStyle(here);
    F0 = [parseFloat(hs.left) / W, parseFloat(hs.top) / H];
    if (G) G.size();
    S = -1;
    X = null;
    if (AM) AM.size();
    if (typeof MO !== "undefined" && MO) MO.size();
    pos = secs.map(function (s) {
      return [s.offsetTop, s.offsetHeight];
    });
    var cs = getComputedStyle(sp);
    tF = parseFloat(cs.getPropertyValue("--t-far")) || 1100;
    tN = parseFloat(cs.getPropertyValue("--t-near")) || 1500;
  }
  /* the space of every Andra page: the cloud and two depths of stars, as in assets/space.js */
  var sp = $(".space"),
    L3 = sp.children,
    tF = 1100,
    tN = 1500,
    px = 0,
    py = 0,
    mx = 0,
    my = 0,
    wrap = function (v, t) {
      return ((v % t) + t) % t;
    };
  addEventListener(
    "pointermove",
    function (e) {
      if (e.pointerType === "touch") return;
      mx = (e.clientX / innerWidth) * 2 - 1;
      my = (e.clientY / innerHeight) * 2 - 1;
    },
    { passive: true },
  );
  function space(y, on) {
    so(sp, on ? 1 : 0);
    if (!on) return;
    mv(L3[0], "translate3d(" + (-px * 12).toFixed(1) + "px," + (-py * 10 - Math.min(y * 0.02, 40)).toFixed(1) + "px,0)");
    mv(L3[1], "translate3d(" + (-px * 24).toFixed(1) + "px," + wrap(-py * 18 - y * 0.05, tF).toFixed(1) + "px,0)");
    mv(L3[2], "translate3d(" + (-px * 46).toFixed(1) + "px," + wrap(-py * 34 - y * 0.11, tN).toFixed(1) + "px,0)");
  }
  /* the dive: each capture of the map is a level; zoom doubles the scale, a new level fades in over the last.
   It comes in from far off, as a world among the stars, and leaves by pulling back out */
  var ZS = lv.map(function (i) {
    return +i.dataset.z;
  });
  function dive(p, a_, o_) {
    var k = calm ? (p < 0.4 ? 0 : 1) : sm(0.06, 0.5, p),
      z = 2.48 + (7.62 - 2.48) * k + 0,
      l5 = calm ? k : sm(0.48, 0.58, p),
      g = calm ? k : sm(0.06, 0.4, p);
    lv.forEach(function (e, i) {
      var s = Math.pow(2, z - ZS[i]),
        o = i === 0 ? 1 : i === 5 ? l5 : sm(0.62, 0.92, s);
      if ((i < 4 && s > 4.7) || (i < 5 && l5 === 1)) o = 0;
      so(e, o);
      if (o > 0)
        e.style.transform =
          "translate3d(" +
          ((0.5 - F0[0]) * W * (1 - g)).toFixed(1) +
          "px," +
          (((W > 860 && H > 560 ? 0.735 : 0.5) - F0[1]) * H * (1 - g)).toFixed(1) +
          "px,0) scale(" +
          s.toFixed(4) +
          ")";
    });
    var t = 1,
      a = calm ? 1 - k : 1 - sm(0.07, 0.18, p),
      b = (calm ? k : sm(0.48, 0.58, p)) * t;
    so(t0, a);
    so(sh[0], calm ? 1 - k : 1 - sm(0.1, 0.3, p));
    t0.style.pointerEvents = a > 0.5 ? "" : "none";
    so(t1, b);
    t1.style.pointerEvents = b > 0.5 ? "" : "none";
    so(sh[1], b);
    so(sh[2], b);
    so(here, (calm ? k : sm(0.42, 0.5, p)) * t);
    so(src, b);
    so(hz, b);
    var d = calm ? 1 : cl((p - 0.54) / 0.36);
    if (W && b > 0 && Math.abs(d - last) > 0.0003) {
      draw(d);
      last = d;
    }
  }
  /* the change of scene, in the dust of the live site: the picture wears away grain by grain, the dust lifts off exactly where it wears,
   drifts, fine and dim, and settles where the next picture comes through. Nothing slides */
  var tv = 0,
    sw = null;
  var MO = null;
  (function () {
    if (calm) return;
    var c = $("#mo"),
      g = c.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: true });
    if (!g) return;
    var pa = -1,
      pb = -1,
      rs = 1,
      ns = 1,
      ph = innerWidth <= 860,
      C = ph ? 290 : 560,
      R = ph ? 270 : 360,
      N = C * R,
      k3 = document.createElement("canvas"),
      q = k3.getContext("2d"),
      k2 = [1, 1],
      jobs = {},
      job = 0,
      WK = null,
      T1 = 0,
      w = 0,
      h = 0,
      F = {},
      cur = -1,
      qf = 1,
      lp = 0,
      av = 16,
      on = false,
      L,
      sd = 0,
      PD,
      PT,
      PH,
      TX = [],
      i;
    var WV =
      "uniform float A_,S_;float wv(vec2 p){float x=p.x*A_,y=p.y;return clamp(.5+.20*sin(x*3.1+1.3*sin(y*2.7+S_))+.17*sin(y*5.3-x*2.3+S_*1.7+1.1*sin(x*4.1))+.13*sin(x*9.7+y*7.9+2.*sin(y*6.3+S_)),0.,1.);}";
    var NZ =
        "vec3 nz(vec3 p){return vec3(sin(p.y*2.1+p.z*1.3)+sin(p.z*3.7+p.x*1.9),sin(p.z*2.3+p.x*1.7)+sin(p.x*3.1+p.y*2.9),sin(p.x*2.7+p.y*1.1)+sin(p.y*3.3+p.z*2.2));}",
      FD = "precision mediump float;varying vec4 v;void main(){vec2 d=gl_PointCoord-.5;float m=(1.-smoothstep(0.,1.,dot(d,d)*4.))*v.a;gl_FragColor=vec4(v.rgb*m,0.);}";
    /* the dust between two pictures: it leaves when its own spot wears away and lands when its new spot appears */
    var D1 = [
      "precision highp float;attribute vec2 a,b;attribute vec4 c,d,r;uniform vec4 u;uniform float G_;uniform vec2 B_;varying vec4 v;" +
        WV +
        WV.slice(20).replace("wv(", "wb(").split("S_").join("(S_+3.1)") +
        NZ +
        "void main(){float t=u.x,T=u.y;vec2 s=vec2(A_,1.);float l=.05+.33*wv(a)+.13*r.x,e=.50+.33*wb(b)+.09*r.y;float x=clamp((t-l)/(e-l),0.,1.),k=x*x*x*(x*(x*6.-15.)+10.),m=sin(3.14159*x);vec2 o=mix(a*s,b*s,k);vec3 n=nz(vec3(o*2.6,r.y*7.+T*.16));o+=n.xy*m*(.035+.055*r.z);o+=vec2(-.05,-.075)*m*(.3+r.x);gl_Position=vec4(o.x/A_*2.-1.,1.-o.y*2.,0.,1.);float far=step(.985,r.w);gl_PointSize=max(1.,u.w*(1.+.35*r.z)*(1.+far*1.1*m));float al=smoothstep(0.,.05,x)*(1.-smoothstep(.95,1.,x))*mix(1.,.62,smoothstep(0.,.3,m))*(1.-.35*far);vec3 h_=mix(c.rgb,d.rgb,smoothstep(.2,.8,k));float y=max(h_.r,max(h_.g,h_.b));h_=mix(h_,vec3(1.)*y,.22*m);h_*=mix(1.,.74/max(y,.2),.62*m);v=vec4(h_,al*G_*mix(1.,mix(B_.x,B_.y,k),smoothstep(.25,.0,min(x,1.-x))*.9+.1*step(.5,B_.x+B_.y)));}",
      FD,
      ["a", "b", "c", "d", "r"],
    ];
    /* the picture itself, worn away or coming through */
    var D2 = [
      "attribute vec2 a;varying vec2 p;void main(){p=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}",
      "precision highp float;varying vec2 p;uniform sampler2D X;uniform vec4 k;uniform vec3 O;" +
        WV +
        "float hs(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}void main(){vec3 c=texture2D(X,p).rgb;float g_=hs(floor(gl_FragCoord.xy/k.z)),l=wv(p),q;if(k.y<.5)q=1.-smoothstep(-.03,.15,k.x-(.07+.33*l+.05*g_));else q=smoothstep(-.12,.04,k.x-(.50+.33*l+.09*g_));float gr=q*(1.-q)*4.;q*=mix(1.,step(g_,q*1.15),.75*gr);float y=max(c.r,max(c.g,c.b));float in_=O.z>0.?smoothstep(O.z+.001,O.z-.001,length(vec2(p.x*A_,p.y)-O.xy)):0.;gl_FragColor=vec4(c*(1.+.25*gr),max(in_,smoothstep(k.y<.5?.03:0.,k.y<.5?.14:.05,y)))*q*k.w;}",
      ["a"],
    ];
    /* the fine dust that keeps lifting off the edge of the world */
    var ND = ph ? 2600 : 7000,
      D3 = [
        "precision highp float;attribute vec4 r;uniform vec4 u,e;uniform float A_,G_;varying vec4 v;" +
          NZ +
          "void main(){float T=u.y,li=fract(r.x+T*(.028+.03*r.z)),s=(r.y*2.-1.);s=s*(.35+.65*abs(s));float th=s*e.w;float up=li*li*(.05+.30*r.w*r.w)*(1.+u.x*.8)+.0015;vec2 o=vec2(e.x+(e.z+up)*sin(th),e.y-(e.z+up)*cos(th));vec3 n=nz(vec3(o*3.1,r.z*5.+T*.11));o+=n.xy*(.001+.055*li);o.x+=li*li*.05;vec2 c_=o-e.xy;float q_=length(c_);o=e.xy+c_/q_*max(q_,e.z+.0008);gl_Position=vec4(o.x/A_*2.-1.,1.-o.y*2.,0.,1.);gl_PointSize=max(1.,u.w*(1.+.5*r.z*r.w));float al=smoothstep(0.,.05,li)*pow(1.-li,1.6)*(.30+.70*r.w)*(.42+.58*exp(-abs(s)*2.4))*(.8+.2*sin(T*1.3+r.z*40.));v=vec4(mix(vec3(.74,.85,1.),vec3(1.),exp(-abs(s)*4.)),al*G_);}",
        FD,
        ["r"],
      ];
    var rb = g.createBuffer(),
      ra = new Uint8Array(N * 4),
      qb = g.createBuffer(),
      db = g.createBuffer(),
      da = new Float32Array(ND * 4);
    for (i = 0; i < N * 4; i++) ra[i] = Math.random() * 256;
    for (i = 0; i < ND * 4; i++) da[i] = Math.random();
    g.bindBuffer(g.ARRAY_BUFFER, rb);
    g.bufferData(g.ARRAY_BUFFER, ra, g.STATIC_DRAW);
    g.bindBuffer(g.ARRAY_BUFFER, qb);
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
    g.bindBuffer(g.ARRAY_BUFFER, db);
    g.bufferData(g.ARRAY_BUFFER, da, g.STATIC_DRAW);
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    function pic(e, al) {
      var b = e.getBoundingClientRect(),
        nw = e.naturalWidth || e.videoWidth || 0,
        nh = e.naturalHeight || e.videoHeight || 0;
      if (!nw || !b.width) return;
      var cs_ = getComputedStyle(e),
        s = Math[cs_.objectFit === "contain" ? "min" : "max"](b.width / nw, b.height / nh),
        op = cs_.objectPosition.split(" "),
        x = ((b.width - nw * s) * parseFloat(op[0])) / 100,
        y = ((b.height - nh * s) * parseFloat(op[1])) / 100;
      q.save();
      q.beginPath();
      q.rect(b.left, b.top, b.width, b.height);
      q.clip();
      q.globalAlpha = al;
      try {
        q.drawImage(e, b.left + x, b.top + y, nw * s, nh * s);
      } catch (_) {}
      q.restore();
    }
    function cv(e) {
      var b = e.getBoundingClientRect();
      q.drawImage(e, b.left, b.top, b.width, b.height);
    }
    function fade(x0, y0, x1, y1, st) {
      var l = q.createLinearGradient(x0 * w, y0 * h, x1 * w, y1 * h);
      st.forEach(function (s) {
        l.addColorStop(s[0], "rgba(0,0,0," + s[1] + ")");
      });
      q.fillStyle = l;
      q.fillRect(0, 0, w, h);
    }
    function shot(i, end) {
      var S = k3.width / w,
        big = w > 860 && h > 560,
        ls = h <= 560;
      q.setTransform(S, 0, 0, S, 0, 0);
      q.globalCompositeOperation = "source-over";
      q.fillStyle = "#000";
      q.fillRect(0, 0, w, h);
      if (i === 0 || i === 6) {
        pic(i ? eb.querySelector("img") : $(".hero .dy img"), 1);
        fade(0, 0, 0, 1, [
          [0.78, 0],
          [1, 0.8],
        ]);
      } else if (i === 1) {
        pic($("#hs"), 1);
      } else if (i === 2) {
        lv.forEach(function (e) {
          var o = parseFloat(e.__o || 0);
          if (o > 0) pic(e, o);
        });
        if (!end) {
          if (big)
            fade(0, 0, 0, 1, [
              [0.36, 1],
              [0.46, 0.7],
              [0.62, 0],
              [0.82, 0],
              [1, 1],
            ]);
          else if (ls)
            fade(0, 0, 1, 0, [
              [0.34, 1],
              [0.48, 0.6],
              [0.66, 0],
            ]);
          else
            fade(0, 0, 0, 1, [
              [0, 0.8],
              [0.18, 0],
              [0.42, 0],
              [0.64, 1],
            ]);
        } else {
          q.fillStyle = "rgba(0,2,6,.42)";
          q.fillRect(0, 0, w, h);
          if (w > h)
            fade(0, 0, 1, 0, [
              [0.36, 0],
              [0.55, 0.72],
              [0.64, 1],
            ]);
          else
            fade(0, 0, 0, 1, [
              [0.36, 1],
              [0.56, 0.25],
              [0.66, 0.35],
              [0.92, 1],
            ]);
          fade(0, 0, 0, 1, [
            [0.46, 0],
            [0.74, 0.7],
            [0.94, 1],
          ]);
          q.globalCompositeOperation = "lighter";
          cv(hz);
        }
      } else if (i === 3) {
        if (G) {
          G.draw(0, 0, 1, 0);
          cv($("#gl"));
          if (big)
            fade(0, 0, 0, 1, [
              [0.8, 0],
              [1, 1],
            ]);
        }
      } else if (i === 4) pic(gal, 1);
      else {
        var e = ti[end],
          b = scr.getBoundingClientRect();
        pic(e, 1);
        if (end === 7)
          fade(0, b.top / h, 0, b.bottom / h, [
            [0, 0],
            [0.72, 0],
            [0.97, 1],
          ]);
        if (!e.classList.contains("c"))
          fade(0, b.top / h, 0, b.bottom / h, [
            [0, 0],
            [0.7, 0],
            [1, 1],
          ]);
      }
    }
    /* where the dust of a figure sits is worked out by assets/home-dust.js, a worker; until it answers the figure has none (f.ok) and
       its changes are plain fades */
    function read(f) {
      if (f.ask || !WK) return;
      f.ask = ++job;
      jobs[job] = f;
      var c2 = new OffscreenCanvas(k2[0], k2[1]);
      c2.getContext("2d").drawImage(k3, 0, 0, k2[0], k2[1]);
      var im = c2.transferToImageBitmap();
      WK.postMessage({ id: job, im: im, C: C, R: R, w: w, h: h, dpr: DPR }, [im]);
    }
    function told(e) {
      var m = e.data,
        f = jobs[m.id];
      delete jobs[m.id];
      if (!f || f.ask !== m.id) return; /* the window changed size meanwhile */
      f.ask = 0;
      if (!m.p) return;
      f.b = m.b;
      f.p = f.p || g.createBuffer();
      f.c = f.c || g.createBuffer();
      g.bindBuffer(g.ARRAY_BUFFER, f.p);
      g.bufferData(g.ARRAY_BUFFER, m.p, g.STATIC_DRAW);
      g.bindBuffer(g.ARRAY_BUFFER, f.c);
      g.bufferData(g.ARRAY_BUFFER, m.c, g.STATIC_DRAW);
      f.ok = true;
    }
    function skin(f) {
      if (!f.t) {
        f.t = g.createTexture();
        TX.push(f);
        if (TX.length > (ph ? 7 : 13)) {
          var o = TX.shift();
          if (L && (o === L[0] || o === L[1])) {
            TX.push(o);
            o = TX.shift();
          }
          g.deleteTexture(o.t);
          o.t = null;
        }
      }
      g.bindTexture(g.TEXTURE_2D, f.t);
      g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, k3);
      [
        [g.TEXTURE_MIN_FILTER, g.LINEAR],
        [g.TEXTURE_MAG_FILTER, g.LINEAR],
        [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE],
        [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE],
      ].forEach(function (e) {
        g.texParameteri(g.TEXTURE_2D, e[0], e[1]);
      });
    }
    /* where the dust sits is worked out once; the picture itself is taken again when it moves (the globe, the clips) */
    function fig(i, p, dry) {
      var end = p > 0.5,
        fixed = i !== 3 && i !== 5,
        k = i === 2 && end ? "2e" : "" + i,
        odd = i === 2 && p > 0.05 && p < 0.92;
      if (i === 5) {
        sw = null;
        if (dry) return;
      }
      if (dry && F[k] && F[k].ok) return;
      if (fixed && !odd && !dry && F[k] && F[k].ok && F[k].t) return F[k];
      play[i](1, 0, p, pos[i][0], 0, 0);
      if (i === 5) {
        k = "t" + tv;
        ti.forEach(function (e) {
          e.pause();
        });
      }
      var f = (F[k] = F[k] || {});
      shot(i, i === 5 ? tv : end);
      if (!f.ok) read(f);
      if (odd) f = { p: f.p, c: f.c, b: f.b, ok: true };
      if (!dry) skin(f);
      return f;
    }
    function tool(k, anew, dry) {
      var f = (F["t" + k] = F["t" + k] || {});
      if (!f.ok || anew || !f.t) {
        shot(5, k);
        if (!f.ok) read(f);
        if (!dry) skin(f);
      }
      return f;
    }
    function at(b, i, n, t, nm) {
      g.bindBuffer(g.ARRAY_BUFFER, b);
      g.vertexAttribPointer(i, n, t, nm, 0, 0);
    }
    var me = {
      size: function () {
        w = innerWidth;
        h = c.clientHeight || innerHeight;
        c.width = w * FD_ * rs;
        c.height = h * FD_ * rs;
        k2[0] = Math.min(1200, Math.round(w * (w > 860 ? 1 : 2)));
        k2[1] = Math.round((k2[0] * h) / w);
        k3.width = Math.min(w > 860 ? 2048 : 1170, Math.round(w * DPR));
        k3.height = Math.round((k3.width * h) / w);
        for (var k in F) {
          F[k].ok = false;
          F[k].ask = 0;
        }
        jobs = {};
        TX.forEach(function (f) {
          g.deleteTexture(f.t);
          f.t = null;
        });
        TX = [];
        cur = -1;
      },
      /* whether the dust of a scene is ready, p along */
      has: function (i, p) {
        var f = F[i === 5 ? "t" + tv : i === 2 && p > 0.5 ? "2e" : "" + i];
        return !!f && !!f.ok;
      },
      hasTool: function (k) {
        return !!F["t" + k] && !!F["t" + k].ok;
      },
      warm: function (i, end, dry) {
        fig(i, end ? 1 : 0, dry);
        last = -1;
        done = "";
      },
      tool: function (k) {
        if ((!F["t" + k] || !F["t" + k].ok) && ti[k].readyState > 1) tool(k, false, true);
      },
      swap: function (a, b) {
        ti[a].pause();
        L = [tool(a, true), tool(b)];
        pa = pb = -1;
        sd = b * 1.7 + a;
      },
      paint: paint,
      start: function (a, b, p, q_) {
        if (ns !== rs) {
          rs = ns;
          c.width = w * FD_ * rs;
          c.height = h * FD_ * rs;
        }
        L = null;
        var A = fig(a, p);
        L = [A, A];
        L = [A, fig(b, q_)];
        pa = a;
        pb = b;
        sd = Math.min(a, b) * 2.3 + 0.7;
      },
      /* the cover at rest: only its dust */
      idle: function (T) {
        begin();
        if (!T1) T1 = T;
        lift(0, T, sm(0.6, 3.6, T - T1));
      },
      off: function () {
        if (on) {
          on = false;
          c.style.visibility = "hidden";
        }
      },
    };
    if (window.Worker && window.OffscreenCanvas) {
      WK = new Worker(DATA.dust);
      WK.onmessage = told;
      WK.onerror = function () {
        WK = null;
      };
    }
    compile(g, [D1, D2, D3], function (ps) {
      PD = ps[0];
      PT = ps[1];
      PH = ps[2];
      me.size();
      MO = me;
    });
    function begin() {
      if (!on) {
        on = true;
        c.style.visibility = "visible";
      }
      g.viewport(0, 0, c.width, c.height);
      g.clearColor(0, 0, 0, 0);
      g.clear(g.COLOR_BUFFER_BIT);
    }
    function arr(n) {
      for (var i = 0; i < 5; i++) i < n ? g.enableVertexAttribArray(i) : g.disableVertexAttribArray(i);
    }
    function lift(t, T, al) {
      var im = $(".hero .dy img"),
        nw = im.naturalWidth,
        nh = im.naturalHeight;
      if (!nw) return;
      var tall = nh > nw,
        s = Math.max(w / nw, h / nh),
        oy = (h - nh * s) * (tall ? 0.58 : 0.5),
        r = ((tall ? 0.5682 : 0.713) * nh * s) / h,
        cy = ((tall ? 1.219 : 1.4594) * nh * s + oy) / h;
      arr(1);
      g.useProgram(PH.p);
      at(db, 0, 4, g.FLOAT, false);
      g.uniform4f(PH.u, t, T, 0, (ph ? 1.25 : 1.2) * Math.max(1, FD_ * 0.8 * rs));
      g.uniform4f(PH.e, w / h / 2, cy, r, Math.asin(Math.min(0.98, (w / h / 2 / r) * 1.04)));
      g.uniform1f(PH.A_, w / h);
      g.uniform1f(PH.G_, al * (DPR > 1.4 ? 0.95 : 0.8));
      g.drawArrays(g.POINTS, 0, ND);
    }
    function orb(i) {
      if (i === 0 || i === 6) {
        var im = i ? eb.querySelector("img") : $(".hero .dy img"),
          nw = im.naturalWidth,
          nh = im.naturalHeight,
          tall = nh > nw,
          s = Math.max(w / nw, h / nh),
          oy = (h - nh * s) * (tall ? 0.58 : 0.5);
        return [w / h / 2, ((i ? 2.0234 : tall ? 1.219 : 1.4594) * nh * s + oy) / h, ((i ? 1.3128 : tall ? 0.5682 : 0.713) * nh * s) / h];
      }
      if (i === 3 && w > 860 && h > 560) {
        var z = Math.min(0.84, (0.6 * w) / h);
        return [w / h / 2, 0.81, z / 2];
      }
      return [0, 0, 0];
    }
    function plate(f, t, b, al) {
      if (!f.t || al <= 0) return;
      arr(1);
      g.useProgram(PT.p);
      g.activeTexture(g.TEXTURE0);
      g.bindTexture(g.TEXTURE_2D, f.t);
      g.uniform1i(PT.X, 0);
      g.uniform1f(PT.A_, w / h);
      g.uniform1f(PT.S_, b ? sd + 3.1 : sd);
      var o_ = orb(b ? pb : pa);
      g.uniform3f(PT.O, o_[0], o_[1], o_[2]);
      g.uniform4f(PT.k, t, b, Math.max(1, DPR), al);
      at(qb, 0, 2, g.FLOAT, false);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    }
    function paint(t, T) {
      var d_ = (T - lp) * 1000;
      lp = T;
      if (d_ > 4 && d_ < 260) {
        av += (d_ - av) * 0.12;
        if (av > 18.5 && (qf > 0.3 || rs > 0.7)) {
          if (qf > 0.3) qf *= av > 28 ? 0.55 : 0.8;
          else ns = 0.7;
          av = 17;
        }
      }
      begin();
      if (t < 0.6) plate(L[0], t, 0, sm(0, 0.035, t));
      if (t > 0.38) plate(L[1], t, 1, 1);
      if (pa === 0 && t < 0.6) lift(t * 2, T, 1 - sm(0.12, 0.55, t));
      if (pb === 0 && t > 0.6) lift(0, T, sm(0.6, 1, t));
      arr(5);
      g.useProgram(PD.p);
      at(L[0].p, 0, 2, g.FLOAT, false);
      at(L[1].p, 1, 2, g.FLOAT, false);
      at(L[0].c, 2, 4, g.UNSIGNED_BYTE, true);
      at(L[1].c, 3, 4, g.UNSIGNED_BYTE, true);
      at(rb, 4, 4, g.UNSIGNED_BYTE, true);
      g.uniform4f(PD.u, t, T, 0, (ph ? 1.2 : 1.15) * Math.max(1, FD_ * 0.8 * rs));
      g.uniform1f(PD.A_, w / h);
      g.uniform1f(PD.S_, sd);
      g.uniform2f(PD.B_, L[0].b || 1, L[1].b || 1);
      g.uniform1f(PD.G_, Math.min(1, 0.62 / Math.sqrt(qf)));
      g.drawArrays(g.POINTS, 0, Math.round(N * qf));
    }
  })();
  /* a: how far in (0..1), o: how far out, p: progress while it holds */
  wd.forEach(function (e, i) {
    e.style.transitionDelay = (calm ? 0 : 0.15 + i * 0.16) + "s";
  });
  var S = -1,
    X = null,
    pd = [],
    PX = [[$(".bgs")], [$("#hs")], null, [$("#gl")], [$(".lib .bg")], [scr], [eb]];
  var play = [
    function (a, o, p, y) {
      if (tp) op(tp, 1 - sm(0, 0.3, o));
    },
    function (a, o, p, y, t) {
      var q = o > 0 || a > 0.8 ? 1 : 0,
        n = q * wd.length;
      if (n !== lit) {
        lit = n;
        wd.forEach(function (w, i) {
          w.classList.toggle("lit", i < n);
        });
      }
    },
    function (a, o, p) {
      dive(p, a, o);
    },
    function (a, o, p, y, t, d) {
      if (G) G.draw(t, a < 1 || o > 0 ? 0 : d, 1, 0);
    },
    function (a, o) {},
    function (a, o, p, y, t) {
      var n = hov >= 0 ? hov : Math.min(tl.length - 1, Math.floor(cl(p) * tl.length)),
        rest = a > 0.97 && o < 0.01;
      if (n !== tn) {
        tn = n;
        tl.forEach(function (e, i) {
          e.classList.toggle("on", i === n);
        });
      }
      /* one tool becomes the next in the same way as the scenes do, on its own clock */
      if (sw && rest) {
        var q = Math.min(1, (t - sw.t) / 1.7);
        if (q >= 1) {
          tv = sw.n;
          sw = null;
          vs = 0;
        } else {
          MO.paint(q, t);
          op(ti[tv], 1 - sm(0.035, 0.08, q));
          op(ti[sw.n], sm(0.955, 0.995, q));
          return;
        }
      }
      if (!rest) {
        if (sw) sw = null;
        tv = n;
      } else if (n !== tv) {
        need(ti[n]);
        if (MO && t && ti[n].readyState > 1 && ti[tv].readyState > 1 && MO.hasTool(n) && MO.hasTool(tv)) {
          MO.swap(tv, n);
          sw = { n: n, t: t };
          MO.paint(0, t);
          return;
        }
        tv = n;
        vs = 0;
      }
      ti.forEach(function (e, i) {
        op(e, i === tv ? 1 : 0);
      });
      var w = rest ? 10 + tv : 1;
      if (vs !== w) {
        vs = w;
        ti.forEach(function (e, i) {
          if (i === tv && rest && !calm) {
            need(e);
            var r = e.play();
            if (r && r.catch) r.catch(function () {});
          } else e.pause();
        });
      }
    },
    function (a) {},
  ];
  /* a link reached with the keyboard brings its scene on */
  document.addEventListener("focusin", function (e) {
    var s = e.target.closest && e.target.closest(".s");
    if (!s) return;
    var i = secs.indexOf(s);
    if (pins[i].classList.contains("live") && !(i === 2)) return;
    var y = pos[i][0];
    if (i === 2 && e.target.closest("#strait")) y = pos[3][0] - T * 0.6 - vh * 0.2;
    S = -1;
    scrollTo({ top: y, behavior: "instant" });
  });
  /* what each scene needs, fetched after the page and in its order; a phone gets smaller copies (-s) */
  var SM = innerWidth <= 860,
    im1 = function (e) {
      return e.complete && e.naturalWidth > 0;
    };
  function srcOf(e) {
    var u = e.getAttribute("data-src");
    return SM ? u.replace(/\.(webp|mp4)/, "-s.$1") : u;
  }
  function need(e) {
    if (!e.src) e.src = srcOf(e);
    return e;
  }
  function ready(i) {
    return i === 0
      ? im1($(".hero .dy img"))
      : i === 1
        ? im1($("#hs"))
        : i === 2
          ? lv.every(im1)
          : i === 3
            ? !!G
            : i === 4
              ? im1(gal)
              : i === 5
                ? ti[tv].readyState > 1
                : im1(eb.querySelector("img"));
  }
  function pictures(es) {
    return Promise.all(
      es.map(function (e) {
        need(e);
        return e.decode
          ? e.decode().catch(function () {})
          : new Promise(function (r) {
              e.onload = e.onerror = r;
            });
      }),
    );
  }
  function clip(k) {
    return new Promise(function (r) {
      var e = ti[k],
        q = function () {
          r();
        };
      if (e.readyState > 1) return r();
      e.addEventListener("loadeddata", q, { once: true });
      e.addEventListener("error", q, { once: true });
      setTimeout(q, 9000);
      e.preload = "auto";
      need(e);
      e.load();
    });
  }
  function points() {
    return fetch(DATA.world)
      .then(function (r) {
        if (!r.ok) throw 0;
        return r.arrayBuffer();
      })
      .then(function (b) {
        G = globe(new Int16Array(b));
        if (G) G.size();
        done = "";
      })
      .catch(function () {});
  }
  /* each figure is read into dust in a quiet moment (nothing changing, nobody scrolling), the nearest scenes first */
  var moved = 0,
    up = calm;
  addEventListener(
    "scroll",
    function () {
      moved = performance.now();
    },
    { passive: true },
  );
  function warm() {
    if (!MO) return void setTimeout(warm, 300);
    if (X || sw || !up || document.hidden || performance.now() - moved < 250) return void setTimeout(warm, 160);
    var jobs = [
        [0, 0],
        [1, 0],
        [2, 0],
        [2, 1],
        [3, 0],
        [4, 0],
        [6, 0],
      ].concat(
        ti.map(function (e, k) {
          return [5, k];
        }),
      ),
      job = jobs
        .filter(function (a) {
          return a[0] === 5 ? ti[a[1]].readyState > 1 && !MO.hasTool(a[1]) : ready(a[0]) && !MO.has(a[0], a[1]);
        })
        .sort(function (a, b) {
          return Math.abs(a[0] - S - 0.2) - Math.abs(b[0] - S - 0.2);
        })[0];
    if (job) {
      if (job[0] === 5) MO.tool(job[1]);
      else MO.warm(job[0], job[1], SM && job[0] > 1);
    }
    setTimeout(warm, job ? 220 : 900);
  }
  function rest(ms) {
    return new Promise(function (r) {
      setTimeout(r, ms);
    });
  }
  /* the files are asked for at once; what costs work (decoding, the globe, the films) waits for the opening to end */
  function fetchAll() {
    var slow = navigator.connection && navigator.connection.saveData;
    lv.concat([gal, eb.querySelector("img")]).forEach(need);
    opened
      .then(function () {
        return pictures(lv);
      })
      .then(function () {
        return Promise.all([points(), pictures([gal])]);
      })
      .then(function () {
        return clip(0);
      })
      .then(function () {
        return pictures([eb.querySelector("img")]);
      })
      .then(function () {
        done = "";
        if (!slow)
          ti.slice(1).reduce(function (p, e, k) {
            return p
              .then(function () {
                return clip(k + 1);
              })
              .then(function () {
                return rest(120);
              });
          }, Promise.resolve());
      });
  }
  var am_ = false;
  /* which scene the page asks for; a little slack so that it does not flicker at the edge */
  function want(y) {
    var D = 0;
    for (var i = 1; i < pos.length; i++) if (y >= pos[i][0] - T * (i <= S ? 0.72 : 0.6)) D = i;
    return D;
  }
  function prg(i, y) {
    var a = i ? pos[i][0] - T * 0.6 + vh * 0.1 : 0,
      b = pos[i + 1] ? pos[i + 1][0] - T * 0.6 - vh * 0.1 : a + 1;
    return cl((y - a) / Math.max(1, b - a));
  }
  /* the page asks for a scene and the change runs by itself, at its own even pace, however the wheel moves. Turn back half way and it turns back */
  function tick(t) {
    t /= 1000;
    var dt = Math.min(0.05, t - lt),
      y = scrollY,
      i,
      mov,
      k = 0;
    lt = t;
    if (document.documentElement.classList.contains("pane-idle")) {
      setTimeout(function () {
        requestAnimationFrame(tick);
      }, 200);
      return;
    }
    requestAnimationFrame(tick);
    if (document.hidden) return;
    if (calm) sy = y;
    else {
      sy += (y - sy) * (1 - Math.exp(-dt * 6));
      if (Math.abs(y - sy) < 0.3) sy = y;
      px += (mx - px) * 0.06;
      py += (my - py) * 0.06;
    }
    var D = want(y);
    if (S < 0) {
      S = D;
      X = null;
      for (i = 0; i < secs.length; i++) pd[i] = prg(i, y);
    }
    if (!X && D !== S) {
      pd[D] = D > S ? 0 : 1;
      X = { a: S, b: D, u: 0, s: 1, m: !!MO && ready(S) && ready(D) && MO.has(S, pd[S]) && MO.has(D, pd[D]) };
      if (X.m) MO.start(S, D, pd[S], pd[D]);
      last = -1;
    } else if (X) {
      var g = D === X.a ? -1.2 : D === X.b ? 1 : 1.9;
      X.s += (g - X.s) * (1 - Math.exp(-dt * 8));
      X.u += (dt / (X.m ? 2.3 : 0.6)) * X.s;
      if (X.u >= 1) {
        S = X.b;
        X = null;
      } else if (X.u <= 0 && X.s < 0) {
        S = X.a;
        X = null;
      }
    }
    if (X) {
      var u = cl(X.u);
      k = u + 0.35 * u * (1 - u);
    }
    if (!X) {
      var go = prg(S, y),
        df = go - pd[S],
        mx_ = dt * (S === 2 ? 0.6 : S === 5 ? 20 : 2.5);
      if (calm) pd[S] = go;
      else {
        df *= 1 - Math.exp(-dt * 8);
        pd[S] += df > mx_ ? mx_ : df < -mx_ ? -mx_ : df;
        if (Math.abs(go - pd[S]) < 0.0005) pd[S] = go;
      }
    }
    mov = sy.toFixed(1) + px.toFixed(3) + py.toFixed(3) + hov + "|" + S + (X ? "x" : "") + pd[S].toFixed(4);
    var still = mov === done && !X,
      cover = !X && S === 2 && pd[2] > 0.12;
    done = mov;
    for (i = 0; i < secs.length; i++) {
      var A = X ? i === X.a : i === S,
        B = X && i === X.b,
        pin = pins[i];
      if (!A && !B) {
        if (pin.__v !== 0) {
          pin.__v = 0;
          pin.style.opacity = 0;
          pin.__p = "";
          pin.style.visibility = "hidden";
          pin.classList.add("hid");
          pin.classList.remove("live");
          if (i === 5) {
            ti.forEach(function (e) {
              e.pause();
            });
            vs = 0;
          }
        }
        continue;
      }
      var v = 1,
        z = 1;
      if (X) {
        if (!X.m) v = A ? 1 - k : k;
        else if (PX[i]) {
          v = A ? 1 - sm(0, 0.16, k) : sm(0.7, 0.96, k);
          z = A ? 1 - sm(0.035, 0.09, k) : sm(0.955, 0.995, k);
        } else v = A ? 1 - sm(0.035, 0.11, k) : sm(0.955, 0.995, k);
      }
      if (pin.__v !== 1) {
        pin.__v = 1;
        pin.classList.remove("hid");
      }
      op(pin, v);
      if (MO && PX[i])
        PX[i].forEach(function (e) {
          op(e, z);
        });
      if (pin.style.visibility !== "visible") pin.style.visibility = "visible";
      var L = !X || (B && (k > 0.7 || !X.m));
      if (pin.__l !== L || !pin.classList.contains("live") === L) {
        pin.__l = L;
        pin.classList.toggle("live", L);
      }
      if (i === 3 && X && X.m && !(B && k > 0.93));
      else if (!still || i === 3 || (i === 5 && (sw || tn !== tv))) play[i](B ? Math.min(k, 0.999) : 1, A && X ? Math.max(k, 0.001) : 0, pd[i], y, t, dt);
    }
    if (MO) {
      if (X && X.m) MO.paint(k, t);
      else if (!sw) {
        if (S === 0) up && MO.idle(t);
        else MO.off();
      }
    }
    if (up && !cover && AM && (!calm || !still) && (!X || (am_ = !am_))) AM.draw(calm ? 0 : t, px, py);
    if (!still) {
      space(sy, !cover);
      var n = X ? X.b : S;
      if (n !== act) {
        act = n;
      }
    }
  }
  /* the opening (assets/home-scenes.css, html.opening): it starts once the Earth is here and decoded, so it never begins half drawn, and it
     moves nothing but opacity and size, which the browser does on its own whatever the page is busy with */
  var root = document.documentElement,
    opened = new Promise(function (r) {
      var im = $$(".hero .bg img");
      function end() {
        if (up) return;
        up = true;
        hb[0].classList.add("off");
        root.classList.remove("opening", "opening--quick", "is-live");
        r();
      }
      if (!root.classList.contains("opening") || scrollY > 40) return end();
      Promise.race([
        Promise.all(
          im.map(function (e) {
            return e.decode ? e.decode().catch(function () {}) : 0;
          }),
        ),
        rest(3500),
      ]).then(function () {
        var ms = root.classList.contains("opening--quick") ? 2300 : 4300;
        /* where the top of the world is, for the light that opens over it */
        var e = $(".hero .dy img"),
          nh = e.naturalHeight,
          b = e.clientHeight,
          tall = nh > e.naturalWidth,
          k = nh * Math.max(e.clientWidth / e.naturalWidth, b / nh);
        if (nh) $(".sun").style.setProperty("--limb", ((b - k) * (tall ? 0.58 : 0.5) + k * (tall ? 0.6508 : 0.7464)).toFixed(1) + "px");
        requestAnimationFrame(function () {
          root.classList.add("is-live");
          setTimeout(end, ms);
        });
        addEventListener(
          "scroll",
          function () {
            if (scrollY > vh * 0.25) end();
          },
          { passive: true },
        );
        try {
          sessionStorage.setItem("andra-opened", "1");
        } catch (e) {
          /* private mode */
        }
      });
    });
  warm();
  if (document.readyState === "complete") fetchAll();
  else addEventListener("load", fetchAll);
  /* a phone changes the height of the window every time its bar hides or shows: not a new size, and nothing is measured again */
  var W0 = innerWidth,
    H0 = innerHeight;
  addEventListener("resize", function () {
    if (innerWidth === W0 && matchMedia("(pointer: coarse)").matches && Math.abs(innerHeight - H0) < H0 * 0.28) return;
    W0 = innerWidth;
    H0 = innerHeight;
    size();
  });
  addEventListener("load", size);
  if (document.fonts)
    document.fonts.ready.then(function () {
      last = -1;
      done = "";
    });
  size();
  requestAnimationFrame(tick);
})();

/* leaving for another page: the scene carries the eye in, then the page changes; the next page knows it comes from here */
(function () {
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches,
    going = false;
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a || going) return;
    var href = a.getAttribute("href");
    if (!href || href.charAt(0) === "#" || a.target || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    if (a.origin !== location.origin) return;
    try {
      sessionStorage.setItem("andra-arrive", String(Date.now()));
    } catch (err) {
      /* private mode */
    }
    if (reduce) return;
    e.preventDefault();
    going = true;
    document.documentElement.classList.add("is-leaving");
    setTimeout(function () {
      location.href = a.href;
    }, 640);
  });
  addEventListener("pageshow", function (e) {
    if (e.persisted) {
      going = false;
      document.documentElement.classList.remove("is-leaving");
    }
  });
  // the homepage opts in to moves across pages only to be arrived at (HOME_VT): going, it has made its own way out
  addEventListener("pageswap", function (e) {
    if (e.viewTransition) e.viewTransition.skipTransition();
  });
})();

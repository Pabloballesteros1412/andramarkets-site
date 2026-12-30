/* Andra Markets homepage (owner-approved, 30 Dec 2026: docs/proposals/home-idea.html): the phone menu, then one fixed stage where
   seven scenes cross in place while the page scrolls under them: one fades into the next (assets/home-scenes.css, .pin.live), which the
   browser does on its own, whatever this file is busy with. DESIGN.md, Homepage, says what each scene is; the pictures are in assets/home/. */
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
    lite = false,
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
    var vs =
        "attribute vec4 a;uniform vec4 u;uniform vec3 v;uniform vec4 q;uniform float r;varying vec4 c;void main(){float X=q.w;float o=radians(a.x)+u.x,l=radians(a.y);vec3 p=vec3(cos(l)*sin(o),sin(l),cos(l)*cos(o));float ct=cos(u.y),st=sin(u.y);p=vec3(p.x,p.y*ct-p.z*st,p.y*st+p.z*ct);{float w=X*(.5+a.w)*1.1,cw=cos(w),sw=sin(w);p.xy=mat2(cw,sw,-sw,cw)*p.xy*(1.+X*(.15+a.w*1.9));}float t=a.z;float air=t==2.||t==4.?1.012:1.;gl_Position=vec4(p.x*air*u.z*v.x+v.y,p.y*air*u.z+v.z,0.,1.);float f=mix(smoothstep(-.02,.22,p.z),1.,X),e=1.-p.z;vec3 k;float s,al;if(t<.5){k=vec3(.42,.62,.92);s=2.6;al=.85;}else if(t<1.5){k=vec3(1.,.58,.26);s=2.5+a.w*1.6;al=.62*q.x;}else if(t<2.5){k=vec3(.92,.95,1.);s=1.35;al=.34*q.z;}else if(t<3.5){k=vec3(.16,.52,1.);s=2.7;al=.85*q.y;}else{k=vec3(1.);s=3.2;al=.95*q.z;}al*=f*(1.-X*X);al*=.8+.2*sin(u.w*1.6+a.w*40.);gl_PointSize=s*r*(t<.5?1.15:1.45);c=vec4(k*al,al);}",
      fs =
        "precision mediump float;varying vec4 c;void main(){float d=length(gl_PointCoord-.5)*2.;float m=exp(-d*d*3.2)*step(d,1.);gl_FragColor=vec4(c.rgb*m,c.a*m*.35);}",
      vb = "attribute vec4 a;varying vec2 p;void main(){p=a.xy;gl_Position=vec4(a.xy,0.,1.);}",
      fb =
        "precision highp float;varying vec2 p;uniform vec3 v;uniform float z;uniform float k;void main(){vec2 q=vec2((p.x-v.y)/v.x,p.y-v.z)/z;float r=length(q),s=clamp(.5+.62*dot(normalize(q+1e-4),normalize(vec2(-.5,.85))),0.,1.);vec3 c=vec3(0.);float a=0.;if(r<1.){float m=sqrt(1.-r*r);float f=pow(1.-m,3.2);c=vec3(.012,.022,.038)+vec3(.20,.42,.78)*f*(.10+.75*s*s);a=1.;}float h=max(r-1.,0.);float g=exp(-h*26.)*.55+exp(-h*7.)*.14;if(r>=1.){c=vec3(.28,.54,1.)*g*(.06+.94*s*s);a=g*.6;}float e=smoothstep(1.006,.998,r)*smoothstep(.988,1.,r);c+=vec3(.55,.76,1.)*e*.7*s*s;float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5)-.5;gl_FragColor=vec4(c+n/255.,a)*k;}";
    var B1 = g.createBuffer(),
      B2 = g.createBuffer(),
      p1,
      p2,
      u1,
      u2,
      w = 0,
      h = 0,
      rot = 0.55,
      vel = 0,
      drag = null,
      f = [1, 1, 1],
      to = [1, 1, 1];
    compile(
      g,
      [
        [vs, fs, ["a"]],
        [vb, fb, ["a"]],
      ],
      function (ps) {
        g.bindBuffer(g.ARRAY_BUFFER, B1);
        g.bufferData(g.ARRAY_BUFFER, new Float32Array(b), g.STATIC_DRAW);
        g.bindBuffer(g.ARRAY_BUFFER, B2);
        g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 0, 0, 1, -1, 0, 0, -1, 1, 0, 0, 1, 1, 0, 0]), g.STATIC_DRAW);
        g.enableVertexAttribArray(0);
        u1 = ps[0];
        u2 = ps[1];
        p2 = u2.p;
        p1 = u1.p;
        G.size();
        G.draw(0, 0, 1, 0);
        done = "";
      },
    );
    var D_ = 1;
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
        D_ = lite ? 1 : Math.min(1.5, DPR);
        c.width = w * D_;
        c.height = h * D_;
      },
      draw: function (t, dt, near, boom) {
        if (!p1) return;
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
        g.uniform1f(u1.r, D_ * Math.max(0.8, Math.min(1.5, h / 900)));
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
    /* no graphics card at work (the browser draws it all by itself): light from the start */
    var dbg = g.getExtension("WEBGL_debug_renderer_info");
    lite = /swiftshader|llvmpipe|software|basic render/i.test(g.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : g.RENDERER) || "");
    if (lite) document.documentElement.classList.add("lite");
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
      /* whether it has been drawn at its full light */
      on: function () {
        return born && lt - born > 2.6;
      },
      size: function () {
        w = c.clientWidth;
        h = c.clientHeight;
        c.width = w;
        c.height = h;
        g.viewport(0, 0, w, h);
      },
      draw: function (t, x, y) {
        if (!ok) return;
        if (!born) born = t || 1;
        g.clearColor(0, 0, 0, 0);
        g.clear(g.COLOR_BUFFER_BIT);
        g.uniform4f(U, t, w / h, h / 900, calm ? 1.6 : 1.6 * sm(0, 2.5, t - born));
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
    lv = $$(".lv img"),
    sh = [$(".sh0"), $(".sh1"), $(".sh2")],
    t0 = $(".t0"),
    t1 = $(".t1"),
    here = $(".here"),
    src = $(".dive .src"),
    ti = $$(".scr video"),
    vs = -1,
    tl = $$(".tl li"),
    pos = [],
    tn = 0,
    tv = 0,
    hov = -1,
    lt = 0,
    sy = scrollY,
    done = "",
    vh = innerHeight,
    T = 1,
    F0 = [0.4, 0.4];
  var gal = $(".lib .bg img"),
    eb = $(".end .bg");
  var sm = function (a, b, v) {
      v = cl((v - a) / (b - a));
      return v * v * (3 - 2 * v);
    },
    so = function (e, v) {
      v = v.toFixed(3);
      if (e.__o !== v) {
        e.__o = v;
        e.style.opacity = v;
        e.style.visibility = v === "0.000" ? "hidden" : "inherit";
      }
    },
    mv = function (e, v, all) {
      if (calm && !all) return;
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
    if (AM) AM.size();
    if (LI) LI.size();
    S = -1;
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
    if (!on || lite) return;
    mv(L3[0], "translate3d(" + (-px * 12).toFixed(1) + "px," + (-py * 10 - Math.min(y * 0.02, 40)).toFixed(1) + "px,0)");
    mv(L3[1], "translate3d(" + (-px * 24).toFixed(1) + "px," + wrap(-py * 18 - y * 0.05, tF).toFixed(1) + "px,0)");
    mv(L3[2], "translate3d(" + (-px * 46).toFixed(1) + "px," + wrap(-py * 34 - y * 0.11, tN).toFixed(1) + "px,0)");
  }
  /* the dive: each capture of the map is a level; zoom doubles the scale, a new level fades in over the last.
   It comes in from far off, as a world among the stars, and leaves by pulling back out */
  var ZS = lv.map(function (i) {
    return +i.dataset.z;
  });
  function dive(p) {
    var k = calm ? (p < 0.4 ? 0 : 1) : sm(0.06, 0.5, p),
      z = 2.48 + (7.62 - 2.48) * k + 0,
      l5 = calm ? k : sm(0.48, 0.58, p),
      g = calm ? k : sm(0.06, 0.4, p);
    /* from the top level down: one that covers the whole stage hides all those under it, so only one or two are ever painted */
    var bw = Math.max(W, 1.7778 * H),
      bh = bw / 1.7778,
      gx = (0.5 - F0[0]) * W * (1 - g),
      gy = ((W > 860 && H > 560 ? 0.735 : 0.5) - F0[1]) * H * (1 - g),
      cx = F0[0] * W + gx,
      cy = F0[1] * H + gy,
      full = false;
    for (var i = lv.length - 1; i >= 0; i--) {
      var e = lv[i],
        s = Math.pow(2, z - ZS[i]),
        o = full ? 0 : i === 0 ? 1 : i === 5 ? l5 : sm(0.62, 0.92, s);
      so(e, o);
      if (o > 0) mv(e, "translate3d(" + gx.toFixed(1) + "px," + gy.toFixed(1) + "px,0) scale(" + s.toFixed(4) + ")", true);
      if (o === 1 && e.naturalWidth && (bw * s) / 2 >= Math.max(cx, W - cx) + 4 && (bh * s) / 2 >= Math.max(cy, H * 1.12 - cy) + 4) full = true;
    }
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
  /* the fine dust that keeps lifting off the edge of the world on the cover */
  var LI = null;
  (function () {
    var c = $("#mo"),
      g = !calm && c.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: true });
    if (!g) return;
    var n = innerWidth <= 860 ? 1800 : 4500,
      d = new Float32Array(n * 4),
      w = 0,
      h = 0,
      T1 = 0,
      U,
      E;
    for (var i = 0; i < n * 4; i++) d[i] = Math.random();
    var me = {
      size: function () {
        w = innerWidth;
        h = c.clientHeight || innerHeight;
        c.width = w;
        c.height = h;
        g.viewport(0, 0, w, h);
        /* where the edge is in the picture as it is shown: its centre and radius, in heights of the stage */
        var im = $(".hero .dy img"),
          nw = im.naturalWidth,
          nh = im.naturalHeight,
          tall = nh > nw,
          s = Math.max(w / nw, h / nh) || 0,
          oy = (h - nh * s) * (tall ? 0.58 : 0.5),
          r = ((tall ? 0.5682 : 0.713) * nh * s) / h;
        E = s && [w / h / 2, ((tall ? 1.219 : 1.4594) * nh * s + oy) / h, r, Math.asin(Math.min(0.98, (w / h / 2 / r) * 1.04))];
      },
      draw: function (T) {
        if (!E) return;
        if (!T1) T1 = T;
        g.clearColor(0, 0, 0, 0);
        g.clear(g.COLOR_BUFFER_BIT);
        g.uniform4f(U.u, 0, T, 0, 1.2);
        g.uniform4f(U.e, E[0], E[1], E[2], E[3]);
        g.uniform1f(U.A_, w / h);
        g.uniform1f(U.G_, sm(0, 3, T - T1));
        g.drawArrays(g.POINTS, 0, n);
      },
    };
    compile(
      g,
      [
        [
          "precision highp float;attribute vec4 r;uniform vec4 u,e;uniform float A_,G_;varying vec4 v;vec3 nz(vec3 p){return vec3(sin(p.y*2.1+p.z*1.3)+sin(p.z*3.7+p.x*1.9),sin(p.z*2.3+p.x*1.7)+sin(p.x*3.1+p.y*2.9),sin(p.x*2.7+p.y*1.1)+sin(p.y*3.3+p.z*2.2));}void main(){float T=u.y,li=fract(r.x+T*(.028+.03*r.z)),s=(r.y*2.-1.);s=s*(.35+.65*abs(s));float th=s*e.w;float up=li*li*(.05+.30*r.w*r.w)*(1.+u.x*.8)+.0015;vec2 o=vec2(e.x+(e.z+up)*sin(th),e.y-(e.z+up)*cos(th));vec3 n=nz(vec3(o*3.1,r.z*5.+T*.11));o+=n.xy*(.001+.055*li);o.x+=li*li*.05;vec2 c_=o-e.xy;float q_=length(c_);o=e.xy+c_/q_*max(q_,e.z+.0008);gl_Position=vec4(o.x/A_*2.-1.,1.-o.y*2.,0.,1.);gl_PointSize=max(1.,u.w*(1.+.5*r.z*r.w));float al=smoothstep(0.,.05,li)*pow(1.-li,1.6)*(.30+.70*r.w)*(.42+.58*exp(-abs(s)*2.4))*(.8+.2*sin(T*1.3+r.z*40.));v=vec4(mix(vec3(.74,.85,1.),vec3(1.),exp(-abs(s)*4.)),al*G_);}",
          "precision mediump float;varying vec4 v;void main(){vec2 d=gl_PointCoord-.5;float m=(1.-smoothstep(0.,1.,dot(d,d)*4.))*v.a;gl_FragColor=vec4(v.rgb*m,0.);}",
          ["r"],
        ],
      ],
      function (ps) {
        U = ps[0];
        g.useProgram(U.p);
        g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
        g.bufferData(g.ARRAY_BUFFER, d, g.STATIC_DRAW);
        g.enableVertexAttribArray(0);
        g.vertexAttribPointer(0, 4, g.FLOAT, false, 0, 0);
        g.enable(g.BLEND);
        g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
        me.size();
        LI = me;
      },
    );
  })();
  wd.forEach(function (e, i) {
    e.style.transitionDelay = (calm ? 0 : 0.25 + i * 0.14) + "s";
  });
  var S = -1,
    pd = [],
    up = calm;
  /* what a scene does while it is on. p: how far the page has scrolled through it */
  var play = {
    2: dive,
    3: function (p, t, d) {
      if (G) G.draw(t, d, 1, 0);
    },
    5: function (p) {
      var n = hov >= 0 ? hov : Math.min(tl.length - 1, Math.floor(cl(p) * tl.length));
      if (n !== tn) {
        tn = n;
        tl.forEach(function (e, i) {
          e.classList.toggle("on", i === n);
        });
      }
      film(n);
      if (n !== tv && ti[n].readyState > 1) tv = n;
      if (tv === vs) return;
      vs = tv;
      film(tv + 1);
      ti.forEach(function (e, i) {
        e.classList.toggle("on", i === tv);
        if (i !== tv) return;
        var r = !calm && e.play();
        if (r && r.catch) r.catch(function () {});
      });
      settle();
    },
  };
  /* once a fade is over, the films that are not seen stop */
  function settle() {
    setTimeout(function () {
      ti.forEach(function (e, i) {
        if (S !== 5 || i !== tv) e.pause();
      });
      if (S !== 5) vs = -1;
    }, 700);
  }
  /* a film is asked for when its turn is near, not before: eight at once keep eight decoders busy */
  function film(k) {
    var e = ti[k];
    if (!e || e.src) return;
    e.preload = "auto";
    need(e);
    e.load();
  }
  /* the change of scene: one class, and the browser fades one into the other by itself */
  function go(D) {
    var was = S;
    S = D;
    pins.forEach(function (e, i) {
      e.classList.toggle("live", i === D);
      e.classList.toggle("near", i !== D && Math.abs(i - D) === 1);
    });
    wd.forEach(function (e) {
      e.classList.toggle("lit", D === 1);
    });
    if (D >= 4) film(tv);
    if (was === 5) settle();
    if (D === 5) vs = -1;
  }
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
  var SM = innerWidth <= 860;
  function srcOf(e) {
    var u = e.getAttribute("data-src");
    return SM ? u.replace(/\.(webp|mp4)/, "-s.$1") : u;
  }
  function need(e) {
    if (!e.src) e.src = srcOf(e);
    return e;
  }
  /* one after another, each decoded before it is needed */
  function pictures(es) {
    return es.reduce(function (p, e) {
      return p.then(function () {
        need(e);
        return e.decode ? e.decode().catch(function () {}) : 0;
      });
    }, Promise.resolve());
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
  function rest(ms) {
    return new Promise(function (r) {
      setTimeout(r, ms);
    });
  }
  /* the files are asked for at once; what costs work (decoding, the globe) waits for the opening to end */
  function fetchAll() {
    var hs = $("#hs"),
      last_ = eb.querySelector("img");
    lv.concat([gal, last_]).forEach(need);
    opened
      .then(function () {
        return pictures([hs].concat(lv));
      })
      .then(points)
      .then(function () {
        return pictures([gal, last_]);
      })
      .then(function () {
        done = "";
      });
  }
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
  var fr = 0,
    av = 16,
    slow = 0,
    since = 0;
  /* a machine that cannot keep up lets the dust stand still and draws the globe smaller: the page itself always comes first */
  function ease() {
    lite = true;
    document.documentElement.classList.add("lite");
    if (G) G.size();
  }
  function tick(t) {
    t /= 1000;
    var gap = t - lt,
      dt = Math.min(0.05, gap),
      y = scrollY;
    lt = t;
    if (document.documentElement.classList.contains("pane-idle")) {
      setTimeout(function () {
        requestAnimationFrame(tick);
      }, 200);
      return;
    }
    requestAnimationFrame(tick);
    if (document.hidden) return;
    if (up && !lite && gap < 0.25) {
      av += (gap * 1000 - av) * 0.08;
      slow = av > 21 ? slow + 1 : 0;
      if (slow > 40) ease();
    }
    fr++;
    if (calm) sy = y;
    else {
      sy += (y - sy) * (1 - Math.exp(-dt * 9));
      if (Math.abs(y - sy) < 0.3) sy = y;
      px += (mx - px) * (1 - Math.exp(-dt * 4));
      py += (my - py) * (1 - Math.exp(-dt * 4));
      if (Math.abs(mx - px) + Math.abs(my - py) < 0.002) {
        px = mx;
        py = my;
      }
    }
    var D = want(y);
    if (S < 0) {
      for (var i = 0; i < secs.length; i++) pd[i] = prg(i, y);
      go(D);
    } else if (D !== S) {
      pd[D] = D > S ? 0 : 1;
      since = t;
      go(D);
    }
    var to = prg(S, y),
      df = (to - pd[S]) * (1 - Math.exp(-dt * 10)),
      mx_ = dt * (S === 2 ? 0.9 : 20);
    if (calm || Math.abs(to - pd[S]) < 0.0004) pd[S] = to;
    else pd[S] += df > mx_ ? mx_ : df < -mx_ ? -mx_ : df;
    var mov = sy.toFixed(1) + px.toFixed(3) + py.toFixed(3) + hov + "|" + S + pd[S].toFixed(4),
      still = mov === done,
      cover = S === 2 && pd[2] > 0.12;
    done = mov;
    if (play[S] && (!still || (S === 3 && !(lite && fr % 2)) || (S === 5 && tn !== tv))) play[S](pd[S], t, S === 3 && lite ? dt * 2 : dt);
    if (!still) space(sy, !cover);
    /* the dust takes turns, and waits while a scene is changing */
    if (!up || cover || t - since < 0.8 || (calm && still)) return;
    if (lite && AM && AM.on()) return;
    if (fr % 2) {
      if (AM) AM.draw(calm ? 0 : t, px, py);
    } else if (S === 0 && LI) LI.draw(t);
  }
  /* the opening (assets/home-scenes.css, html.opening): it starts once the Earth is here and decoded, so it never begins half drawn, and it
     moves nothing but opacity and size, which the browser does on its own whatever the page is busy with */
  var root = document.documentElement,
    opened = new Promise(function (r) {
      var im = $$(".hero .bg img");
      function end() {
        if (up) return;
        up = true;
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

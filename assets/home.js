/* Andra Markets homepage (owner-approved, 1 Jan 2027): the phone menu, then one fixed stage where six scenes cross in place while the
   page scrolls under them: one fades into the next (assets/home-scenes.css, .pin.live), which the browser does on its own, whatever
   this file is busy with. DESIGN.md, Homepage, says what each scene is; the pictures are in assets/home/. */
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
  var $ = function (s) {
      return document.querySelector(s);
    },
    $$ = function (s) {
      return [].slice.call(document.querySelectorAll(s));
    },
    calm = matchMedia("(prefers-reduced-motion: reduce)").matches,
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
    pos = [],
    lt = 0,
    sy = scrollY,
    done = "",
    vh = innerHeight,
    T = 1;
  var sm = function (a, b, v) {
      v = cl((v - a) / (b - a));
      return v * v * (3 - 2 * v);
    },
    mv = function (e, v) {
      if (calm) return;
      if (e.__m !== v) {
        e.__m = v;
        e.style.transform = v;
      }
    };
  /* the words of a scene come up one after another */
  $$(".fx,.end .mid").forEach(function (e) {
    [].slice.call(e.children).forEach(function (c, i) {
      c.classList.add("rv");
      c.style.transitionDelay = i * 80 + "ms";
    });
  });
  function size() {
    vh = innerHeight;
    T = vh * 0.9;
    done = "";
    if (AM) AM.size();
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
  function space(y) {
    if (lite) return;
    mv(L3[0], "translate3d(" + (-px * 12).toFixed(1) + "px," + (-py * 10 - Math.min(y * 0.02, 40)).toFixed(1) + "px,0)");
    mv(L3[1], "translate3d(" + (-px * 24).toFixed(1) + "px," + wrap(-py * 18 - y * 0.05, tF).toFixed(1) + "px,0)");
    mv(L3[2], "translate3d(" + (-px * 46).toFixed(1) + "px," + wrap(-py * 34 - y * 0.11, tN).toFixed(1) + "px,0)");
  }
  wd.forEach(function (e, i) {
    e.style.transitionDelay = (calm ? 0 : 0.25 + i * 0.14) + "s";
  });
  var S = -1,
    up = calm;
  /* the change of scene: one class, and the browser fades one into the other by itself */
  function go(D) {
    S = D;
    pins.forEach(function (e, i) {
      e.classList.toggle("live", i === D);
      e.classList.toggle("near", i !== D && Math.abs(i - D) === 1);
    });
    wd.forEach(function (e) {
      e.classList.toggle("lit", D === 1);
    });
  }
  /* a link reached with the keyboard brings its scene on */
  document.addEventListener("focusin", function (e) {
    var s = e.target.closest && e.target.closest(".s");
    if (!s) return;
    var i = secs.indexOf(s);
    if (pins[i].classList.contains("live")) return;
    S = -1;
    scrollTo({ top: pos[i][0], behavior: "instant" });
  });
  /* the figures are fetched after the page, in their order, each decoded before it is needed; a phone gets smaller copies (-s) */
  var SM = innerWidth <= 860;
  function need(e) {
    var u = e.getAttribute("data-src");
    if (!e.src && u) e.src = SM ? u.replace(".webp", "-s.webp") : u;
    return e;
  }
  function rest(ms) {
    return new Promise(function (r) {
      setTimeout(r, ms);
    });
  }
  function fetchAll() {
    var es = $$("#hs,.fi");
    es.forEach(need);
    opened.then(function () {
      return es.reduce(function (p, e) {
        return p.then(function () {
          return e.decode ? e.decode().catch(function () {}) : 0;
        });
      }, Promise.resolve());
    });
  }
  /* which scene the page asks for; a little slack so that it does not flicker at the edge */
  function want(y) {
    var D = 0;
    for (var i = 1; i < pos.length; i++) if (y >= pos[i][0] - T * (i <= S ? 0.72 : 0.6)) D = i;
    return D;
  }
  var fr = 0,
    av = 16,
    slow = 0,
    since = 0;
  /* a machine that cannot keep up lets the dust, the stars and the figures stand still: the page itself always comes first */
  function ease() {
    lite = true;
    document.documentElement.classList.add("lite");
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
    if (D !== S) {
      since = t;
      go(D);
    }
    var mov = sy.toFixed(1) + px.toFixed(3) + py.toFixed(3),
      still = mov === done;
    done = mov;
    if (!still) space(sy);
    /* the dust is drawn every other frame, and waits while a scene is changing */
    if (!up || t - since < 0.8 || (calm && still)) return;
    if (lite && AM && AM.on()) return;
    if (fr % 2 && AM) AM.draw(calm ? 0 : t, px, py);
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
        if (nh) {
          var bs = $(".hero .bgs").style;
          bs.setProperty("--limb", ((b - k) * (tall ? 0.58 : 0.5) + k * (tall ? 0.6508 : 0.7464)).toFixed(1) + "px");
          bs.setProperty("--rad", (k * (tall ? 0.5682 : 0.713)).toFixed(1) + "px");
        }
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

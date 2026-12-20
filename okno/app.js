(function () {
  var W = 896;
  var H = 1200;
  var GLASS = { x: 234, y: 326, w: 428, h: 646 };
  var SCENES = [
    { id: "stol", name: "Стол", src: "img/stol.jpg", glass: { x: 227, y: 318, w: 441, h: 646 } },
    { id: "dary", name: "Дары", src: "img/dary.jpg", glass: { x: 229, y: 318, w: 441, h: 649 } },
    { id: "ogon", name: "Огонь", src: "img/ogon.jpg", glass: { x: 226, y: 318, w: 444, h: 661 } }
  ];

  var under = document.getElementById("under");
  var over = document.getElementById("over");
  var uctx = under.getContext("2d");
  var octx = over.getContext("2d");
  var hint = document.getElementById("hint");
  var nameEl = document.getElementById("name");
  var wait = document.getElementById("wait");
  var note = document.getElementById("note");
  var dots = document.getElementById("dots");
  var blowBtn = document.getElementById("blow");
  var resetBtn = document.getElementById("reset");

  var images = {};
  var sceneIndex = 0;
  var ready = false;
  var drawing = false;
  var swiping = false;
  var last = null;
  var swipeStart = null;
  var nameTimer = 0;
  var audioCtx = null;
  var analyser = null;
  var micOn = false;
  var micBusy = false;

  function loadImage(src) {
    if (images[src]) return Promise.resolve(images[src]);
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { images[src] = img; resolve(img); };
      img.onerror = function () { reject(new Error(src)); };
      img.src = src;
    });
  }

  function roundRect(ctx, g, r) {
    var x = g.x, y = g.y, w = g.w, h = g.h;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function inGlass(p) {
    var m = 8;
    return p.x >= GLASS.x - m && p.x <= GLASS.x + GLASS.w + m &&
      p.y >= GLASS.y - m && p.y <= GLASS.y + GLASS.h + m;
  }

  function paintUnder() {
    var frost = images["img/frost.jpg"];
    var scene = SCENES[sceneIndex];
    var pic = images[scene.src];
    if (!frost || !pic) return;
    uctx.clearRect(0, 0, W, H);
    uctx.drawImage(frost, 0, 0, W, H);
    uctx.save();
    roundRect(uctx, GLASS, 8);
    uctx.clip();
    var sg = scene.glass;
    var fg = GLASS;
    var sx = fg.w / sg.w;
    var sy = fg.h / sg.h;
    uctx.drawImage(pic, fg.x - sg.x * sx, fg.y - sg.y * sy, pic.width * sx, pic.height * sy);
    uctx.restore();
  }

  function paintFrost() {
    var frost = images["img/frost.jpg"];
    if (!frost) return;
    octx.globalCompositeOperation = "source-over";
    octx.globalAlpha = 1;
    octx.clearRect(0, 0, W, H);
    octx.drawImage(frost, 0, 0, W, H);
  }

  function refreeze(amount) {
    var frost = images["img/frost.jpg"];
    if (!frost || !ready) return;
    octx.save();
    octx.globalCompositeOperation = "destination-over";
    octx.globalAlpha = amount;
    octx.drawImage(frost, 0, 0, W, H);
    octx.restore();
  }

  function coverMap(clientX, clientY) {
    var rect = over.getBoundingClientRect();
    var scale = Math.min(rect.width / W, rect.height / H);
    var ox = (rect.width - W * scale) / 2;
    var oy = (rect.height - H * scale) / 2;
    return {
      x: (clientX - rect.left - ox) / scale,
      y: (clientY - rect.top - oy) / scale
    };
  }

  function stamp(a, b) {
    var r = 78;
    var dx = b.x - a.x;
    var dy = b.y - a.y;
    var dist = Math.hypot(dx, dy);
    var steps = Math.max(1, Math.ceil(dist / 14));
    octx.save();
    roundRect(octx, GLASS, 8);
    octx.clip();
    octx.globalCompositeOperation = "destination-out";
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      var x = a.x + dx * t;
      var y = a.y + dy * t;
      var grad = octx.createRadialGradient(x, y, r * 0.12, x, y, r);
      grad.addColorStop(0, "rgba(0,0,0,1)");
      grad.addColorStop(0.55, "rgba(0,0,0,0.85)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      octx.fillStyle = grad;
      octx.beginPath();
      octx.arc(x, y, r, 0, Math.PI * 2);
      octx.fill();
    }
    octx.restore();
  }

  function hideHint() {
    hint.classList.add("gone");
  }

  function showName() {
    nameEl.hidden = false;
    nameEl.textContent = SCENES[sceneIndex].name;
    nameEl.classList.add("show");
    clearTimeout(nameTimer);
    nameTimer = setTimeout(function () { nameEl.classList.remove("show"); }, 900);
  }

  function renderDots() {
    dots.innerHTML = "";
    SCENES.forEach(function (s, i) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = i === sceneIndex ? "on" : "";
      b.setAttribute("aria-label", s.name);
      b.addEventListener("click", function (e) {
        e.stopPropagation();
        setScene(i);
      });
      dots.appendChild(b);
    });
  }

  function setScene(i) {
    var n = SCENES.length;
    sceneIndex = (i + n) % n;
    paintUnder();
    renderDots();
    showName();
  }

  function boot() {
    wait.classList.remove("hide");
    var jobs = [loadImage("img/frost.jpg")].concat(SCENES.map(function (s) { return loadImage(s.src); }));
    Promise.all(jobs).then(function () {
      paintUnder();
      paintFrost();
      ready = true;
      wait.classList.add("hide");
      renderDots();
      setTimeout(hideHint, 3200);
    }).catch(function () {
      wait.textContent = "Картинка не открылась";
    });
  }

  over.addEventListener("pointerdown", function (e) {
    if (!ready) return;
    if (e.target.closest && e.target.closest("button")) return;
    over.setPointerCapture(e.pointerId);
    hideHint();
    last = coverMap(e.clientX, e.clientY);
    if (inGlass(last)) {
      drawing = true;
      swiping = false;
      if (navigator.vibrate) navigator.vibrate(8);
      stamp(last, last);
    } else {
      drawing = false;
      swiping = true;
      swipeStart = last;
    }
  });

  over.addEventListener("pointermove", function (e) {
    if (!ready || !last) return;
    var p = coverMap(e.clientX, e.clientY);
    if (drawing) {
      stamp(last, p);
      last = p;
      return;
    }
    if (swiping && swipeStart && Math.abs(p.x - swipeStart.x) > 56 && Math.abs(p.x - swipeStart.x) > Math.abs(p.y - swipeStart.y)) {
      setScene(sceneIndex + (p.x < swipeStart.x ? 1 : -1));
      swiping = false;
      swipeStart = null;
    }
  });

  function endPointer() {
    drawing = false;
    swiping = false;
    last = null;
    swipeStart = null;
  }
  over.addEventListener("pointerup", endPointer);
  over.addEventListener("pointercancel", endPointer);

  resetBtn.addEventListener("click", function (e) {
    e.stopPropagation();
    if (!ready) return;
    paintFrost();
    hint.classList.remove("gone");
    hint.textContent = "Иней снова на стекле";
    setTimeout(hideHint, 1600);
  });

  function failMic(text) {
    micBusy = false;
    note.hidden = false;
    note.textContent = text;
    blowBtn.textContent = "Мик";
  }

  function listen() {
    var data = new Uint8Array(analyser.fftSize);
    function tick() {
      if (!micOn) return;
      analyser.getByteTimeDomainData(data);
      var sum = 0;
      for (var i = 0; i < data.length; i++) {
        var v = (data[i] - 128) / 128;
        sum += v * v;
      }
      var rms = Math.sqrt(sum / data.length);
      if (rms > 0.045) refreeze(Math.min(0.42, (rms - 0.03) * 2.2));
      requestAnimationFrame(tick);
    }
    tick();
  }

  blowBtn.addEventListener("click", function (e) {
    e.stopPropagation();
    if (micOn || micBusy) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !AC) {
      failMic("Этот браузер не отдаёт микрофон. Открой ссылку в Safari или Chrome.");
      return;
    }
    micBusy = true;
    audioCtx = audioCtx || new AC();
    audioCtx.resume().then(function () {
      return navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
      });
    }).then(function (stream) {
      var src = audioCtx.createMediaStreamSource(stream);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024;
      var silent = audioCtx.createGain();
      silent.gain.value = 0;
      src.connect(analyser);
      analyser.connect(silent);
      silent.connect(audioCtx.destination);
      micOn = true;
      micBusy = false;
      blowBtn.textContent = "дунь";
      blowBtn.classList.add("on");
      note.hidden = true;
      listen();
    }).catch(function () {
      failMic("Браузер не отдал микрофон. Разреши доступ или открой ссылку в Safari или Chrome.");
    });
  });

  boot();
})();

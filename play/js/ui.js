(function () {
  "use strict";

  var E = window.ByeolKkori;
  var canvas = document.getElementById("board");
  var ctx = canvas.getContext("2d");
  var overlay = document.getElementById("overlay");
  var card = document.getElementById("card");
  var scoreEl = document.getElementById("score");
  var bestEl = document.getElementById("best");
  var roundEl = document.getElementById("round-label");
  var shieldsEl = document.getElementById("shields");
  var BEST_KEY = "byeol-kkori-best";

  var game = null;
  var running = false;
  var acc = 0;
  var last = 0;
  var raf = 0;
  var touch = null;

  var PAL = {
    ".": null,
    g: "#E7B34A",
    y: "#F6E7C1",
    w: "#FFF8EA",
    k: "#1A1208",
    c: "#FF6B57",
    t: "#7EE0D6",
  };
  var HEADS = {
    right: ["..g....", ".ggg...", "gykwyg.", "gyyyyg.", ".gggg..", "..cgc..", "......."],
    left: ["....g..", "...ggg.", ".gywkyg", ".gyyyyg", "..gggg.", "..cgc..", "......."],
    up: ["..g.g..", ".gyyyg.", "gywkwyg", ".gyyyyg", "..ggg..", "...c...", "......."],
    down: ["..ggg..", ".gyyyyg", "gywkwyg", ".gyyyg.", "..g.g..", "...c...", "......."],
  };

  function loadBest() {
    try {
      return Number(localStorage.getItem(BEST_KEY) || 0) || 0;
    } catch (err) {
      return 0;
    }
  }

  function saveBest(n) {
    try {
      localStorage.setItem(BEST_KEY, String(n));
    } catch (err) {}
  }

  function tone(freq, ms) {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!tone.ctx) tone.ctx = new Ctx();
      var o = tone.ctx.createOscillator();
      var g = tone.ctx.createGain();
      o.frequency.value = freq;
      o.type = "triangle";
      g.gain.setValueAtTime(0.04, tone.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, tone.ctx.currentTime + ms / 1000);
      o.connect(g);
      g.connect(tone.ctx.destination);
      o.start();
      o.stop(tone.ctx.currentTime + ms / 1000);
    } catch (err) {}
  }

  function updateHud() {
    var score = game ? game.score : 0;
    var best = game ? game.best : loadBest();
    var round = game && game.round ? game.round + "판" : "밤하늘";
    scoreEl.textContent = String(score);
    bestEl.textContent = "최고 " + best;
    roundEl.textContent = round;
    var html = "";
    var n = game ? game.shield : 0;
    var max = game ? game.shieldMax : 2;
    for (var i = 0; i < max; i++) html += '<i class="pip' + (i < n ? " on" : "") + '"></i>';
    shieldsEl.innerHTML = html;
  }

  function showCard(html) {
    card.innerHTML = html;
    overlay.classList.remove("hidden");
  }

  function showTitle() {
    showCard(
      '<svg class="mark" viewBox="0 0 54 54" aria-hidden="true"><polygon points="27,4 33,20 50,21 37,32 41,49 27,40 13,49 17,32 4,21 21,20" fill="#F0C15A"/></svg>' +
        "<h1>별꼬리</h1>" +
        "<p>밤하늘을 한 마리로 지난다.<br>별을 먹으면 자라고, 혜성은 한 번 막아 줍니다.</p>" +
        '<div class="actions"><button class="btn" id="start" type="button">시작</button></div>'
    );
  }

  function showDead() {
    var why = game.death === "wall" ? "벽에 닿았습니다." : "꼬리에 닿았습니다.";
    showCard(
      "<h1>" + game.score + "</h1>" +
        "<p>" + why + "<br>최고 " + game.best + "</p>" +
        '<div class="actions"><button class="btn" id="again" type="button">다시 나가기</button>' +
        '<button class="btn ghost" id="home" type="button">처음으로</button></div>'
    );
  }

  function beginRound() {
    var best = loadBest();
    if (!game) game = E.createGame({ seed: Date.now() >>> 0, best: best });
    game.best = Math.max(game.best || 0, best);
    E.start(game);
    overlay.classList.add("hidden");
    acc = 0;
    last = performance.now();
    running = true;
    updateHud();
    tone(520, 90);
  }

  function goTitle() {
    running = false;
    game = null;
    updateHud();
    showTitle();
  }

  function star(x, y, r, rot, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var rad = i % 2 === 0 ? r : r * 0.42;
      var a = (Math.PI / 4) * i - Math.PI / 2;
      var px = Math.cos(a) * rad;
      var py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  function drawHead(cx, cy, size, dir) {
    var rows = HEADS[dir] || HEADS.right;
    var n = rows.length;
    var p = size / n;
    var x0 = cx - size / 2;
    var y0 = cy - size / 2;
    for (var y = 0; y < n; y++) {
      for (var x = 0; x < rows[y].length; x++) {
        var col = PAL[rows[y][x]];
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(x0 + x * p, y0 + y * p, p + 0.4, p + 0.4);
      }
    }
  }

  function render(now) {
    var w = canvas.width;
    var h = canvas.height;
    var cols = E.COLS;
    var rows = E.ROWS;
    var cell = Math.min(w / cols, h / rows);
    var ox = (w - cell * cols) / 2;
    var oy = (h - cell * rows) / 2;
    ctx.clearRect(0, 0, w, h);
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#101735");
    g.addColorStop(1, "#070b16");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    var i;
    for (i = 0; i < 48; i++) {
      var sx = ((i * 97) % 450) + 4;
      var sy = ((i * 53) % 640) + 6;
      var tw = 0.35 + (Math.sin(now / 700 + i) + 1) * 0.25;
      ctx.globalAlpha = tw;
      ctx.fillStyle = i % 5 === 0 ? "#F0C15A" : "#F6E7C1";
      ctx.fillRect(sx, sy, i % 4 === 0 ? 2 : 1.4, i % 4 === 0 ? 2 : 1.4);
    }
    ctx.globalAlpha = 1;

    if (!game || game.phase === "ready") {
      star(w * 0.5, h * 0.42, 36 + Math.sin(now / 500) * 2, now / 4000, "#F0C15A");
      return;
    }

    function center(p) {
      return { x: ox + (p.x + 0.5) * cell, y: oy + (p.y + 0.5) * cell };
    }

    if (game.food) {
      var f = center(game.food);
      ctx.shadowColor = "rgba(240,193,90,0.85)";
      ctx.shadowBlur = 16;
      star(f.x, f.y, cell * 0.36, now / 900, "#F0C15A");
      ctx.shadowBlur = 0;
    }
    if (game.comet) {
      var c = center(game.comet);
      ctx.strokeStyle = "rgba(126,224,214,0.85)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(c.x - cell * 0.85, c.y + cell * 0.08);
      ctx.lineTo(c.x - cell * 0.05, c.y);
      ctx.stroke();
      ctx.shadowColor = "rgba(126,224,214,0.9)";
      ctx.shadowBlur = 14;
      star(c.x, c.y, cell * 0.3, -0.5, "#7EE0D6");
      ctx.shadowBlur = 0;
    }

    if (game.snake.length) {
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.shadowColor = "rgba(255,107,87,0.45)";
      ctx.shadowBlur = 12;
      ctx.beginPath();
      for (i = game.snake.length - 1; i >= 0; i--) {
        var q = center(game.snake[i]);
        if (i === game.snake.length - 1) ctx.moveTo(q.x, q.y);
        else ctx.lineTo(q.x, q.y);
      }
      ctx.strokeStyle = "#FF8A72";
      ctx.lineWidth = cell * 0.62;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(246,231,193,0.72)";
      ctx.lineWidth = cell * 0.2;
      ctx.stroke();
      var head = center(game.snake[0]);
      drawHead(head.x, head.y, cell * 1.05, game.dir);
      if (game.shield > 0) {
        ctx.beginPath();
        ctx.strokeStyle = "rgba(240,193,90,0.95)";
        ctx.lineWidth = 2.5;
        ctx.arc(head.x, head.y, cell * 0.62, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = now - last;
    last = now;
    if (running && game && game.phase === "playing") {
      acc += dt;
      var pace = E.speedMs(game);
      var guard = 0;
      while (acc >= pace && game.phase === "playing" && guard < 4) {
        var before = game.score;
        var shield = game.shield;
        E.step(game);
        acc -= pace;
        guard += 1;
        if (game.score > before) {
          tone(game.events[game.events.length - 1].type === "comet" ? 740 : 620, 70);
          if (game.best >= game.score) saveBest(game.best);
        } else if (game.shield < shield) tone(300, 80);
        if (game.phase === "dead") {
          running = false;
          saveBest(game.best);
          tone(180, 180);
          showDead();
        }
      }
      updateHud();
    }
    render(now);
  }

  overlay.addEventListener("click", function (e) {
    var id = e.target && e.target.id;
    if (id === "start" || id === "again") beginRound();
    else if (id === "home") goTitle();
  });

  document.getElementById("pad").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-dir]");
    if (!btn || !game || game.phase !== "playing") return;
    E.turn(game, btn.dataset.dir);
  });

  document.addEventListener("keydown", function (e) {
    var map = {
      ArrowUp: "up",
      ArrowDown: "down",
      ArrowLeft: "left",
      ArrowRight: "right",
      w: "up",
      s: "down",
      a: "left",
      d: "right",
    };
    var dir = map[e.key];
    if (!dir || !game || game.phase !== "playing") return;
    e.preventDefault();
    E.turn(game, dir);
  });

  canvas.addEventListener("touchstart", function (e) {
    if (!e.changedTouches[0]) return;
    touch = { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY };
  }, { passive: true });

  canvas.addEventListener("touchend", function (e) {
    if (!touch || !e.changedTouches[0] || !game || game.phase !== "playing") return;
    var t = e.changedTouches[0];
    var dx = t.clientX - touch.x;
    var dy = t.clientY - touch.y;
    touch = null;
    if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) E.turn(game, dx > 0 ? "right" : "left");
    else E.turn(game, dy > 0 ? "down" : "up");
  }, { passive: true });

  updateHud();
  showTitle();
  raf = requestAnimationFrame(frame);
})();

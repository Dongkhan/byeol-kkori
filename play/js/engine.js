(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ByeolKkori = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var COLS = 15;
  var ROWS = 22;
  var DIRS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
  };
  var OPP = { up: "down", down: "up", left: "right", right: "left" };

  function mulberry32(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createGame(opts) {
    opts = opts || {};
    return {
      seed: opts.seed == null ? 1 : opts.seed >>> 0,
      rngState: opts.seed == null ? 1 : opts.seed >>> 0,
      cols: COLS,
      rows: ROWS,
      phase: "ready",
      round: 0,
      score: 0,
      best: opts.best || 0,
      shield: 0,
      shieldMax: 2,
      foodsEaten: 0,
      cometEvery: 6,
      snake: [],
      dir: "right",
      nextDir: "right",
      food: null,
      comet: null,
      death: null,
      tick: 0,
      events: [],
    };
  }

  function rand(state) {
    if (!state._rand) state._rand = mulberry32(state.rngState || 1);
    return state._rand();
  }

  function emptyCells(state, extra) {
    var used = {};
    var i;
    for (i = 0; i < state.snake.length; i++) used[state.snake[i].x + "," + state.snake[i].y] = 1;
    if (state.food) used[state.food.x + "," + state.food.y] = 1;
    if (state.comet) used[state.comet.x + "," + state.comet.y] = 1;
    if (extra) used[extra.x + "," + extra.y] = 1;
    var cells = [];
    for (var y = 0; y < state.rows; y++) {
      for (var x = 0; x < state.cols; x++) {
        if (!used[x + "," + y]) cells.push({ x: x, y: y });
      }
    }
    return cells;
  }

  function pickCell(state, extra) {
    var cells = emptyCells(state, extra);
    if (!cells.length) return null;
    return cells[Math.floor(rand(state) * cells.length)];
  }

  function placeFood(state) {
    state.food = pickCell(state);
    return state.food;
  }

  function placeComet(state) {
    if (state.comet) return state.comet;
    state.comet = pickCell(state);
    if (state.comet) state.events.push({ type: "comet-spawn", tick: state.tick, x: state.comet.x, y: state.comet.y });
    return state.comet;
  }

  function inBounds(state, x, y) {
    return x >= 0 && y >= 0 && x < state.cols && y < state.rows;
  }

  function setFood(state, x, y) {
    if (!inBounds(state, x, y)) return false;
    var i;
    for (i = 0; i < state.snake.length; i++) {
      if (state.snake[i].x === x && state.snake[i].y === y) return false;
    }
    if (state.comet && state.comet.x === x && state.comet.y === y) return false;
    state.food = { x: x, y: y };
    return true;
  }

  function setComet(state, x, y) {
    if (!inBounds(state, x, y)) return false;
    var i;
    for (i = 0; i < state.snake.length; i++) {
      if (state.snake[i].x === x && state.snake[i].y === y) return false;
    }
    if (state.food && state.food.x === x && state.food.y === y) return false;
    state.comet = { x: x, y: y };
    return true;
  }

  function start(state) {
    state.round += 1;
    state.phase = "playing";
    state.score = 0;
    state.shield = 0;
    state.foodsEaten = 0;
    state.death = null;
    state.tick = 0;
    state.dir = "right";
    state.nextDir = "right";
    state.comet = null;
    state.events = [];
    var y = 10;
    state.snake = [
      { x: 5, y: y },
      { x: 4, y: y },
      { x: 3, y: y },
    ];
    placeFood(state);
    state.events.push({ type: "round", round: state.round });
    return state;
  }

  function turn(state, dir) {
    if (!state || state.phase !== "playing") return state;
    if (!DIRS[dir]) return state;
    if (OPP[state.dir] === dir) return state;
    state.nextDir = dir;
    return state;
  }

  function hitAt(state, x, y, growing) {
    if (!inBounds(state, x, y)) return "wall";
    var limit = state.snake.length - (growing ? 0 : 1);
    for (var i = 0; i < limit; i++) {
      if (state.snake[i].x === x && state.snake[i].y === y) return "self";
    }
    return null;
  }

  function noteBest(state) {
    if (state.score > state.best) state.best = state.score;
  }

  function die(state, reason) {
    state.phase = "dead";
    state.death = reason;
    noteBest(state);
    state.events.push({ type: "dead", reason: reason, round: state.round, score: state.score });
    return state;
  }

  function wrapCell(state, x, y) {
    if (x < 0) x = state.cols - 1;
    else if (x >= state.cols) x = 0;
    if (y < 0) y = state.rows - 1;
    else if (y >= state.rows) y = 0;
    return { x: x, y: y };
  }

  function same(a, x, y) {
    return a && a.x === x && a.y === y;
  }

  function step(state) {
    if (!state || state.phase !== "playing") return state;
    state.tick += 1;
    var dir = state.nextDir;
    if (OPP[state.dir] === dir) dir = state.dir;
    state.dir = dir;
    state.nextDir = dir;
    var head = state.snake[0];
    var d = DIRS[dir];
    var nx = head.x + d.x;
    var ny = head.y + d.y;
    var growing = same(state.food, nx, ny) || same(state.comet, nx, ny);
    var hit = hitAt(state, nx, ny, growing);
    if (hit && state.shield > 0) {
      state.shield -= 1;
      state.events.push({ type: "shield", reason: hit, tick: state.tick, shield: state.shield });
      if (hit === "wall") {
        var wrapped = wrapCell(state, nx, ny);
        nx = wrapped.x;
        ny = wrapped.y;
      }
      growing = same(state.food, nx, ny) || same(state.comet, nx, ny);
    } else if (hit) {
      return die(state, hit);
    }

    state.snake.unshift({ x: nx, y: ny });
    if (same(state.food, nx, ny)) {
      state.score += 1;
      state.foodsEaten += 1;
      noteBest(state);
      state.food = null;
      state.events.push({ type: "eat", tick: state.tick, score: state.score });
      placeFood(state);
      if (state.foodsEaten % state.cometEvery === 0) placeComet(state);
    } else if (same(state.comet, nx, ny)) {
      state.score += 5;
      noteBest(state);
      state.comet = null;
      if (state.shield < state.shieldMax) state.shield += 1;
      state.events.push({ type: "comet", tick: state.tick, shield: state.shield, score: state.score });
    } else {
      state.snake.pop();
    }
    return state;
  }

  function debugPlace(state, snake, dir) {
    state.phase = "playing";
    state.death = null;
    state.dir = dir;
    state.nextDir = dir;
    state.food = null;
    state.comet = null;
    state.snake = snake.map(function (p) {
      return { x: p.x, y: p.y };
    });
    return state;
  }

  function speedMs(state) {
    var extra = Math.max(0, state.snake.length - 3);
    return Math.max(78, 200 - Math.floor(extra / 3) * 12);
  }

  return {
    COLS: COLS,
    ROWS: ROWS,
    DIRS: DIRS,
    createGame: createGame,
    start: start,
    turn: turn,
    step: step,
    setFood: setFood,
    setComet: setComet,
    debugPlace: debugPlace,
    speedMs: speedMs,
    emptyCells: emptyCells,
  };
});

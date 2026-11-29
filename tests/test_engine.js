"use strict";

var assert = require("assert");
var fs = require("fs");
var path = require("path");
var E = require("../play/js/engine.js");

var passed = 0;

function test(name, fn) {
  fn();
  passed += 1;
  console.log("ok", name);
}

function eatForward(state) {
  var head = state.snake[0];
  var d = E.DIRS[state.dir];
  var ok = E.setFood(state, head.x + d.x, head.y + d.y);
  assert.strictEqual(ok, true);
  E.step(state);
}

test("시작 후 오른쪽으로 한 칸", function () {
  var g = E.createGame({ seed: 3 });
  E.start(g);
  assert.strictEqual(g.phase, "playing");
  assert.strictEqual(g.round, 1);
  assert.strictEqual(g.snake[0].x, 5);
  E.step(g);
  assert.strictEqual(g.snake[0].x, 6);
  assert.strictEqual(g.snake.length, 3);
});

test("진행 중 180도 회전은 무시", function () {
  var g = E.createGame({ seed: 3 });
  E.start(g);
  E.turn(g, "left");
  E.step(g);
  assert.strictEqual(g.snake[0].x, 6);
  assert.strictEqual(g.dir, "right");
});

test("별을 먹으면 자라고 점수가 오르며 먹이는 몸 밖에 생긴다", function () {
  var g = E.createGame({ seed: 9 });
  E.start(g);
  eatForward(g);
  assert.strictEqual(g.score, 1);
  assert.strictEqual(g.snake.length, 4);
  assert.ok(g.food);
  g.snake.forEach(function (p) {
    assert.ok(!(p.x === g.food.x && p.y === g.food.y));
  });
});

test("보호막 없이 벽이면 죽는다", function () {
  var g = E.createGame({ seed: 1 });
  E.start(g);
  E.debugPlace(g, [
    { x: 14, y: 10 },
    { x: 13, y: 10 },
    { x: 12, y: 10 },
  ], "right");
  E.step(g);
  assert.strictEqual(g.phase, "dead");
  assert.strictEqual(g.death, "wall");
});

test("보호막이 있으면 벽을 한 번 넘어 반대편으로 나온다", function () {
  var g = E.createGame({ seed: 1 });
  E.start(g);
  E.debugPlace(g, [
    { x: 14, y: 10 },
    { x: 13, y: 10 },
    { x: 12, y: 10 },
  ], "right");
  g.shield = 1;
  E.step(g);
  assert.strictEqual(g.phase, "playing");
  assert.strictEqual(g.shield, 0);
  assert.strictEqual(g.dir, "right");
  assert.strictEqual(g.snake[0].x, 0);
  E.step(g);
  assert.strictEqual(g.snake[0].x, 1);
  assert.strictEqual(g.phase, "playing");
});

test("보호막 없이 꼬리에 닿으면 죽는다", function () {
  var g = E.createGame({ seed: 1 });
  E.start(g);
  E.debugPlace(g, [
    { x: 5, y: 10 },
    { x: 4, y: 10 },
    { x: 4, y: 11 },
    { x: 5, y: 11 },
    { x: 6, y: 11 },
  ], "right");
  E.turn(g, "down");
  E.step(g);
  assert.strictEqual(g.phase, "dead");
  assert.strictEqual(g.death, "self");
});

test("보호막이 있으면 꼬리 충돌을 한 번 넘긴다", function () {
  var g = E.createGame({ seed: 1 });
  E.start(g);
  E.debugPlace(g, [
    { x: 5, y: 10 },
    { x: 4, y: 10 },
    { x: 4, y: 11 },
    { x: 5, y: 11 },
    { x: 6, y: 11 },
  ], "right");
  g.shield = 1;
  E.turn(g, "down");
  E.step(g);
  assert.strictEqual(g.phase, "playing");
  assert.strictEqual(g.shield, 0);
  assert.strictEqual(g.dir, "down");
  assert.strictEqual(g.snake[0].x, 5);
  assert.strictEqual(g.snake[0].y, 11);
});

test("별 여섯 개 뒤 혜성이 생기고 먹으면 보호막이 찬다", function () {
  var g = E.createGame({ seed: 4 });
  E.start(g);
  var i;
  for (i = 0; i < 6; i++) eatForward(g);
  assert.strictEqual(g.foodsEaten, 6);
  assert.strictEqual(g.score, 6);
  assert.ok(g.comet);
  var head = g.snake[0];
  var d = E.DIRS[g.dir];
  assert.strictEqual(E.setComet(g, head.x + d.x, head.y + d.y), true);
  E.step(g);
  assert.strictEqual(g.shield, 1);
  assert.strictEqual(g.score, 11);
  assert.strictEqual(g.comet, null);
  g.shield = 2;
  head = g.snake[0];
  assert.strictEqual(E.setComet(g, head.x + d.x, head.y + d.y), true);
  E.step(g);
  assert.strictEqual(g.shield, 2);
});

test("죽은 뒤 같은 start로 2라운드, 다시 3라운드까지 이어진다", function () {
  var g = E.createGame({ seed: 8, best: 4 });
  E.start(g);
  eatForward(g);
  eatForward(g);
  assert.strictEqual(g.score, 2);
  E.debugPlace(g, [
    { x: 14, y: 8 },
    { x: 13, y: 8 },
    { x: 12, y: 8 },
  ], "right");
  E.step(g);
  assert.strictEqual(g.phase, "dead");
  assert.strictEqual(g.round, 1);
  assert.ok(g.best >= 4);

  E.start(g);
  assert.strictEqual(g.round, 2);
  assert.strictEqual(g.phase, "playing");
  assert.strictEqual(g.score, 0);
  assert.strictEqual(g.shield, 0);
  assert.strictEqual(g.snake.length, 3);
  assert.strictEqual(g.death, null);
  assert.ok(g.food);
  eatForward(g);
  assert.strictEqual(g.score, 1);
  E.debugPlace(g, [
    { x: 0, y: 4 },
    { x: 1, y: 4 },
    { x: 2, y: 4 },
  ], "left");
  E.step(g);
  assert.strictEqual(g.phase, "dead");
  assert.strictEqual(g.death, "wall");

  E.start(g);
  assert.strictEqual(g.round, 3);
  assert.strictEqual(g.phase, "playing");
  assert.strictEqual(g.score, 0);
  E.step(g);
  assert.strictEqual(g.phase, "playing");
  assert.strictEqual(g.snake[0].x, 6);
});

test("죽은 뒤에는 방향 입력과 진행이 무시된다", function () {
  var g = E.createGame({ seed: 1 });
  E.start(g);
  E.debugPlace(g, [
    { x: 14, y: 2 },
    { x: 13, y: 2 },
    { x: 12, y: 2 },
  ], "right");
  E.step(g);
  var x = g.snake[0].x;
  E.turn(g, "up");
  E.step(g);
  assert.strictEqual(g.phase, "dead");
  assert.strictEqual(g.snake[0].x, x);
});

test("화면은 시작과 다시를 같은 beginRound로 잇는다", function () {
  var ui = fs.readFileSync(path.join(__dirname, "../play/js/ui.js"), "utf8");
  assert.ok(ui.indexOf("function beginRound") >= 0);
  assert.ok(ui.indexOf('id === "start" || id === "again"') >= 0);
  assert.strictEqual((ui.match(/E\.start\(/g) || []).length, 1);
});

console.log(passed + " passed");

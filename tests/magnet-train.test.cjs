/* eslint-disable @typescript-eslint/no-require-imports -- Compile the TypeScript model directly. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const source = fs.readFileSync(path.resolve(__dirname, "../lib/magnet-train.ts"), "utf8");
const compiled = { exports: {} };
new Function("module", "exports", ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(compiled, compiled.exports);
const { runMagnetTrain, innerPole, flipBattery, flipMagnet } = compiled.exports;
const magnets = ["N-left", "N-right"];
const batteries = ["plus-left", "plus-right"];

test("the train moves exactly when like poles face the battery", () => {
  for (const left of magnets) for (const right of magnets) for (const battery of batteries) {
    const result = runMagnetTrain({ left, right, battery, wire: "bare" });
    assert.equal(result.direction !== 0, innerPole("left", left) === innerPole("right", right));
    assert.equal(result.hasCurrent, true);
  }
});

test("reversing the battery or both magnets reverses the train; reversing both keeps it", () => {
  const setup = { left: "N-right", right: "N-left", battery: "plus-right", wire: "bare" };
  const base = runMagnetTrain(setup).direction;
  const flipped = { left: flipMagnet(setup.left), right: flipMagnet(setup.right) };
  assert.notEqual(base, 0);
  assert.equal(runMagnetTrain({ ...setup, battery: flipBattery(setup.battery) }).direction, -base);
  assert.equal(runMagnetTrain({ ...setup, ...flipped }).direction, -base);
  assert.equal(runMagnetTrain({ ...setup, ...flipped, battery: flipBattery(setup.battery) }).direction, base);
});

test("a force is a push exactly when the magnet faces a like pole of the coil", () => {
  for (const left of magnets) for (const right of magnets) for (const battery of batteries) {
    const result = runMagnetTrain({ left, right, battery, wire: "bare" });
    const coilLeft = result.field === -1 ? "N" : "S";
    const coilRight = coilLeft === "N" ? "S" : "N";
    // Đẩy nam châm trái = lực sang trái; đẩy nam châm phải = lực sang phải.
    assert.equal(result.leftForce, innerPole("left", left) === coilLeft ? -1 : 1);
    assert.equal(result.rightForce, innerPole("right", right) === coilRight ? 1 : -1);
  }
});

test("no current without a battery, both contacts and bare wire", () => {
  const full = { left: "N-right", right: "N-left", battery: "plus-right", wire: "bare" };
  assert.equal(runMagnetTrain({ ...full, battery: null }).outcome, "no-battery");
  assert.equal(runMagnetTrain({ ...full, right: null }).outcome, "open-circuit");
  assert.equal(runMagnetTrain({ ...full, wire: "enameled" }).outcome, "insulated");
});

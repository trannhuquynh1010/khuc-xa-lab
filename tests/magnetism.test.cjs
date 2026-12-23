/* eslint-disable @typescript-eslint/no-require-imports -- Compile the TypeScript model directly. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const source = fs.readFileSync(path.resolve(__dirname, "../lib/magnetism.ts"), "utf8");
const compiled = { exports: {} };
new Function("module", "exports", ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(compiled, compiled.exports);
const m = compiled.exports;

test("outside a bar magnet the field runs from N to S", () => {
  // Magnet lying left-right with N on the right (angle 0 puts N at +x).
  const poles = m.barPoles(300, 200, 0, 160, 40);
  const above = m.fieldAt(poles, 300, 100); // above the middle: field points from N (right) to S (left)
  assert.ok(above.x < 0);
  const beyondNorth = m.fieldAt(poles, 450, 200);
  assert.ok(beyondNorth.x > 0, "field leaves the north end");
});

test("a field line from N ends at S", () => {
  const poles = m.barPoles(300, 200, 0, 160, 40);
  const line = m.traceLine(poles, 374, 180, { w: 600, h: 400 });
  const end = line[line.length - 1];
  assert.ok(end.x < 240 && Math.abs(end.y - 200) < 40, `ended at ${end.x},${end.y}`);
});

test("solenoid poles follow the right-hand grip rule and strength grows with N·I", () => {
  assert.equal(m.solenoidNorth(true), "left");
  assert.equal(m.solenoidNorth(false), "right");
  assert.equal(m.clipsHeld(10, 0), 0);
  assert.ok(m.clipsHeld(20, 3) > m.clipsHeld(10, 3));
  assert.ok(m.clipsHeld(10, 3) > m.clipsHeld(10, 1));
});

test("force on a wire reverses when either the current or the field reverses", () => {
  assert.equal(m.wireForce(true, true), "right");
  assert.equal(m.wireForce(true, false), "left");
  assert.equal(m.wireForce(false, true), "left");
  assert.equal(m.wireForce(false, false), "right");
  assert.equal(m.rodForce(true, true), "away");
  assert.equal(m.rodForce(true, false), "toward");
  assert.equal(m.rodForce(false, true), "toward");
  assert.equal(m.rodForce(false, false), "away");
});

function spin(mode, battery = 1, magnet = 1) {
  let state = { theta: 0.3, omega: 0 };
  let minOmega = Infinity;
  for (let i = 0; i < 6000; i++) {
    state = m.stepMotor(state, mode, battery, magnet, true, 0.002);
    if (i > 3000) minOmega = Math.min(minOmega, state.omega * battery * magnet);
  }
  return { turns: state.theta / (2 * Math.PI), minOmega };
}

test("without a commutator the coil only rocks; with one, or a half-scraped axle, it keeps turning", () => {
  assert.ok(Math.abs(spin("none").turns) < 0.5);
  assert.ok(spin("commutator").turns > 5);
  assert.ok(spin("half").turns > 3);
  assert.ok(spin("half").minOmega > 0, "the half-scraped motor never turns back");
  assert.ok(spin("commutator", -1).turns < -5, "reversing the battery reverses the motor");
  assert.ok(spin("commutator", 1, -1).turns < -5, "flipping the magnet reverses the motor");
});

test("current is induced only while the field through the coil changes", () => {
  const near = m.fluxThroughCoil(0, true);
  const far = m.fluxThroughCoil(300, true);
  assert.ok(near > far);
  assert.equal(m.inducedCurrent(near, near, 0.016), 0);
  const pushIn = m.inducedCurrent(far, near, 0.5);
  const pullOut = m.inducedCurrent(near, far, 0.5);
  assert.ok(pushIn < 0 && pullOut > 0, "pushing in and pulling out swing the needle opposite ways");
  assert.ok(Math.abs(m.inducedCurrent(far, near, 0.1)) > Math.abs(pushIn), "faster gives more current");
  assert.ok(m.inducedCurrent(m.fluxThroughCoil(300, false), m.fluxThroughCoil(0, false), 0.5) > 0, "S first reverses it");
});

test("the magnet falls slowest in the aluminium tube, and a slit tube is in between", () => {
  const plastic = m.fallTime("plastic");
  const slit = m.fallTime("slit");
  const aluminium = m.fallTime("aluminium");
  assert.ok(Math.abs(plastic - Math.sqrt((2 * m.TUBE_HEIGHT) / 9.8)) < 0.01);
  assert.ok(plastic < slit && slit < aluminium);
  assert.ok(aluminium > 3 && aluminium < 8, `aluminium ${aluminium}`);
});

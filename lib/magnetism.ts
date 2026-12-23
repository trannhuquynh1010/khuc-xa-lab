// Physics for the six magnetism simulations (Lý 9, chương Từ trường).
// Plain functions so they can be tested without a browser.
// Coordinates: screen pixels, y grows downward. Angles in radians.

export type Pole = { x: number; y: number; q: number };
export type Vec = { x: number; y: number };

/** Field of point poles (N positive, S negative), softened near each pole. */
export function fieldAt(poles: Pole[], x: number, y: number): Vec {
  let bx = 0;
  let by = 0;
  for (const pole of poles) {
    const dx = x - pole.x;
    const dy = y - pole.y;
    const r2 = dx * dx + dy * dy + 16;
    const inv = pole.q / (r2 * Math.sqrt(r2));
    bx += dx * inv;
    by += dy * inv;
  }
  return { x: bx, y: by };
}

/** A bar magnet as rows of poles across each end face, so lines look like the textbook drawing. */
export function barPoles(cx: number, cy: number, angle: number, length: number, width: number, strength = 1, rows = 3): Pole[] {
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const half = length / 2 - 6;
  const poles: Pole[] = [];
  for (let i = 0; i < rows; i++) {
    const t = rows === 1 ? 0 : (i / (rows - 1) - 0.5) * width * 0.7;
    const px = -uy * t;
    const py = ux * t;
    poles.push({ x: cx + ux * half + px, y: cy + uy * half + py, q: strength / rows });
    poles.push({ x: cx - ux * half + px, y: cy - uy * half + py, q: -strength / rows });
  }
  return poles;
}

/**
 * Traces one field line from (x, y) along the field (dir = 1) or against it (dir = -1).
 * Stops near a pole of the opposite sign, outside the box, or after maxSteps.
 */
export function traceLine(poles: Pole[], x: number, y: number, box: { w: number; h: number }, dir = 1, step = 4, maxSteps = 900, margin = 40): Vec[] {
  const points: Vec[] = [{ x, y }];
  let px = x;
  let py = y;
  for (let i = 0; i < maxSteps; i++) {
    const a = fieldAt(poles, px, py);
    const la = Math.hypot(a.x, a.y) || 1;
    const mx = px + (dir * step * a.x) / la / 2;
    const my = py + (dir * step * a.y) / la / 2;
    const b = fieldAt(poles, mx, my);
    const lb = Math.hypot(b.x, b.y) || 1;
    px += (dir * step * b.x) / lb;
    py += (dir * step * b.y) / lb;
    points.push({ x: px, y: py });
    if (px < -margin || py < -margin || px > box.w + margin || py > box.h + margin) break;
    if (poles.some((pole) => Math.sign(pole.q) === -dir && Math.hypot(px - pole.x, py - pole.y) < step * 1.5)) break;
  }
  return points;
}

/**
 * Field lines leaving every north pole, evenly spread around it.
 * With fromSouth, also the lines arriving at each south pole from outside the box
 * (lines that leave the picture on the N side and would otherwise never reach S).
 */
export function fieldLines(poles: Pole[], box: { w: number; h: number }, perPole = 6, fromSouth = false): Vec[][] {
  const lines: Vec[][] = [];
  for (const pole of poles.filter((item) => item.q > 0)) {
    for (let i = 0; i < perPole; i++) {
      const angle = ((i + 0.5) / perPole) * Math.PI * 2;
      lines.push(traceLine(poles, pole.x + Math.cos(angle) * 6, pole.y + Math.sin(angle) * 6, box, 1));
    }
  }
  if (!fromSouth) return lines;
  for (const pole of poles.filter((item) => item.q < 0)) {
    for (let i = 0; i < perPole; i++) {
      const angle = ((i + 0.5) / perPole) * Math.PI * 2;
      const back = traceLine(poles, pole.x + Math.cos(angle) * 6, pole.y + Math.sin(angle) * 6, box, -1);
      const end = back[back.length - 1];
      const outside = end.x < 0 || end.y < 0 || end.x > box.w || end.y > box.h;
      if (outside) lines.push(back.reverse());
    }
  }
  return lines;
}

// ---------- Part 2: solenoid ----------

/** Seen from the front, current flowing up the near side makes the LEFT end north (right-hand grip rule). */
export function solenoidNorth(frontCurrentUp: boolean): "left" | "right" {
  return frontCurrentUp ? "left" : "right";
}

/** Paper clips the coil can hold: grows with turns × current, none without current. */
export function clipsHeld(turns: number, current: number) {
  return Math.max(0, Math.floor((turns * current) / 6));
}

// ---------- Part 3: force on a wire (left-hand rule) ----------

/**
 * Wire seen end-on between two poles. northTop: the N pole is above the wire, so the field points down.
 * currentOut: current flows out of the screen (⊙). Returns which way the wire is pushed.
 */
export function wireForce(northTop: boolean, currentOut: boolean): "left" | "right" {
  // F = I × B. With B down and I out of the screen the force points right; each flip reverses it.
  return northTop === currentOut ? "right" : "left";
}

/**
 * Copper rod lying across two rails between the poles (field vertical).
 * currentRight: current runs along the rod from left to right as the student sees it.
 * Returns whether the rod rolls away from the student or toward them.
 */
export function rodForce(northTop: boolean, currentRight: boolean): "away" | "toward" {
  // B down (N on top) and I to the right: F = I × B points into the screen, away from the student.
  return northTop === currentRight ? "away" : "toward";
}

// ---------- Part 4: motor ----------

export type MotorMode = "none" | "commutator" | "half";

/**
 * Current in the coil side drawn as A, for a coil at angle theta (0 = coil plane along the field).
 * none: always on one way; commutator: flips every half turn; half: the scraped half of the axle only.
 */
export function motorCurrent(mode: MotorMode, theta: number, battery: 1 | -1): number {
  const c = Math.cos(theta);
  if (mode === "none") return battery;
  if (mode === "commutator") return battery * (c >= 0 ? 1 : -1);
  return c >= 0 ? battery : 0;
}

/** Turning effect on the coil (counter-clockwise positive on screen). */
export function motorTorque(mode: MotorMode, theta: number, battery: 1 | -1, magnet: 1 | -1) {
  return magnet * motorCurrent(mode, theta, battery) * Math.cos(theta);
}

export type MotorState = { theta: number; omega: number };

/** One step of the coil's rotation with friction. */
export function stepMotor(state: MotorState, mode: MotorMode, battery: 1 | -1, magnet: 1 | -1, on: boolean, dt: number): MotorState {
  const torque = on ? 12 * motorTorque(mode, state.theta, battery, magnet) : 0;
  const omega = state.omega + (torque - 0.5 * state.omega) * dt;
  return { theta: state.theta + omega * dt, omega };
}

// ---------- Part 5: induction ----------

/** Fraction of the magnet's field passing through the coil, with the magnet's centre d pixels away. */
export function fluxThroughCoil(distance: number, northFacing: boolean, reach = 90) {
  const u = distance / reach;
  return (northFacing ? 1 : -1) / Math.pow(1 + u * u, 1.5);
}

/** Induced current ∝ how fast the field through the coil changes (and against that change). */
export function inducedCurrent(previousFlux: number, flux: number, dt: number, gain = 0.32) {
  if (dt <= 0) return 0;
  return (-gain * (flux - previousFlux)) / dt || 0;
}

// ---------- Part 6: magnet falling in tubes ----------

export type Tube = "plastic" | "aluminium" | "slit";
export const tubeDrag: Record<Tube, number> = { plastic: 0, aluminium: 38, slit: 5 };
export const TUBE_HEIGHT = 1.2; // metres

/** Speed and distance fallen after one step: gravity minus eddy-current braking proportional to speed. */
export function stepFall(state: { y: number; v: number }, tube: Tube, dt: number) {
  const v = state.v + (9.8 - tubeDrag[tube] * state.v) * dt;
  return { y: Math.min(TUBE_HEIGHT, state.y + v * dt), v };
}

/** Time for the magnet to reach the bottom of a tube (seconds). */
export function fallTime(tube: Tube, dt = 0.001) {
  let state = { y: 0, v: 0 };
  let t = 0;
  while (state.y < TUBE_HEIGHT && t < 60) {
    state = stepFall(state, tube, dt);
    t += dt;
  }
  return t;
}

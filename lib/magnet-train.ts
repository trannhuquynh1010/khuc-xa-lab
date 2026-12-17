/**
 * Mô hình "tàu điện từ": pin kẹp giữa hai nam châm, chạy trong ống dây đồng trần.
 *
 * Quy ước trục: dương là sang phải (về Ga B).
 * - Nam châm: "N-left" nghĩa là cực N ở bên trái, "N-right" là cực N ở bên phải.
 * - Pin: "plus-right" nghĩa là cực dương ở bên phải.
 *
 * Ống dây được quấn sao cho khi cực dương ở bên phải thì ở mặt trước ống dây
 * dòng điện đi lên, theo quy tắc nắm tay phải từ trường trong ống hướng sang
 * trái (đầu trái là cực N). Đảo pin thì mọi thứ đảo theo.
 */
export type MagnetSide = "N-left" | "N-right";
export type BatterySide = "plus-left" | "plus-right";
export type WireKind = "bare" | "enameled";
export type TrainSetup = { left: MagnetSide | null; battery: BatterySide | null; right: MagnetSide | null; wire: WireKind };
export type Direction = -1 | 0 | 1;
export type TrainOutcome = "no-battery" | "open-circuit" | "insulated" | "balanced" | "moves-left" | "moves-right";
export type TrainResult = {
  outcome: TrainOutcome;
  hasCurrent: boolean;
  /** Chiều từ trường trong đoạn ống dây có điện (đầu N nằm ở phía này). */
  field: Direction;
  leftForce: Direction;
  rightForce: Direction;
  direction: Direction;
};

const still = { hasCurrent: false, field: 0, leftForce: 0, rightForce: 0, direction: 0 } as const;

export function flipMagnet(side: MagnetSide): MagnetSide {
  return side === "N-left" ? "N-right" : "N-left";
}

export function flipBattery(side: BatterySide): BatterySide {
  return side === "plus-left" ? "plus-right" : "plus-left";
}

export function runMagnetTrain({ left, battery, right, wire }: TrainSetup): TrainResult {
  if (!battery) return { outcome: "no-battery", ...still };
  // Hai nam châm vừa là nam châm vừa là chỗ tiếp điện giữa pin và ống dây.
  if (!left || !right) return { outcome: "open-circuit", ...still };
  if (wire === "enameled") return { outcome: "insulated", ...still };

  const field: Direction = battery === "plus-right" ? -1 : 1;
  // Lực lên nam châm ở đầu trái cùng chiều với tích moment × từ trường, ở đầu
  // phải thì ngược lại (từ trường mạnh dần khi vào ống, yếu dần khi ra ống).
  const leftForce = ((left === "N-right" ? 1 : -1) * field) as Direction;
  const rightForce = ((right === "N-right" ? -1 : 1) * field) as Direction;
  const direction = (leftForce === rightForce ? leftForce : 0) as Direction;
  return {
    outcome: direction === 0 ? "balanced" : direction === 1 ? "moves-right" : "moves-left",
    hasCurrent: true, field, leftForce, rightForce, direction,
  };
}

/** Cực của nam châm ở mặt áp vào pin. */
export function innerPole(position: "left" | "right", side: MagnetSide): "N" | "S" {
  return (position === "left") === (side === "N-right") ? "N" : "S";
}

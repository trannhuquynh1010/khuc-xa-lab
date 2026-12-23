export type Subject = "ly9" | "cn8" | "cn6";

export const subjects: { key: Subject; grade: string; label: string; href: string }[] = [
  { key: "ly9", grade: "9", label: "Vật lí 9", href: "/" },
  { key: "cn8", grade: "8", label: "Công nghệ 8", href: "/cong-nghe-8" },
  { key: "cn6", grade: "6", label: "Công nghệ 6", href: "/cong-nghe-6" },
];

/** Physics lessons with no answers to hand in (pure simulations): the only ones offered to Canvas. */
export const canvasPhysicsActivities: readonly string[] = ["magnet-train", "magnetism-lab", "dragonfly-balance"];

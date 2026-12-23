"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import styles from "./magnetism.module.css";

export const NORTH = "#d62828";
export const SOUTH = "#1d5fbf";
export const W = 640;
export const H = 360;

export function Missions({ items }: { items: { text: string; done: boolean }[] }) {
  return (
    <ul className={styles.missions} aria-label="Nhiệm vụ">
      {items.map((item, index) => (
        <li key={item.text} className={item.done ? styles.done : ""}>
          <b aria-hidden="true">{item.done ? "✓" : index + 1}</b>
          <span aria-label={item.done ? `${item.text} (đã xong)` : undefined}>{item.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** Question that appears once the missions are done; the first option is the right one. */
export function Conclusion({ ready, question, options, right, wrong }: { ready: boolean; question: string; options: string[]; right: string; wrong: string }) {
  const [choice, setChoice] = useState<number | null>(null);
  const [order] = useState(() => {
    const list = options.map((_, index) => index);
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  });
  return (
    <div className={styles.quiz}>
      <h3>Rút ra: {question}</h3>
      {!ready ? <p className={styles.quizLocked}>Làm xong các nhiệm vụ ở trên thì câu hỏi này mở.</p> : (
        <>
          <div className={styles.options}>
            {order.map((index) => (
              <button key={index} type="button" aria-pressed={choice === index} className={choice === index ? (index === 0 ? styles.right : styles.wrong) : ""} onClick={() => setChoice(index)}>{options[index]}</button>
            ))}
          </div>
          <div aria-live="polite">
            {choice === 0 ? <p className={styles.feedback} data-tone="good"><strong>Đúng rồi.</strong> {right}</p> : null}
            {choice !== null && choice !== 0 ? <p className={styles.feedback} data-tone="bad"><strong>Chưa đúng.</strong> {wrong}</p> : null}
          </div>
        </>
      )}
    </div>
  );
}

/** A canvas with a fixed drawing size (W × H) that stays sharp on high-density screens. */
export function useSharpCanvas(ref: RefObject<HTMLCanvasElement | null>) {
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * ratio;
    canvas.height = H * ratio;
    canvas.getContext("2d")?.setTransform(ratio, 0, 0, ratio, 0, 0);
  }, [ref]);
}

/** Pointer position in drawing units. */
export function toStage(element: Element, event: { clientX: number; clientY: number }, width = W, height = H) {
  const rect = element.getBoundingClientRect();
  return { x: ((event.clientX - rect.left) / rect.width) * width, y: ((event.clientY - rect.top) / rect.height) * height };
}

/** Calls draw(dt) every frame while the element is on screen. */
export function useFrame(ref: RefObject<Element | null>, draw: (dt: number) => void) {
  const latest = useRef(draw);
  useEffect(() => { latest.current = draw; });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let frame = 0;
    let last = 0;
    let visible = true;
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    observer.observe(element);
    const tick = (time: number) => {
      const dt = last ? Math.min(0.05, (time - last) / 1000) : 0.016;
      last = time;
      if (visible) latest.current(dt);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [ref]);
}

export function arrowHead(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, size = 7) {
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(angle) * size, y + Math.sin(angle) * size);
  ctx.lineTo(x + Math.cos(angle + 2.5) * size, y + Math.sin(angle + 2.5) * size);
  ctx.lineTo(x + Math.cos(angle - 2.5) * size, y + Math.sin(angle - 2.5) * size);
  ctx.closePath();
  ctx.fill();
}

/** Bar magnet: N half red, S half blue. angle 0 puts N on the right. */
export function drawBar(ctx: CanvasRenderingContext2D, cx: number, cy: number, angle: number, length: number, width: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = SOUTH;
  ctx.fillRect(-length / 2, -width / 2, length / 2, width);
  ctx.fillStyle = NORTH;
  ctx.fillRect(0, -width / 2, length / 2, width);
  ctx.strokeStyle = "#171717";
  ctx.lineWidth = 2;
  ctx.strokeRect(-length / 2, -width / 2, length, width);
  ctx.fillStyle = "#fff";
  ctx.font = "900 20px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.save();
  ctx.translate(length / 4, 0);
  ctx.rotate(-angle);
  ctx.fillText("N", 0, 1);
  ctx.restore();
  ctx.translate(-length / 4, 0);
  ctx.rotate(-angle);
  ctx.fillText("S", 0, 1);
  ctx.restore();
}

/** Draws a traced field line with one arrow in the middle. */
export function drawLine(ctx: CanvasRenderingContext2D, points: { x: number; y: number }[], color: string, width = 1.6) {
  if (points.length < 3) return;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (const point of points) ctx.lineTo(point.x, point.y);
  ctx.stroke();
  const mid = Math.floor(points.length / 2);
  const a = points[mid - 1];
  const b = points[mid + 1];
  arrowHead(ctx, points[mid].x, points[mid].y, Math.atan2(b.y - a.y, b.x - a.x));
}

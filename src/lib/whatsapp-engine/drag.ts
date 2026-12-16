import { useEffect, type RefObject } from "react";

/** Arrastar com o mouse como se fosse o dedo: a conversa para cima e para baixo, o carrossel para os lados. */
export function useDragScroll(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current!;
    let frame = 0, stopDrag = () => {}, settle = () => {};
    const down = (e: PointerEvent) => {
      cancelAnimationFrame(frame); settle(); stopDrag();
      // Toque e caneta já rolam sozinhos; barras de posição têm arraste próprio.
      if (e.pointerType !== "mouse" || e.button !== 0 || (e.target as Element).closest("input")) return;
      const row = (e.target as Element).closest<HTMLElement>(".wm-carousel");
      // O aparelho pode estar reduzido: converte pixels da janela em pontos.
      const k = el.getBoundingClientRect().width / el.offsetWidth || 1;
      const x0 = e.clientX, y0 = e.clientY, top = el.scrollTop, left = row?.scrollLeft ?? 0;
      let axis: "x" | "y" | null = null, speed = 0, last = { at: e.timeStamp, v: 0 };
      const move = (m: PointerEvent) => {
        const dx = (m.clientX - x0) / k, dy = (m.clientY - y0) / k;
        if (!axis) {
          if (Math.hypot(dx, dy) < 5) return;
          axis = row && Math.abs(dx) > Math.abs(dy) ? "x" : "y";
          if (axis === "x") row!.classList.add("is-dragging");
          getSelection()?.removeAllRanges();
        }
        const v = axis === "x" ? dx : dy, dt = m.timeStamp - last.at;
        if (dt > 0) { speed = 0.6 * (-(v - last.v) / dt) + 0.4 * speed; last = { at: m.timeStamp, v }; }
        if (axis === "x") row!.scrollLeft = left - dx; else el.scrollTop = top - dy;
      };
      const noSelect = (s: Event) => s.preventDefault();
      const up = (u: PointerEvent) => {
        stopDrag();
        if (!axis) return;
        // O clique que fecha um arraste não é um toque no balão.
        const eat = (c: Event) => { c.stopPropagation(); c.preventDefault(); };
        addEventListener("click", eat, { capture: true, once: true });
        setTimeout(() => removeEventListener("click", eat, true));
        if (u.timeStamp - last.at > 80) speed = 0;
        if (axis === "x") snap(row!, left, speed); else glide(speed);
      };
      stopDrag = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); removeEventListener("selectstart", noSelect); stopDrag = () => {}; };
      addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up); addEventListener("selectstart", noSelect);
    };
    const glide = (speed: number) => {
      let at = el.scrollTop, before = performance.now();
      const tick = (t: number) => {
        const dt = Math.max(0, t - before); before = t;
        at += speed * dt; speed *= Math.exp(-dt / 325); el.scrollTop = at;
        if (Math.abs(speed) > 0.02) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };
    /** Para no card mais próximo, ou no seguinte se o gesto foi rápido. */
    const snap = (row: HTMLElement, from: number, speed: number) => {
      const first = (row.children[0] as HTMLElement).offsetLeft, max = row.scrollWidth - row.clientWidth;
      const stops = [...row.children].map((c) => Math.min(max, (c as HTMLElement).offsetLeft - first));
      const near = (v: number) => stops.reduce((a, s, i) => (Math.abs(s - v) < Math.abs(stops[a]! - v) ? i : a), 0);
      const index = Math.abs(speed) > 0.3 ? Math.min(stops.length - 1, Math.max(0, near(from) + Math.sign(speed))) : near(row.scrollLeft);
      const a = row.scrollLeft, b = stops[index]!, start = performance.now();
      settle = () => { row.classList.remove("is-dragging"); settle = () => {}; };
      const tick = (t: number) => {
        const p = Math.min(1, Math.max(0, (t - start) / 320));
        row.scrollLeft = a + (b - a) * (1 - (1 - p) ** 3);
        if (p < 1) frame = requestAnimationFrame(tick); else settle();
      };
      frame = requestAnimationFrame(tick);
    };
    const halt = () => { cancelAnimationFrame(frame); settle(); };
    el.addEventListener("pointerdown", down); el.addEventListener("wheel", halt, { passive: true });
    return () => { halt(); stopDrag(); el.removeEventListener("pointerdown", down); el.removeEventListener("wheel", halt); };
  }, [ref]);
}

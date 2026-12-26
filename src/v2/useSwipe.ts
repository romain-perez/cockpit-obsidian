// Swipe between the pages of the navigation bar, on a phone: the page follows the finger, the next one comes beside it.
// Positions are written straight on the elements: rendering React at each move would be too slow.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { Page } from "./routes.ts";
import { goesThrough, intentOf, isTab, neighbourOf, pagePosition, stretchAt, TABS, type Tab } from "./swipe.ts";

const PHONE = "(max-width: 719px)"; // as in styles.css
const EDGE = 20; // px left to iOS, which goes back from there
const SETTLE_MS = 280;

interface Gesture {
  pointer: number;
  x: number;
  y: number;
  dx: number;
  width: number;
  swiping: boolean;
  target: Tab | null;
  /** Last moves, for the speed when the finger lifts. */
  moves: { x: number; at: number }[];
}

/** Something that scrolls sideways by itself, or where a finger already means something. */
function keepsTheFinger(element: Element | null): boolean {
  if (element?.closest("input, textarea, select, dialog")) return true;
  for (let e = element; e && e !== document.body; e = e.parentElement)
    if (e.scrollWidth > e.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(e).overflowX)) return true;
  return false;
}

export function useSwipe(page: Page): {
  neighbour: Tab | null;
  current: RefObject<HTMLDivElement | null>;
  beside: RefObject<HTMLDivElement | null>;
  bubble: RefObject<HTMLSpanElement | null>;
} {
  const [neighbour, setNeighbour] = useState<Tab | null>(null);
  const current = useRef<HTMLDivElement>(null);
  const beside = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLSpanElement>(null);
  /** Shift of the page, kept for the neighbour, which arrives one render later. */
  const shift = useRef(0);
  const side = useRef(1); // 1: the neighbour comes from the right

  const place = (dx: number, width: number, animated: boolean) => {
    shift.current = dx;
    // Jarvis opens on the last message; again at each move, as its content settles while it comes
    if (beside.current?.classList.contains("page-jarvis")) beside.current.scrollTop = beside.current.scrollHeight;
    const transition = animated ? `transform ${SETTLE_MS}ms cubic-bezier(0.22, 0.9, 0.3, 1)` : "none";
    for (const [element, from] of [
      [current.current, 0],
      [beside.current, side.current * width],
    ] as const) {
      if (!element) continue;
      element.style.transition = transition;
      element.style.transform = `translate3d(${from + dx}px, 0, 0)`;
    }
  };

  // The neighbour has just been drawn: beside the page, and the window stays where it was
  useLayoutEffect(() => {
    if (neighbour) place(shift.current, innerWidth, false);
  }, [neighbour]);

  // Arrived: the new page takes its normal place
  useLayoutEffect(() => {
    for (const element of [current.current, beside.current]) element?.removeAttribute("style");
    document.documentElement.classList.remove("swiping");
    setNeighbour(null);
  }, [page]);

  useEffect(() => {
    if (!isTab(page)) return;
    const index = TABS.indexOf(page);
    let gesture: Gesture | null = null;
    let settling: ReturnType<typeof setTimeout> | undefined;

    const moveBubble = (position: number, followed: boolean) => {
      const drop = bubble.current;
      if (!drop) return;
      drop.classList.toggle("followed", followed);
      drop.style.setProperty("--at", String(position));
      drop.style.setProperty("--stretch", String(followed ? stretchAt(position) : 1));
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" || settling || !matchMedia(PHONE).matches) return;
      if (!e.isPrimary) return cancel(); // a second finger: zoom
      if (e.clientX < EDGE || e.clientX > innerWidth - EDGE || !current.current?.contains(e.target as Node)) return;
      if (keepsTheFinger(e.target as Element)) return;
      gesture = { pointer: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, width: innerWidth, swiping: false, target: null, moves: [] };
    };
    const onMove = (e: PointerEvent) => {
      if (!gesture || e.pointerId !== gesture.pointer) return;
      const dx = e.clientX - gesture.x;
      if (!gesture.swiping) {
        const intent = intentOf(dx, e.clientY - gesture.y);
        if (intent === "scroll") return void (gesture = null);
        if (!intent) return;
        gesture.swiping = true;
        gesture.x = e.clientX; // starts under the finger, without a jump
        document.documentElement.classList.add("swiping");
        return;
      }
      gesture.moves = [...gesture.moves.filter((m) => e.timeStamp - m.at < 90), { x: e.clientX, at: e.timeStamp }];
      const target = dx ? neighbourOf(page, dx) : gesture.target;
      if (target !== gesture.target) {
        gesture.target = target;
        side.current = dx < 0 ? 1 : -1;
        setNeighbour(target);
      }
      gesture.dx = pagePosition(dx, gesture.width, !target);
      place(gesture.dx, gesture.width, false);
      moveBubble(target ? index - gesture.dx / gesture.width : index, true); // never out of the bar
    };
    const settle = (through: boolean) => {
      const { target, width } = gesture!;
      gesture = null;
      const arrives = through && target;
      place(arrives ? -side.current * width : 0, width, true);
      moveBubble(arrives ? TABS.indexOf(target) : index, false);
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      settling = setTimeout(
        () => {
          settling = undefined;
          if (arrives) location.hash = target === "home" ? "" : target;
          else {
            setNeighbour(null);
            current.current?.removeAttribute("style"); // a transform would hold the fixed elements of the page
            document.documentElement.classList.remove("swiping");
          }
        },
        calm ? 0 : SETTLE_MS,
      );
    };
    const onUp = (e: PointerEvent) => {
      if (!gesture || e.pointerId !== gesture.pointer) return;
      if (!gesture.swiping) return void (gesture = null);
      const [first] = gesture.moves;
      const last = gesture.moves.at(-1);
      // A finger that stopped before lifting has no speed left
      const speed = first && last && last.at > first.at && e.timeStamp - last.at < 90 ? (last.x - first.x) / (last.at - first.at) : 0;
      addEventListener("click", swallow, { capture: true, once: true }); // the finger was moving, not tapping
      setTimeout(() => removeEventListener("click", swallow, true), 60);
      settle(goesThrough(gesture.dx, gesture.width, speed));
    };
    const cancel = () => {
      if (gesture?.swiping) settle(false);
      gesture = null;
    };
    const swallow = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const listeners = { pointerdown: onDown, pointermove: onMove, pointerup: onUp, pointercancel: cancel, dragstart: cancel };
    for (const [name, listener] of Object.entries(listeners)) document.addEventListener(name, listener as EventListener);
    return () => {
      for (const [name, listener] of Object.entries(listeners)) document.removeEventListener(name, listener as EventListener);
      clearTimeout(settling);
    };
  }, [page]);

  return { neighbour: neighbour === page ? null : neighbour, current, beside, bubble };
}

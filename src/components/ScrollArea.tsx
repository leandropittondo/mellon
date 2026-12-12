import { useEffect, useLayoutEffect, useRef, useState } from "react";

// Overlay scrollbar: 6px thumb inset 1px from the edge,
// at least 20px tall, shown only while the pointer is over the area or the
// thumb is being dragged. Edges fade once content is scrolled past them.
const MIN_THUMB = 20;
const EDGE_THRESHOLD = 5;
const APPEAR_UNDER_POINTER_MS = 300;

type Props = {
  className?: string;
  contentClassName?: string;
  children: React.ReactNode;
  onScrollTop?: (top: number) => void;
  fade?: boolean;
};

export function ScrollArea({
  className = "",
  contentClassName = "",
  children,
  onScrollTop,
  fade: fadeEnabled = true,
}: Props) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const mountedAt = useRef(performance.now());
  const [scrollable, setScrollable] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [instant, setInstant] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [fade, setFade] = useState({ top: false, bottom: false });

  function sync() {
    const vp = viewportRef.current;
    const track = trackRef.current;
    const thumb = thumbRef.current;
    if (!vp || !track || !thumb) return;
    const { scrollTop, scrollHeight, clientHeight } = vp;
    onScrollTop?.(scrollTop);
    const canScroll = scrollHeight > clientHeight;
    setScrollable(canScroll);
    const top = canScroll && scrollTop > EDGE_THRESHOLD;
    const bottom =
      canScroll && scrollTop + clientHeight < scrollHeight - EDGE_THRESHOLD;
    // Runs after every render, so only set state when a value actually changes.
    setFade((f) =>
      f.top === top && f.bottom === bottom ? f : { top, bottom },
    );
    if (!canScroll) return;
    const trackSize = track.clientHeight;
    const size = Math.min(
      trackSize,
      Math.max(
        MIN_THUMB,
        Math.floor((trackSize * clientHeight) / scrollHeight),
      ),
    );
    const pos =
      ((trackSize - size) * scrollTop) / (scrollHeight - clientHeight);
    thumb.style.height = `${size}px`;
    thumb.style.transform = `translateY(${pos}px)`;
  }

  useLayoutEffect(sync);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const ro = new ResizeObserver(() => sync());
    ro.observe(vp);
    if (contentRef.current) ro.observe(contentRef.current);
    return () => ro.disconnect();
  }, []);

  function onThumbDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    e.preventDefault();
    const vp = viewportRef.current!;
    const track = trackRef.current!;
    const thumb = thumbRef.current!;
    const startY = e.clientY;
    const startScroll = vp.scrollTop;
    const ratio =
      (vp.scrollHeight - vp.clientHeight) /
      Math.max(1, track.clientHeight - thumb.clientHeight);
    thumb.setPointerCapture(e.pointerId);
    setDragging(true);
    const move = (ev: PointerEvent) => {
      vp.scrollTop = startScroll + (ev.clientY - startY) * ratio;
    };
    const up = () => {
      setDragging(false);
      thumb.removeEventListener("pointermove", move);
      thumb.removeEventListener("pointerup", up);
      thumb.removeEventListener("pointercancel", up);
    };
    thumb.addEventListener("pointermove", move);
    thumb.addEventListener("pointerup", up);
    thumb.addEventListener("pointercancel", up);
  }

  return (
    <div
      className={`scroll-area relative ${className}`}
      onPointerEnter={() => {
        // The thumb appears without a fade when the pointer is already there on mount.
        setInstant(
          performance.now() - mountedAt.current < APPEAR_UNDER_POINTER_MS,
        );
        setHovered(true);
      }}
      onPointerLeave={() => {
        setInstant(false);
        setHovered(false);
      }}
    >
      <div
        ref={viewportRef}
        onScroll={sync}
        className="scroll-area-viewport h-full overflow-y-auto"
        data-fade-top={(fadeEnabled && fade.top) || undefined}
        data-fade-bottom={(fadeEnabled && fade.bottom) || undefined}
      >
        <div ref={contentRef} className={contentClassName}>
          {children}
        </div>
      </div>
      <div
        ref={trackRef}
        className="scroll-area-track"
        data-scrollable={scrollable || undefined}
      >
        <div
          ref={thumbRef}
          onPointerDown={onThumbDown}
          className="scroll-area-thumb"
          data-visible={hovered || dragging || undefined}
          data-active={dragging || undefined}
          data-instant={instant || undefined}
        />
      </div>
    </div>
  );
}

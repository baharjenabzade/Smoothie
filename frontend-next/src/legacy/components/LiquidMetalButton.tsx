import type { ShaderMount } from "@paper-design/shaders";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Link } from "../lib/navigation";
import { usePrefersReducedMotion } from "../lib/hooks";

/*
 * Liquid-metal call-to-action, adapted from a shadcn/Tailwind demo to Smoothie:
 * - renders a real <a>/<Link> (navigation keeps working, keyboard and screen readers get a normal link)
 * - the moving metal is a thin rim tinted with the brand palette; the face uses brand colours with AA contrast
 * - sizes to its label (works for longer Persian text), WebGL is disposed on unmount,
 *   pauses off-screen and for reduced motion, and falls back to a CSS gradient rim without WebGL.
 */

const IDLE = 0.6, HOVER = 1, CLICK = 2.4;

interface Props {
  children: ReactNode;
  to?: string;          // in-app route
  href?: string;        // anchor / external
  variant?: "primary" | "secondary";
  icon?: ReactNode;
  className?: string;
  onClick?: (e: MouseEvent<HTMLAnchorElement>) => void;
}

export function LiquidMetalButton({ children, to, href, variant = "primary", icon, className = "", onClick }: Props) {
  const shaderRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLAnchorElement>(null);
  const mount = useRef<ShaderMount | null>(null);
  const hovered = useRef(false);
  const reduced = usePrefersReducedMotion();
  const [ripples, setRipples] = useState<{ x: number; y: number; id: number }[]>([]);
  const [webgl, setWebgl] = useState(true);
  const rid = useRef(0);

  useEffect(() => {
    const el = shaderRef.current;
    if (!el) return;
    let io: IntersectionObserver | null = null;
    let cancelled = false;
    // The shader library is loaded after first paint (keeps the initial bundle small); the CSS rim shows meanwhile.
    import("@paper-design/shaders").then(({ getShaderColorFromString, liquidMetalFragmentShader, ShaderMount: Mount }) => {
      if (cancelled) return;
      try {
        mount.current = new Mount(el, liquidMetalFragmentShader, {
          u_colorBack: getShaderColorFromString("rgba(0,0,0,0)"),
          u_colorTint: getShaderColorFromString(variant === "primary" ? "#FFA37B" : "#7A6FF0"),
          u_repetition: 4, u_softness: 0.45, u_shiftRed: 0.3, u_shiftBlue: 0.3, u_distortion: 0.07, u_contour: 0.4,
          u_angle: 45, u_shape: 1, u_isImage: false, u_image: undefined,
          u_fit: 0, u_scale: 8, u_rotation: 0, u_offsetX: 0.1, u_offsetY: -0.1, u_originX: 0.5, u_originY: 0.5,
          u_worldWidth: 0, u_worldHeight: 0,
        } as never, undefined, reduced ? 0 : IDLE, reduced ? 120 : 0, 1.5);
        el.classList.add("is-ready");
      } catch {
        setWebgl(false);
        return;
      }
      // pause when off-screen (battery, GPU)
      io = new IntersectionObserver(([e]) => mount.current?.setSpeed(e.isIntersecting && !reduced ? (hovered.current ? HOVER : IDLE) : 0));
      io.observe(el);
    }).catch(() => setWebgl(false));
    return () => { cancelled = true; io?.disconnect(); mount.current?.dispose(); mount.current = null; el.classList.remove("is-ready"); };
  }, [variant, reduced]);

  const speed = (s: number) => { if (!reduced) mount.current?.setSpeed(s); };

  function click(e: MouseEvent<HTMLAnchorElement>) {
    if (!reduced) {
      speed(CLICK);
      setTimeout(() => speed(hovered.current ? HOVER : IDLE), 320);
      const r = rootRef.current!.getBoundingClientRect();
      const ripple = { x: e.clientX - r.left, y: e.clientY - r.top, id: rid.current++ };
      setRipples((xs) => [...xs, ripple]);
      setTimeout(() => setRipples((xs) => xs.filter((x) => x.id !== ripple.id)), 650);
    }
    onClick?.(e);
  }

  const layers = (
    <>
      <span className={`lmb-rim ${webgl ? "" : "is-fallback"}`} aria-hidden="true"><span ref={shaderRef} className="lmb-shader" /></span>
      <span className="lmb-face" aria-hidden="true" />
      <span className="lmb-label">{children}{icon}</span>
      <span className="lmb-ripples" aria-hidden="true">
        {ripples.map((r) => <span key={r.id} className="lmb-ripple" style={{ left: r.x, top: r.y }} />)}
      </span>
    </>
  );
  const common = {
    ref: rootRef, className: `lmb lmb-${variant} ${className}`, onClick: click,
    onMouseEnter: () => { hovered.current = true; speed(HOVER); },
    onMouseLeave: () => { hovered.current = false; speed(IDLE); },
  };
  return to ? <Link to={to} {...common}>{layers}</Link> : <a href={href} {...common}>{layers}</a>;
}

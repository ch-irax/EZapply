import { useEffect, useRef, type ReactNode } from "react"
import { gsap } from "gsap"

export function GsapEnter({ children, axis = "none" }: { children: ReactNode; axis?: "none" | "x" }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    const context = gsap.context(() => {
      const media = gsap.matchMedia()
      media.add("(prefers-reduced-motion: no-preference)", () => {
        if (axis === "x") {
          gsap.fromTo(node, { opacity: 0, x: -12 }, { opacity: 1, x: 0, duration: 0.25, ease: "power2.out" })
        } else {
          gsap.fromTo(node, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: "power1.out" })
        }
      })
    }, node)
    return () => context.revert()
  }, [axis])

  return <div ref={ref}>{children}</div>
}

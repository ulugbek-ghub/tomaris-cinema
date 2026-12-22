/**
 * The room before the lights come up.
 *
 * A fixed, non-interactive atmospheric layer: the projector's amber spill from
 * the top of the frame, a cool counter-light from below, and a vignette that
 * seats the content. Everything else in the app is glass, and glass needs a
 * busy backdrop to frost — this is that backdrop.
 *
 * Only one thing here moves. There used to be three perpetual animations: the
 * spill drifting, a second hot core drifting behind it, and a flicker across
 * the whole viewport. The flicker was the worst of them — an opacity animation
 * on a `fixed inset-0` layer, running for as long as the tab was open, to
 * produce a change in brightness nobody could see. The second drift was
 * invisible behind the first. Permanent motion that communicates nothing is
 * cost without payoff, so the spill keeps the single slow drift that makes the
 * light feel alive and the rest of the scene is still.
 *
 * The drift is Tier 1 motion (slow, large area). The reduced-motion block in
 * `index.css` stops it and leaves the glow in place.
 */
export function ProjectorAmbient() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {/* Base wash. */}
      <div className="absolute inset-0 bg-abyss" />

      {/* Projector spill, anchored to the top edge like a lens. */}
      <div className="absolute inset-x-0 top-0 h-[70vh] animate-[beam-drift_28s_ease-in-out_infinite] bg-[radial-gradient(90%_60%_at_50%_-10%,oklch(0.79_0.155_72/0.16),transparent_65%)]" />

      {/* Tighter hot core inside the spill. Static: it sits inside the drifting
          spill, so animating it separately only doubled the repaint for no
          visible gain. */}
      <div className="absolute inset-x-0 top-0 h-[42vh] bg-[radial-gradient(38%_50%_at_50%_-14%,oklch(0.86_0.13_82/0.13),transparent_70%)]" />

      {/* Cool bounce off the floor, so the amber has something to sit against. */}
      <div className="absolute inset-x-0 bottom-0 h-[55vh] bg-[radial-gradient(70%_50%_at_50%_115%,oklch(0.32_0.04_264/0.35),transparent_70%)]" />

      {/* Vignette. */}
      <div className="absolute inset-0 bg-[radial-gradient(120%_85%_at_50%_35%,transparent_35%,oklch(0%_0_0/0.55)_100%)]" />
    </div>
  )
}
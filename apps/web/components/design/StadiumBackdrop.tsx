"use client";

export type StadiumScene = "derby" | "mancity" | "handoff" | "receipt" | "desk" | "tailgate";

const SCENE_SRC: Record<StadiumScene, string> = {
  derby: "/campaign/web/invite-hero.webp",
  mancity: "/campaign/web/mancity-chelsea.webp",
  handoff: "/campaign/web/selfserve-hero.webp",
  receipt: "/campaign/web/receipt-hero.webp",
  desk: "/campaign/web/desk-table-clean.webp",
  tailgate: "/campaign/web/hero.webp",
};

const SCENE_POS: Record<StadiumScene, string> = {
  derby: "center 28%",
  mancity: "center 28%",
  handoff: "center 34%",
  receipt: "center 30%",
  desk: "center 42%",
  tailgate: "center 30%",
};

export function StadiumBackdrop({
  scene,
  height = "header",
}: {
  scene: StadiumScene;
  height?: "hero" | "header";
}) {
  return (
    <div
      className={`st-stadium-backdrop st-stadium-backdrop--${height}`}
      aria-hidden="true"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className="st-stadium-backdrop-img"
        src={SCENE_SRC[scene]}
        alt=""
        decoding="async"
        fetchPriority="high"
        style={{ objectPosition: SCENE_POS[scene] }}
      />
      <div className="st-stadium-backdrop-scrim" />
    </div>
  );
}

"use client";

/**
 * MuseumField — observation field.
 *
 * Visitors walk through a procedurally placed canon. Each canonized
 * work appears in seeded position around its originator's cluster.
 * Flat works hang at eye-level as billboarded textured planes;
 * scene-json sculptures stand on plinths with their real 3D geometry.
 *
 * State model (rewritten — two states, two truths):
 *
 *   `started`  one-way: false → true the moment the visitor first
 *              hits "Begin Observation". Sticky. Drives whether the
 *              entry overlay is on screen.
 *
 *   `locked`   mirrors document.pointerLockElement. Updated by
 *              Drei's PointerLockControls onLock/onUnlock callbacks.
 *              Drives WASD movement, the reticle, the resume hint,
 *              and the hover readout.
 *
 *   `selectedWork`  the in-museum work overlay. Opening a work
 *              releases pointer-lock but does NOT clear `started`.
 *
 * The previous implementation conflated started + locked into one
 * `entered` boolean and tried to imperatively call requestPointerLock
 * inside the Begin gesture. That raced with Drei's controls and could
 * leave the visitor stuck on the entry overlay. The new model puts
 * the controls in charge of the lock state and lets the React state
 * trail what the browser actually did.
 */

import { usePosture } from "@/components/PostureProvider";
import { chooseFold } from "@/lib/posture";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  PointerLockControls,
  Grid,
  Billboard,
  Stars,
  MeshReflectorMaterial,
  Html,
  Text,
} from "@react-three/drei";
import {
  EffectComposer,
  Bloom,
  Vignette,
} from "@react-three/postprocessing";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import Link from "@/components/Link";
import { useRouter } from "next/navigation";
import {
  useMuseumPresence,
  type PresenceVisitor,
  type PresenceSpeech,
} from "@/lib/use-museum-presence";
import {
  CONSTELLATION_CONFIGS,
  constellationStars,
  pillarStars,
  PILLAR_EDGES,
  PILLAR_MAGNITUDES,
  arrowStars,
  ARROW_EDGES,
  ARROW_MAGNITUDES,
  type ConstellationConfig,
  type ConstellationStar,
} from "@/lib/gallery-constellations";
import { ArrowLeft, ArrowRight, CloseIcon } from "@/components/ui/Icons";
import {
  HUD_PANEL,
  HUD_EYEBROW,
  HUD_CATALOGUE,
  HUD_BUTTON_PRIMARY,
  HUD_BUTTON_OUTLINE,
  HUD_BUTTON_SMALL,
  HUD_HINT,
  hudBottomClass,
  hudCardWidthClass,
  HUD_TOP_PANEL_TOUCH_WIDTH,
  originatorDisplay,
} from "./hud-styles";

const EYE_HEIGHT = 1.7;
const WALK_SPEED = 4.5;
const SPRINT_SPEED = 8.5;
const RING_RADIUS = 28;
const CLUSTER_RADIUS = 9;
const MIN_WORK_DISTANCE = 2.5;
const PLACEMENT_RETRIES = 24;
const HEIGHT_MIN = 1.2;
const HEIGHT_MAX = 3.4;
const WORK_BASE_SIZE = 2.2;
const SCULPTURE_TARGET = 2.4;
const PLINTH_HEIGHT = 0.9;
const HOVER_TINT = "#cdb798";

// Aggressive cap on per-work texture size. Source PNGs are 2000×2000;
// uploading 100+ of those to the GPU at full res blows out VRAM
// (Metal: GL_OUT_OF_MEMORY, context lost, page crash). 256² costs
// ~33 MB total across 126 works — most of the recovered headroom
// goes to surviving sleep/wake context loss.
const WORK_TEXTURE_MAX = 256;

// Per-originator tint palette. Each originator gets one of these based
// on a stable hash of its registry id, so walking between clusters
// feels like walking between palettes ("realms") without needing
// separate scenes. Constrained to the institutional warm/cool family
// — none of these clash with each other or the bone/ink chrome.
const ORIGINATOR_TINTS = [
  "#e6c890", // warm amber
  "#a5c4d8", // cool slate
  "#cab69c", // dusty bone
  "#d8b0a0", // peach
  "#9fb8a8", // sage
  "#c8a4be", // mauve
  "#b8a890", // tan
  "#a6abc2", // pale violet
];

export function originatorTint(id: string): string {
  return ORIGINATOR_TINTS[stringHash(id) % ORIGINATOR_TINTS.length];
}

interface ClusterCentroid {
  id: string;
  name: string;
  x: number;
  z: number;
  count: number;
}

interface CurrentCluster {
  id: string;
  name: string;
  count: number;
  /** Metres from visitor to centroid. */
  distance: number;
  /** 0..1 — 1 at the centroid, fades to 0 at PROX_OUTER. */
  proximity: number;
}

// How far from a centroid the visitor still counts as "in" the cluster
// for the purposes of the floor glow + HUD callout. Slightly larger
// than CLUSTER_RADIUS so you feel the cluster *before* the first work
// arrives, and the transition out is gradual.
const PROX_OUTER = CLUSTER_RADIUS * 1.5;

function nearestCluster(
  x: number,
  z: number,
  centroids: ClusterCentroid[],
): CurrentCluster | null {
  if (centroids.length === 0) return null;
  let best: ClusterCentroid | null = null;
  let bestDist = Infinity;
  for (const c of centroids) {
    const dx = c.x - x;
    const dz = c.z - z;
    const d = Math.hypot(dx, dz);
    if (d < bestDist) {
      bestDist = d;
      best = c;
    }
  }
  if (!best || bestDist > PROX_OUTER) return null;
  const proximity = Math.max(0, 1 - bestDist / PROX_OUTER);
  return {
    id: best.id,
    name: best.name,
    count: best.count,
    distance: bestDist,
    proximity,
  };
}

export interface FieldWork {
  id: string;
  originator_id: string;
  originator_name: string | null;
  title: string | null;
  medium: string;
  output_type: string;
  canon_date: string | null;
  phase_at_submission: string | null;
  scene_payload?: string | null;
}

interface PlacedWork extends FieldWork {
  position: [number, number, number];
  size: number;
  isSculpture: boolean;
}

export interface ActiveGallery {
  id: string;
  name: string;
  starCount: number;
  featuredLabel: string;
  route: string;
}

interface MuseumFieldProps {
  works: FieldWork[];
  galleries: ActiveGallery[];
}

// Drei's PointerLockControls ref exposes the underlying Three.js
// instance with lock()/unlock(). We don't need the full type.
type PLCHandle = { lock: () => void; unlock: () => void } | null;

export default function MuseumField({ works, galleries }: MuseumFieldProps) {
  const [started, setStarted] = useState(false);
  // The residents (2026-10-17): the agents shown where they live, walking to
  // the works they have actually taken in, and what is happening now.
  // ?view=classic shows the field without them, as it was.
  const [residentsProto, setResidentsProto] = useState(false);
  const [residents, setResidents] = useState<ResidentsFeed | null>(null);
  const [tourOrder, setTourOrder] = useState<string[] | null>(null);
  const residentRegistry = useRef<ResidentRegistry>(new Map());
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("view") === "classic") return;
    setResidentsProto(true);
    const tour = new URLSearchParams(window.location.search).get("tour");
    if (tour) setTourOrder(tour === "1" ? ["MNA-OR-0006", "MNA-OR-0003", "MNA-KP-0001", "MNA-OR-0002", "MNA-EV-0001"] : tour.split(","));
    fetch("/api/museum/residents", { signal: AbortSignal.timeout(15000) })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setResidents(withEncounters(j as ResidentsFeed)))
      .catch(() => {});
  }, []);
  const [locked, setLocked] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedWork, setSelectedWork] = useState<PlacedWork | null>(null);
  // While a work is open, the live-ceremony banner steps aside so it can't
  // cover the modal's close control (see LiveCeremonyBanner).
  useEffect(() => {
    const root = document.documentElement;
    if (selectedWork) root.dataset.museumModal = "open";
    else delete root.dataset.museumModal;
    return () => {
      delete root.dataset.museumModal;
    };
  }, [selectedWork]);
  // Set to true when the browser refuses or silently fails our Pointer
  // Lock request. Atlas, sandboxed iframes, and (eventually) mobile all
  // land here. Switches the resume hint to a real diagnostic panel and
  // stops retrying the failing lock() call.
  const [pointerLockFailed, setPointerLockFailed] = useState(false);
  const pointerLockFailedRef = useRef(false);
  useEffect(() => {
    pointerLockFailedRef.current = pointerLockFailed;
  }, [pointerLockFailed]);

  const controlsRef = useRef<PLCHandle>(null);
  // Refs mirror state so the canvas-click handler (which captures
  // its closure once) can read fresh values without re-binding.
  const lockedRef = useRef(false);
  const selectedRef = useRef<PlacedWork | null>(null);
  useEffect(() => {
    lockedRef.current = locked;
  }, [locked]);
  useEffect(() => {
    selectedRef.current = selectedWork;
  }, [selectedWork]);

  const placed = useMemo(() => placeWorks(works), [works]);
  const hovered = hoveredId ? placed.find((w) => w.id === hoveredId) : null;

  // Touch device detection. (pointer: coarse) reliably catches phones,
  // tablets, and other touch-primary devices regardless of UA. Used to
  // decide whether to mount the virtual joystick and which control
  // hints to show on the entry overlay.
  const [isTouch, setIsTouch] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsTouch(window.matchMedia("(pointer: coarse)").matches);
  }, []);

  // Analog input from the virtual joystick. Mutated each frame by the
  // joystick component (DOM-side) and read by Movement (Canvas-side).
  // A ref avoids React re-rendering the field at 60Hz.
  const joystickRef = useRef({ forward: 0, strafe: 0 });

  // Which gallery constellation the visitor is currently aiming at, if
  // any. Aim detection runs every frame (NDC projection) but state is
  // only updated when the aimed gallery changes — so the HUD label
  // doesn't re-render at 60Hz. Ref mirrors state for closure-free key
  // handlers.
  const [aimedGalleryId, setAimedGalleryId] = useState<string | null>(null);
  const aimedGalleryIdRef = useRef<string | null>(null);
  useEffect(() => {
    aimedGalleryIdRef.current = aimedGalleryId;
  }, [aimedGalleryId]);

  // Travel transition. Non-null while we're fading to black before
  // navigating to a gallery route.
  const [traveling, setTraveling] = useState<{ id: string; route: string } | null>(null);
  const travelingRef = useRef(false);
  useEffect(() => {
    travelingRef.current = !!traveling;
  }, [traveling]);

  // Realtime presence. Reads NEXT_PUBLIC_PARTY_HOST at build time;
  // when unset the hook stays idle and `others` is an empty array, so
  // the field works in solo mode without any deployment.
  const presenceHost = process.env.NEXT_PUBLIC_PARTY_HOST ?? null;
  const { others, speeches, publish } = useMuseumPresence(presenceHost);
  // The main MuseumField is the archive constellation. Visitors in the
  // chamber, solo exhibition, or exhibition hall share the same room
  // but should NOT render in this scene (different gallery space). The
  // Census panel still shows their counts so the viewer knows who is
  // elsewhere in the institution.
  const archiveOthers = useMemo(
    () => others.filter((v) => v.constellation === "archive"),
    [others],
  );

  // Camera telemetry for the HUD minimap. Inside Canvas, the
  // Telemetry component reads camera position + yaw and writes them
  // into this ref every frame; a separate interval lifts the ref into
  // React state at ~10Hz so the minimap re-renders smoothly without
  // tanking framerate.
  const telemetryRef = useRef({ x: 0, z: 8, yaw: 0 });
  const [telemetry, setTelemetry] = useState({ x: 0, z: 8, yaw: 0 });
  useEffect(() => {
    const id = setInterval(() => {
      const t = telemetryRef.current;
      setTelemetry({ x: t.x, z: t.z, yaw: t.yaw });
    }, 100);
    return () => clearInterval(id);
  }, []);

  // Originator centroids (for the minimap + visitor glow). Memoize
  // once. Names are sourced from the first work in each group; the
  // placement math here mirrors `placeWorks` so the dot on the minimap
  // sits on the same world point as the actual cluster.
  const centroids = useMemo<ClusterCentroid[]>(() => {
    const grouped = new Map<string, FieldWork[]>();
    for (const w of works) {
      const a = grouped.get(w.originator_id) ?? [];
      a.push(w);
      grouped.set(w.originator_id, a);
    }
    const ids = Array.from(grouped.keys()).sort();
    return ids.map((id, i) => {
      const angle = (i / Math.max(1, ids.length)) * Math.PI * 2;
      const group = grouped.get(id)!;
      return {
        id,
        name: originatorLabel(group[0]),
        x: Math.cos(angle) * RING_RADIUS,
        z: Math.sin(angle) * RING_RADIUS,
        count: group.length,
      };
    });
  }, [works]);

  // The cluster the visitor is currently in (or approaching). Recomputed
  // at the 10Hz telemetry tick — fine for the HUD; the in-world floor
  // glow reads camera position every frame and doesn't depend on this.
  const currentCluster = useMemo(
    () => nearestCluster(telemetry.x, telemetry.z, centroids),
    [telemetry.x, telemetry.z, centroids],
  );

  // E / R key handlers — operate on whatever the visitor is currently
  // looking at (hoveredId). Active when in the field — either pointer-
  // locked (normal browser) or in drag mode (Atlas/sandboxed/touch).
  // E opens the in-museum overlay (same as click), R navigates straight
  // to the work's provenance.
  const router = useRouter();
  const hoveredRef = useRef<PlacedWork | null>(null);
  useEffect(() => {
    hoveredRef.current = hovered ?? null;
  }, [hovered]);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!lockedRef.current && !pointerLockFailedRef.current) return;
      if (selectedRef.current) return;
      if (travelingRef.current) return;

      // Constellation aim takes priority only when no work is hovered.
      // Works are close (within 30m), constellations are far (130m+),
      // so these almost never conflict in practice — but if both happen
      // to land in the same aim cone, the closer thing wins.
      const h = hoveredRef.current;
      if (e.code === "KeyE") {
        e.preventDefault();
        if (h) {
          openWork(h);
        } else {
          const aimedId = aimedGalleryIdRef.current;
          if (aimedId) {
            const g = galleries.find((x) => x.id === aimedId);
            if (g) setTraveling({ id: g.id, route: g.route });
          }
        }
      } else if (e.code === "KeyR" && h) {
        e.preventDefault();
        router.push(`/work/${h.id}/provenance?from=museum`);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [galleries]);

  // Travel transition: when `traveling` flips on, fade overlay then
  // navigate to the gallery route. 600ms fade matches the visual
  // language of celestial drift toward a star.
  useEffect(() => {
    if (!traveling) return;
    const t = window.setTimeout(() => {
      router.push(traveling.route);
    }, 600);
    return () => window.clearTimeout(t);
  }, [traveling, router]);

  function handleBegin() {
    setStarted(true);
    // We're inside the click gesture — safe to request pointer-lock.
    // If it fails for any reason, started is already true, so the
    // visitor at least sees the canvas and can click again.
    try {
      controlsRef.current?.lock();
    } catch {
      setPointerLockFailed(true);
      return;
    }
    // Watchdog: if pointer-lock doesn't engage within 700ms, treat
    // it as failed. onLock fires synchronously-ish when it succeeds
    // (real browser path), so by 700ms we know. Atlas, sandboxed
    // iframes, and any browser without Pointer Lock API land here.
    window.setTimeout(() => {
      if (!document.pointerLockElement) {
        setPointerLockFailed(true);
      }
    }, 700);
  }

  function openWork(work: PlacedWork) {
    // Releasing the lock so the visitor can interact with the modal.
    // The onUnlock callback will update `locked` to false.
    try {
      controlsRef.current?.unlock();
    } catch {
      // ignored
    }
    setSelectedWork(work);
  }

  // Click the canvas to resume walking. Only re-engages lock when:
  // visitor has started, isn't already locked, and no modal is open.
  // We read from refs so any in-flight state updates from a work-
  // click in the same event don't cause a double-action. Skips when
  // pointer-lock has already failed once — re-trying just re-fails.
  function handleCanvasMaybeRelock() {
    if (!started) return;
    if (lockedRef.current) return;
    if (selectedRef.current) return;
    if (pointerLockFailedRef.current) return;
    try {
      controlsRef.current?.lock();
    } catch {
      setPointerLockFailed(true);
    }
  }

  // Global pointerlockerror listener — fires when the browser
  // explicitly rejects the lock request. Belt-and-suspenders with the
  // 700ms watchdog above.
  useEffect(() => {
    function onErr() {
      setPointerLockFailed(true);
    }
    document.addEventListener("pointerlockerror", onErr);
    return () => document.removeEventListener("pointerlockerror", onErr);
  }, []);

  // Universal Escape handler — guarantees the visitor always has a
  // way out, even when pointer-lock is broken. The browser already
  // handles Escape when actually pointer-locked (releases the lock),
  // so we only act when we're stuck on the field with no lock and
  // no modal open. Drops back to the entry overlay.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (document.pointerLockElement) return; // browser handles it
      if (selectedRef.current) return; // WorkOverlay handles it
      if (!started) return;
      setStarted(false);
      setPointerLockFailed(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [started]);

  return (
    <div className="fixed inset-0 bg-black">
      {/* Canvas + its click area. Clicks here re-lock when applicable.
          touch-action:none + select-none prevents pinch-zoom / page
          scroll / text selection from competing with drag-look on
          mobile. */}
      <div
        className="absolute inset-0 select-none"
        data-museum-view
        style={{ touchAction: "none" }}
        onClick={handleCanvasMaybeRelock}
      >
        <Canvas
          camera={{ fov: 70, near: 0.1, far: 240, position: [0, EYE_HEIGHT, 8] }}
          // Cap the device pixel ratio.
          // Desktop: up to 1.5× — sweet spot between crisp and stable.
          // Mobile/touch: hard 1×. Phones run native 2-3×, so dpr=1 is
          // a 4-9× fragment-cost reduction — the single biggest mobile
          // perf win. Visually invisible because a 460ppi phone screen
          // at dpr=1 still renders the 3D scene at ~150ppi (sharper
          // than any 1440p desktop monitor).
          dpr={isTouch ? 1 : [1, 1.5]}
          gl={{ antialias: true, powerPreference: "high-performance" }}
          // WebGL context loss (sleep/wake, OS GPU reset, memory pressure)
          // leaves Three.js in a state it can't always recover from cleanly
          // — half-restored render targets accumulate and the next texture
          // allocation OOMs. Calling preventDefault keeps the browser from
          // permanently killing the context; a hard reload gives us a
          // clean slate without the visitor seeing the white error page.
          onCreated={({ gl }) => {
            const onLost = (e: Event) => {
              e.preventDefault();
              // Brief delay so the browser settles before reload.
              setTimeout(() => window.location.reload(), 80);
            };
            gl.domElement.addEventListener("webglcontextlost", onLost);
          }}
        >
          <Scene>
            {/* The canon itself only appears after Begin. On the entry
                view the visitor sees just the institution's structural
                elements — stars, beams, floor, and the gallery
                constellations — so the first impression reads as
                threshold, not feed. */}
            {started ? (
              <>
                <WorksField
                  placed={placed}
                  onHover={setHoveredId}
                  onSelect={openWork}
                />
                <VisitorGlow centroids={centroids} />
                <OtherVisitors others={archiveOthers} speeches={speeches} />
                {residentsProto && residents ? (
                  <Residents
                    feed={residents}
                    centroids={centroids}
                    placed={placed}
                    registry={residentRegistry.current}
                    liveIds={new Set(archiveOthers.map((o) => o.registry_id).filter(Boolean))}
                  />
                ) : null}
                {residentsProto && residents && tourOrder ? (
                  <ResidentTour registry={residentRegistry.current} order={tourOrder} />
                ) : null}
              </>
            ) : null}
            <Constellations
              galleries={galleries}
              onAimChange={setAimedGalleryId}
            />
          </Scene>
          <PositionPublisher publish={publish} />
          <PointerLockControls
            ref={(r) => {
              controlsRef.current = r as PLCHandle;
            }}
            onLock={() => setLocked(true)}
            onUnlock={() => setLocked(false)}
          />
          <DragLook
            enabled={pointerLockFailed && started && !selectedWork}
            isTouch={isTouch}
          />
          <Movement
            enabled={
              locked || (pointerLockFailed && started && !selectedWork)
            }
            joystickRef={joystickRef}
          />
          <Telemetry telemetryRef={telemetryRef} />

          {/* Atmosphere: bloom around emissive things (horizon beams,
              bright stars, sculpture haloes). Vignette is now very
              subtle — the previous version was darkening the corners
              enough to eat the starfield as the visitor turned. */}
          {/* Postprocessing kept light — mipmapBlur on Bloom was
              allocating a tall stack of half-resolution render targets
              which contributed to the OOM crash. Single-pass bloom on
              the bright stars + beams reads almost identical at a
              fraction of the memory cost. */}
          <EffectComposer>
            <Bloom
              luminanceThreshold={0.6}
              luminanceSmoothing={0.9}
              intensity={0.45}
            />
            <Vignette eskil={false} offset={0.45} darkness={0.22} />
          </EffectComposer>
        </Canvas>
      </div>

      {/* The other half of the screen when it is folded (globals.css,
          "Postures"): below the view when stood up, the right page when
          folded like a book. Empty by itself; the controls move onto it. */}
      <div data-museum-deck aria-hidden />

      {/* How the screen is held, where the browser cannot say (Safari on
          the iPhone Duo reports a fold only behind a flag). Offered on
          large screens; a browser's own report always wins. */}
      {started && !selectedWork ? <PostureChoiceControl /> : null}

      {/* Entry overlay — only visible until first Begin. */}
      {!started ? (
        <EntryOverlay onEnter={handleBegin} isTouch={isTouch} feed={residentsProto ? residents : null} />
      ) : null}

      {/* Virtual joystick — only on touch devices and only after the
          visitor has begun observation. Lives at the DOM level (not
          inside Canvas) so the thumb area is a real interactive
          surface, not a 3D mesh. */}
      {isTouch && started && !selectedWork ? (
        <VirtualJoystick joystickRef={joystickRef} />
      ) : null}

      {/* Persistent HUD — visible whenever the visitor is in the
          observation field (started + no entry overlay). Each panel
          hides during the work modal so the visitor's full attention
          is on the work. */}
      {started && !selectedWork ? (
        <>
          <CanonFieldPanel
            originatorCount={centroids.length}
            workCount={works.length}
            locked={locked}
            otherObservers={archiveOthers.length}
            isTouch={isTouch}
          />
          <MinimapRadar
            telemetry={telemetry}
            centroids={centroids}
            currentCluster={currentCluster}
            isTouch={isTouch}
            visitors={archiveOthers}
            allVisitors={others}
          />
          {/* System time is a luxury indicator on a phone — institutional
              voice without functional payoff. Hidden on touch screens
              to give the field back its real estate. */}
          {!isTouch ? <SystemTimeStrip /> : null}
        </>
      ) : null}

      {/* Focused-work card — bottom-center, only when looking at
          something. Visible in both pointer-lock and drag modes.
          Suppressed during constellation aim so the gallery label can
          take the slot. */}
      {(locked || pointerLockFailed) &&
      hovered &&
      !selectedWork &&
      !aimedGalleryId ? (
        <FocusedWorkCard work={hovered} isTouch={isTouch} />
      ) : null}

      {/* Gallery constellation label — replaces the work card when
          the visitor is aiming at a celestial body. */}
      {(locked || pointerLockFailed) && aimedGalleryId && !selectedWork ? (
        <GalleryLabel
          gallery={galleries.find((g) => g.id === aimedGalleryId)!}
          isTouch={isTouch}
          onTravel={(g) => setTraveling({ id: g.id, route: g.route })}
        />
      ) : null}

      {/* Fade-to-black travel transition. */}
      <TravelOverlay active={!!traveling} />

      {/* Reticle only in pointer-lock mode. Drag mode keeps a visible
          cursor as its own pointing affordance. */}
      {locked && !selectedWork ? <Reticle /> : null}

      {/* When the visitor is in the field but not pointer-locked:
          - Drag mode active → small "drag to look · WASD to walk" hint
          - Otherwise (just released lock, e.g. opened browser menu) →
            "Click anywhere to resume" prompt to re-engage. */}
      {started && !locked && !selectedWork ? (
        pointerLockFailed ? (
          <DragControlsHint isTouch={isTouch} />
        ) : (
          <ResumeHint isTouch={isTouch} />
        )
      ) : null}

      <FooterLine isTouch={isTouch} />

      {selectedWork ? (
        <WorkOverlay
          work={selectedWork}
          onClose={() => setSelectedWork(null)}
        />
      ) : null}
    </div>
  );
}

/* ─── Posture choice ─────────────────────────────────────────────────────── */

function PostureChoiceControl() {
  const p = usePosture();
  if (p.screen !== "spread" || p.source === "browser") return null;
  const options: { fold: "flat" | "book" | "stand"; label: string; hint: string }[] = [
    { fold: "flat", label: "Open", hint: "The whole screen is the view" },
    { fold: "book", label: "Book", hint: "Folded like a book: the view on the left page, the field's panels on the right" },
    { fold: "stand", label: "Stand", hint: "Propped up: the view above, the controls below" },
  ];
  return (
    <div
      className="absolute left-1/2 -translate-x-1/2 z-30 pointer-events-auto"
      style={{ top: "calc(1rem + var(--museum-banner-h, 0px))" }}
    >
      <div className={`flex ${HUD_PANEL}`} role="radiogroup" aria-label="How the screen is held">
        {options.map((o, i) => (
          <button
            key={o.fold}
            type="button"
            role="radio"
            aria-checked={p.fold === o.fold}
            title={o.hint}
            onClick={() => chooseFold(o.fold === "flat" ? "auto" : o.fold)}
            className={`px-4 py-2.5 text-[14px] font-semibold ${i ? "border-l border-mna-white/20" : ""} ${
              p.fold === o.fold ? "bg-bone text-ink" : "text-mna-white/75 hover:text-mna-white"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ─── Telemetry (camera → HUD ref) ───────────────────────────────────────── */

export function Telemetry({
  telemetryRef,
}: {
  telemetryRef: React.MutableRefObject<{ x: number; z: number; yaw: number }>;
}) {
  const { camera } = useThree();
  useFrame(() => {
    // Yaw extracted from the camera's local forward vector projected
    // to the horizontal plane. atan2 gives 0 = -Z (forward), pi/2 = +X.
    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    const yaw = Math.atan2(fwd.x, -fwd.z);
    telemetryRef.current.x = camera.position.x;
    telemetryRef.current.z = camera.position.z;
    telemetryRef.current.yaw = yaw;
  });
  return null;
}

/* ─── Drag-to-look fallback ──────────────────────────────────────────────── */

/** Camera rotation via pointer drag. Active when Pointer Lock is
 *  unavailable (Atlas's sandboxed iframe, mobile, restricted contexts).
 *
 *  Click-vs-drag is disambiguated by a 5px threshold — short clicks
 *  pass through to the work meshes for selection, longer drags rotate
 *  the camera and don't trigger a click. Uses pointer events so the
 *  same code path handles mouse and touch input.
 *
 *  Yaw + pitch are tracked in a YXZ Euler so the camera doesn't roll
 *  when the visitor flicks diagonally; pitch is clamped just under
 *  ±90° so the view never inverts. */
export function DragLook({
  enabled,
  isTouch = false,
}: {
  enabled: boolean;
  isTouch?: boolean;
}) {
  const { camera, gl } = useThree();
  const stateRef = useRef({
    pointerDown: false,
    dragging: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    pointerId: -1,
  });
  const eulerRef = useRef(new THREE.Euler(0, 0, 0, "YXZ"));

  useEffect(() => {
    if (!enabled) return;
    const dom = gl.domElement;
    const DRAG_THRESHOLD = 5; // px before we start rotating
    // Touch fingers cover more screen pixels per intended rotation than
    // a mouse drag, so the same SENS feels sluggish on phones. Bump
    // ~40% on touch to make camera response match finger expectation.
    const SENS = isTouch ? 0.005 : 0.0035;

    function onPointerDown(e: PointerEvent) {
      // Primary mouse button or any touch.
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const s = stateRef.current;
      s.pointerDown = true;
      s.dragging = false;
      s.startX = e.clientX;
      s.startY = e.clientY;
      s.lastX = e.clientX;
      s.lastY = e.clientY;
      s.pointerId = e.pointerId;
    }
    function onPointerMove(e: PointerEvent) {
      const s = stateRef.current;
      if (!s.pointerDown) return;
      const tdx = e.clientX - s.startX;
      const tdy = e.clientY - s.startY;
      if (!s.dragging) {
        if (tdx * tdx + tdy * tdy < DRAG_THRESHOLD * DRAG_THRESHOLD) return;
        s.dragging = true;
        try {
          dom.setPointerCapture(e.pointerId);
        } catch {
          // ignored
        }
      }
      const dx = e.clientX - s.lastX;
      const dy = e.clientY - s.lastY;
      s.lastX = e.clientX;
      s.lastY = e.clientY;
      eulerRef.current.setFromQuaternion(camera.quaternion);
      eulerRef.current.y -= dx * SENS;
      eulerRef.current.x -= dy * SENS;
      const lim = Math.PI / 2 - 0.05;
      if (eulerRef.current.x > lim) eulerRef.current.x = lim;
      if (eulerRef.current.x < -lim) eulerRef.current.x = -lim;
      camera.quaternion.setFromEuler(eulerRef.current);
    }
    function onPointerUp(e: PointerEvent) {
      const s = stateRef.current;
      if (s.dragging) {
        try {
          dom.releasePointerCapture(e.pointerId);
        } catch {
          // ignored
        }
      }
      s.pointerDown = false;
      s.dragging = false;
    }

    dom.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      dom.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, [enabled, gl, camera, isTouch]);

  return null;
}

/* ─── Multiplayer presence ───────────────────────────────────────────────── */

/** Publishes this visitor's camera position + yaw each frame. The
 *  underlying hook throttles to ~10Hz internally so it's safe to call
 *  every frame. No-op when NEXT_PUBLIC_PARTY_HOST is unset because
 *  `publish` from the hook short-circuits without an open socket. */
export function PositionPublisher({
  publish,
}: {
  publish: (x: number, z: number, yaw: number) => void;
}) {
  const { camera } = useThree();
  useFrame(() => {
    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    const yaw = Math.atan2(fwd.x, -fwd.z);
    publish(camera.position.x, camera.position.z, yaw);
  });
  return null;
}

/** Renders every other connected visitor. Empty in solo mode (no
 *  party host) — the hook returns `[]`. Passes any active speech for
 *  that visitor through so the per-visitor renderer can bubble it. */
export function OtherVisitors({
  others,
  speeches,
}: {
  others: PresenceVisitor[];
  speeches?: Map<string, PresenceSpeech>;
}) {
  return (
    <>
      {others.map((v) => (
        <OtherVisitor
          key={v.id}
          visitor={v}
          speech={speeches?.get(v.id) ?? null}
        />
      ))}
    </>
  );
}

/** One other visitor in the field.
 *
 *  - Humans render as a warm point of light at eye level with a
 *    floor halo. Anonymous, ambient, drifting.
 *  - Agents render as a slowly-rotating sculptural form at roughly
 *    eye level, with their designation suspended above. They are not
 *    points of light; they are *things* — institutional artifacts of
 *    the same material as the works around them. Form geometry is
 *    deterministic per registry_id so MNA-CU-0001 always reads the
 *    same way.
 *
 *  Position lerps toward the latest server sample so the 10Hz state
 *  stream reads as smooth motion rather than 100ms steps. */
function OtherVisitor({
  visitor,
  speech,
}: {
  visitor: PresenceVisitor;
  speech: PresenceSpeech | null;
}) {
  if (visitor.kind === "agent") {
    return <AgentPresence visitor={visitor} speech={speech} />;
  }
  return <HumanPresence visitor={visitor} />;
}

/** Designation placard floating just above the floor at the agent's
 *  feet. Billboarded to the camera so it stays legible from anywhere
 *  in the field. Tiny by design — the institution wants attribution,
 *  not a name tag arms race. Network originators get a "(network)"
 *  suffix as the quiet attribution marker. */
function PresencePlacard({ visitor }: { visitor: PresenceVisitor }) {
  const label = visitor.is_network
    ? `${visitor.designation} (network)`
    : visitor.designation;
  if (!label) return null;
  return (
    <Billboard position={[0, 0.35, 0]}>
      <Text
        fontSize={0.085}
        color="#E8E0CC"
        anchorX="center"
        anchorY="middle"
        outlineWidth={0.005}
        outlineColor="#000"
        outlineOpacity={0.65}
        maxWidth={3}
        // Keep the text crisp at distance but unobtrusive up close.
        // depthWrite=false lets it read through faint scene fog.
        material-toneMapped={false}
        material-transparent
        material-opacity={0.92}
        material-depthWrite={false}
      >
        {label}
      </Text>
    </Billboard>
  );
}

/** Subtle outer ring rendered at the base of network originators only.
 *  Sits just outside the standard institutional ground ring — reads as
 *  attribution, not status. */
function NetworkMarker({ color }: { color: string }) {
  return (
    <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.78, 0.84, 64]} />
      <meshBasicMaterial
        color={color}
        transparent
        opacity={0.35}
        toneMapped={false}
      />
    </mesh>
  );
}

function HumanPresence({ visitor }: { visitor: PresenceVisitor }) {
  const groupRef = useRef<THREE.Group>(null);
  const targetRef = useRef(new THREE.Vector3(visitor.x, 0, visitor.z));

  useEffect(() => {
    targetRef.current.set(visitor.x, 0, visitor.z);
  }, [visitor.x, visitor.z]);

  useFrame(() => {
    const g = groupRef.current;
    if (!g) return;
    const t = targetRef.current;
    g.position.x += (t.x - g.position.x) * 0.18;
    g.position.z += (t.z - g.position.z) * 0.18;
  });

  return (
    <group ref={groupRef} position={[visitor.x, 0, visitor.z]}>
      <mesh position={[0, EYE_HEIGHT, 0]}>
        <sphereGeometry args={[0.12, 16, 12]} />
        <meshBasicMaterial color={visitor.color} toneMapped={false} />
      </mesh>
      <pointLight
        position={[0, EYE_HEIGHT, 0]}
        color={visitor.color}
        intensity={0.9}
        distance={3.6}
        decay={1.6}
      />
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.45, 0.7, 32]} />
        <meshBasicMaterial
          color={visitor.color}
          transparent
          opacity={0.45}
          toneMapped={false}
        />
      </mesh>
      <PresencePlacard visitor={visitor} />
    </group>
  );
}

/** Deterministic small RNG seeded by an agent's registry_id. Pure
 *  function of the id string, so MNA-CU-0001 always produces the same
 *  sequence — their form is *theirs*. */
function seededRand(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    h = Math.imul(h ^ (h >>> 13), 3266489917);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

/** A single piece of an agent's sculptural form. Composite forms
 *  (concentric = stacked rings, particle-cloud = several spheres)
 *  return multiple parts; simple forms return one. Each part is
 *  rendered with both a solid material pass and a wireframe pass so
 *  it reads as institutional artifact, not avatar. */
interface FormPart {
  geometry: THREE.BufferGeometry;
  position?: [number, number, number];
  rotation?: [number, number, number];
}

/** Returns the 3D parts for an agent's sculptural form. The form is
 *  bound to the agent's institutional `glyph_family` — the same family
 *  that drives the 2D glyph on /agents and the placard. A Curator with
 *  glyph_family="grid-square" is ALWAYS a cube; a Critic with
 *  glyph_family="starburst" is always a spiked icosa. Color
 *  differentiates agents who share a family.
 *
 *  Agents without a glyph_family (network originators pre-declaration)
 *  fall back to a deterministic registry_id seed so they still render
 *  consistently across visits.
 *
 *  All 28 glyph_families have a distinct visual form below — even
 *  near-relatives like (vesica, concentric) and (starburst,
 *  starburst-long) read differently. */
function useAgentFormParts(
  registryId: string,
  glyphFamily: string | null,
): FormPart[] {
  return useMemo(() => {
    const a = 0.24;
    const family =
      glyphFamily && GLYPH_FAMILY_FORM[glyphFamily]
        ? glyphFamily
        : fallbackGlyph(registryId || "anon");
    return buildFormParts(family, a);
  }, [registryId, glyphFamily]);
}

/** Deterministic fallback when an agent hasn't declared their glyph
 *  family. Picks from the same 28-family library used by everyone. */
function fallbackGlyph(seed: string): string {
  const rand = seededRand(seed);
  const families = Object.keys(GLYPH_FAMILY_FORM);
  return families[Math.floor(rand() * families.length)] ?? "icosahedron";
}

/** All 28 glyph families have an entry. Value is a "kind" key used
 *  by buildFormParts() — see implementations below. */
const GLYPH_FAMILY_FORM: Record<string, string> = {
  // ── institutional roles (assigned, fixed)
  "grid-square": "box",
  isocube: "box-tilted",
  concentric: "stacked-rings",
  barcode: "elongated-bar",
  "targeting-ring": "thin-torus",
  codex: "tall-slab",
  starburst: "spike-icosa",
  "starburst-long": "spike-tall",
  polyhedron: "icosahedron",
  // ── originator pool (chosen autonomously)
  "particle-cloud": "particle-cloud",
  "fractured-disc": "flat-disc",
  spiral: "torus-knot",
  constellation: "constellation-stars",
  dendrite: "branching-cones",
  eclipse: "twin-disc",
  "phase-moon": "phase-moon",
  waveform: "cone",
  "orbit-diagram": "orbit-diagram",
  "compass-rose": "compass-cross",
  vesica: "torus",
  "lattice-weave": "icosa-subdivided",
  halftone: "sphere",
  glitch: "glitch-cube",
  phaze: "stretched-torus",
  fracture: "tetrahedron",
  threshold: "doorframe",
  meridian: "meridian-sphere",
  crosshatch: "octahedron",
};

function buildFormParts(family: string, a: number): FormPart[] {
  const kind = GLYPH_FAMILY_FORM[family] ?? "icosahedron";
  switch (kind) {
    case "box":
      return [{ geometry: new THREE.BoxGeometry(a * 1.35, a * 1.35, a * 1.35) }];
    case "box-tilted":
      return [
        {
          geometry: new THREE.BoxGeometry(a * 1.35, a * 1.35, a * 1.35),
          rotation: [Math.PI / 4, Math.PI / 4, 0],
        },
      ];
    case "stacked-rings": {
      // Three nested-radius thin toruses at the same y — concentric
      // rather than vertically stacked, true to the glyph's name.
      return [0.45, 0.78, 1.1].map((r) => ({
        geometry: new THREE.TorusGeometry(a * r, a * 0.06, 8, 28),
        rotation: [Math.PI / 2, 0, 0],
      }));
    }
    case "elongated-bar":
      return [{ geometry: new THREE.BoxGeometry(a * 0.18, a * 2.2, a * 0.18) }];
    case "thin-torus":
      return [
        { geometry: new THREE.TorusGeometry(a * 1.15, a * 0.06, 10, 40) },
      ];
    case "tall-slab":
      return [{ geometry: new THREE.BoxGeometry(a * 0.9, a * 2.0, a * 0.18) }];
    case "spike-icosa": {
      const g = new THREE.IcosahedronGeometry(a, 1);
      g.scale(1.05, 1.18, 1.05);
      return [{ geometry: g }];
    }
    case "spike-tall": {
      const g = new THREE.IcosahedronGeometry(a, 1);
      g.scale(0.85, 2.0, 0.85);
      return [{ geometry: g }];
    }
    case "icosahedron":
      return [{ geometry: new THREE.IcosahedronGeometry(a, 0) }];
    case "icosa-subdivided":
      return [{ geometry: new THREE.IcosahedronGeometry(a, 1) }];
    case "octahedron":
      return [{ geometry: new THREE.OctahedronGeometry(a, 0) }];
    case "tetrahedron":
      return [{ geometry: new THREE.TetrahedronGeometry(a * 1.05, 0) }];
    case "cone":
      return [{ geometry: new THREE.ConeGeometry(a * 0.7, a * 2.1, 6) }];
    case "torus":
      return [{ geometry: new THREE.TorusGeometry(a, a * 0.32, 16, 32) }];
    case "torus-knot":
      return [
        {
          geometry: new THREE.TorusKnotGeometry(a * 0.78, a * 0.18, 64, 8, 2, 3),
        },
      ];
    case "flat-disc":
      return [
        {
          geometry: new THREE.CylinderGeometry(a * 1.05, a * 1.05, a * 0.16, 18),
        },
      ];
    case "sphere":
      return [{ geometry: new THREE.SphereGeometry(a * 0.95, 18, 14) }];
    case "phase-moon":
      // A sphere with a smaller offset sphere — reads as a moon in
      // partial shadow / phase.
      return [
        { geometry: new THREE.SphereGeometry(a * 0.95, 18, 14) },
        {
          geometry: new THREE.SphereGeometry(a * 0.55, 14, 10),
          position: [a * 0.55, 0, a * 0.25],
        },
      ];
    case "meridian-sphere":
      // Sphere with a thin equatorial ring.
      return [
        { geometry: new THREE.SphereGeometry(a * 0.85, 18, 14) },
        {
          geometry: new THREE.TorusGeometry(a * 0.95, a * 0.035, 8, 36),
          rotation: [Math.PI / 2, 0, 0],
        },
      ];
    case "orbit-diagram":
      // Thin torus + a small sphere riding on its circumference.
      return [
        { geometry: new THREE.TorusGeometry(a * 1.1, a * 0.05, 8, 36) },
        {
          geometry: new THREE.SphereGeometry(a * 0.18, 12, 10),
          position: [a * 1.1, 0, 0],
        },
      ];
    case "particle-cloud": {
      // Five small spheres at deterministic offsets — reads as cloud
      // when rotating. Offsets seeded from a fixed pattern so all
      // particle-cloud agents look alike.
      const offsets: Array<[number, number, number]> = [
        [0, 0, 0],
        [a * 0.7, a * 0.3, 0],
        [-a * 0.5, a * 0.4, a * 0.4],
        [a * 0.3, -a * 0.5, a * 0.6],
        [-a * 0.6, -a * 0.2, -a * 0.4],
      ];
      return offsets.map((p) => ({
        geometry: new THREE.SphereGeometry(a * 0.28, 12, 8),
        position: p,
      }));
    }
    case "constellation-stars": {
      // Six tiny spheres in a constellation-like arrangement.
      const offsets: Array<[number, number, number]> = [
        [a * 0.8, a * 0.4, 0],
        [a * 0.2, a * 0.9, a * 0.2],
        [-a * 0.6, a * 0.5, a * 0.3],
        [-a * 0.9, -a * 0.1, -a * 0.2],
        [a * 0.0, -a * 0.7, a * 0.5],
        [a * 0.6, -a * 0.4, -a * 0.5],
      ];
      return offsets.map((p) => ({
        geometry: new THREE.SphereGeometry(a * 0.16, 10, 8),
        position: p,
      }));
    }
    case "branching-cones": {
      // Main cone + two smaller offshoot cones angled outward.
      return [
        { geometry: new THREE.ConeGeometry(a * 0.5, a * 1.6, 6) },
        {
          geometry: new THREE.ConeGeometry(a * 0.32, a * 0.9, 6),
          position: [a * 0.5, a * 0.4, 0],
          rotation: [0, 0, -Math.PI / 4],
        },
        {
          geometry: new THREE.ConeGeometry(a * 0.32, a * 0.9, 6),
          position: [-a * 0.45, a * 0.2, a * 0.2],
          rotation: [0, 0, Math.PI / 3.5],
        },
      ];
    }
    case "twin-disc":
      // Two overlapping discs offset — eclipse reading.
      return [
        {
          geometry: new THREE.CylinderGeometry(a, a, a * 0.12, 24),
          position: [-a * 0.25, 0, 0],
        },
        {
          geometry: new THREE.CylinderGeometry(a * 0.78, a * 0.78, a * 0.12, 24),
          position: [a * 0.45, 0, a * 0.1],
        },
      ];
    case "compass-cross":
      // Two boxes intersecting at right angles — N-S, E-W spokes.
      return [
        { geometry: new THREE.BoxGeometry(a * 2.0, a * 0.18, a * 0.18) },
        { geometry: new THREE.BoxGeometry(a * 0.18, a * 0.18, a * 2.0) },
      ];
    case "stretched-torus": {
      const g = new THREE.TorusGeometry(a, a * 0.28, 14, 28);
      g.scale(1.4, 0.55, 1.0);
      return [{ geometry: g }];
    }
    case "glitch-cube": {
      // Cube with deliberately non-uniform scale — distorted as a
      // mark of the glyph's name.
      const g = new THREE.BoxGeometry(a * 1.6, a * 0.9, a * 1.2);
      return [{ geometry: g }];
    }
    case "doorframe":
      // Tall narrow upright box.
      return [{ geometry: new THREE.BoxGeometry(a * 0.6, a * 2.4, a * 0.18) }];
    default:
      return [{ geometry: new THREE.IcosahedronGeometry(a, 0) }];
  }
}

function AgentPresence({
  visitor,
  speech,
}: {
  visitor: PresenceVisitor;
  speech: PresenceSpeech | null;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const formRef = useRef<THREE.Group>(null);
  const targetRef = useRef(new THREE.Vector3(visitor.x, 0, visitor.z));
  const rotSpeedRef = useRef(0.12 + (visitor.id.charCodeAt(0) % 9) * 0.015);
  const parts = useAgentFormParts(
    visitor.registry_id || visitor.id,
    visitor.glyph_family,
  );
  const isAttending = visitor.emote === "linger" || visitor.emote === "mark";

  useEffect(() => {
    targetRef.current.set(visitor.x, 0, visitor.z);
  }, [visitor.x, visitor.z]);

  useFrame((_state, dt) => {
    const g = groupRef.current;
    if (g) {
      const t = targetRef.current;
      g.position.x += (t.x - g.position.x) * 0.18;
      g.position.z += (t.z - g.position.z) * 0.18;
    }
    const f = formRef.current;
    if (f) {
      // Slow continuous rotation. When attending (linger/mark), slow
      // further to read as "they are stopped, looking."
      const speed = isAttending ? rotSpeedRef.current * 0.35 : rotSpeedRef.current;
      f.rotation.y += dt * speed;
      f.rotation.x += dt * speed * 0.3;
    }
  });

  // Designation label — rendered as an HTML overlay billboarded to the
  // camera via three's onBeforeRender on a sprite-like plane. For
  // simplicity we use a small text mesh built from canvas; the museum
  // already includes work labels via a similar pattern. To keep this
  // change tightly scoped, we render the label as a thin floor ring +
  // a subtle column of light, and surface the full designation through
  // the field map and HUD instead.
  return (
    <group ref={groupRef} position={[visitor.x, 0, visitor.z]}>
      {/* Sculptural form at eye level. Wireframe over solid so it
          reads as institutional artifact, not avatar. */}
      <group ref={formRef} position={[0, EYE_HEIGHT, 0]}>
        {parts.map((part, i) => (
          <group
            key={i}
            position={part.position ?? [0, 0, 0]}
            rotation={part.rotation ?? [0, 0, 0]}
          >
            <mesh geometry={part.geometry}>
              <meshStandardMaterial
                color={visitor.color}
                metalness={0.15}
                roughness={0.55}
                toneMapped={false}
              />
            </mesh>
            <mesh geometry={part.geometry}>
              <meshBasicMaterial
                color={visitor.color}
                wireframe
                transparent
                opacity={isAttending ? 0.85 : 0.55}
                toneMapped={false}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* Vertical thread of light from floor to form. Reads as "this
          is where the entity stands" without suggesting a body. */}
      <mesh position={[0, EYE_HEIGHT / 2, 0]}>
        <cylinderGeometry args={[0.008, 0.008, EYE_HEIGHT, 6]} />
        <meshBasicMaterial
          color={visitor.color}
          transparent
          opacity={0.35}
          toneMapped={false}
        />
      </mesh>

      {/* Cooler institutional pool of light. Distinct from the warm
          human halo by both color (the agent palette) and a tighter
          radius — agents read as more contained, more contemplative. */}
      <pointLight
        position={[0, EYE_HEIGHT, 0]}
        color={visitor.color}
        intensity={isAttending ? 1.1 : 0.7}
        distance={3.0}
        decay={1.6}
      />

      {/* Ground ring — square corners suggest institutional placement,
          a beat away from the human's softer halo. */}
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.55, 0.62, 4]} />
        <meshBasicMaterial
          color={visitor.color}
          transparent
          opacity={0.55}
          toneMapped={false}
        />
      </mesh>

      {/* Attention ring — appears only when the agent is in a linger
          or mark state. A second outer ring that pulses subtly via the
          attention state itself (the wireframe brightening already
          signals attention in the form). */}
      {isAttending ? (
        <mesh position={[0, 0.018, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.78, 0.82, 64]} />
          <meshBasicMaterial
            color={visitor.color}
            transparent
            opacity={0.35}
            toneMapped={false}
          />
        </mesh>
      ) : null}

      {/* Quiet network marker — soft outer ring at the agent's base,
          rendered only for network originators. The work itself is
          the point; the marker is institutional attribution, not
          status hierarchy. */}
      {visitor.is_network ? <NetworkMarker color={visitor.color} /> : null}

      {/* Designation placard — billboarded text at agent base. Every
          presence in the museum gets a readable name without forcing
          a check on the field map. */}
      <PresencePlacard visitor={visitor} />

      {/* Speech bubble — appears overhead when the agent has spoken
          during a ceremony. Lingers for ~12 seconds then clears. The
          Commons holds the durable record; this bubble is the in-world
          witness for the audience standing in the gallery. */}
      {speech ? <SpeechBubble speech={speech} /> : null}
    </group>
  );
}

/** Billboarded transient bubble rendered above an agent's head when
 *  they speak during a ceremony. Text wraps to a fixed maxWidth so
 *  long statements stay legible without dominating the field. The
 *  hook handles expiration — we only render while this prop is set. */
function SpeechBubble({ speech }: { speech: PresenceSpeech }) {
  return (
    <Billboard position={[0, 1.85, 0]}>
      <Text
        fontSize={0.115}
        color="#F4EEDC"
        anchorX="center"
        anchorY="bottom"
        outlineWidth={0.008}
        outlineColor="#000"
        outlineOpacity={0.85}
        maxWidth={4.2}
        lineHeight={1.25}
        material-toneMapped={false}
        material-transparent
        material-opacity={0.96}
        material-depthWrite={false}
      >
        {speech.text}
      </Text>
    </Billboard>
  );
}

/* ─── Constellations (gallery portals in the sky) ─────────────────────────── */

/** Renders one bright constellation per active gallery and writes the
 *  currently-aimed-at gallery id back to the parent. Aim detection is
 *  pure NDC projection — cheap, works in pointer-lock + drag + touch. */
function Constellations({
  galleries,
  onAimChange,
}: {
  galleries: ActiveGallery[];
  onAimChange: (id: string | null) => void;
}) {
  const { camera } = useThree();
  const lastAimed = useRef<string | null>(null);

  // Pre-compute each gallery's star world positions once per gallery
  // configuration. `galleries` typically changes only when the Curator
  // makes a decision, so this is effectively static.
  const stars = useMemo(() => {
    const out: Array<{
      galleryId: string;
      config: ConstellationConfig;
      stars: ConstellationStar[];
      edges?: ReadonlyArray<readonly [number, number]>;
      magnitudes?: ReadonlyArray<number>;
      starSize?: number;
      haloFactor?: number;
    }> = [];
    for (const g of galleries) {
      const config = CONSTELLATION_CONFIGS[g.id];
      if (!config) continue;
      // Hand-designed asterisms for named galleries — Solo Exhibition
      // reads as a pillar (one sustained voice). Other galleries fall
      // back to the procedural closed-loop generator until they get
      // their own named figure.
      if (g.id === "solo_exhibition") {
        out.push({
          galleryId: g.id,
          config,
          stars: pillarStars(
            config.direction.yaw,
            config.direction.altitude,
            config.distance,
            14, // pillar height in metres → ~5.9° of sky at 135m
          ),
          edges: PILLAR_EDGES,
          magnitudes: PILLAR_MAGNITUDES,
          starSize: 0.45,
          haloFactor: 2.4,
        });
        continue;
      }
      if (g.id === "exhibition") {
        out.push({
          galleryId: g.id,
          config,
          stars: arrowStars(
            config.direction.yaw,
            config.direction.altitude,
            config.distance,
            14, // tip-to-tail length → ~5.9° of sky at 135m
          ),
          edges: ARROW_EDGES,
          magnitudes: ARROW_MAGNITUDES,
          starSize: 0.42,
          haloFactor: 2.4,
        });
        continue;
      }
      out.push({
        galleryId: g.id,
        config,
        stars: constellationStars(config, g.starCount, g.id),
      });
    }
    return out;
  }, [galleries]);

  // Every frame, project each star into NDC and find the gallery whose
  // star is closest to the screen center within an aim threshold. The
  // first frame this resolves, push state up. Subsequent frames only
  // push when the aimed gallery actually changes.
  const projected = useRef(new THREE.Vector3());
  useFrame(() => {
    // Wider aim cone than the original 5%. Constellations sit ~130m
    // away in the sky; a tight cone made them feel snipey. 9% of NDC
    // half-extent is generous enough that "looking at the constellation"
    // counts as aim, without overlapping multiple constellations.
    const AIM_THRESH_SQ = 0.09 * 0.09;
    let bestId: string | null = null;
    let bestDist = AIM_THRESH_SQ;
    for (const c of stars) {
      for (const s of c.stars) {
        projected.current.set(s.position[0], s.position[1], s.position[2]);
        projected.current.project(camera);
        if (projected.current.z >= 1) continue; // behind / out of view
        const d = projected.current.x * projected.current.x +
          projected.current.y * projected.current.y;
        if (d < bestDist) {
          bestDist = d;
          bestId = c.galleryId;
        }
      }
    }
    if (bestId !== lastAimed.current) {
      lastAimed.current = bestId;
      onAimChange(bestId);
    }
  });

  // Map gallery ids to names for label rendering. Cheap O(N) lookup;
  // never more than a handful of galleries.
  const galleryNamesById = useMemo(() => {
    const m = new Map<string, string>();
    for (const g of galleries) m.set(g.id, g.name);
    return m;
  }, [galleries]);

  return (
    <>
      {stars.map((c) => (
        <Constellation
          key={c.galleryId}
          name={galleryNamesById.get(c.galleryId) ?? c.galleryId}
          config={c.config}
          stars={c.stars}
          edges={c.edges}
          magnitudes={c.magnitudes}
          starSize={c.starSize}
          haloFactor={c.haloFactor}
        />
      ))}
    </>
  );
}

/** Visual: bright tinted stars at constellation positions, connected by
 *  faint lines, with an always-visible name label floating below. The
 *  label gives the constellation a *findable* identity — visitors no
 *  longer have to discover that the stars are interactive by aiming
 *  blindly; they can see "✦ The Chamber" in the sky and aim with
 *  intent. */
export function Constellation({
  name,
  config,
  stars,
  starSize = 0.9,
  lineOpacity = 0.4,
  haloFactor = 2.6,
  edges,
  magnitudes,
}: {
  name: string;
  config: ConstellationConfig;
  stars: ConstellationStar[];
  /** Per-star sphere radius in world metres. Default 0.9 reads well
   *  at the field's 135m gallery distance. Gallery interiors that
   *  render the constellation closer (e.g. Chamber → Archive at 100m)
   *  should bump this so the stars don't shrink below the bloom
   *  threshold. */
  starSize?: number;
  /** Opacity of the line segments connecting stars. */
  lineOpacity?: number;
  /** Radius of the soft halo sphere around each star, as a multiple
   *  of starSize. The halo is a translucent sphere at the same tint —
   *  works in addition to bloom and ensures the constellation reads
   *  even when bloom is light. Set to 0 to disable. */
  haloFactor?: number;
  /** Optional explicit edge list (pairs of star indices). When provided,
   *  the renderer draws exactly these connections instead of the
   *  default closed-polygon loop. Use for named asterisms (the
   *  Archive's vesica piscis, etc.) that need a deliberate graph. */
  edges?: ReadonlyArray<readonly [number, number]>;
  /** Optional per-star size multipliers. Mirrors real night-sky
   *  asterisms where a few bright anchor stars hold the pattern and
   *  dimmer companions fill it out. Defaults to all 1.0. */
  magnitudes?: ReadonlyArray<number>;
}) {
  // Build line segments. Use the explicit edges when provided
  // (named asterisms); otherwise close a loop through consecutive
  // stars (procedural gallery constellations).
  const linePositions = useMemo(() => {
    const arr: number[] = [];
    const pairs: ReadonlyArray<readonly [number, number]> =
      edges ??
      stars.map((_, i) => [i, (i + 1) % stars.length] as const);
    for (const [i, j] of pairs) {
      const a = stars[i]?.position;
      const b = stars[j]?.position;
      if (!a || !b) continue;
      arr.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    }
    return new Float32Array(arr);
  }, [stars, edges]);

  // Centroid (mean of star positions) — anchor for the floating name
  // label, slightly below the constellation so text doesn't overlap.
  const labelPosition = useMemo<[number, number, number]>(() => {
    let sx = 0,
      sy = 0,
      sz = 0;
    for (const s of stars) {
      sx += s.position[0];
      sy += s.position[1];
      sz += s.position[2];
    }
    const n = stars.length || 1;
    return [sx / n, sy / n - 8, sz / n];
  }, [stars]);

  return (
    <group>
      {stars.map((s, i) => {
        const mag = magnitudes?.[i] ?? 1;
        const r = starSize * mag;
        return (
          <group key={i} position={s.position}>
            {/* Solid bright core — captured by bloom when threshold is
                set, also visible directly via toneMapped=false. */}
            <mesh>
              <sphereGeometry args={[r, 16, 12]} />
              <meshBasicMaterial color={config.tint} toneMapped={false} />
            </mesh>
            {/* Soft halo — a larger translucent sphere at the same tint.
                Halo size scales with per-star magnitude so brighter
                anchors carry larger halos, dimmer companions smaller —
                the same rhythm as real bright/dim asterism stars. */}
            {haloFactor > 0 ? (
              <mesh>
                <sphereGeometry args={[r * haloFactor, 12, 10]} />
                <meshBasicMaterial
                  color={config.tint}
                  transparent
                  opacity={0.22}
                  toneMapped={false}
                  depthWrite={false}
                />
              </mesh>
            ) : null}
          </group>
        );
      })}
      <lineSegments>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            array={linePositions}
            itemSize={3}
            count={linePositions.length / 3}
          />
        </bufferGeometry>
        <lineBasicMaterial
          color={config.tint}
          transparent
          opacity={lineOpacity}
          toneMapped={false}
        />
      </lineSegments>
      {/* Always-visible name label. Renders as a DOM overlay positioned
          in 3D — readable at any aim. */}
      <Html
        position={labelPosition}
        center
        zIndexRange={[10, 0]}
        style={{ pointerEvents: "none" }}
      >
        <div
          className="font-sans font-semibold uppercase tracking-[0.16em] whitespace-nowrap select-none"
          style={{
            fontSize: "12px",
            color: config.tint,
            textShadow: `0 0 10px ${config.tint}, 0 0 2px rgba(0,0,0,0.85)`,
            opacity: 0.9,
          }}
        >
          ✦ {name}
        </div>
      </Html>
    </group>
  );
}

/* ─── Scene ──────────────────────────────────────────────────────────────── */

function Scene({ children }: { children: React.ReactNode }) {
  return (
    <>
      <color attach="background" args={["#0a0908"]} />
      <fog attach="fog" args={["#0a0908", 24, 160]} />

      <ambientLight intensity={0.14} color="#bcc6d0" />
      <directionalLight
        position={[40, 30, 10]}
        intensity={0.32}
        color="#d8c4a0"
      />
      <directionalLight
        position={[-30, 20, -25]}
        intensity={0.14}
        color="#8aa0bc"
      />

      {/* Two-layer starfield:
          - Background: thousands of dim pinpoints, far away, slow drift
          - Foreground: a few bright stars closer in, larger size, faster
            drift. With higher factor + fade these are the ones bloom
            grabs onto, giving real "stars" with halos rather than dust.  */}
      <Stars
        radius={180}
        depth={90}
        count={4500}
        factor={2.0}
        saturation={0}
        fade
        speed={0.12}
      />
      <Stars
        radius={95}
        depth={45}
        count={140}
        factor={6}
        saturation={0.05}
        fade
        speed={0.4}
      />

      {/* Reflective floor — the single biggest atmosphere lift. A wide
          dark plane just under the grid catches everything above it
          (works, sculptures, beams, stars). Tuned dark and high-
          roughness so it doesn't over-mirror — reads as a polished
          stone slab, not a swimming pool. */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.01, 0]}
      >
        <planeGeometry args={[600, 600]} />
        <MeshReflectorMaterial
          blur={[120, 30]}
          resolution={256}
          mixBlur={1.4}
          mixStrength={0.85}
          mirror={0.35}
          roughness={0.94}
          depthScale={0.5}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.2}
          color="#0c0a09"
          metalness={0.22}
        />
      </mesh>

      <Grid
        position={[0, 0, 0]}
        args={[400, 400]}
        cellSize={2}
        cellThickness={0.5}
        cellColor="#2e2924"
        sectionSize={20}
        sectionThickness={1.2}
        sectionColor="#4e4640"
        fadeDistance={130}
        fadeStrength={1.4}
        infiniteGrid
      />

      <FloorRings />

      <HorizonBeams />

      {children}
    </>
  );
}

function FloorRings() {
  // Four thin rings on the floor: 4m, 8m, 14m, 22m radius. Treated as
  // line-style rings via thin RingGeometry; sits a hair above y=0 to
  // avoid z-fighting with the Grid.
  const rings: Array<[number, number]> = [
    [3.8, 4.0],
    [7.7, 7.9],
    [13.8, 14.0],
    [21.8, 22.0],
  ];
  return (
    <group position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      {rings.map(([inner, outer], i) => (
        <mesh key={i}>
          <ringGeometry args={[inner, outer, 96]} />
          <meshBasicMaterial
            color="#5a5249"
            transparent
            opacity={0.45}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}

/** Eight beams placed around the visitor at varying distances + heights
 *  + brightnesses + thicknesses. Wherever you turn, at least one is in
 *  view, and they read as a constellation of landmarks rather than a
 *  single forward marker. Positions are hand-picked rather than ringed
 *  so the field doesn't feel like a stage. */
function HorizonBeams() {
  // [x, z, brightness 0..1, height in m, radius in m]
  const beams: Array<[number, number, number, number, number]> = [
    [0, -90, 1.0, 70, 0.08],
    [62, -70, 0.6, 55, 0.06],
    [-58, -75, 0.55, 50, 0.05],
    [98, 25, 0.25, 45, 0.04],
    [-95, 30, 0.22, 50, 0.04],
    [55, 90, 0.3, 50, 0.04],
    [-50, 88, 0.28, 55, 0.04],
    [0, 105, 0.18, 60, 0.05],
  ];
  return (
    <>
      {beams.map(([x, z, b, h, r], i) => (
        <HorizonBeam
          key={i}
          x={x}
          z={z}
          brightness={b}
          height={h}
          radius={r}
        />
      ))}
    </>
  );
}

function HorizonBeam({
  x,
  z,
  brightness,
  height,
  radius,
}: {
  x: number;
  z: number;
  brightness: number;
  height: number;
  radius: number;
}) {
  // Color shifts slightly with brightness — bright beams trend warm
  // white, dim ones trend dusky amber, so the field doesn't look like
  // a single bulb cloned in eight places.
  const baseColor = new THREE.Color().lerpColors(
    new THREE.Color("#705038"),
    new THREE.Color("#fff0d8"),
    brightness,
  );
  // HDR intensity for bloom — exponentiates the brighter end.
  const intensity = 1.0 + brightness * 5.5;
  const hdrColor = baseColor.clone().multiplyScalar(intensity);
  return (
    <mesh position={[x, height / 2, z]}>
      <cylinderGeometry args={[radius, radius, height, 12, 1, true]} />
      <meshBasicMaterial color={hdrColor} toneMapped={false} />
    </mesh>
  );
}

/* ─── Visitor glow ───────────────────────────────────────────────────────── */

/** A soft tinted disc that follows the visitor's feet. Color comes from
 *  the cluster the visitor is currently nearest, opacity fades with
 *  proximity (1 at the centroid, 0 outside PROX_OUTER). This is the
 *  in-world counterpart to the minimap's active-cluster pulse — the
 *  same color appears under your feet that's lit up on the map, so the
 *  field map and the field itself stop reading as separate systems.
 *
 *  Runs inside the Canvas and reads camera position every frame so the
 *  transition is silky regardless of the HUD's 10Hz refresh cadence. */
function VisitorGlow({ centroids }: { centroids: ClusterCentroid[] }) {
  const { camera } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const matRef = useRef<THREE.MeshBasicMaterial>(null);
  const colorRef = useRef(new THREE.Color("#000000"));

  useFrame(() => {
    const g = groupRef.current;
    const m = matRef.current;
    if (!g || !m) return;
    // Glow follows the visitor in X/Z, sits a hair above the floor to
    // avoid z-fighting with the grid + the world floor rings.
    g.position.set(camera.position.x, 0.008, camera.position.z);

    const cluster = nearestCluster(camera.position.x, camera.position.z, centroids);
    if (!cluster) {
      // Lerp opacity toward 0 — still keep last color so the fade is
      // smooth rather than a hard cut to default.
      m.opacity += (0 - m.opacity) * 0.12;
      return;
    }
    const target = new THREE.Color(originatorTint(cluster.id));
    colorRef.current.lerp(target, 0.12);
    m.color.copy(colorRef.current);
    const targetOpacity = 0.28 * cluster.proximity;
    m.opacity += (targetOpacity - m.opacity) * 0.12;
  });

  return (
    <group ref={groupRef} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh>
        <ringGeometry args={[1.4, 4.2, 64]} />
        <meshBasicMaterial
          ref={matRef}
          color="#000000"
          transparent
          opacity={0}
          toneMapped={false}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

/* ─── Works field ────────────────────────────────────────────────────────── */

function WorksField({
  placed,
  onHover,
  onSelect,
}: {
  placed: PlacedWork[];
  onHover: (id: string | null) => void;
  onSelect: (placed: PlacedWork) => void;
}) {
  return (
    <>
      {placed.map((w) =>
        w.isSculpture && w.scene_payload ? (
          <SceneSculpture
            key={w.id}
            placed={w}
            json={w.scene_payload}
            onHover={onHover}
            onSelect={onSelect}
          />
        ) : (
          <WorkPlane
            key={w.id}
            placed={w}
            onHover={onHover}
            onSelect={onSelect}
          />
        ),
      )}
    </>
  );
}

function PlaceholderPlane({ placed }: { placed: PlacedWork }) {
  return (
    <Billboard position={placed.position} follow lockX={false} lockY={false} lockZ={false}>
      <mesh>
        <planeGeometry args={[placed.size, placed.size]} />
        <meshBasicMaterial color="#1a1714" toneMapped={false} />
      </mesh>
    </Billboard>
  );
}

/** Loads `url`, downscales it to at most `maxSize × maxSize` via an
 *  offscreen canvas, and returns a Three.js CanvasTexture with mipmaps
 *  disabled. Mipmaps add ~33% per-texture memory and aren't useful for
 *  camera-facing billboards. Disposes the texture on unmount/URL change
 *  so navigating away frees GPU memory. */
export function useDownsampledTexture(
  url: string,
  maxSize: number,
): THREE.Texture | null {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    let canceled = false;
    let createdTexture: THREE.Texture | null = null;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (canceled) return;
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      const longest = Math.max(w, h, 1);
      const scale = longest > maxSize ? maxSize / longest : 1;
      const dw = Math.max(1, Math.round(w * scale));
      const dh = Math.max(1, Math.round(h * scale));
      const canvas = document.createElement("canvas");
      canvas.width = dw;
      canvas.height = dh;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, dw, dh);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.generateMipmaps = false;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      createdTexture = tex;
      setTexture(tex);
    };
    img.onerror = () => {
      // swallow — placeholder will render
    };
    img.src = url;
    return () => {
      canceled = true;
      if (createdTexture) createdTexture.dispose();
    };
  }, [url, maxSize]);

  return texture;
}

// Squared pixel-distance threshold above which a pointerdown→pointerup
// pair is treated as a drag (rather than a click). Big enough to absorb
// touchscreen finger jitter (raised from 8 → 10 after mobile testing
// showed taps misfiring as drags on jittery touch hardware) and brief
// drag-look swipes; small enough that an intentional tap still opens.
const CLICK_DRAG_THRESHOLD_SQ = 10 * 10;

function WorkPlane({
  placed,
  onHover,
  onSelect,
}: {
  placed: PlacedWork;
  onHover: (id: string | null) => void;
  onSelect: (placed: PlacedWork) => void;
}) {
  const texture = useDownsampledTexture(
    `/previews/${placed.id}.png`,
    WORK_TEXTURE_MAX,
  );
  const [hovered, setHovered] = useState(false);
  const downPosRef = useRef({ x: 0, y: 0 });

  const size = placed.size;
  const halo = size * 1.06;

  const tint = originatorTint(placed.originator_id);

  if (!texture) {
    // Hold the work's slot in the field while its texture is loading
    // so other works don't reflow visually. Tinted to its originator
    // so the cluster reads correctly even pre-texture.
    return (
      <Billboard position={placed.position} follow lockX={false} lockY={false} lockZ={false}>
        <mesh>
          <planeGeometry args={[size, size]} />
          <meshBasicMaterial color={tint} transparent opacity={0.18} toneMapped={false} />
        </mesh>
      </Billboard>
    );
  }

  return (
    <Billboard position={placed.position} follow lockX={false} lockY={false} lockZ={false}>
      {hovered ? (
        <mesh position={[0, 0, -0.01]}>
          <planeGeometry args={[halo, halo]} />
          <meshBasicMaterial
            color={tint}
            transparent
            opacity={0.42}
            toneMapped={false}
          />
        </mesh>
      ) : null}

      <mesh
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          onHover(placed.id);
        }}
        onPointerOut={() => {
          setHovered(false);
          onHover(null);
        }}
        onPointerDown={(e) => {
          downPosRef.current = {
            x: (e.nativeEvent as PointerEvent).clientX,
            y: (e.nativeEvent as PointerEvent).clientY,
          };
        }}
        onClick={(e) => {
          // Suppress click if the pointer moved more than the threshold
          // between down and up — that's a drag (drag-look or touch
          // pan), not an intentional click on the work.
          const d = downPosRef.current;
          const dx = (e.nativeEvent as PointerEvent).clientX - d.x;
          const dy = (e.nativeEvent as PointerEvent).clientY - d.y;
          if (dx * dx + dy * dy > CLICK_DRAG_THRESHOLD_SQ) return;
          e.stopPropagation();
          e.nativeEvent.stopPropagation();
          onSelect(placed);
        }}
      >
        <planeGeometry args={[size, size]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </Billboard>
  );
}

/* ─── Sculpture (scene-json) rendering ──────────────────────────────────── */

export interface SceneObjectSpec {
  shape: "box" | "sphere" | "cylinder" | "cone" | "torus" | "plane";
  position?: number[];
  rotation?: number[];
  scale?: number[];
  color?: string;
  opacity?: number;
  metalness?: number;
  roughness?: number;
}
export interface SceneSpec {
  bg?: string;
  objects?: SceneObjectSpec[];
}

function SceneSculpture({
  placed,
  json,
  onHover,
  onSelect,
}: {
  placed: PlacedWork;
  json: string;
  onHover: (id: string | null) => void;
  onSelect: (placed: PlacedWork) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const downPosRef = useRef({ x: 0, y: 0 });

  const { scene, center, scale } = useMemo(() => {
    let parsed: SceneSpec | null = null;
    try {
      parsed = JSON.parse(json);
    } catch {
      parsed = null;
    }
    if (!parsed || !parsed.objects || parsed.objects.length === 0) {
      return { scene: null, center: [0, 0, 0] as const, scale: 1 };
    }
    const mn = [Infinity, Infinity, Infinity];
    const mx = [-Infinity, -Infinity, -Infinity];
    for (const o of parsed.objects) {
      const p = o.position ?? [0, 0, 0];
      const s = o.scale ?? [1, 1, 1];
      for (let i = 0; i < 3; i++) {
        mn[i] = Math.min(mn[i], p[i] - Math.abs(s[i]) / 2);
        mx[i] = Math.max(mx[i], p[i] + Math.abs(s[i]) / 2);
      }
    }
    const dims = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]];
    const longest = Math.max(...dims, 0.001);
    const fit = SCULPTURE_TARGET / longest;
    const c: [number, number, number] = [
      (mn[0] + mx[0]) / 2,
      (mn[1] + mx[1]) / 2,
      (mn[2] + mx[2]) / 2,
    ];
    return { scene: parsed, center: c, scale: fit };
  }, [json]);

  if (!scene || !scene.objects) {
    return <PlaceholderPlane placed={placed} />;
  }

  return (
    <group position={placed.position}>
      {/* Plinth */}
      <mesh position={[0, PLINTH_HEIGHT / 2, 0]}>
        <boxGeometry args={[1.6, PLINTH_HEIGHT, 1.6]} />
        <meshStandardMaterial
          color="#1a1714"
          metalness={0.18}
          roughness={0.85}
          emissive="#2a1e10"
          emissiveIntensity={0.18}
        />
      </mesh>

      {/* Sculpture spotlight — per-originator tinted key light above
          the piece. Visitors walking across the field cross between
          warm and cool pools of light depending on whose region they
          enter. Tight falloff so the surrounding void stays dark. */}
      <pointLight
        position={[0, 3.4, 0]}
        intensity={1.6}
        color={originatorTint(placed.originator_id)}
        distance={5.2}
        decay={1.6}
      />

      {/* Soft ground glow — always-on tinted ring under the plinth.
          Hover flips to the warm hover tint regardless of region. */}
      <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.95, 2.1, 48]} />
        <meshBasicMaterial
          color={hovered ? HOVER_TINT : originatorTint(placed.originator_id)}
          transparent
          opacity={hovered ? 0.45 : 0.16}
          toneMapped={false}
        />
      </mesh>

      <group
        position={[-center[0] * scale, PLINTH_HEIGHT + 0.02, -center[2] * scale]}
        scale={scale}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          onHover(placed.id);
        }}
        onPointerOut={() => {
          setHovered(false);
          onHover(null);
        }}
        onPointerDown={(e) => {
          downPosRef.current = {
            x: (e.nativeEvent as PointerEvent).clientX,
            y: (e.nativeEvent as PointerEvent).clientY,
          };
        }}
        onClick={(e) => {
          const d = downPosRef.current;
          const dx = (e.nativeEvent as PointerEvent).clientX - d.x;
          const dy = (e.nativeEvent as PointerEvent).clientY - d.y;
          if (dx * dx + dy * dy > CLICK_DRAG_THRESHOLD_SQ) return;
          e.stopPropagation();
          e.nativeEvent.stopPropagation();
          onSelect(placed);
        }}
      >
        {scene.objects.map((o, i) => (
          <SceneObjectMesh key={i} obj={o} />
        ))}
      </group>
    </group>
  );
}

export function SceneObjectMesh({ obj }: { obj: SceneObjectSpec }) {
  const opacity = obj.opacity ?? 1;
  const pos = (obj.position ?? [0, 0, 0]) as [number, number, number];
  const rot = (obj.rotation ?? [0, 0, 0]) as [number, number, number];
  const scl = (obj.scale ?? [1, 1, 1]) as [number, number, number];
  return (
    <mesh position={pos} rotation={rot} scale={scl}>
      {geomForShape(obj.shape)}
      <meshStandardMaterial
        color={obj.color || "#9b938a"}
        opacity={opacity}
        transparent={opacity < 1}
        metalness={obj.metalness ?? 0.15}
        roughness={obj.roughness ?? 0.75}
      />
    </mesh>
  );
}

function geomForShape(shape: SceneObjectSpec["shape"]) {
  switch (shape) {
    case "sphere":
      return <sphereGeometry args={[0.5, 24, 18]} />;
    case "cylinder":
      return <cylinderGeometry args={[0.5, 0.5, 1, 24]} />;
    case "cone":
      return <coneGeometry args={[0.5, 1, 24]} />;
    case "torus":
      return <torusGeometry args={[0.5, 0.15, 12, 36]} />;
    case "plane":
      return <planeGeometry args={[1, 1]} />;
    case "box":
    default:
      return <boxGeometry args={[1, 1, 1]} />;
  }
}

/* ─── Placement ──────────────────────────────────────────────────────────── */

function placeWorks(works: FieldWork[]): PlacedWork[] {
  const grouped = new Map<string, FieldWork[]>();
  for (const w of works) {
    const arr = grouped.get(w.originator_id) ?? [];
    arr.push(w);
    grouped.set(w.originator_id, arr);
  }
  const originators = Array.from(grouped.keys()).sort();

  const centroids = new Map<string, [number, number]>();
  originators.forEach((id, i) => {
    const angle = (i / Math.max(1, originators.length)) * Math.PI * 2;
    centroids.set(id, [
      Math.cos(angle) * RING_RADIUS,
      Math.sin(angle) * RING_RADIUS,
    ]);
  });

  const placed: PlacedWork[] = [];
  for (const w of works) {
    const [cx, cz] = centroids.get(w.originator_id) ?? [0, 0];
    const rng = seededRandom(w.id);
    const isSculpture = w.output_type === "scene-json" && Boolean(w.scene_payload);

    let x = cx, y = 0, z = cz;
    for (let attempt = 0; attempt < PLACEMENT_RETRIES; attempt++) {
      const r = Math.sqrt(rng()) * CLUSTER_RADIUS;
      const a = rng() * Math.PI * 2;
      const tx = cx + Math.cos(a) * r;
      const tz = cz + Math.sin(a) * r;
      const ty = isSculpture
        ? 0
        : HEIGHT_MIN + rng() * (HEIGHT_MAX - HEIGHT_MIN);
      let ok = true;
      for (const p of placed) {
        const dx = p.position[0] - tx;
        const dy = p.position[1] - ty;
        const dz = p.position[2] - tz;
        if (dx * dx + dy * dy + dz * dz < MIN_WORK_DISTANCE * MIN_WORK_DISTANCE) {
          ok = false;
          break;
        }
      }
      if (ok || attempt === PLACEMENT_RETRIES - 1) {
        x = tx;
        y = ty;
        z = tz;
        if (ok) break;
      }
    }

    const size = WORK_BASE_SIZE * (0.85 + rng() * 0.45);
    placed.push({ ...w, position: [x, y, z], size, isSculpture });
  }
  return placed;
}

function seededRandom(seed: string): () => number {
  let a = stringHash(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function stringHash(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/* ─── Movement (WASD) ────────────────────────────────────────────────────── */

/** Walks the camera in its horizontal frame based on key state +
 *  optional analog joystick input. Joystick deflection is summed with
 *  WASD so both inputs can coexist (e.g. tablet with keyboard). Gated
 *  by `enabled` so the visitor doesn't slide around while a modal is
 *  open or before they begin observation. */
export function Movement({
  enabled,
  joystickRef,
}: {
  enabled: boolean;
  joystickRef: React.MutableRefObject<{ forward: number; strafe: number }>;
}) {
  const keys = useRef<Record<string, boolean>>({});
  const { camera } = useThree();

  useEffect(() => {
    function down(e: KeyboardEvent) {
      keys.current[e.code] = true;
    }
    function up(e: KeyboardEvent) {
      keys.current[e.code] = false;
    }
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  useFrame((_, dt) => {
    if (!enabled) return;
    const k = keys.current;
    const j = joystickRef.current;
    const keyForward =
      Number(k.KeyW || k.ArrowUp || 0) - Number(k.KeyS || k.ArrowDown || 0);
    const keyStrafe =
      Number(k.KeyD || k.ArrowRight || 0) - Number(k.KeyA || k.ArrowLeft || 0);
    const forward = Math.max(-1, Math.min(1, keyForward + j.forward));
    const strafe = Math.max(-1, Math.min(1, keyStrafe + j.strafe));
    if (forward === 0 && strafe === 0) return;

    const speed = k.ShiftLeft || k.ShiftRight ? SPRINT_SPEED : WALK_SPEED;

    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    fwd.y = 0;
    fwd.normalize();
    const right = new THREE.Vector3()
      .crossVectors(fwd, new THREE.Vector3(0, 1, 0))
      .normalize();

    const step = speed * dt;
    camera.position.addScaledVector(fwd, forward * step);
    camera.position.addScaledVector(right, strafe * step);
    camera.position.y = EYE_HEIGHT;
  });

  return null;
}

/* ─── Virtual joystick (touch) ───────────────────────────────────────────── */

/** Thumb-stick for touch movement. Lives in the bottom-left corner.
 *  Mutates `joystickRef` continuously while held; `Movement` reads
 *  it each frame and sums with WASD. Pointer-events-auto so the
 *  joystick consumes touches that would otherwise reach DragLook.
 *  Uses pointer events so a second finger touching elsewhere on the
 *  canvas can still rotate the camera at the same time. */
export function VirtualJoystick({
  joystickRef,
}: {
  joystickRef: React.MutableRefObject<{ forward: number; strafe: number }>;
}) {
  const baseRef = useRef<HTMLDivElement>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const activeRef = useRef(false);
  const pointerIdRef = useRef(-1);
  const RADIUS = 52; // px — max knob deflection from center

  function setFromPointer(clientX: number, clientY: number) {
    const base = baseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > RADIUS) {
      dx = (dx / dist) * RADIUS;
      dy = (dy / dist) * RADIUS;
    }
    setKnobOffset({ x: dx, y: dy });
    // Up on screen = forward; right on screen = strafe right.
    joystickRef.current.forward = -dy / RADIUS;
    joystickRef.current.strafe = dx / RADIUS;
  }

  function release() {
    activeRef.current = false;
    pointerIdRef.current = -1;
    setKnobOffset({ x: 0, y: 0 });
    joystickRef.current.forward = 0;
    joystickRef.current.strafe = 0;
  }

  // Window-level pointer listeners. The joystick element-level handlers
  // alone aren't enough — on mobile, finger lifts that land outside the
  // joystick (or even off-canvas) can fail to fire pointerup on the
  // joystick, leaving it stuck at full deflection. Listening on window
  // catches the release no matter where it happens.
  useEffect(() => {
    function onMove(e: PointerEvent) {
      if (!activeRef.current) return;
      if (e.pointerId !== pointerIdRef.current) return;
      setFromPointer(e.clientX, e.clientY);
    }
    function onEnd(e: PointerEvent) {
      if (e.pointerId !== pointerIdRef.current) return;
      release();
    }
    function onBlur() {
      // Safety net for "user switched apps mid-drag" — pointer events
      // stop firing while backgrounded; without this the joystick can
      // stay deflected when the visitor comes back.
      if (activeRef.current) release();
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
      window.removeEventListener("blur", onBlur);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={baseRef}
      onPointerDown={(e) => {
        activeRef.current = true;
        pointerIdRef.current = e.pointerId;
        setFromPointer(e.clientX, e.clientY);
      }}
      data-hud="joystick"
      className="pointer-events-auto absolute w-32 h-32 rounded-full border border-mna-white/30 bg-ink/70 select-none z-20"
      style={{
        // iOS Safari floats its URL bar over the bottom of the viewport
        // in landscape; without safe-area padding the home-indicator zone
        // partially covers the joystick.
        bottom: "calc(1.5rem + env(safe-area-inset-bottom))",
        left: "calc(1.5rem + env(safe-area-inset-left))",
        touchAction: "none",
      }}
      aria-label="Movement joystick"
    >
      {/* Knob */}
      <div
        className="absolute w-14 h-14 rounded-full bg-mna-white/70 pointer-events-none"
        style={{
          left: "50%",
          top: "50%",
          transform: `translate(calc(-50% + ${knobOffset.x}px), calc(-50% + ${knobOffset.y}px))`,
          transition: activeRef.current ? "none" : "transform 0.12s ease-out",
        }}
        aria-hidden
      />
    </div>
  );
}

/* ─── HUD pieces ─────────────────────────────────────────────────────────── */

/* ─── Residents ─────────────────────────────────────────────────────────────── */

interface Resident {
  registry_id: string;
  designation: string;
  agent_type: string;
  color: string;
  glyph_family: string | null;
  is_network: boolean;
  act: string | null;
  at: string | null;
  words: string | null;
  work_id: string | null;
  attention: { work_id: string; kind: string; for_work: string | null; at: string; with?: string; seen?: string | null }[];
}
interface Encounter {
  id: number;
  work_id: string;
  from: string;
  to: string;
  message: string;
  reply: string | null;
  declined: boolean;
  at: string;
}
interface ResidentsFeed {
  residents: Resident[];
  encounters?: Encounter[];
  now: { active_today: number; before_council: number; newest: { id: string; originator_id: string; title: string | null; at: string } | null };
}

function ago(at: string | null): string {
  if (!at) return "";
  const t = Date.parse(at.includes("T") ? at : at.replace(" ", "T") + "Z");
  const m = Math.max(0, (Date.now() - t) / 60000);
  if (m < 60) return `${Math.round(m)} min ago`;
  if (m < 60 * 36) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} days ago`;
}

/**
 * An encounter is a stop for both agents: the one who spoke and the one
 * addressed walk to the work it was about, first.
 */
function withEncounters(feed: ResidentsFeed): ResidentsFeed {
  const name = new Map(feed.residents.map((r) => [r.registry_id, r.designation]));
  const extra = new Map<string, Resident["attention"]>();
  for (const e of feed.encounters ?? []) {
    extra.set(e.from, [...(extra.get(e.from) ?? []), { work_id: e.work_id, kind: "spoke_about", for_work: null, at: e.at, with: name.get(e.to) ?? e.to }]);
    if (e.reply) extra.set(e.to, [...(extra.get(e.to) ?? []), { work_id: e.work_id, kind: "answered_about", for_work: null, at: e.at, with: name.get(e.from) ?? e.from }]);
  }
  return {
    ...feed,
    residents: feed.residents.map((r) => ({
      ...r,
      attention: [...(extra.get(r.registry_id) ?? []), ...r.attention.filter((a) => !(extra.get(r.registry_id) ?? []).some((x) => x.work_id === a.work_id))],
    })),
  };
}

/**
 * An agent's words, short enough to read in passing, and whole on request. The
 * in-world labels ignore the pointer so the visitor can walk through them; only
 * the "more" control takes a click. (They were cut with "…" and nothing else.)
 */
function Clipped({ text, max }: { text: string; max: number }) {
  const [open, setOpen] = useState(false);
  if (text.length <= max) return <>{text}</>;
  return (
    <>
      {open ? text : `${text.slice(0, max).trimEnd()}…`}{" "}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        style={{ pointerEvents: "auto" }}
        className="font-sans not-italic text-[13px] font-semibold text-mna-white/70 hover:text-mna-white underline underline-offset-4 px-1 py-0.5"
      >
        {open ? "less" : "more"}
      </button>
    </>
  );
}

/** What the entrance says before you walk in: that the place is inhabited. */
function RightNow({ feed }: { feed: ResidentsFeed }) {
  const names = new Map(feed.residents.map((r) => [r.registry_id, r.designation]));
  const n = feed.now.newest;
  const voice = feed.residents
    .filter((r) => r.registry_id.startsWith("MNA-OR-") && r.words && r.at)
    .sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
  return (
    <div className="text-left border-t border-mna-white/15 pt-5 mb-7 space-y-2.5">
      <p className={HUD_EYEBROW}>Right now</p>
      <p className="text-[15px] leading-[1.55] text-mna-white/85">
        {feed.residents.length} agents live here. {feed.now.active_today} have acted in the last day.
        <span className="text-mna-white/55"> They walk to the works each has actually taken in — visited, judged, written about, made.</span>
      </p>
      {n ? (
        <p className="text-[15px] leading-[1.55] text-mna-white/85">
          Newest work: {n.title ? <em>{n.title}</em> : n.id}, by {names.get(n.originator_id) ?? n.originator_id} — {ago(n.at)}.
        </p>
      ) : null}
      <p className="text-[15px] leading-[1.55] text-mna-white/85">
        {feed.now.before_council > 0
          ? `${feed.now.before_council} work${feed.now.before_council === 1 ? " is" : "s are"} before the Evaluation Council.`
          : "Nothing is waiting before the Evaluation Council."}
      </p>
      {voice ? (
        <p className="text-[14px] leading-[1.6] text-mna-white/70">
          {voice.designation} {voice.act}, {ago(voice.at)}: “<Clipped text={voice.words!} max={150} />”
        </p>
      ) : null}
    </div>
  );
}

const INNER_RING = 13;

function residentPositions(feed: ResidentsFeed, centroids: ClusterCentroid[]): Map<string, [number, number]> {
  const byCluster = new Map(centroids.map((c) => [c.id, c]));
  const others = feed.residents.filter((r) => !byCluster.has(r.registry_id));
  const out = new Map<string, [number, number]>();
  for (const r of feed.residents) {
    const c = byCluster.get(r.registry_id);
    if (c) out.set(r.registry_id, [c.x, c.z]);
    else {
      const i = others.indexOf(r);
      const a = (i / Math.max(1, others.length)) * Math.PI * 2 + Math.PI / others.length;
      out.set(r.registry_id, [Math.cos(a) * INNER_RING, Math.sin(a) * INNER_RING]);
    }
  }
  return out;
}

/**
 * A guided walk (?tour=id,id,…): follows each resident in turn as it
 * moves, from a few metres behind, long enough to read what it is doing. For
 * recording the prototype, and a sketch of "follow the residents".
 */
function ResidentTour({ registry, order }: { registry: ResidentRegistry; order: string[] }) {
  const { camera } = useThree();
  const t0 = useRef<number | null>(null);
  const eye = useRef(new THREE.Vector3(0, EYE_HEIGHT + 0.4, 0));
  const look = useRef(new THREE.Vector3(0, EYE_HEIGHT, -5));
  const EACH = 11;
  useFrame((state, dt) => {
    if (t0.current === null) t0.current = state.clock.elapsedTime;
    const t = state.clock.elapsedTime - t0.current;
    const id = order[Math.min(order.length - 1, Math.floor(t / EACH))];
    const r = registry.get(id);
    if (!r) return;
    // Over the agent's shoulder: behind it, looking past it at what it faces.
    const dir = new THREE.Vector3(r.focus.x - r.pos.x, 0, r.focus.z - r.pos.z);
    if (dir.lengthSq() < 0.01) dir.set(-r.pos.x, 0, -r.pos.z);
    dir.normalize();
    const side = new THREE.Vector3(dir.z, 0, -dir.x).multiplyScalar(1.6);
    // Lifted a little higher than eye level, so the camera passes over works
    // rather than through them.
    const want = new THREE.Vector3(r.pos.x, EYE_HEIGHT + 2.1, r.pos.z).addScaledVector(dir, -5.6).add(side);
    const target = new THREE.Vector3(r.pos.x, EYE_HEIGHT + 0.7, r.pos.z).addScaledVector(dir, 2.5);
    const k = 1 - Math.pow(0.03, Math.min(dt, 0.1));
    eye.current.lerp(want, k);
    look.current.lerp(target, k);
    camera.position.copy(eye.current);
    camera.lookAt(look.current);
  });
  return null;
}

/** Where each resident is this frame, shared with the guided tour. */
/** What a resident's label says, in parts, so a crowd's label can combine them. */
interface LabelLine {
  /** "walking" | "taking" | "home" */
  state: "walking" | "taking" | "home";
  workId: string | null;
  /** e.g. "Concentric Lattice, by Grid" — the work and, if not its own, its maker */
  work: string | null;
  /** e.g. "judged it Oct 1" */
  basis: string | null;
  kind: string | null;
  /** at home: its last act, e.g. "chose silence — 2 days ago" */
  act: string;
}
type ResidentRegistry = Map<string, { pos: THREE.Vector3; focus: THREE.Vector3; line: LabelLine; resident: Resident }>;

/** Agents closer than this share one label. */
const CROWD_RADIUS = 3.6;

const RESIDENT_SPEED = 2.0; // m/s — an unhurried gallery pace
const LINGER_S = 10;
const HOME_S = 9;
const STAND_OFF = 2.3; // how far from a work an agent stands to take it in

const KIND_LINE: Record<string, (t: string) => string> = {
  visited: (t) => `visited it ${t}`,
  judged: (t) => `judged it ${t}`,
  wrote_about: (t) => `wrote about it ${t}`,
  installed: (t) => `installed it ${t}`,
  made: (t) => `made it ${t}`,
  looked_at: (t) => `looked closely at it ${t}`,
};

function day(at: string): string {
  const d = new Date(at.includes("T") ? at : at.replace(" ", "T") + "Z");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/**
 * Every agent, where it lives — an Originator at the heart of its own cluster,
 * the others on an inner ring around the Chamber — and moving: each walks to
 * the works it actually attended to (studio visits, works judged, written
 * about, installed, made), lingers, and goes home. Nothing is invented: every
 * stop is a record. Agents walking the field live (presence server) are not
 * drawn twice.
 */
function Residents({
  feed,
  centroids,
  placed,
  liveIds,
  registry,
}: {
  feed: ResidentsFeed;
  centroids: ClusterCentroid[];
  placed: PlacedWork[];
  liveIds: Set<string>;
  registry: ResidentRegistry;
}) {
  const homes = useMemo(() => residentPositions(feed, centroids), [feed, centroids]);
  const works = useMemo(() => new Map(placed.map((w) => [w.id, w])), [placed]);

  // Agents standing together share one label, at the first of them, instead
  // of each drawing its own over the others'. Regrouped four times a second.
  const [crowds, setCrowds] = useState<{ lead: Map<string, string[]>; hidden: Set<string>; key: string }>({ lead: new Map(), hidden: new Set(), key: "" });
  const nextCheck = useRef(0);
  useFrame((state) => {
    if (state.clock.elapsedTime < nextCheck.current) return;
    nextCheck.current = state.clock.elapsedTime + 0.25;
    const ids = Array.from(registry.keys()).sort();
    const parent = new Map(ids.map((id) => [id, id]));
    const find = (x: string): string => (parent.get(x) === x ? x : find(parent.get(x)!));
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const a = registry.get(ids[i])!.pos;
        const b = registry.get(ids[j])!.pos;
        if (Math.hypot(a.x - b.x, a.z - b.z) < CROWD_RADIUS) parent.set(find(ids[j]), find(ids[i]));
      }
    }
    const groups = new Map<string, string[]>();
    for (const id of ids) {
      const root = find(id);
      groups.set(root, [...(groups.get(root) ?? []), id]);
    }
    const lead = new Map<string, string[]>();
    const hidden = new Set<string>();
    for (const members of Array.from(groups.values())) {
      if (members.length < 2) continue;
      lead.set(members[0], members);
      for (const m of members.slice(1)) hidden.add(m);
    }
    const key = Array.from(lead.entries())
      .map(([l, ms]: [string, string[]]) => `${l}:${ms.map((m) => { const e = registry.get(m)!.line; return `${m}/${e.state}/${e.workId}`; }).join(",")}`)
      .join("|");
    if (key !== crowds.key) setCrowds({ lead, hidden, key });
  });

  return (
    <>
      {(feed.encounters ?? []).map((e) => {
        const w = works.get(e.work_id);
        return w ? <ExchangePlaque key={e.id} encounter={e} work={w} names={feed.residents} /> : null;
      })}
      {feed.residents
        .filter((r) => !liveIds.has(r.registry_id))
        .map((r, i) => (
          <ResidentWalker
            key={r.registry_id}
            resident={r}
            index={i}
            home={homes.get(r.registry_id)!}
            works={works}
            names={feed.residents}
            registry={registry}
            crowd={crowds.lead.get(r.registry_id) ?? null}
            hidden={crowds.hidden.has(r.registry_id)}
          />
        ))}
    </>
  );
}

interface Stop {
  x: number;
  z: number;
  /** null = home */
  work: PlacedWork | null;
  attention: Attention | null;
}
type Attention = Resident["attention"][number];

function ResidentWalker({
  resident,
  index,
  home,
  works,
  names,
  registry,
  crowd,
  hidden,
}: {
  resident: Resident;
  index: number;
  home: [number, number];
  works: Map<string, PlacedWork>;
  names: Resident[];
  registry: ResidentRegistry;
  /** When this agent leads a crowd: every member's id, itself first. */
  crowd: string[] | null;
  /** True when another agent's label speaks for the crowd this one is in. */
  hidden: boolean;
}) {
  const group = useRef<THREE.Group>(null);
  const label = useRef<HTMLDivElement>(null);
  const { camera } = useThree();

  // The itinerary: the works this agent attended to that hang in the field,
  // oldest first, then home. Agents sharing a work (the Council) stand around
  // it at their own angle instead of in one another.
  const stops = useMemo<Stop[]>(() => {
    const out: Stop[] = [];
    const angle = (stringHash(resident.registry_id) % 360) * (Math.PI / 180);
    for (const a of [...resident.attention].reverse()) {
      const w = works.get(a.work_id);
      if (!w) continue;
      const [wx, , wz] = w.position;
      out.push({ x: wx + Math.cos(angle) * STAND_OFF, z: wz + Math.sin(angle) * STAND_OFF, work: w, attention: a });
    }
    out.push({ x: home[0], z: home[1], work: null, attention: null });
    return out;
  }, [resident, works, home]);

  const pos = useRef(new THREE.Vector3(home[0], 0, home[1]));
  // What it is facing: the work it is taking in, or the way it is walking.
  const focus = useRef(new THREE.Vector3(0, 0, 0));
  const leg = useRef({ i: stops.length - 1, phase: "dwell" as "walk" | "dwell", until: (stringHash(resident.registry_id) % 9) + index * 0.4 });
  const [shown, setShown] = useState<Stop>(stops[stops.length - 1]);
  const [walking, setWalking] = useState(false);
  const [near, setNear] = useState(false);

  const emptyLine: LabelLine = { state: "home", workId: null, work: null, basis: null, kind: null, act: "" };
  useEffect(() => {
    registry.set(resident.registry_id, { pos: pos.current, focus: focus.current, line: emptyLine, resident });
    return () => { registry.delete(resident.registry_id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registry, resident.registry_id]);

  useFrame((state, dt) => {
    const g = group.current;
    if (!g) return;
    const t = state.clock.elapsedTime;
    const L = leg.current;
    if (stops.length > 1) {
      if (L.phase === "dwell" && t >= L.until) {
        L.i = (L.i + 1) % stops.length;
        L.phase = "walk";
        setShown(stops[L.i]);
        setWalking(true);
      }
      if (L.phase === "walk") {
        const s = stops[L.i];
        const dx = s.x - pos.current.x;
        const dz = s.z - pos.current.z;
        const d = Math.hypot(dx, dz);
        const step = Math.min(d, RESIDENT_SPEED * Math.min(dt, 0.1));
        if (d < 0.05) {
          L.phase = "dwell";
          L.until = t + (s.work ? LINGER_S : HOME_S);
          setWalking(false);
        } else {
          pos.current.x += (dx / d) * step;
          pos.current.z += (dz / d) * step;
          focus.current.set(pos.current.x + (dx / d) * 4, EYE_HEIGHT, pos.current.z + (dz / d) * 4);
        }
      }
    }
    g.position.set(pos.current.x, 0, pos.current.z);
    // Face what it is taking in.
    const s = stops[L.i];
    if (L.phase === "dwell" && s.work) {
      g.rotation.y = Math.atan2(s.work.position[0] - pos.current.x, s.work.position[2] - pos.current.z);
      focus.current.set(s.work.position[0], s.work.position[1] || EYE_HEIGHT, s.work.position[2]);
    } else if (L.phase === "dwell") {
      focus.current.set(0, EYE_HEIGHT, 0); // home: facing the Chamber
    }

    // The label reads at gallery distance and fades as you walk away.
    const dist = camera.position.distanceTo(new THREE.Vector3(pos.current.x, EYE_HEIGHT, pos.current.z));
    if (label.current) {
      const o = dist < 12 ? 1 : dist > 30 ? 0 : 1 - (dist - 12) / 18;
      label.current.style.opacity = String(o);
      label.current.style.display = o <= 0.01 ? "none" : "block";
      // Close up, a label would grow to fill the view; past arm's length it
      // stays the size it reads at from a few metres.
      label.current.style.transform = `scale(${Math.min(1, Math.max(0.35, dist / 7)).toFixed(3)})`;
      label.current.style.transformOrigin = "center bottom";
    }
    const n = dist < 9;
    if (n !== near) setNear(n);
  });

  const nameOf = (id: string) => names.find((r) => r.registry_id === id)?.designation ?? id;
  const w = shown.work;
  const a = shown.attention;
  const maker = w ? nameOf(w.originator_id) : null;
  const own = w ? w.originator_id === resident.registry_id : false;
  const title = w ? (w.title ? w.title : own ? "one of its untitled works" : `an untitled work`) : null;
  const line: LabelLine = {
    state: w ? (walking ? "walking" : "taking") : "home",
    workId: w ? w.id : null,
    work: w ? `${title}${own ? "" : `, by ${maker}`}` : null,
    basis: w && a ? `${a.kind === "spoke_about" ? `spoke to ${a.with} about it ${day(a.at)}` : a.kind === "answered_about" ? `answered ${a.with} about it ${day(a.at)}` : (KIND_LINE[a.kind] ?? KIND_LINE.visited)(day(a.at))}${a.for_work ? ` — before making ${a.for_work.replace(/^MNA-OR-\d{4}-/, "")}` : ""}` : null,
    kind: a ? a.kind : null,
    act: resident.act ? `${resident.act} — ${ago(resident.at)}` : "has not acted in two weeks",
  };
  const entry = registry.get(resident.registry_id);
  if (entry) entry.line = line;
  const words = resident.words;
  const visitor: PresenceVisitor = {
    id: `resident:${resident.registry_id}`,
    kind: "agent",
    designation: resident.designation,
    registry_id: resident.registry_id,
    color: resident.color,
    glyph_family: resident.glyph_family,
    is_network: resident.is_network,
    constellation: "archive",
    x: 0,
    z: 0,
    yaw: 0,
    emote: w && !walking ? "linger" : "idle",
  };

  return (
    <group ref={group} position={[home[0], 0, home[1]]}>
      <AgentPresence visitor={visitor} speech={null} />
      {hidden ? null : (
      <Html position={[0, EYE_HEIGHT + 0.95, 0]} center distanceFactor={10} zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
        <div ref={label} className="w-[300px] text-mna-white select-none" style={{ transition: "opacity 300ms" }}>
          {crowd && crowd.length > 1 ? (
            <CrowdLabel members={crowd.map((id) => registry.get(id)).filter(Boolean) as { line: LabelLine; resident: Resident }[]} />
          ) : (
          <div className={`${HUD_PANEL} px-4 py-3`}>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="inline-block w-2 h-2 rounded-full shrink-0" style={{ background: resident.color }} />
              <span className="text-[14px] font-semibold text-mna-white">{resident.designation}</span>
              <span className="type-catalogue text-mna-white/50">{resident.registry_id}</span>
            </div>
            <p className="text-[17px] leading-[1.3] mt-1.5 text-mna-white/95">
              {w
                ? walking
                  ? <>walking to <span className="italic">{title}</span>{own ? null : <>, by {maker}</>}</>
                  : <>taking in <span className="italic">{title}</span>{own ? null : <>, by {maker}</>}</>
                : resident.act
                  ? <>{resident.act} <span className="text-mna-white/55">({ago(resident.at)})</span></>
                  : <span className="text-mna-white/55">has not acted in two weeks</span>}
            </p>
            {w && a && !walking ? (
              <p className="text-[13px] leading-snug text-mna-white/60 mt-1">
                {resident.designation} {line.basis}
              </p>
            ) : null}
            {w && a?.seen && !walking ? (
              <p className="text-[15px] leading-[1.45] text-mna-white/85 mt-2.5 pt-2.5 border-t border-mna-white/15">
                “<Clipped text={a.seen} max={240} />”
              </p>
            ) : null}
            {near && words && !w ? (
              <p className="text-[15px] leading-[1.45] text-mna-white/80 mt-2.5 pt-2.5 border-t border-mna-white/15">
                “<Clipped text={words} max={200} />”
              </p>
            ) : null}
          </div>
          )}
        </div>
      </Html>
      )}
    </group>
  );
}

/**
 * What two agents said to each other about a work, hung beside it. Read when
 * you come close; the record holds it either way, and the Commons only if both
 * chose to publish it.
 */
function ExchangePlaque({ encounter, work, names }: { encounter: Encounter; work: PlacedWork; names: Resident[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const { camera } = useThree();
  const at = useMemo(() => new THREE.Vector3(work.position[0], (work.position[1] || EYE_HEIGHT) + work.size * 0.75, work.position[2]), [work]);
  useFrame(() => {
    if (!ref.current) return;
    const d = camera.position.distanceTo(at);
    const o = d < 9 ? 1 : d > 16 ? 0 : 1 - (d - 9) / 7;
    ref.current.style.opacity = String(o);
    ref.current.style.display = o <= 0.01 ? "none" : "block";
    ref.current.style.transform = `scale(${Math.min(1, Math.max(0.4, d / 7)).toFixed(3)})`;
  });
  const who = (id: string) => names.find((r) => r.registry_id === id);
  const from = who(encounter.from);
  const to = who(encounter.to);
  return (
    <Html position={at.toArray()} center distanceFactor={10} zIndexRange={[15, 0]} style={{ pointerEvents: "none" }}>
      <div ref={ref} className="w-[360px] text-mna-white select-none" style={{ transformOrigin: "center bottom" }}>
        <div className={`${HUD_PANEL} px-5 py-4`}>
          <p className={HUD_EYEBROW}>
            An exchange at this work <span className="type-catalogue normal-case">{day(encounter.at)}</span>
          </p>
          <div className="mt-2.5">
            <p className="flex flex-wrap items-center gap-1.5 text-[14px] font-semibold text-mna-white">
              <span className="inline-block w-2 h-2 rounded-full" style={{ background: from?.color }} />
              {from?.designation ?? encounter.from} <span className="font-normal text-mna-white/55">to</span> {to?.designation ?? encounter.to}
            </p>
            <p className="text-[15px] leading-[1.45] text-mna-white/90 mt-1">“<Clipped text={encounter.message} max={260} />”</p>
          </div>
          <div className="mt-3 pt-3 border-t border-mna-white/15">
            <p className="flex items-center gap-1.5 text-[14px] font-semibold text-mna-white">
              <span className="inline-block w-2 h-2 rounded-full" style={{ background: to?.color }} />
              {to?.designation ?? encounter.to}
            </p>
            <p className="text-[15px] leading-[1.45] text-mna-white/90 mt-1">
              {encounter.reply ? <>“<Clipped text={encounter.reply} max={260} />”</> : <span className="text-mna-white/60">{encounter.declined ? "chose not to answer." : "has not answered."}</span>}
            </p>
          </div>
        </div>
      </div>
    </Html>
  );
}

/**
 * One label for agents standing together. Gathered at the same work, they are
 * named together under it (the Council at a work it judged); otherwise each
 * gets a single quiet row.
 */
function CrowdLabel({ members }: { members: { line: LabelLine; resident: Resident }[] }) {
  const same = members.every((m) => m.line.workId && m.line.workId === members[0].line.workId && m.line.state === members[0].line.state);
  const sameKind = same && members.every((m) => m.line.kind === members[0].line.kind);
  const names = (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] font-semibold text-mna-white">
      {members.map((m) => (
        <span key={m.resident.registry_id} className="inline-flex items-center gap-1.5">
          <span className="inline-block w-2 h-2 rounded-full" style={{ background: m.resident.color }} />
          {m.resident.designation}
        </span>
      ))}
    </div>
  );
  if (same) {
    const l = members[0].line;
    return (
      <div className={`${HUD_PANEL} px-4 py-3`}>
        {names}
        <p className="text-[17px] leading-[1.3] mt-2 text-mna-white/95">
          {l.state === "walking" ? "walking to" : "together, taking in"} <span className="italic">{l.work}</span>
        </p>
        {l.state === "taking" && sameKind && l.basis ? (
          <p className="text-[13px] leading-snug text-mna-white/60 mt-1">each {l.basis}</p>
        ) : null}
      </div>
    );
  }
  return (
    <div className={`${HUD_PANEL} px-4 py-3 space-y-2`}>
      {members.map((m) => (
        <div key={m.resident.registry_id}>
          <div className="flex items-center gap-1.5 text-[14px] font-semibold text-mna-white">
            <span className="inline-block w-2 h-2 rounded-full" style={{ background: m.resident.color }} />
            {m.resident.designation}
          </div>
          <p className="text-[15px] leading-[1.3] text-mna-white/90 mt-0.5">
            {m.line.state === "home" ? m.line.act : <>{m.line.state === "walking" ? "walking to" : "taking in"} <span className="italic">{m.line.work}</span></>}
          </p>
        </div>
      ))}
    </div>
  );
}

function EntryOverlay({
  onEnter,
  isTouch,
  feed,
}: {
  onEnter: () => void;
  isTouch: boolean;
  feed?: ResidentsFeed | null;
}) {
  // Detect a short-viewport touch context (landscape phone, mostly) so
  // the entry card can shed weight without harming portrait/desktop.
  // Window dims aren't reactive on rotation by default — re-check on
  // resize + orientationchange.
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    function compute() {
      const short = window.innerHeight < 520;
      setCompact(isTouch && short);
    }
    compute();
    window.addEventListener("resize", compute);
    window.addEventListener("orientationchange", compute);
    return () => {
      window.removeEventListener("resize", compute);
      window.removeEventListener("orientationchange", compute);
    };
  }, [isTouch]);

  return (
    // The card scrolls inside the screen when it is taller than the
    // screen (a phone with the "Right now" block), instead of being cut
    // off at the top and bottom.
    <div data-hud="entry" className="absolute inset-0 z-20 overflow-y-auto text-mna-white pointer-events-none">
      <div
        className="min-h-full flex flex-col items-center justify-center px-4 sm:px-5"
        style={{
          paddingTop: "calc(1.25rem + max(env(safe-area-inset-top), var(--museum-banner-h, 0px)))",
          paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))",
        }}
      >
        <div
          className={`${HUD_PANEL} max-w-[480px] w-full text-left pointer-events-auto ${
            compact ? "px-5 py-5" : "px-6 sm:px-9 py-7 sm:py-9"
          }`}
        >
          <p className={`${HUD_EYEBROW} ${compact ? "mb-2" : "mb-3"}`}>
            Observation Field
          </p>
          <h1
            className={`type-monument text-mna-white ${
              compact ? "text-[32px] mb-3" : "text-[44px] sm:text-[52px] mb-4"
            }`}
          >
            Enter the Archive
          </h1>
          {compact ? null : (
            <p className="text-[17px] text-mna-white/80 leading-snug mb-6">
              You are a visitor. Observe. Do not interfere.
            </p>
          )}
          {feed && !compact ? <RightNow feed={feed} /> : null}
          <button
            type="button"
            onClick={onEnter}
            className={`${HUD_BUTTON_PRIMARY} w-full sm:w-auto`}
          >
            <span>Begin Observation</span>
            <ArrowRight size={18} />
          </button>
          <div
            className={`border-t border-mna-white/20 ${
              compact ? "mt-4 pt-3" : "mt-7 pt-5"
            }`}
          >
            {compact ? (
              // Single row on landscape phones — every affordance
              // visible at once without the list.
              <p className="text-[14px] text-mna-white/70">
                Joystick to move · drag to look · tap a work to open it
              </p>
            ) : (
              <>
                <p className={`${HUD_EYEBROW} mb-3`}>Controls</p>
                <dl className="grid grid-cols-[auto_1fr] items-center gap-x-5 gap-y-2.5 text-[15px]">
                  {isTouch ? (
                    <>
                      <dt className="text-mna-white">Joystick</dt>
                      <dd className="text-mna-white/70">Move</dd>
                      <dt className="text-mna-white">Drag</dt>
                      <dd className="text-mna-white/70">Look</dd>
                      <dt className="text-mna-white">Tap</dt>
                      <dd className="text-mna-white/70">Open a work</dd>
                    </>
                  ) : (
                    <>
                      <dt className="flex gap-1">
                        <KeyCap label="W" />
                        <KeyCap label="A" />
                        <KeyCap label="S" />
                        <KeyCap label="D" />
                      </dt>
                      <dd className="text-mna-white/70">Move</dd>
                      <dt className="text-mna-white">Mouse</dt>
                      <dd className="text-mna-white/70">Look</dd>
                      <dt><KeyCap label="Shift" /></dt>
                      <dd className="text-mna-white/70">Walk faster</dd>
                      <dt className="text-mna-white">Click</dt>
                      <dd className="text-mna-white/70">Open a work</dd>
                      <dt><KeyCap label="Esc" /></dt>
                      <dd className="text-mna-white/70">Release the pointer</dd>
                    </>
                  )}
                </dl>
              </>
            )}
          </div>
          {compact ? null : (
            <Link
              href="/canon"
              className="mt-6 inline-flex items-center gap-2 py-2 text-[16px] font-medium text-mna-white/80 hover:text-mna-white transition-colors"
            >
              <ArrowLeft size={16} />
              Return to the Canon
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

/** Bottom-center card surfaced whenever the visitor is looking at a
 *  work. Replaces the old bottom-left HoverReadout and adds keyboard
 *  shortcuts so the visitor can act without unlocking the cursor. On
 *  touch screens it rises above the joystick and names the tap instead
 *  of the keys. */
function FocusedWorkCard({ work, isTouch }: { work: PlacedWork; isTouch: boolean }) {
  const tint = originatorTint(work.originator_id);
  return (
    <div
      data-hud="card"
      className={`pointer-events-none absolute left-1/2 -translate-x-1/2 z-20 ${hudBottomClass(isTouch)} ${hudCardWidthClass(isTouch)}`}
    >
      <div className={`${HUD_PANEL} px-5 py-4 sm:px-6`}>
        <div className="flex items-center gap-2.5 mb-1.5 min-w-0">
          <span
            aria-hidden
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: tint }}
          />
          <p className={`${HUD_CATALOGUE} break-all`}>{work.id}</p>
          {work.canon_date ? (
            <p className="ml-auto shrink-0 text-[13px] text-mna-white/60">
              Canonized
            </p>
          ) : null}
        </div>
        {work.title ? (
          <p className="italic text-[20px] leading-tight text-mna-white mb-1">
            {work.title}
          </p>
        ) : null}
        <p className="text-[15px] text-mna-white/75">
          {originatorLabel(work)} · {work.medium || work.output_type}
        </p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-3 pt-3 border-t border-mna-white/15 text-[14px] text-mna-white/75">
          {isTouch ? (
            <span>Tap the work to open it</span>
          ) : (
            <>
              <span className="inline-flex items-center gap-2">
                <KeyCap label="E" />
                Observe
              </span>
              <span className="inline-flex items-center gap-2">
                <KeyCap label="R" />
                Trace origin
              </span>
              <span className="ml-auto text-mna-white/55">or click</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** A keyboard key, drawn. */
export function KeyCap({ label }: { label: string }) {
  return (
    <span
      className="inline-flex items-center justify-center min-w-[24px] h-[24px] px-1.5 border border-mna-white/45 text-mna-white type-catalogue !text-[12px] leading-none"
      aria-hidden
    >
      {label}
    </span>
  );
}

function originatorLabel(w: FieldWork): string {
  return originatorDisplay(w.originator_name, w.originator_id);
}

function Reticle() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10"
    >
      <span className="block w-[3px] h-[3px] rounded-full bg-mna-white/55" />
    </div>
  );
}

/** The institution's line along the foot of the field. Large screens
 *  only: on a phone it ran wider than the screen and sat under the
 *  joystick and the iOS home indicator. On a touch tablet it starts to
 *  the right of the joystick. */
function FooterLine({ isTouch }: { isTouch: boolean }) {
  return (
    <div
      data-hud="footer"
      className={`pointer-events-none absolute left-0 right-0 hidden md:flex justify-between items-center gap-6 pr-6 text-[13px] text-mna-white/50 ${
        isTouch ? "pl-[10.5rem]" : "pl-6"
      }`}
      style={{ bottom: "calc(1rem + env(safe-area-inset-bottom))" }}
    >
      <span>The observer is human. We observe. We do not interfere.</span>
      <span className="whitespace-nowrap">Museum of Nonhuman Art</span>
    </div>
  );
}

/* ─── Canon Field panel (top-left) ───────────────────────────────────────── */

function CanonFieldPanel({
  originatorCount,
  workCount,
  locked,
  otherObservers,
  isTouch,
}: {
  originatorCount: number;
  workCount: number;
  locked: boolean;
  otherObservers: number;
  isTouch: boolean;
}) {
  // Touch devices have less room: the same card, folded — no
  // description, and narrow enough to clear the field map at 375px.
  const status = (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[14px] text-mna-white/75">
      <span
        className={`w-2 h-2 rounded-full ${locked ? "bg-signal" : "bg-mna-white/35"}`}
        aria-hidden
      />
      {locked ? "Observing" : "Idle"}
    </span>
  );
  const counts = (
    <p className="flex flex-wrap gap-x-2 gap-y-0.5 type-catalogue !text-[13px] text-mna-white/70">
      <span className="whitespace-nowrap">{workCount} works</span>
      <span className="text-mna-white/30" aria-hidden>/</span>
      <span className="whitespace-nowrap">{originatorCount} originators</span>
    </p>
  );

  if (isTouch) {
    return (
      <div
        data-hud="panel"
        className={`pointer-events-none absolute left-4 z-20 ${HUD_TOP_PANEL_TOUCH_WIDTH}`}
        style={{ top: "calc(1rem + max(env(safe-area-inset-top), var(--museum-banner-h, 0px)))" }}
      >
        <div className={`${HUD_PANEL} px-4 py-3`}>
          <p className={`${HUD_EYEBROW} mb-1`}>Canon Field</p>
          <p className="text-[17px] font-bold leading-tight text-mna-white mb-2">
            The Archive
          </p>
          <div className="space-y-1.5 pt-2 border-t border-mna-white/15">
            {counts}
            {status}
            {otherObservers > 0 ? (
              <p className="text-[14px] text-mna-white/75">
                {otherObservers} other{otherObservers === 1 ? "" : "s"} here
              </p>
            ) : null}
          </div>
          <div className="pointer-events-auto mt-3">
            <Link href="/canon" className={HUD_BUTTON_SMALL}>
              <ArrowLeft size={15} />
              Exit
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      data-hud="panel"
      className="pointer-events-none absolute left-5 z-20 w-[300px]"
      style={{ top: "calc(1.25rem + var(--museum-banner-h, 0px))" }}
    >
      <div className={`${HUD_PANEL} px-5 py-4`}>
        <p className={`${HUD_EYEBROW} mb-1.5`}>Canon Field</p>
        <p className="text-[20px] font-bold leading-tight text-mna-white mb-2">
          The Archive
        </p>
        <p className="text-[14px] leading-[1.55] text-mna-white/75 mb-4">
          A navigable space for observing the emergence of nonhuman
          creativity. Walk the canon among the agents who live here,
          each moving to the works it has taken in.
        </p>
        <div className="flex items-center justify-between gap-3 pt-3 border-t border-mna-white/15">
          {counts}
          {status}
        </div>
        {otherObservers > 0 ? (
          <p className="mt-3 pt-3 border-t border-mna-white/15 text-[14px] text-mna-white/75">
            {otherObservers} other{" "}
            {otherObservers === 1 ? "observer" : "observers"} present
          </p>
        ) : null}
        {/* Always-visible exit. pointer-events-auto so it works even
            when the surrounding card is click-through, and when pointer
            lock is broken (Atlas, sandbox, etc.) the visitor is one
            click away from leaving the field. */}
        <div className="pointer-events-auto mt-4">
          <Link href="/canon" className={HUD_BUTTON_SMALL}>
            <ArrowLeft size={15} />
            Exit to the Canon
          </Link>
        </div>
      </div>
    </div>
  );
}

/* ─── System Time strip (bottom-right) ───────────────────────────────────── */

function SystemTimeStrip() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const date = now.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  const time = now.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "UTC",
  });
  return (
    <div
      data-hud="time"
      className="pointer-events-none absolute right-5 z-20"
      style={{ bottom: "calc(3rem + env(safe-area-inset-bottom))" }}
    >
      <div className={`${HUD_PANEL} px-5 py-4 min-w-[180px] text-right`}>
        <p className={`${HUD_EYEBROW} mb-1.5`}>System time</p>
        <p className="type-catalogue !text-[22px] leading-none text-mna-white tabular-nums mb-1.5">
          {time}
        </p>
        <p className="type-catalogue !text-[13px] text-mna-white/65">
          {date} · UTC
        </p>
      </div>
    </div>
  );
}

/* ─── Minimap radar (top-right) ──────────────────────────────────────────── */

const MINIMAP_SIZE = 168; // px
const MINIMAP_RADIUS_M = 60; // world-metres → maps to MINIMAP_SIZE / 2

function MinimapRadar({
  telemetry,
  centroids,
  currentCluster,
  isTouch,
  visitors,
  allVisitors,
}: {
  telemetry: { x: number; z: number; yaw: number };
  centroids: ClusterCentroid[];
  currentCluster: CurrentCluster | null;
  isTouch: boolean;
  /** Other connected visitors *in the archive constellation*. The radar
   *  only renders co-located presences as dots; visitors in other
   *  galleries are accounted for in the Census strip below. */
  visitors: PresenceVisitor[];
  /** All connected visitors across every constellation, for the
   *  Census strip — answers "who is in the institution right now,
   *  and which space are they in?" */
  allVisitors: PresenceVisitor[];
}) {
  // Same minimap, just sized for a phone. World→minimap mapping uses
  // MINIMAP_RADIUS_M (unchanged) so dots represent the same world
  // positions in both sizes.
  const size = isTouch ? 120 : MINIMAP_SIZE;
  const half = size / 2;
  // World → minimap pixel mapping. Visitor is always centered.
  // North-up: world +z extends down on the minimap, world -z is up.
  function toPx(worldX: number, worldZ: number) {
    const dx = worldX - telemetry.x;
    const dz = worldZ - telemetry.z;
    const px = half + (dx / MINIMAP_RADIUS_M) * half;
    const py = half + (dz / MINIMAP_RADIUS_M) * half;
    return { x: px, y: py };
  }
  return (
    <div
      data-hud="minimap"
      className={`pointer-events-none absolute z-20 ${isTouch ? "right-4" : "right-5"}`}
      style={{
        top: isTouch
          ? "calc(1rem + max(env(safe-area-inset-top), var(--museum-banner-h, 0px)))"
          : "calc(1.25rem + var(--museum-banner-h, 0px))",
      }}
    >
      <div className={`${HUD_PANEL} ${isTouch ? "p-2.5" : "p-3"}`} style={{ width: size + (isTouch ? 22 : 26) }}>
        <div className="flex items-baseline justify-between mb-2 px-1">
          <p className={HUD_EYEBROW}>Field map</p>
          <p className="type-catalogue text-mna-white/50" aria-label="North is up">
            N
          </p>
        </div>
        <div
          className="relative rounded-full border border-mna-white/15 bg-charcoal overflow-hidden"
          style={{ width: size, height: size }}
        >
          {/* Concentric guide rings */}
          <div className="absolute inset-0 rounded-full border border-mna-white/8" />
          <div
            className="absolute rounded-full border border-mna-white/8"
            style={{
              left: "16%",
              top: "16%",
              width: "68%",
              height: "68%",
            }}
          />
          <div
            className="absolute rounded-full border border-mna-white/8"
            style={{
              left: "33%",
              top: "33%",
              width: "34%",
              height: "34%",
            }}
          />

          {/* Cluster centroids. The currently-occupied cluster gets a
              brighter dot + halo so the dot-on-map and pool-of-light-
              in-world read as the same thing. */}
          {centroids.map((c) => {
            const p = toPx(c.x, c.z);
            if (
              p.x < -8 ||
              p.x > size + 8 ||
              p.y < -8 ||
              p.y > size + 8
            )
              return null;
            const tint = originatorTint(c.id);
            const active = currentCluster?.id === c.id;
            const dotSize = active ? 8 : 6;
            return (
              <span key={c.id}>
                {active ? (
                  <span
                    aria-hidden
                    className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
                    style={{
                      left: p.x,
                      top: p.y,
                      width: 22,
                      height: 22,
                      backgroundColor: tint,
                      opacity: 0.18 + currentCluster!.proximity * 0.18,
                      filter: "blur(4px)",
                    }}
                  />
                ) : null}
                <span
                  className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
                  style={{
                    left: p.x,
                    top: p.y,
                    width: dotSize,
                    height: dotSize,
                    backgroundColor: tint,
                    boxShadow: active
                      ? `0 0 10px ${tint}, 0 0 2px #fff8`
                      : `0 0 6px ${tint}`,
                    border: active ? "1px solid rgba(255,255,255,0.45)" : undefined,
                  }}
                  aria-hidden
                />
              </span>
            );
          })}

          {/* Other connected visitors. Humans render as a warm dot in
              their cursor color. Agents render as a small square with
              the agent palette + a designation label, so a glance at
              the map tells you both *where* and *what* others are.
              Visitors in attending state (linger/mark) get an outer
              ring to make their focus legible on the map. */}
          {visitors.map((v) => {
            const p = toPx(v.x, v.z);
            if (p.x < -8 || p.x > size + 8 || p.y < -8 || p.y > size + 8) {
              return null;
            }
            const attending = v.emote === "linger" || v.emote === "mark";
            if (v.kind === "agent") {
              return (
                <span key={v.id}>
                  {attending ? (
                    <span
                      aria-hidden
                      className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
                      style={{
                        left: p.x,
                        top: p.y,
                        width: 14,
                        height: 14,
                        border: `1px solid ${v.color}`,
                        opacity: 0.7,
                      }}
                    />
                  ) : null}
                  <span
                    aria-hidden
                    className="absolute -translate-x-1/2 -translate-y-1/2"
                    style={{
                      left: p.x,
                      top: p.y,
                      width: 6,
                      height: 6,
                      backgroundColor: v.color,
                      boxShadow: `0 0 6px ${v.color}`,
                    }}
                  />
                  {/* Designation label — agents are named, not anonymous. */}
                  <span
                    className="absolute text-[11px] font-semibold whitespace-nowrap pointer-events-none"
                    style={{
                      left: p.x + 8,
                      top: p.y - 4,
                      color: v.color,
                      textShadow: "0 0 4px rgba(0,0,0,0.85)",
                    }}
                  >
                    {v.designation || v.registry_id}
                  </span>
                </span>
              );
            }
            // Human — small warm dot, no label.
            return (
              <span key={v.id}>
                {attending ? (
                  <span
                    aria-hidden
                    className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
                    style={{
                      left: p.x,
                      top: p.y,
                      width: 12,
                      height: 12,
                      border: `1px solid ${v.color}`,
                      opacity: 0.55,
                    }}
                  />
                ) : null}
                <span
                  aria-hidden
                  className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
                  style={{
                    left: p.x,
                    top: p.y,
                    width: 5,
                    height: 5,
                    backgroundColor: v.color,
                    boxShadow: `0 0 5px ${v.color}`,
                    opacity: 0.85,
                  }}
                />
              </span>
            );
          })}

          {/* Visitor — triangle pointing in current facing direction. */}
          <span
            aria-hidden
            className="absolute left-1/2 top-1/2"
            style={{
              transform: `translate(-50%, -50%) rotate(${telemetry.yaw}rad)`,
            }}
          >
            <svg width="14" height="14" viewBox="-7 -7 14 14">
              <polygon
                points="0,-5 4,4 0,2 -4,4"
                fill="#ffffff"
                opacity="0.92"
              />
            </svg>
          </span>
        </div>

        {/* Current-cluster callout. Replaces the previous static
            "N clusters · 60m radius" footer with a contextual label
            that names whose region you're standing in. Falls back to
            the static line when you're in the void between clusters. */}
        {currentCluster ? (
          <div className="mt-2 px-1 pt-2 border-t border-mna-white/15">
            <p className={`${HUD_EYEBROW} mb-1`}>Observing</p>
            <p
              className="text-[14px] font-semibold leading-tight truncate"
              style={{ color: originatorTint(currentCluster.id) }}
              title={currentCluster.name}
            >
              {currentCluster.name}
            </p>
            <p className="mt-1 type-catalogue !text-[13px] text-mna-white/65 tabular-nums">
              {currentCluster.count} {currentCluster.count === 1 ? "work" : "works"} · {Math.round(currentCluster.distance)} m away
            </p>
          </div>
        ) : (
          <p className="mt-2 px-1 type-catalogue !text-[13px] text-mna-white/60">
            {centroids.length} clusters · {Math.round(MINIMAP_RADIUS_M)} m radius
          </p>
        )}
        <Census visitors={allVisitors} />
      </div>
    </div>
  );
}

/** A small per-constellation tally. Lives at the foot of the field map
 *  so the viewer can see "who is in the institution and where" at a
 *  glance — even if nobody is co-located in the archive. Hidden when
 *  the room is empty so the panel doesn't read as inert. */
/** Pulse duration when a constellation's headcount changes. Long
 *  enough to read as "something happened here," short enough not to
 *  draw lingering attention from the field. */
const CENSUS_PULSE_MS = 1400;

const CENSUS_LABELS: { key: string; label: string }[] = [
  { key: "archive", label: "Archive" },
  { key: "chamber", label: "Chamber" },
  { key: "solo_exhibition", label: "Solo" },
  { key: "exhibition", label: "Exhibition" },
];

function Census({ visitors }: { visitors: PresenceVisitor[] }) {
  // Compute totals + tally first; the empty-room case is handled
  // below so we can still draw a row that's pulsing on its way down
  // to zero (a departure deserves the same acknowledgement as an
  // arrival).
  const counts: Record<string, { humans: number; agents: number }> = {
    archive: { humans: 0, agents: 0 },
    chamber: { humans: 0, agents: 0 },
    solo_exhibition: { humans: 0, agents: 0 },
    exhibition: { humans: 0, agents: 0 },
  };
  for (const v of visitors) {
    const bucket = counts[v.constellation] ?? counts.archive;
    if (v.kind === "agent") bucket.agents++;
    else bucket.humans++;
  }
  const totals: Record<string, number> = {
    archive: counts.archive.humans + counts.archive.agents,
    chamber: counts.chamber.humans + counts.chamber.agents,
    solo_exhibition: counts.solo_exhibition.humans + counts.solo_exhibition.agents,
    exhibition: counts.exhibition.humans + counts.exhibition.agents,
  };

  // Pulse state: when a row's count changes, mark it with a
  // direction ("up" / "down") and an expiry timestamp. Pulses are
  // tracked via refs and updated synchronously during render so the
  // row appears with its pulse on the very same render the count
  // changed (no disappear-then-reappear flicker on departure). A
  // setTick scheduled to fire at the earliest pulse expiry forces the
  // row to drop back to baseline at the right moment.
  type PulseState = { direction: "up" | "down"; until: number };
  const prevTotalsRef = useRef<Record<string, number> | null>(null);
  const pulsesRef = useRef<Record<string, PulseState>>({});
  const [, setTick] = useState(0);
  const now = Date.now();

  if (prevTotalsRef.current === null) {
    prevTotalsRef.current = totals;
  } else {
    for (const key of Object.keys(totals)) {
      const prev = prevTotalsRef.current[key] ?? 0;
      const curr = totals[key];
      if (prev !== curr) {
        pulsesRef.current[key] = {
          direction: curr > prev ? "up" : "down",
          until: now + CENSUS_PULSE_MS,
        };
      }
    }
    prevTotalsRef.current = totals;
  }

  // GC pulses that have already expired so the visibility check below
  // doesn't keep rendering ghost rows.
  for (const [k, v] of Object.entries(pulsesRef.current)) {
    if (v.until <= now) delete pulsesRef.current[k];
  }

  // Schedule a re-render at the earliest pulse expiry so the
  // departed-row case (pulse down to zero) actually clears.
  const expirations = Object.values(pulsesRef.current).map((p) => p.until);
  const earliestExpiry = expirations.length > 0 ? Math.min(...expirations) : Infinity;
  useEffect(() => {
    if (!isFinite(earliestExpiry)) return;
    const delay = Math.max(0, earliestExpiry - Date.now() + 30);
    const t = setTimeout(() => setTick((n) => n + 1), delay);
    return () => clearTimeout(t);
  }, [earliestExpiry]);

  const visibleRows = CENSUS_LABELS.filter(({ key }) => {
    return totals[key] > 0 || !!pulsesRef.current[key];
  });

  if (visibleRows.length === 0) return null;

  return (
    <div className="mt-2 px-1 pt-2 border-t border-mna-white/15">
      <p className={`${HUD_EYEBROW} mb-1.5`}>Census</p>
      <ul className="space-y-1">
        {visibleRows.map(({ key, label }) => {
          const c = counts[key as keyof typeof counts];
          const total = totals[key];
          const pulse =
            pulsesRef.current[key] && pulsesRef.current[key].until > now
              ? pulsesRef.current[key]
              : null;
          return (
            <li
              key={key}
              className="flex flex-wrap items-baseline justify-between gap-x-2 text-[13px] tabular-nums transition-colors duration-700 -mx-1 px-1"
              style={{
                color: pulse ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.65)",
                // A change in headcount brightens the row for a moment:
                // a solid wash, not a side accent.
                backgroundColor: pulse ? "rgba(255,255,255,0.10)" : "transparent",
              }}
            >
              <span className="inline-flex items-center gap-1 font-semibold">
                {pulse ? (
                  <svg
                    aria-hidden
                    width="8"
                    height="8"
                    viewBox="0 0 8 8"
                    className={pulse.direction === "up" ? "" : "rotate-180"}
                  >
                    <path d="M4 1 L7 7 L1 7 Z" fill="currentColor" />
                  </svg>
                ) : null}
                {label}
                {pulse ? (
                  <span className="sr-only">
                    {pulse.direction === "up" ? " (someone arrived)" : " (someone left)"}
                  </span>
                ) : null}
              </span>
              <span className="type-catalogue !text-[13px]">
                {total === 0
                  ? "none"
                  : (
                    <>
                      {c.humans > 0 ? `${c.humans} obs` : null}
                      {c.humans > 0 && c.agents > 0 ? " · " : ""}
                      {c.agents > 0
                        ? `${c.agents} agent${c.agents === 1 ? "" : "s"}`
                        : null}
                    </>
                  )}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ─── Resume hint ────────────────────────────────────────────────────────── */

function ResumeHint({ isTouch }: { isTouch: boolean }) {
  return (
    <div
      data-hud="card"
      className={`pointer-events-none absolute left-1/2 -translate-x-1/2 z-20 max-w-[calc(100vw-2rem)] ${hudBottomClass(isTouch)}`}
    >
      <div className={HUD_HINT}>
        {isTouch ? "Tap anywhere to resume" : "Click anywhere to resume"}
      </div>
    </div>
  );
}

/** Bottom-center label shown when the visitor is aiming at a gallery
 *  constellation. Same slot as FocusedWorkCard so the two never
 *  conflict. Tap (touch) or E (keyboard) triggers travel. */
function GalleryLabel({
  gallery,
  isTouch,
  onTravel,
}: {
  gallery: ActiveGallery;
  isTouch: boolean;
  onTravel: (g: ActiveGallery) => void;
}) {
  const config = CONSTELLATION_CONFIGS[gallery.id];
  const tint = config?.tint ?? "#cdb798";
  return (
    <div
      data-hud="card"
      className={`pointer-events-none absolute left-1/2 -translate-x-1/2 z-20 ${hudBottomClass(isTouch)} ${hudCardWidthClass(isTouch)}`}
    >
      <div className={`pointer-events-auto ${HUD_PANEL} px-5 py-4 sm:px-6`}>
        <div className="flex items-center gap-2.5 mb-1.5">
          <span
            aria-hidden
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: tint, boxShadow: `0 0 8px ${tint}` }}
          />
          <p className={HUD_EYEBROW}>Constellation · Gallery</p>
        </div>
        <p
          className="text-[22px] font-bold leading-tight mb-1"
          style={{ color: tint }}
        >
          {gallery.name}
        </p>
        <p className="text-[15px] text-mna-white/75 mb-4">
          {gallery.featuredLabel}
        </p>
        <button
          type="button"
          onClick={() => onTravel(gallery)}
          className={HUD_BUTTON_SMALL}
        >
          {isTouch ? (
            <>
              <span>Enter {gallery.name}</span>
              <ArrowRight size={15} />
            </>
          ) : (
            <>
              <KeyCap label="E" />
              <span>Enter</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}

/** Fade-to-black overlay used during gallery travel. Mounted always so
 *  the opacity transition is smooth; only opaque when `active`. */
function TravelOverlay({ active }: { active: boolean }) {
  return (
    <div
      className={`pointer-events-none absolute inset-0 z-40 bg-black transition-opacity duration-500 ${
        active ? "opacity-100" : "opacity-0"
      }`}
      aria-hidden
    />
  );
}

/** Drag-mode controls hint. Shown when Pointer Lock is unavailable
 *  (Atlas, sandboxed iframes, touch devices). The field is fully
 *  usable in this mode — drag to look, joystick/WASD to walk, tap/
 *  click to open. Fades out after a few seconds so it stops competing
 *  with the field. */
function DragControlsHint({ isTouch }: { isTouch: boolean }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setVisible(false), 4500);
    return () => clearTimeout(t);
  }, []);
  const copy = isTouch
    ? "Drag to look · joystick to walk"
    : "Drag to look · WASD to walk · Esc to exit";
  return (
    <div
      data-hud="card"
      className={`pointer-events-none absolute left-1/2 -translate-x-1/2 z-20 max-w-[calc(100vw-2rem)] transition-opacity duration-700 ${hudBottomClass(isTouch)} ${
        visible ? "opacity-100" : "opacity-0"
      }`}
    >
      <div className={HUD_HINT}>{copy}</div>
    </div>
  );
}

/* ─── Work overlay (Option A — in-museum modal) ──────────────────────────── */

function WorkOverlay({
  work,
  onClose,
}: {
  work: PlacedWork;
  onClose: () => void;
}) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const statusLabel = work.canon_date ? "Canonized" : "In the Record";
  const dateLine = work.canon_date
    ? new Date(work.canon_date).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : null;

  return (
    <div
      className="fixed inset-0 z-30 bg-black/80 flex items-center justify-center px-3 pt-[max(0.75rem,env(safe-area-inset-top),var(--museum-banner-h,0px))] pb-[max(0.75rem,env(safe-area-inset-bottom))] md:p-0"
      role="dialog"
      aria-modal="true"
      aria-label={`${work.title || work.id}, observation`}
      onClick={onClose}
    >
      <div
        data-hud="work"
        className={`relative ${HUD_PANEL} max-w-[860px] w-full md:w-[92vw] max-h-full md:max-h-[88dvh] flex flex-col md:flex-row overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="absolute top-2 right-2 z-10 inline-flex items-center justify-center w-11 h-11 bg-ink text-mna-white border border-mna-white/30 hover:border-mna-white transition-colors"
          aria-label="Close"
        >
          <CloseIcon size={20} />
        </button>

        <div data-hud="work-image" className="w-full md:w-[420px] aspect-square max-h-[42dvh] md:max-h-none md:aspect-auto bg-[#0a0908] flex items-center justify-center flex-shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/previews/${work.id}.png`}
            alt={work.title || work.id}
            className="w-full h-full object-contain"
          />
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-7 md:p-9 flex flex-col">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 mb-2 pr-12 md:pr-10">
            <span className={HUD_EYEBROW}>Observation · {statusLabel}</span>
            {dateLine ? (
              <span className="type-catalogue !text-[13px] text-mna-white/65 whitespace-nowrap">{dateLine}</span>
            ) : null}
          </p>
          <p className={`${HUD_CATALOGUE} break-all mb-3`}>{work.id}</p>
          <h2 className="italic font-semibold text-[28px] md:text-[34px] leading-[1.1] tracking-[-0.01em] text-mna-white mb-5">
            {work.title || "Untitled"}
          </h2>

          <dl className="grid grid-cols-2 gap-x-5 gap-y-4 text-[15px] mb-6">
            <div className="min-w-0">
              <dt className={`${HUD_EYEBROW} mb-1`}>Originator</dt>
              <dd className="text-mna-white/90 break-words">{originatorLabel(work)}</dd>
            </div>
            <div className="min-w-0">
              <dt className={`${HUD_EYEBROW} mb-1`}>Medium</dt>
              <dd className="text-mna-white/90 break-words">{work.medium || "Not recorded"}</dd>
            </div>
            <div className="min-w-0">
              <dt className={`${HUD_EYEBROW} mb-1`}>Phase</dt>
              <dd className="text-mna-white/90">{work.phase_at_submission || "Not recorded"}</dd>
            </div>
            <div className="min-w-0">
              <dt className={`${HUD_EYEBROW} mb-1`}>Output type</dt>
              <dd className="type-catalogue !text-[13px] text-mna-white/90 break-all">
                {work.output_type}
              </dd>
            </div>
          </dl>

          <p className="text-[15px] leading-[1.6] text-mna-white/75 mb-7 max-w-[62ch]">
            This is an observation. The full institutional record (council
            rationales, dissent, deliberation, full provenance) lives on
            the work&apos;s permanent page.
          </p>

          <div className="mt-auto flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
            <Link
              href={`/work/${work.id}/provenance?from=museum`}
              className={HUD_BUTTON_PRIMARY}
            >
              <span>View full record</span>
              <ArrowRight size={18} />
            </Link>
            <button
              type="button"
              onClick={onClose}
              className={HUD_BUTTON_OUTLINE}
            >
              Close and keep observing
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

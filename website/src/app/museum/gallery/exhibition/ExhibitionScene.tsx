"use client";

/**
 * Exhibition Hall — themed group exhibition. Multiple originators,
 * works selected around a curatorial argument. Spatial reading: works
 * arranged in concentric arcs that cradle the visitor's view, with
 * the curatorial statement on a central plinth at the convergence
 * point. Visitor enters from the front and walks toward the arcs.
 *
 * Sky shows the Archive vesica overhead (way home) plus the other
 * active galleries' constellations in their respective sky positions.
 * Gazing at any constellation surfaces a press-R prompt.
 */

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  Html,
  MeshReflectorMaterial,
  PointerLockControls,
  Stars,
} from "@react-three/drei";
import {
  EffectComposer,
  Bloom,
  Vignette,
} from "@react-three/postprocessing";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import Link from "@/components/Link";
import { ArrowLeft, ArrowRight } from "@/components/ui/Icons";
import {
  HUD_PANEL,
  HUD_EYEBROW,
  HUD_BUTTON_PRIMARY,
  HUD_BUTTON_SMALL,
  HUD_HINT,
  HUD_TOP_PANEL_TOUCH_WIDTH,
  hudBottomClass,
  originatorDisplay,
} from "../../hud-styles";
import { useRouter } from "next/navigation";
import {
  Constellation,
  DragLook,
  Movement,
  VirtualJoystick,
  useDownsampledTexture,
  OtherVisitors,
  PositionPublisher,
  Telemetry,
} from "../../MuseumField";
import { useGalleryPresence } from "@/lib/use-museum-presence";
import ConstellationNavPanel from "@/components/museum/ConstellationNavPanel";
import { GalleryMinimap } from "@/components/museum/GalleryMinimap";
import {
  CONSTELLATION_CONFIGS,
  vesicaPiscisStars,
  VESICA_EDGES,
  VESICA_MAGNITUDES,
  pillarStars,
  PILLAR_EDGES,
  PILLAR_MAGNITUDES,
  constellationStars,
} from "@/lib/gallery-constellations";
import type { ExhibitionWork } from "./page";

interface ExhibitionSceneProps {
  title: string | null;
  rationale: string | null;
  works: ExhibitionWork[];
}

const EYE_HEIGHT = 1.7;
const CAMERA_START_Z = 8; // visitor spawns just outside the suspended cluster, looking in

type PLCHandle = { lock: () => void; unlock: () => void } | null;

interface NavTarget {
  id: string;
  label: string;
  name: string;
  tint?: string;
  isReturn?: boolean;
  route: string;
}

export default function ExhibitionScene({
  title,
  rationale,
  works,
}: ExhibitionSceneProps) {
  const [started, setStarted] = useState(false);
  const [locked, setLocked] = useState(false);
  const [pointerLockFailed, setPointerLockFailed] = useState(false);
  const [isTouch, setIsTouch] = useState(false);
  const [aimedTarget, setAimedTarget] = useState<NavTarget | null>(null);
  const router = useRouter();

  useEffect(() => {
    setIsTouch(window.matchMedia("(pointer: coarse)").matches);
  }, []);

  const controlsRef = useRef<PLCHandle>(null);
  const lockedRef = useRef(false);
  const pointerLockFailedRef = useRef(false);
  const aimedTargetRef = useRef<NavTarget | null>(null);
  useEffect(() => {
    lockedRef.current = locked;
  }, [locked]);
  useEffect(() => {
    pointerLockFailedRef.current = pointerLockFailed;
  }, [pointerLockFailed]);
  useEffect(() => {
    aimedTargetRef.current = aimedTarget;
  }, [aimedTarget]);

  const joystickRef = useRef({ forward: 0, strafe: 0 });
  const telemetryRef = useRef({ x: 0, z: CAMERA_START_Z, yaw: 0 });

  // Realtime presence — scoped to the exhibition constellation.
  const presenceHost = process.env.NEXT_PUBLIC_PARTY_HOST ?? null;
  const { others, speeches, publish } = useGalleryPresence(presenceHost, "exhibition");

  function handleBegin() {
    setStarted(true);
    try {
      controlsRef.current?.lock();
    } catch {
      setPointerLockFailed(true);
      return;
    }
    window.setTimeout(() => {
      if (!document.pointerLockElement) {
        setPointerLockFailed(true);
      }
    }, 700);
  }

  function handleCanvasMaybeRelock() {
    if (!started) return;
    if (lockedRef.current) return;
    if (pointerLockFailedRef.current) return;
    try {
      controlsRef.current?.lock();
    } catch {
      setPointerLockFailed(true);
    }
  }

  useEffect(() => {
    function onErr() {
      setPointerLockFailed(true);
    }
    document.addEventListener("pointerlockerror", onErr);
    return () => document.removeEventListener("pointerlockerror", onErr);
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (document.pointerLockElement) return;
        router.push("/museum");
        return;
      }
      if (e.key === "e" || e.key === "E") {
        const target = aimedTargetRef.current;
        if (target) router.push(target.route);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  return (
    <div className="fixed inset-0 bg-black">
      <div
        className="absolute inset-0 select-none"
        style={{ touchAction: "none" }}
        onClick={handleCanvasMaybeRelock}
      >
        <Canvas
          camera={{
            fov: 60,
            near: 0.1,
            far: 300,
            position: [0, EYE_HEIGHT, CAMERA_START_Z],
          }}
          dpr={isTouch ? 1 : [1, 1.5]}
          gl={{ antialias: true, powerPreference: "high-performance" }}
          onCreated={({ gl }) => {
            const onLost = (e: Event) => {
              e.preventDefault();
              setTimeout(() => window.location.reload(), 80);
            };
            gl.domElement.addEventListener("webglcontextlost", onLost);
          }}
        >
          <ExhibitionInterior
            title={title}
            rationale={rationale}
            works={works}
            onAim={setAimedTarget}
          />
          {started ? <OtherVisitors others={others} speeches={speeches} /> : null}
          <PositionPublisher publish={publish} />
          <Telemetry telemetryRef={telemetryRef} />
          <PointerLockControls
            ref={(r) => {
              controlsRef.current = r as PLCHandle;
            }}
            onLock={() => setLocked(true)}
            onUnlock={() => setLocked(false)}
          />
          <DragLook
            enabled={pointerLockFailed && started}
            isTouch={isTouch}
          />
          <Movement
            enabled={locked || (pointerLockFailed && started)}
            joystickRef={joystickRef}
          />

          <EffectComposer>
            <Bloom
              luminanceThreshold={0.35}
              luminanceSmoothing={0.9}
              intensity={0.85}
            />
            <Vignette eskil={false} offset={0.55} darkness={0.22} />
          </EffectComposer>
        </Canvas>
      </div>

      {!started ? (
        <ExhibitionEntry
          onEnter={handleBegin}
          isTouch={isTouch}
          title={title}
          workCount={works.length}
          hasWorks={works.length > 0}
        />
      ) : null}

      {started ? (
        <ExhibitionHUD
          title={title}
          workCount={works.length}
          locked={locked}
          pointerLockFailed={pointerLockFailed}
          othersPresent={others.length}
          isTouch={isTouch}
        />
      ) : null}

      {started ? (
        <GalleryMinimap
          telemetryRef={telemetryRef}
          others={others}
          galleryName="Exhibition"
          isTouch={isTouch}
        />
      ) : null}

      {started && (locked || pointerLockFailed) ? <Reticle /> : null}
      {started && !locked && !pointerLockFailed ? <ResumeHint isTouch={isTouch} /> : null}

      {/* Lower-third nav panel — matches the field's GalleryLabel.
          Appears when the visitor is gazing at any cross-sky
          constellation (Archive vesica, Solo pillar, Chamber). E
          navigates to the aimed target. */}
      {started && aimedTarget && (locked || pointerLockFailed) ? (
        <ConstellationNavPanel
          target={{
            id: aimedTarget.id,
            name: aimedTarget.name,
            tint: aimedTarget.tint,
            isReturn: aimedTarget.isReturn,
            route: aimedTarget.route,
          }}
          isTouch={isTouch}
          onActivate={() => router.push(aimedTarget.route)}
        />
      ) : null}

      {isTouch && started ? (
        <VirtualJoystick joystickRef={joystickRef} />
      ) : null}
    </div>
  );
}

/* ─── Scene interior ────────────────────────────────────────────────────── */

function ExhibitionInterior({
  title,
  rationale,
  works,
  onAim,
}: {
  title: string | null;
  rationale: string | null;
  works: ExhibitionWork[];
  onAim: (t: NavTarget | null) => void;
}) {
  const archiveConfig = CONSTELLATION_CONFIGS.archive;
  const archiveStars = useMemo(
    () =>
      vesicaPiscisStars(
        archiveConfig.direction.yaw,
        archiveConfig.direction.altitude,
        archiveConfig.distance,
        16,
        12,
      ),
    [archiveConfig],
  );

  // Solo Exhibition pillar — visible in its field-relative direction.
  // Override to a different yaw so it doesn't visually collide with
  // Archive overhead.
  const soloConfig = useMemo(
    () => ({
      ...CONSTELLATION_CONFIGS.solo_exhibition,
      direction: { yaw: 2.0, altitude: 0.35 },
    }),
    [],
  );
  const soloStars = useMemo(
    () =>
      pillarStars(
        soloConfig.direction.yaw,
        soloConfig.direction.altitude,
        soloConfig.distance,
        14,
      ),
    [soloConfig],
  );

  // Chamber constellation — back-left of the visitor.
  const chamberConfig = useMemo(
    () => ({
      ...CONSTELLATION_CONFIGS.chamber,
      direction: { yaw: -1.8, altitude: 0.35 },
    }),
    [],
  );
  const chamberStars = useMemo(
    () => constellationStars(chamberConfig, 5, "chamber"),
    [chamberConfig],
  );

  // Distribute works across 2 concentric arcs around a point in front
  // of the visitor. Front arc gets ceil(N/2), back gets floor(N/2).
  // Each arc spans up to 110° (works fan around the convergence).
  const arcPlacements = useMemo(() => computeArcPlacements(works), [works]);

  return (
    <>
      <color attach="background" args={["#06050a"]} />
      <fog attach="fog" args={["#06050a", 50, 240]} />

      <ambientLight intensity={0.32} color="#cdd2dc" />
      <directionalLight
        position={[40, 30, 10]}
        intensity={0.6}
        color="#d8c4a0"
      />
      <directionalLight
        position={[-30, 20, -25]}
        intensity={0.3}
        color="#8aa0bc"
      />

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

      {/* Archive — way home, overhead. */}
      <Constellation
        name="The Archive"
        config={archiveConfig}
        stars={archiveStars}
        edges={VESICA_EDGES}
        magnitudes={VESICA_MAGNITUDES}
        starSize={0.3}
        haloFactor={2.2}
        lineOpacity={0.45}
      />

      {/* Solo pillar — visible to the back-right. */}
      <Constellation
        name="Solo Exhibition Hall"
        config={soloConfig}
        stars={soloStars}
        edges={PILLAR_EDGES}
        magnitudes={PILLAR_MAGNITUDES}
        starSize={0.32}
        haloFactor={2.4}
        lineOpacity={0.4}
      />

      {/* Chamber — back-left, procedural until it gets its own asterism. */}
      <Constellation
        name="The Chamber"
        config={chamberConfig}
        stars={chamberStars}
        starSize={0.35}
        haloFactor={2.4}
      />

      <ConstellationGazeRouter
        archiveStars={archiveStars}
        soloStars={soloStars}
        chamberStars={chamberStars}
        onAim={onAim}
      />

      {/* Reflective floor — same as other galleries. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[260, 260]} />
        <MeshReflectorMaterial
          blur={[80, 20]}
          resolution={256}
          mixBlur={1.4}
          mixStrength={0.85}
          mirror={0.4}
          roughness={0.92}
          depthScale={0.5}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.2}
          color="#0a0808"
          metalness={0.22}
        />
      </mesh>

      {/* Glowing vertical axis — the institutional column. Marks the
          centre of the suspended composition without occluding the
          works. Title + rationale anchor as a billboarded overlay
          (renders in 2D space, always faces the visitor regardless
          of where they walk). */}
      <CentralAxis />
      {title ? (
        <CentralTitle title={title} rationale={rationale} />
      ) : null}

      {/* The works themselves, suspended in 3D around the visitor. */}
      {arcPlacements.map((p) => (
        <ArcWork
          key={p.work.id}
          work={p.work}
          position={p.position}
          theta={p.theta}
        />
      ))}
    </>
  );
}

/* ─── Suspended-constellation placement ─────────────────────────────────── */

interface ArcPlacement {
  work: ExhibitionWork;
  position: [number, number, number];
  /** Angle around the visitor (from -Z, clockwise). The work's plane
   *  rotation derives from this so the work faces the visitor. */
  theta: number;
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // 137.508°

function computeArcPlacements(works: ExhibitionWork[]): ArcPlacement[] {
  if (works.length === 0) return [];

  // Suspended constellation: works float around the visitor at the
  // centre, distributed at varying heights, radii, and angles. The
  // golden-angle stride avoids any grid pattern from any vantage —
  // visitor never sees aligned columns or rows; everything feels
  // organically scattered through the space.
  //
  // Heights and radii alternate through small banks so the
  // composition reads layered and dimensional rather than flat.
  // Larger, deliberately uneven radii so works occupy real depth in
  // the room rather than clustering near the centre. Visitor walks
  // forward to engage rather than spawning inside the cluster.
  const radiusBank = [11, 16, 13, 18, 14, 20, 12];
  const heightBank = [2.2, 3.6, 5.2, 4.4, 3.0, 5.8];

  return works.map((work, i) => {
    const theta = (i * GOLDEN_ANGLE) % (Math.PI * 2);
    const radius = radiusBank[i % radiusBank.length];
    const height = heightBank[i % heightBank.length];
    // theta measured from -Z, clockwise around the visitor.
    const x = Math.sin(theta) * radius;
    const z = -Math.cos(theta) * radius;
    return {
      work,
      position: [x, height, z],
      theta,
    };
  });
}

/* ─── A single work mounted in the arc ──────────────────────────────────── */

const WORK_PLANE_SIZE = 2.8;

function ArcWork({
  work,
  position,
  theta,
}: {
  work: ExhibitionWork;
  position: [number, number, number];
  /** Angle around the visitor (0 = -Z, clockwise). Plane normal is
   *  rotated by -theta so it points back at the visitor at origin. */
  theta: number;
}) {
  const texture = useDownsampledTexture(`/previews/${work.id}.png`, 512);
  // Visitor stands at the rotunda centre; works face inward.
  const rotY = -theta;
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh position={[0, 0, -0.02]}>
        <planeGeometry args={[WORK_PLANE_SIZE + 0.4, WORK_PLANE_SIZE + 0.4]} />
        <meshStandardMaterial
          color="#0c0a09"
          roughness={0.95}
          metalness={0.05}
        />
      </mesh>
      <mesh>
        <planeGeometry args={[WORK_PLANE_SIZE, WORK_PLANE_SIZE]} />
        {texture ? (
          <meshBasicMaterial map={texture} toneMapped={false} />
        ) : (
          <meshStandardMaterial color="#1a1612" roughness={0.9} />
        )}
      </mesh>
      {/* Billboarded label (no `transform`) — DOM follows the work in
          3D but always faces the camera, so text reads correctly from
          any vantage as the visitor turns. */}
      <Html
        position={[0, -WORK_PLANE_SIZE / 2 - 0.4, 0]}
        center
        zIndexRange={[10, 0]}
        style={{ pointerEvents: "none" }}
      >
        <div
          className="select-none whitespace-nowrap"
          style={{
            color: "#e8e4dc",
            opacity: 0.92,
            textAlign: "center",
            textShadow: "0 0 6px rgba(0,0,0,0.85)",
          }}
        >
          <div className="type-catalogue" style={{ fontSize: "12px", marginBottom: 3 }}>
            {work.id}
          </div>
          {work.title ? (
            <div className="italic" style={{ fontSize: "15px", marginBottom: 3 }}>
              {work.title}
            </div>
          ) : null}
          {work.originator_name ? (
            <div style={{ fontSize: "13px", opacity: 0.7 }}>
              {originatorDisplay(work.originator_name, work.originator_id)}
            </div>
          ) : null}
        </div>
      </Html>
    </group>
  );
}

/* ─── Central institutional axis + billboarded title ────────────────────── */

/** A single glowing vertical line rising from the floor at the centre
 *  of the suspended composition. Marks the institutional vantage and
 *  threads visually through the constellation of works without
 *  occluding any of them. Tinted to the Exhibition Hall's lavender. */
function CentralAxis() {
  return (
    <>
      {/* Low platform ring on the floor. */}
      <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.2, 1.35, 64]} />
        <meshBasicMaterial
          color="#c8b8d8"
          transparent
          opacity={0.45}
          toneMapped={false}
        />
      </mesh>
      {/* The rising line. Thin glowing column from floor to ceiling
          of the visible volume — reads as the institution's spine. */}
      <mesh position={[0, 4.5, 0]}>
        <cylinderGeometry args={[0.025, 0.025, 9, 12]} />
        <meshBasicMaterial
          color="#c8b8d8"
          transparent
          opacity={0.45}
          toneMapped={false}
        />
      </mesh>
    </>
  );
}

function CentralTitle({
  title,
  rationale,
}: {
  title: string;
  rationale: string | null;
}) {
  // Billboarded — always faces the visitor regardless of where they
  // walk around the column. Anchored above standing eye level so it
  // sits visually distinct from the works.
  return (
    <Html
      position={[0, 7.6, 0]}
      center
      zIndexRange={[10, 0]}
      style={{ pointerEvents: "none" }}
    >
      <div
        className="select-none text-center"
        style={{
          color: "#e8e4dc",
          width: 360,
          textShadow: "0 0 10px rgba(0,0,0,0.9)",
        }}
      >
        <p className="type-eyebrow" style={{ opacity: 0.65, marginBottom: 8 }}>
          Themed exhibition
        </p>
        <p
          className="italic font-semibold"
          style={{ fontSize: "24px", lineHeight: 1.15, marginBottom: 10 }}
        >
          {title}
        </p>
        {rationale ? (
          <p
            style={{
              fontSize: "14px",
              lineHeight: 1.55,
              opacity: 0.8,
              marginTop: 6,
            }}
          >
            {truncate(rationale, 220)}
          </p>
        ) : null}
      </div>
    </Html>
  );
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max - 1).trimEnd() + "…";
}

/* ─── Gaze-routing for the navigation constellations ─────────────────────── */

function ConstellationGazeRouter({
  archiveStars,
  soloStars,
  chamberStars,
  onAim,
}: {
  archiveStars: { position: [number, number, number] }[];
  soloStars: { position: [number, number, number] }[];
  chamberStars: { position: [number, number, number] }[];
  onAim: (t: NavTarget | null) => void;
}) {
  const { camera } = useThree();
  const projected = useRef(new THREE.Vector3());
  const lastAimedId = useRef<string | null>(null);

  const groups = useMemo(() => {
    return [
      {
        target: {
          id: "archive",
          label: "Press E to return",
          name: "The Archive",
          tint: CONSTELLATION_CONFIGS.archive.tint,
          isReturn: true,
          route: "/museum",
        } satisfies NavTarget,
        stars: archiveStars,
      },
      {
        target: {
          id: "solo",
          label: "Press E for Solo Exhibition",
          name: "Solo Exhibition Hall",
          tint: CONSTELLATION_CONFIGS.solo_exhibition.tint,
          route: "/museum/gallery/solo",
        } satisfies NavTarget,
        stars: soloStars,
      },
      {
        target: {
          id: "chamber",
          label: "Press E for The Chamber",
          name: "The Chamber",
          tint: CONSTELLATION_CONFIGS.chamber.tint,
          route: "/museum/gallery/chamber",
        } satisfies NavTarget,
        stars: chamberStars,
      },
    ];
  }, [archiveStars, soloStars, chamberStars]);

  useFrame(() => {
    const AIM_THRESH_SQ = 0.12 * 0.12;
    let best: NavTarget | null = null;
    let bestDist = AIM_THRESH_SQ;
    for (const g of groups) {
      for (const s of g.stars) {
        projected.current.set(s.position[0], s.position[1], s.position[2]);
        projected.current.project(camera);
        if (projected.current.z >= 1) continue;
        const d =
          projected.current.x * projected.current.x +
          projected.current.y * projected.current.y;
        if (d < bestDist) {
          bestDist = d;
          best = g.target;
        }
      }
    }
    const id = best?.id ?? null;
    if (id !== lastAimedId.current) {
      lastAimedId.current = id;
      onAim(best);
    }
  });

  // The visible navigation affordance is now a DOM panel rendered
  // outside the Canvas (see <ConstellationNavPanel/> in the scene
  // chrome). This component only tracks aim and pushes it up.
  return null;
}

/* ─── HUD + entry overlay + chrome ───────────────────────────────────────── */

function ExhibitionHUD({
  title,
  workCount,
  locked,
  pointerLockFailed,
  othersPresent,
  isTouch,
}: {
  title: string | null;
  workCount: number;
  locked: boolean;
  pointerLockFailed: boolean;
  othersPresent: number;
  isTouch: boolean;
}) {
  const hint = locked
    ? "Mouse to look · WASD to walk · E to enter a constellation"
    : pointerLockFailed
      ? isTouch
        ? "Drag to look · joystick to walk"
        : "Drag to look · WASD to walk · Esc returns to the Archive"
      : isTouch
        ? "Tap to resume"
        : "Click to resume · Esc returns to the Archive";
  return (
    <div
      className={`absolute left-4 z-20 pointer-events-none ${isTouch ? HUD_TOP_PANEL_TOUCH_WIDTH : "w-[320px]"}`}
      style={{ top: "calc(1rem + env(safe-area-inset-top))" }}
    >
      <div className={`${HUD_PANEL} px-4 py-3 sm:px-5 sm:py-4`}>
        <p className={`${HUD_EYEBROW} mb-1`}>Gallery</p>
        <p className="text-[17px] sm:text-[20px] font-bold leading-tight text-mna-white mb-2">
          Exhibition Hall
        </p>
        <div className="pt-2 border-t border-mna-white/15 space-y-1">
          <p className={HUD_EYEBROW}>Current exhibition</p>
          <p className="text-[15px] italic text-mna-white break-words">
            {title ?? "Untitled exhibition"}
          </p>
          <p className="type-catalogue !text-[13px] text-mna-white/65">
            {workCount} {workCount === 1 ? "work" : "works"}
          </p>
          {othersPresent > 0 ? (
            <p className="text-[14px] text-mna-white/75">
              {othersPresent} other{othersPresent === 1 ? "" : "s"} in the hall
            </p>
          ) : null}
        </div>
        <div className="pointer-events-auto mt-3">
          <Link href="/museum" className={HUD_BUTTON_SMALL}>
            <ArrowLeft size={15} />
            {isTouch ? "Archive" : "Return to the Archive"}
          </Link>
        </div>
        {isTouch ? null : (
          <p className="text-[13px] leading-snug text-mna-white/60 mt-3">{hint}</p>
        )}
      </div>
    </div>
  );
}

function ExhibitionEntry({
  onEnter,
  isTouch,
  title,
  workCount,
  hasWorks,
}: {
  onEnter: () => void;
  isTouch: boolean;
  title: string | null;
  workCount: number;
  hasWorks: boolean;
}) {
  return (
    <div className="absolute inset-0 z-20 overflow-y-auto text-mna-white">
      <div
        className="min-h-full flex flex-col items-center justify-center px-4 sm:px-5"
        style={{
          paddingTop: "calc(1.25rem + env(safe-area-inset-top))",
          paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))",
        }}
      >
        <div className={`${HUD_PANEL} px-6 sm:px-9 py-7 sm:py-9 max-w-[520px] w-full text-left`}>
          <p className={`${HUD_EYEBROW} mb-3`}>Exhibition Hall</p>
          <h1 className="text-[34px] sm:text-[44px] font-bold italic leading-[1.05] tracking-[-0.02em] text-mna-white mb-3 break-words">
            {title ?? "Themed Exhibition"}
          </h1>
          <p className="type-catalogue !text-[13px] text-mna-white/65 mb-6">
            {workCount} {workCount === 1 ? "work" : "works"}
          </p>
          {hasWorks ? (
            <button
              type="button"
              onClick={onEnter}
              className={`${HUD_BUTTON_PRIMARY} w-full sm:w-auto`}
            >
              <span>Enter the Hall</span>
              <ArrowRight size={18} />
            </button>
          ) : (
            <p className="text-[16px] text-mna-white/70">
              The Curator has not designated an exhibition yet.
            </p>
          )}
          <p className="text-[15px] text-mna-white/65 mt-6 pt-5 border-t border-mna-white/20">
            {isTouch
              ? "Drag to look · joystick to walk"
              : "WASD to walk · mouse to look · Esc returns to the Archive"}
          </p>
          <Link
            href="/museum"
            className="mt-4 inline-flex items-center gap-2 py-2 text-[16px] font-medium text-mna-white/80 hover:text-mna-white transition-colors"
          >
            <ArrowLeft size={16} />
            Return to the Archive
          </Link>
        </div>
      </div>
    </div>
  );
}

/* ─── Reticle + resume hint ─────────────────────────────────────────────── */

function Reticle() {
  return (
    <div
      className="absolute inset-0 flex items-center justify-center pointer-events-none"
      aria-hidden
    >
      <div
        style={{
          width: 6,
          height: 6,
          borderRadius: 99,
          background: "rgba(232,228,220,0.5)",
          boxShadow: "0 0 4px rgba(0,0,0,0.85)",
        }}
      />
    </div>
  );
}

function ResumeHint({ isTouch }: { isTouch: boolean }) {
  return (
    <div className={`pointer-events-none absolute left-1/2 -translate-x-1/2 z-20 max-w-[calc(100vw-2rem)] ${hudBottomClass(isTouch)}`}>
      <div className={HUD_HINT}>
        {isTouch ? "Tap anywhere to resume" : "Click anywhere to resume"}
      </div>
    </div>
  );
}

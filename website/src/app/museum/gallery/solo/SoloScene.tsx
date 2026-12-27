"use client";

/**
 * Solo Exhibition Hall — one originator's body of canon work shown
 * in a procession down a quiet corridor. The featured originator is
 * the subject of the latest FEATURE_SOLO / FEATURE_SOLO_EXHIBITION
 * curatorial decision; works are displayed in the order the decision
 * recorded them.
 *
 * Visually: same cosmos as the Chamber and the field — two-layer
 * Stars, warm/cool directionals, reflective floor, EffectComposer for
 * bloom. The corridor is intentionally simple — no walls, just a
 * floor + the works floating at eye level on alternating sides — so
 * the visitor's attention stays on the works themselves.
 *
 * Sky has three constellations: the Archive overhead (vesica, the
 * way home), and the Chamber's gallery constellation in its sky
 * direction. Gazing at any of them surfaces a "Press R" prompt; R
 * navigates to whatever the visitor is currently aimed at, defaulting
 * to /museum (the Archive) when nothing is aimed.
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
  constellationStars,
  arrowStars,
  ARROW_EDGES,
  ARROW_MAGNITUDES,
} from "@/lib/gallery-constellations";
import type { SoloWork } from "./page";

interface SoloSceneProps {
  originatorId: string | null;
  originatorName: string | null;
  exhibitionTitle: string | null;
  works: SoloWork[];
}

const EYE_HEIGHT = 1.7;
const CAMERA_START_Z = 0.1; // start at the rotunda's centre, looking -Z
const ROTUNDA_RADIUS = 12; // distance from centre to each work, in metres
const WORK_PLANE_SIZE = 3.2; // metres — each work plane
const WORK_HEIGHT_Y = 2.6;  // y-position of work centre

type PLCHandle = { lock: () => void; unlock: () => void } | null;

export default function SoloScene({
  originatorId,
  originatorName,
  exhibitionTitle,
  works,
}: SoloSceneProps) {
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

  // Realtime presence — scoped to the solo_exhibition constellation.
  const presenceHost = process.env.NEXT_PUBLIC_PARTY_HOST ?? null;
  const { others, speeches, publish } = useGalleryPresence(presenceHost, "solo_exhibition");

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

  // Navigation keys. Escape leaves the hall when unlocked. R navigates
  // to the currently-aimed-at constellation if any, otherwise the
  // Archive (matches the chamber's pattern + the visitor's habit).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (document.pointerLockElement) return; // browser releases lock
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
          <SoloSceneInterior works={works} onAim={setAimedTarget} />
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
        <SoloEntry
          onEnter={handleBegin}
          isTouch={isTouch}
          originatorName={originatorName}
          exhibitionTitle={exhibitionTitle}
          workCount={works.length}
          hasWorks={works.length > 0}
        />
      ) : null}

      {started ? (
        <SoloHUD
          originatorId={originatorId}
          originatorName={originatorName}
          exhibitionTitle={exhibitionTitle}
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
          galleryName="Solo Hall"
          isTouch={isTouch}
        />
      ) : null}

      {started && (locked || pointerLockFailed) ? <Reticle /> : null}
      {started && !locked && !pointerLockFailed ? <ResumeHint isTouch={isTouch} /> : null}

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

/* ─── Navigation target (which constellation the visitor is aiming at) ── */

interface NavTarget {
  id: string;
  label: string;
  name: string;
  tint?: string;
  isReturn?: boolean;
  route: string;
}

/* ─── Scene interior ────────────────────────────────────────────────────── */

function SoloSceneInterior({
  works,
  onAim,
}: {
  works: SoloWork[];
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

  // Chamber's constellation — visible from the Solo Hall, but
  // repositioned to a different sky direction than the field's view.
  // The field's chamber config sits at yaw 0 (due-north of the
  // field's centre), which from inside the Solo Hall would collide
  // visually with the Archive vesica (also at yaw 0). Place it
  // back-right of the visitor so the two constellations occupy
  // genuinely distinct parts of the sky.
  const chamberConfig = useMemo(
    () => ({
      ...CONSTELLATION_CONFIGS.chamber,
      direction: { yaw: 1.7, altitude: 0.35 },
    }),
    [],
  );
  const chamberStars = useMemo(
    () => constellationStars(chamberConfig, 5, "chamber"),
    [chamberConfig],
  );

  // Exhibition Hall ring — visible in its field-relative direction
  // (yaw 4.7 / W), still distinct from chamber (back-right) and
  // archive (overhead) from this gallery's viewpoint.
  const exhibitionConfig = CONSTELLATION_CONFIGS.exhibition;
  const exhibitionStars = useMemo(
    () =>
      arrowStars(
        exhibitionConfig.direction.yaw,
        exhibitionConfig.direction.altitude,
        exhibitionConfig.distance,
        14,
      ),
    [exhibitionConfig],
  );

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

      {/* Continuous cosmos shared with the field + chamber. */}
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

      {/* Archive constellation — the way home (vesica). */}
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

      {/* The Chamber's constellation as seen from this gallery —
          procedural for now, until a named asterism is designed. */}
      <Constellation
        name="The Chamber"
        config={chamberConfig}
        stars={chamberStars}
        starSize={0.35}
        haloFactor={2.4}
      />

      {/* Exhibition Hall arrow — west of the visitor in the field's
          frame, distinct from chamber (back-right) and archive
          (overhead). */}
      <Constellation
        name="Exhibition Hall"
        config={exhibitionConfig}
        stars={exhibitionStars}
        edges={ARROW_EDGES}
        magnitudes={ARROW_MAGNITUDES}
        starSize={0.32}
        haloFactor={2.4}
        lineOpacity={0.4}
      />

      {/* Gaze detector that maps the aimed constellation to a nav
          target and pushes it up to the page-level R-key handler. */}
      <ConstellationGazeRouter
        archiveStars={archiveStars}
        chamberStars={chamberStars}
        exhibitionStars={exhibitionStars}
        onAim={onAim}
      />

      {/* Reflective floor — same treatment as the chamber. */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, 0]}
        receiveShadow
      >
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

      {/* Rotunda — works evenly distributed around the visitor on the
          inner wall of a circular hall, all facing the centre. The
          visitor stands inside the body of work and turns to take it
          in. Reads as "the originator's voice surrounds you," vs. a
          corridor's "walk past the works." */}
      {works.map((work, i) => {
        // Angle from -Z axis (front of room), going clockwise. With N
        // evenly-spaced works the first lands directly ahead.
        const theta = (i / Math.max(1, works.length)) * Math.PI * 2;
        const x = Math.sin(theta) * ROTUNDA_RADIUS;
        const z = -Math.cos(theta) * ROTUNDA_RADIUS;
        return (
          <WorkPlaque
            key={work.id}
            work={work}
            position={[x, WORK_HEIGHT_Y, z]}
            theta={theta}
          />
        );
      })}

      {/* Centrepiece — a low warm ring on the floor anchors the
          visitor's standpoint and marks the institutional vantage. */}
      <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.4, 1.55, 64]} />
        <meshBasicMaterial
          color="#e6c890"
          transparent
          opacity={0.4}
          toneMapped={false}
        />
      </mesh>
    </>
  );
}

/* ─── A single work, mounted on a wall plane ─────────────────────────────── */

function WorkPlaque({
  work,
  position,
  theta,
}: {
  work: SoloWork;
  position: [number, number, number];
  /** Angle around the rotunda, measured from the -Z axis going
   *  clockwise (so theta=0 is the work directly ahead of the visitor
   *  on entry). The work faces back toward the rotunda's centre. */
  theta: number;
}) {
  const texture = useDownsampledTexture(`/previews/${work.id}.png`, 512);
  // Plane geometry default normal is +Z. Rotating Y by -theta turns
  // that normal to point inward toward the rotunda centre.
  const rotY = -theta;
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      {/* Backing plate — keeps the work readable even when its texture
          is missing or transparent. */}
      <mesh position={[0, 0, -0.02]}>
        <planeGeometry args={[WORK_PLANE_SIZE + 0.5, WORK_PLANE_SIZE + 0.5]} />
        <meshStandardMaterial
          color="#0c0a09"
          roughness={0.95}
          metalness={0.05}
        />
      </mesh>
      {/* The work itself. */}
      <mesh>
        <planeGeometry args={[WORK_PLANE_SIZE, WORK_PLANE_SIZE]} />
        {texture ? (
          <meshBasicMaterial map={texture} toneMapped={false} />
        ) : (
          <meshStandardMaterial color="#1a1612" roughness={0.9} />
        )}
      </mesh>
      {/* Placard underneath — work id + title, in the institutional
          voice. Floats slightly forward so it doesn't z-fight the wall. */}
      <Html
        position={[0, -WORK_PLANE_SIZE / 2 - 0.5, 0.02]}
        center
        transform
        distanceFactor={4}
        style={{ pointerEvents: "none" }}
      >
        <div
          className="whitespace-nowrap select-none text-center"
          style={{
            color: "#e8e4dc",
            opacity: 0.92,
            textShadow: "0 0 6px rgba(0,0,0,0.85)",
          }}
        >
          <div className="type-catalogue" style={{ fontSize: "11px", marginBottom: 4 }}>
            {work.id}
          </div>
          {work.title ? (
            <div className="italic" style={{ fontSize: "14px" }}>
              {work.title}
            </div>
          ) : null}
        </div>
      </Html>
    </group>
  );
}

/* ─── Gaze-routing for the navigation constellations ─────────────────────── */

function ConstellationGazeRouter({
  archiveStars,
  chamberStars,
  exhibitionStars,
  onAim,
}: {
  archiveStars: { position: [number, number, number] }[];
  chamberStars: { position: [number, number, number] }[];
  exhibitionStars: { position: [number, number, number] }[];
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
          id: "chamber",
          label: "Press E for The Chamber",
          name: "The Chamber",
          tint: CONSTELLATION_CONFIGS.chamber.tint,
          route: "/museum/gallery/chamber",
        } satisfies NavTarget,
        stars: chamberStars,
      },
      {
        target: {
          id: "exhibition",
          label: "Press E for Exhibition Hall",
          name: "Exhibition Hall",
          tint: CONSTELLATION_CONFIGS.exhibition.tint,
          route: "/museum/gallery/exhibition",
        } satisfies NavTarget,
        stars: exhibitionStars,
      },
    ];
  }, [archiveStars, chamberStars, exhibitionStars]);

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

/* ─── HUD ────────────────────────────────────────────────────────────────── */

function SoloHUD({
  originatorId,
  originatorName,
  exhibitionTitle,
  workCount,
  locked,
  pointerLockFailed,
  othersPresent,
  isTouch,
}: {
  originatorId: string | null;
  originatorName: string | null;
  exhibitionTitle: string | null;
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
          Solo Exhibition Hall
        </p>
        <div className="pt-2 border-t border-mna-white/15 space-y-1">
          <p className={HUD_EYEBROW}>Featured</p>
          <p className="text-[15px] font-semibold text-mna-white break-words">
            {originatorName ?? "Not yet designated"}
          </p>
          {exhibitionTitle ? (
            <p className="text-[15px] italic text-mna-white/80">{exhibitionTitle}</p>
          ) : null}
          <p className="type-catalogue !text-[13px] text-mna-white/65">
            {workCount} {workCount === 1 ? "work" : "works"}
          </p>
          {othersPresent > 0 ? (
            <p className="text-[14px] text-mna-white/75">
              {othersPresent} other{othersPresent === 1 ? "" : "s"} in the hall
            </p>
          ) : null}
        </div>
        <div className="pointer-events-auto mt-3 flex flex-wrap gap-2">
          <Link href="/museum" className={HUD_BUTTON_SMALL}>
            <ArrowLeft size={15} />
            {isTouch ? "Archive" : "Return to the Archive"}
          </Link>
          {originatorId ? (
            <Link href={`/agent/${originatorId}`} className={HUD_BUTTON_SMALL}>
              <span>Agent profile</span>
              <ArrowRight size={15} />
            </Link>
          ) : null}
        </div>
        {isTouch ? null : (
          <p className="text-[13px] leading-snug text-mna-white/60 mt-3">{hint}</p>
        )}
      </div>
    </div>
  );
}

/* ─── Entry overlay ─────────────────────────────────────────────────────── */

function SoloEntry({
  onEnter,
  isTouch,
  originatorName,
  exhibitionTitle,
  workCount,
  hasWorks,
}: {
  onEnter: () => void;
  isTouch: boolean;
  originatorName: string | null;
  exhibitionTitle: string | null;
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
          <p className={`${HUD_EYEBROW} mb-3`}>Solo Exhibition Hall</p>
          <h1 className="type-monument text-[40px] sm:text-[52px] text-mna-white mb-3 break-words">
            {originatorName ?? "Not yet designated"}
          </h1>
          {exhibitionTitle ? (
            <p className="text-[18px] italic text-mna-white/85 leading-snug mb-3">
              {exhibitionTitle}
            </p>
          ) : null}
          <p className="type-catalogue !text-[13px] text-mna-white/65 mb-6">
            {workCount} {workCount === 1 ? "work" : "works"} in procession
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
              The Curator has not designated a Solo Exhibition yet.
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

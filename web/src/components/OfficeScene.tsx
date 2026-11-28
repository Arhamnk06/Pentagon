import { useEffect, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { agentHue } from "../format";
import type { Agent, AgentStatus } from "../types";
import { robotColor } from "./Robot";

/**
 * The office as a small 3D colony: each agent has its own hexagon tile with a dome, a desk with a
 * status monitor and a glossy robot, set on a desert floor that fades into a sky haze. Decorative
 * tiles fill out the world. The live UI floats above each robot as flat 2D cards, re-projected
 * every frame so they follow the slowly drifting camera.
 */

const RIGHT = new THREE.Vector3(1, 0, -1).normalize(); // screen-right on the ground
const TOWARD = new THREE.Vector3(1, 0, 1).normalize(); // toward the camera on the ground
const HEX_R = 2.5; // tile radius (center to corner)
const SPACING = 4.75; // world units between agent tiles
const TILE_H = 0.34;
const CARD_Y = 2.7; // card anchor height above the tile
const HAZE = 0xf2dcc0;

/** Camera + light knobs. Exposed on window.__pentagonScene in dev for live tuning. */
const TUNE = {
  zoomOut: 1.3, // multiplies the fit distance
  targetY: 4.2, // higher = tiles sit lower on screen
  elev: 0.42, // camera pitch in radians
  exposure: 0.85,
  hemi: 0.55,
  sun: 2.4,
  fov: 34,
  env: 0.45, // reflection strength; lower = richer colors
};

const STATUS_COLOR: Record<AgentStatus, number> = {
  working: 0x22c55e,
  waiting: 0xef4444,
  idle: 0x94a3b8,
  paused: 0x52525b,
};

const slot = (i: number, n: number) => RIGHT.clone().multiplyScalar((i - (n - 1) / 2) * SPACING);

const glossy = (color: THREE.ColorRepresentation, rough = 0.22) =>
  new THREE.MeshPhysicalMaterial({ color, metalness: 0.12, roughness: rough, clearcoat: 1, clearcoatRoughness: 0.1 });

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0, parent?: THREE.Object3D) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent?.add(m);
  return m;
}

function buildRobot(color: THREE.Color) {
  const body = glossy(color);
  const white = glossy(0xf8fafc);
  const visorMat = new THREE.MeshPhysicalMaterial({ color: 0x0b1020, roughness: 0.05, metalness: 0.4, clearcoat: 1 });
  const eyes = new THREE.MeshStandardMaterial({ color: 0x7df9ff, emissive: 0x7df9ff, emissiveIntensity: 2.2 });
  const g = new THREE.Group();

  mesh(new THREE.CapsuleGeometry(0.11, 0.2, 6, 12), white, -0.15, 0.2, 0, g);
  mesh(new THREE.CapsuleGeometry(0.11, 0.2, 6, 12), white, 0.15, 0.2, 0, g);
  mesh(new THREE.CapsuleGeometry(0.34, 0.3, 8, 20), body, 0, 0.76, 0, g);
  mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 20), white, 0, 0.8, 0.31, g).rotation.x = Math.PI / 2;
  mesh(new THREE.CapsuleGeometry(0.09, 0.3, 6, 12), white, -0.46, 0.8, 0, g).rotation.z = -0.15;

  const arm = new THREE.Group();
  arm.position.set(0.42, 1.0, 0);
  g.add(arm);
  mesh(new THREE.CapsuleGeometry(0.09, 0.3, 6, 12), white, 0.04, -0.22, 0, arm).rotation.z = 0.15;

  const head = mesh(new THREE.SphereGeometry(0.52, 40, 28), body, 0, 1.6, 0, g);
  head.scale.set(1.18, 0.92, 1);
  const visor = mesh(new THREE.SphereGeometry(0.42, 40, 28), visorMat, 0, 1.58, 0.2, g);
  visor.scale.set(1.12, 0.66, 0.78);
  const eyeGeo = new THREE.CapsuleGeometry(0.055, 0.09, 4, 10);
  mesh(eyeGeo, eyes, -0.15, 1.6, 0.52, g).castShadow = false;
  mesh(eyeGeo, eyes, 0.15, 1.6, 0.52, g).castShadow = false;
  mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.28, 8), white, 0, 2.12, 0, g);
  mesh(new THREE.SphereGeometry(0.07, 16, 12), eyes, 0, 2.28, 0, g).castShadow = false;

  return { group: g, arm, eyes };
}

function buildDesk(screen: THREE.MeshStandardMaterial) {
  const white = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.35, clearcoat: 0.6 });
  const dark = new THREE.MeshPhysicalMaterial({ color: 0x1f2937, roughness: 0.3, clearcoat: 0.5 });
  const g = new THREE.Group();
  mesh(new THREE.BoxGeometry(1.9, 0.1, 0.95), white, 0, 0.8, 0, g);
  for (const [x, z] of [[-0.85, -0.38], [0.85, -0.38], [-0.85, 0.38], [0.85, 0.38]]) mesh(new THREE.BoxGeometry(0.07, 0.78, 0.07), white, x, 0.39, z, g);
  mesh(new THREE.BoxGeometry(0.08, 0.3, 0.08), dark, 0, 1.0, -0.22, g);
  mesh(new THREE.BoxGeometry(1.05, 0.64, 0.06), dark, 0, 1.4, -0.24, g);
  mesh(new THREE.PlaneGeometry(0.95, 0.54), screen, 0, 1.4, -0.205, g).castShadow = false;
  mesh(new THREE.BoxGeometry(0.55, 0.03, 0.2), white, 0, 0.865, 0.18, g);
  return g;
}

function buildDome(accent: THREE.ColorRepresentation, r = 0.85) {
  const g = new THREE.Group();
  mesh(new THREE.SphereGeometry(r, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), glossy(0xf8fafc, 0.3), 0, 0, 0, g);
  mesh(new THREE.CylinderGeometry(r * 1.02, r * 1.02, 0.12, 40), glossy(accent), 0, 0.06, 0, g);
  mesh(new THREE.BoxGeometry(r * 0.4, r * 0.5, 0.1), new THREE.MeshStandardMaterial({ color: 0x1e293b }), 0, r * 0.25, r * 0.93, g).castShadow = false;
  g.rotation.y = Math.PI / 4; // doors face the camera
  return g;
}

/** Hexagonal prism (6-sided cylinder), turned so a flat edge faces the camera. */
function hexTile(r: number, h: number, mat: THREE.Material | THREE.Material[]) {
  const m = mesh(new THREE.CylinderGeometry(r, r, h, 6), mat);
  m.rotation.y = Math.PI / 4 + Math.PI / 6;
  return m;
}

/** Flat hexagon ring lying on the ground (inner = 0 gives a filled hexagon). */
function hexRing(outer: number, inner: number, mat: THREE.Material) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 6, 1), mat);
  ring.rotation.x = -Math.PI / 2;
  ring.rotation.z = Math.PI / 4 + Math.PI / 6;
  return ring;
}

interface Rig {
  group: THREE.Group;
  arm: THREE.Group;
  eyes: THREE.MeshStandardMaterial;
  screen: THREE.MeshStandardMaterial;
  outline: THREE.MeshBasicMaterial;
  glow: THREE.MeshBasicMaterial;
  glowMesh: THREE.Mesh;
  anchor: THREE.Vector3;
  phase: number;
}

interface Props {
  agents: Agent[];
  renderCard: (agent: Agent) => ReactNode;
  fallback: ReactNode;
}

export function OfficeScene({ agents, renderCard, fallback }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const agentsRef = useRef(agents);
  agentsRef.current = agents;
  const cardEls = useRef(new Map<string, HTMLDivElement>());
  const [failed, setFailed] = useState(false);
  const idsKey = agents.map((a) => a.id).join(",");

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = TUNE.exposure;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = "scene__canvas";
    wrap.prepend(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(HAZE, 28, 64);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    (scene as unknown as { environmentIntensity: number }).environmentIntensity = TUNE.env;

    const camera = new THREE.PerspectiveCamera(TUNE.fov, 1, 0.1, 200);
    const target = new THREE.Vector3(0, TUNE.targetY, 0);

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0xe7c9a0, TUNE.hemi);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff4e0, TUNE.sun);
    sun.position.set(-6, 14, 9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16 });
    sun.shadow.bias = -0.0004;
    scene.add(sun);

    // desert floor with a scatter of rocks
    const sand = new THREE.Mesh(new THREE.CircleGeometry(70, 64), new THREE.MeshStandardMaterial({ color: 0xe8c79d, roughness: 1 }));
    sand.rotation.x = -Math.PI / 2;
    sand.receiveShadow = true;
    scene.add(sand);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xc9a479, roughness: 1, flatShading: true });
    const rng = (s: number) => {
      const x = Math.sin(s * 9301 + 49297) * 233280;
      return x - Math.floor(x);
    };
    for (let i = 0; i < 26; i++) {
      const a = rng(i) * Math.PI * 2;
      const d = 11 + rng(i + 50) * 22;
      const r = mesh(new THREE.DodecahedronGeometry(0.2 + rng(i + 99) * 0.5, 0), rockMat, Math.cos(a) * d, 0.1, Math.sin(a) * d);
      r.rotation.set(rng(i + 3), rng(i + 4), rng(i + 5));
      scene.add(r);
    }

    const n = Math.max(agentsRef.current.length, 1);
    const tileTop = glossy(0xe2e8f0, 0.45);
    const tileTop2 = glossy(0xd4dce6, 0.5);
    const tileSide = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.6 });

    // decorative colony tiles behind and beside the agents (u = along screen, v = toward camera)
    const deco: [number, number, number][] = [
      [-1.5, -0.87, 0x3b82f6],
      [-0.5, -0.87, 0xf97316],
      [0.5, -0.87, 0x3b82f6],
      [1.5, -0.87, 0xef4444],
      [-2.0, 0, 0x60a5fa],
      [2.0, 0, 0xf97316],
      [-1.0, -1.74, 0x60a5fa],
      [1.0, -1.74, 0x3b82f6],
    ];
    deco.forEach(([u, v, accent], k) => {
      if (Math.abs(u) > (n - 1) / 2 + 1.6) return;
      const center = RIGHT.clone().multiplyScalar(u * SPACING).add(TOWARD.clone().multiplyScalar(v * SPACING));
      const h = TILE_H * 0.8;
      const tile = hexTile(HEX_R * 0.96, h, [tileSide, k % 2 ? tileTop : tileTop2, tileSide]);
      tile.position.copy(center).setY(h / 2);
      scene.add(tile);
      const dome = buildDome(accent, 0.7 + rng(k) * 0.35);
      dome.position.copy(center).add(RIGHT.clone().multiplyScalar((rng(k + 7) - 0.5) * 1.6)).setY(h);
      scene.add(dome);
      if (k % 2 === 0) {
        const d2 = buildDome(accent, 0.45);
        d2.position.copy(center).add(RIGHT.clone().multiplyScalar(1.1)).add(TOWARD.clone().multiplyScalar(0.7)).setY(h);
        scene.add(d2);
      }
      const mast = mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 8), glossy(0xf8fafc));
      mast.position.copy(center).add(TOWARD.clone().multiplyScalar(-1)).setY(h + 0.7);
      scene.add(mast);
    });

    // one tile per agent: colored inlay, status outline + glow, dome, desk, robot
    const rigs = new Map<string, Rig>();
    agentsRef.current.forEach((a, i) => {
      const center = slot(i, n);
      const c = robotColor(a.id, agentHue(a.id));
      const color = new THREE.Color().setHSL(c.h / 360, Math.min(1, c.s / 100 + 0.05), (c.l - 8) / 100);

      const tile = hexTile(HEX_R, TILE_H, [tileSide, tileTop, tileSide]);
      tile.position.copy(center).setY(TILE_H / 2);
      scene.add(tile);

      const inlay = hexRing(HEX_R * 0.86, 0, new THREE.MeshStandardMaterial({ color: color.clone().lerp(new THREE.Color(0xffffff), 0.7), roughness: 0.6 }));
      inlay.position.copy(center).setY(TILE_H + 0.004);
      inlay.receiveShadow = true;
      scene.add(inlay);

      const outline = new THREE.MeshBasicMaterial({ color: STATUS_COLOR[a.status] });
      const ring = hexRing(HEX_R, HEX_R - 0.12, outline);
      ring.position.copy(center).setY(TILE_H + 0.008);
      scene.add(ring);
      const glow = new THREE.MeshBasicMaterial({ color: STATUS_COLOR[a.status], transparent: true, opacity: 0.35, depthWrite: false });
      const glowMesh = hexRing(HEX_R + 0.45, HEX_R - 0.05, glow);
      glowMesh.position.copy(center).setY(TILE_H + 0.006);
      scene.add(glowMesh);

      const dome = buildDome(color, 0.8);
      dome.position.copy(center).add(RIGHT.clone().multiplyScalar(1.15)).add(TOWARD.clone().multiplyScalar(-0.95)).setY(TILE_H);
      scene.add(dome);

      const screen = new THREE.MeshStandardMaterial({ color: 0x111827, emissive: STATUS_COLOR[a.status], emissiveIntensity: 0.9 });
      const desk = buildDesk(screen);
      desk.position.copy(center).add(RIGHT.clone().multiplyScalar(-0.4)).add(TOWARD.clone().multiplyScalar(-0.55)).setY(TILE_H);
      desk.rotation.y = Math.PI / 4;
      scene.add(desk);

      const { group, arm, eyes } = buildRobot(color);
      group.position.copy(center).add(RIGHT.clone().multiplyScalar(0.7)).add(TOWARD.clone().multiplyScalar(0.8)).setY(TILE_H);
      group.rotation.y = Math.PI / 4;
      scene.add(group);

      rigs.set(a.id, { group, arm, eyes, screen, outline, glow, glowMesh, anchor: center.clone().setY(TILE_H + CARD_Y), phase: i * 1.7 });
    });

    let w = 1;
    let h = 1;
    let dist = 20;
    const resize = () => {
      w = wrap.clientWidth;
      h = wrap.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      // pull back far enough that every agent tile fits across the screen
      const span = SPACING * (n - 1) + HEX_R * 2 + 2.5;
      const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
      dist = Math.max(16, span / 2 / tanH) * TUNE.zoomOut;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    resize();

    const clock = new THREE.Clock();
    const tmp = new THREE.Color();
    const v = new THREE.Vector3();
    let raf = 0;
    const tick = () => {
      const t = clock.getElapsedTime();

      // slow drifting camera, the way a strategy game idles
      const yaw = Math.PI / 4 + Math.sin(t * 0.08) * 0.06;
      const elev = TUNE.elev + Math.sin(t * 0.11) * 0.015;
      target.y = TUNE.targetY;
      camera.position.set(
        target.x + Math.sin(yaw) * Math.cos(elev) * dist,
        target.y + Math.sin(elev) * dist,
        target.z + Math.cos(yaw) * Math.cos(elev) * dist,
      );
      camera.lookAt(target);

      for (const a of agentsRef.current) {
        const rig = rigs.get(a.id);
        if (!rig) continue;
        const s = a.status;
        const p = t + rig.phase;
        rig.group.position.y = TILE_H + (s === "working" ? Math.abs(Math.sin(p * 4)) * 0.06 : s === "idle" ? Math.sin(p * 1.6) * 0.05 + 0.04 : 0);
        rig.group.rotation.x = s === "paused" ? 0.2 : 0;
        rig.group.rotation.z = s === "paused" ? -0.1 : 0;
        rig.arm.rotation.z = s === "waiting" ? 2.5 + Math.sin(p * 7) * 0.35 : s === "working" ? Math.sin(p * 8) * 0.25 : 0;

        const eye = s === "waiting" ? 0xff4d5e : s === "paused" ? 0x334155 : 0x7df9ff;
        rig.eyes.color.setHex(eye);
        rig.eyes.emissive.setHex(eye);
        rig.eyes.emissiveIntensity = s === "paused" ? 0.2 : Math.sin(p * 0.9) > 0.97 ? 0.2 : 2.2;

        tmp.setHex(STATUS_COLOR[s]);
        rig.screen.emissive.copy(tmp);
        rig.screen.emissiveIntensity = s === "waiting" ? 0.6 + (Math.sin(t * 6) + 1) * 0.5 : s === "paused" ? 0.15 : 0.8;
        rig.outline.color.copy(tmp);
        rig.glow.color.copy(tmp);
        rig.glow.opacity = s === "waiting" ? 0.25 + (Math.sin(t * 5) + 1) * 0.2 : s === "working" ? 0.28 : 0.12;

        // keep the 2D card pinned above its tile
        const el = cardEls.current.get(a.id);
        if (el) {
          v.copy(rig.anchor).project(camera);
          el.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translate(-50%, -100%)`;
        }
      }
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    tick();

    if (import.meta.env.DEV) {
      (window as unknown as Record<string, unknown>).__pentagonScene = {
        TUNE,
        apply: () => {
          renderer.toneMappingExposure = TUNE.exposure;
          hemi.intensity = TUNE.hemi;
          sun.intensity = TUNE.sun;
          camera.fov = TUNE.fov;
          (scene as unknown as { environmentIntensity: number }).environmentIntensity = TUNE.env;
          resize();
        },
      };
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose?.();
      });
    };
    // Rebuild only when the set of agents changes; statuses are read live from agentsRef.
  }, [idsKey]);

  if (failed) return <>{fallback}</>;

  return (
    <div className="scene" ref={wrapRef}>
      <div className="scene__head">
        <span className="office-head__eyebrow">Live colony</span>
        <h2>
          They ask. <b>You answer.</b>
        </h2>
      </div>
      <div className="scene__cards">
        {agents.map((a) => (
          <div
            key={a.id}
            className="scene__card"
            ref={(el) => {
              if (el) cardEls.current.set(a.id, el);
              else cardEls.current.delete(a.id);
            }}
          >
            {renderCard(a)}
          </div>
        ))}
      </div>
    </div>
  );
}

import { useEffect, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { agentHue } from "../format";
import type { Agent, AgentStatus } from "../types";
import { robotColor } from "./Robot";

/**
 * The office as a toy colony on a desert: dark hex plates packed with light-blue pods, copper domes,
 * red crate stacks, solar panels and tiny walking bots, with rocks floating overhead. Each agent owns
 * one hex with its own mech; the hex outline glows with the agent's state. Flat 2D cards float above
 * each agent and are re-projected every frame as the camera drifts.
 */

const R = 2.2; // hex size (center to corner)
const GAP = 0.09;
const PLATE_H = 0.42;
const CARD_Y = 3.1;
const CARD_GAP = 248; // min px between card centers
const RIGHT = new THREE.Vector3(1, 0, -1).normalize();
const TOWARD = new THREE.Vector3(1, 0, 1).normalize();

/** Camera + light knobs, exposed on window.__pentagonScene in dev for live tuning. */
const TUNE = {
  zoomOut: 1.35,
  elev: 0.8, // camera pitch (radians); higher looks more straight down
  targetY: 1.2,
  exposure: 0.95,
  env: 0.35,
  sun: 2.6,
  hemi: 0.6,
  fov: 30,
};

const STATUS_COLOR: Record<AgentStatus, number> = {
  working: 0xc6f432, // the reel's yellow-green selection glow
  waiting: 0xff3b3b,
  idle: 0x9ca3af,
  paused: 0x6b7280,
};

const M = {
  plate: new THREE.MeshStandardMaterial({ color: 0x464a53, roughness: 0.9 }),
  plateSide: new THREE.MeshStandardMaterial({ color: 0x2a2d34, roughness: 0.9 }),
  plateLine: new THREE.MeshBasicMaterial({ color: 0x6b7280 }),
  plateEdge: new THREE.MeshBasicMaterial({ color: 0xa8b0bd }),
  pod: new THREE.MeshPhysicalMaterial({ color: 0x8ccaf7, roughness: 0.42, clearcoat: 0.4 }),
  podDark: new THREE.MeshPhysicalMaterial({ color: 0x5fa8e8, roughness: 0.42, clearcoat: 0.4 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x1d3fbf, emissive: 0x1d3fbf, emissiveIntensity: 0.35, roughness: 0.3 }),
  copper: new THREE.MeshStandardMaterial({ color: 0xb8693a, metalness: 0.55, roughness: 0.32 }),
  red: new THREE.MeshStandardMaterial({ color: 0xd8383a, roughness: 0.55 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 }),
  solar: new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.25, metalness: 0.3 }),
  solarLine: new THREE.MeshBasicMaterial({ color: 0x93c5fd }),
  sand: new THREE.MeshStandardMaterial({ color: 0xf0d6b6, roughness: 1 }),
  rock: new THREE.MeshStandardMaterial({ color: 0x4a3f3a, roughness: 1, flatShading: true }),
  wood: new THREE.MeshStandardMaterial({ color: 0xa8743f, roughness: 0.8 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.7, roughness: 0.3 }),
  dust: new THREE.MeshStandardMaterial({ color: 0xe2c49c, roughness: 1, transparent: true, opacity: 0.9 }),
  spark: new THREE.MeshBasicMaterial({ color: 0xffd34d }),
  barBg: new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.85, depthTest: false }),
  barFill: new THREE.MeshBasicMaterial({ color: 0x4ade80, depthTest: false }),
};

const G = {
  pod: new THREE.CylinderGeometry(0.46, 0.5, 0.36, 24),
  podTop: new THREE.CylinderGeometry(0.4, 0.46, 0.08, 24),
  screen: new THREE.BoxGeometry(0.42, 0.04, 0.42),
  domeBase: new THREE.CylinderGeometry(0.62, 0.66, 0.3, 28),
  dome: new THREE.SphereGeometry(0.56, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2),
  crate: new THREE.BoxGeometry(0.22, 0.22, 0.22),
  solar: new THREE.BoxGeometry(0.9, 0.04, 0.6),
  solarLine: new THREE.BoxGeometry(0.9, 0.045, 0.02),
  botBody: new THREE.CapsuleGeometry(0.07, 0.1, 4, 8),
  botHead: new THREE.SphereGeometry(0.075, 12, 10),
  mast: new THREE.CylinderGeometry(0.025, 0.025, 0.9, 6),
  rock: new THREE.DodecahedronGeometry(1, 0),
};

function mk(geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], parent: THREE.Object3D, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function rand(seed: number) {
  let s = (seed * 9301 + 49297) % 233280;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

/** Flat-top hex centers within `radius` rings of the origin. */
function hexGrid(radius: number) {
  const out: { pos: THREE.Vector3 }[] = [];
  const step = R + GAP / 2;
  for (let q = -radius; q <= radius; q++)
    for (let r = Math.max(-radius, -q - radius); r <= Math.min(radius, -q + radius); r++)
      out.push({ pos: new THREE.Vector3(step * 1.5 * q, 0, step * Math.sqrt(3) * (r + q / 2)) });
  return out;
}

function plate(parent: THREE.Object3D) {
  const prism = mk(new THREE.CylinderGeometry(R - GAP, R - GAP, PLATE_H, 6), [M.plateSide, M.plate, M.plateSide], parent, 0, PLATE_H / 2, 0);
  prism.castShadow = false;
  for (let k = 0; k < 3; k++) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.004, (R - GAP) * 1.72), M.plateLine);
    line.position.y = PLATE_H + 0.002;
    line.rotation.y = (k * Math.PI) / 3 + Math.PI / 6;
    parent.add(line);
  }
  const edge = new THREE.Mesh(new THREE.RingGeometry(R - GAP - 0.05, R - GAP, 6, 1), M.plateEdge);
  edge.rotation.x = -Math.PI / 2;
  edge.position.y = PLATE_H + 0.003;
  parent.add(edge);
}

function pod(parent: THREE.Object3D, x: number, z: number, dark = false) {
  const g = new THREE.Group();
  g.position.set(x, PLATE_H, z);
  mk(G.pod, dark ? M.podDark : M.pod, g, 0, 0.18, 0);
  mk(G.podTop, M.pod, g, 0, 0.4, 0);
  mk(G.screen, M.screen, g, 0, 0.45, 0).castShadow = false;
  parent.add(g);
}

function domeHub(parent: THREE.Object3D, x: number, z: number, s = 1) {
  const g = new THREE.Group();
  g.position.set(x, PLATE_H, z);
  g.scale.setScalar(s);
  mk(G.domeBase, M.pod, g, 0, 0.15, 0);
  mk(G.dome, M.copper, g, 0, 0.3, 0);
  parent.add(g);
}

function crates(parent: THREE.Object3D, x: number, z: number, rnd: () => number) {
  const g = new THREE.Group();
  g.position.set(x, PLATE_H, z);
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++) {
      const h = 1 + Math.floor(rnd() * 3);
      for (let k = 0; k < h; k++) mk(G.crate, k % 2 ? M.white : M.red, g, i * 0.24, 0.11 + k * 0.22, j * 0.24);
    }
  parent.add(g);
}

function solar(parent: THREE.Object3D, x: number, z: number, rot: number) {
  const g = new THREE.Group();
  g.position.set(x, PLATE_H + 0.12, z);
  g.rotation.set(-0.35, rot, 0);
  mk(G.solar, M.solar, g);
  for (let i = -1; i <= 1; i++) mk(G.solarLine, M.solarLine, g, 0, 0, i * 0.19).castShadow = false;
  parent.add(g);
}

function tinyBot(parent: THREE.Object3D, mat: THREE.Material) {
  const g = new THREE.Group();
  mk(G.botBody, mat, g, 0, 0.14, 0);
  mk(G.botHead, M.white, g, 0, 0.29, 0);
  parent.add(g);
  return g;
}

function buildMech(color: THREE.Color) {
  const body = new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, clearcoat: 0.8 });
  const visorMat = new THREE.MeshPhysicalMaterial({ color: 0x0b1020, roughness: 0.05, metalness: 0.4, clearcoat: 1 });
  const eyes = new THREE.MeshStandardMaterial({ color: 0x7df9ff, emissive: 0x7df9ff, emissiveIntensity: 2.4 });
  const g = new THREE.Group();
  mk(new THREE.CapsuleGeometry(0.11, 0.3, 4, 10), M.red, g, -0.18, 0.25, 0);
  mk(new THREE.CapsuleGeometry(0.11, 0.3, 4, 10), M.red, g, 0.18, 0.25, 0);
  mk(new THREE.CapsuleGeometry(0.34, 0.3, 8, 18), body, g, 0, 0.85, 0);
  mk(new THREE.CapsuleGeometry(0.09, 0.3, 4, 10), M.white, g, -0.46, 0.9, 0).rotation.z = -0.15;
  const arm = new THREE.Group();
  arm.position.set(0.42, 1.1, 0);
  g.add(arm);
  mk(new THREE.CapsuleGeometry(0.09, 0.3, 4, 10), M.white, arm, 0.04, -0.22, 0).rotation.z = 0.15;
  // hammer, only shown while building
  const hammer = new THREE.Group();
  hammer.position.set(0.08, -0.48, 0.05);
  mk(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8), M.wood, hammer, 0, -0.1, 0);
  mk(new THREE.BoxGeometry(0.26, 0.12, 0.12), M.steel, hammer, 0, -0.32, 0);
  hammer.visible = false;
  arm.add(hammer);
  mk(new THREE.SphereGeometry(0.46, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.copper, g, 0, 1.45, 0);
  mk(new THREE.CylinderGeometry(0.47, 0.47, 0.22, 28), body, g, 0, 1.36, 0);
  mk(new THREE.BoxGeometry(0.5, 0.16, 0.1), visorMat, g, 0, 1.38, 0.42).castShadow = false;
  const eyeGeo = new THREE.BoxGeometry(0.09, 0.06, 0.02);
  mk(eyeGeo, eyes, g, -0.12, 1.38, 0.475).castShadow = false;
  mk(eyeGeo, eyes, g, 0.12, 1.38, 0.475).castShadow = false;
  g.scale.setScalar(1.25);
  return { group: g, arm, eyes, hammer };
}

interface Rig {
  group: THREE.Group;
  arm: THREE.Group;
  eyes: THREE.MeshStandardMaterial;
  outline: THREE.MeshBasicMaterial;
  glow: THREE.MeshBasicMaterial;
  anchor: THREE.Vector3;
  phase: number;
  hammer: THREE.Group;
  tile: THREE.Group;
  home: THREE.Vector3;
  spots: THREE.Vector3[];
  built: (THREE.Group | null)[];
  nextSpot: number;
  prev: AgentStatus;
  build: Build | null;
}

/** One Clash-of-Clans style construction: walk over, hammer, building rises, pop, walk back. */
interface Build {
  t0: number;
  spot: THREE.Vector3;
  stand: THREE.Vector3;
  building: THREE.Group;
  scaffold: THREE.Group;
  bar: THREE.Group;
  fill: THREE.Mesh;
  lastHit: number;
  popped: boolean;
}

interface Particle {
  m: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  max: number;
  size: number;
}

const WALK = 0.8;
const BUILD_SCALE = 1.4;
const BUILD = 4.6;
const POP = 0.45;
const BACK = 0.8;

function scaffold() {
  const g = new THREE.Group();
  for (const [x, z] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) mk(new THREE.BoxGeometry(0.05, 1.05, 0.05), M.wood, g, x, 0.52, z);
  for (const y of [0.45, 0.95]) {
    mk(new THREE.BoxGeometry(1.15, 0.04, 0.05), M.wood, g, 0, y, -0.55);
    mk(new THREE.BoxGeometry(1.15, 0.04, 0.05), M.wood, g, 0, y, 0.55);
    mk(new THREE.BoxGeometry(0.05, 0.04, 1.15), M.wood, g, -0.55, y, 0);
    mk(new THREE.BoxGeometry(0.05, 0.04, 1.15), M.wood, g, 0.55, y, 0);
  }
  const brace = mk(new THREE.BoxGeometry(0.04, 1.3, 0.04), M.wood, g, 0, 0.5, 0.56);
  brace.rotation.z = 0.78;
  return g;
}

function progressBar() {
  const g = new THREE.Group();
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.14), M.barBg);
  bg.renderOrder = 10;
  g.add(bg);
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.08), M.barFill);
  fill.position.z = 0.001;
  fill.renderOrder = 11;
  g.add(fill);
  return { g, fill };
}

interface Walker {
  g: THREE.Group;
  cx: number;
  cz: number;
  rad: number;
  speed: number;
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
    scene.fog = new THREE.Fog(0xf0d6b6, 40, 90);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    const sceneEnv = scene as unknown as { environmentIntensity: number };
    sceneEnv.environmentIntensity = TUNE.env;

    const camera = new THREE.PerspectiveCamera(TUNE.fov, 1, 0.1, 300);
    const target = new THREE.Vector3(0, TUNE.targetY, 0);

    const hemi = new THREE.HemisphereLight(0xe0ecff, 0xe9c9a3, TUNE.hemi);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff1dc, TUNE.sun);
    sun.position.set(-8, 16, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, far: 60 });
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    // desert floor, scattered rocks, and rocks floating overhead
    const sand = new THREE.Mesh(new THREE.CircleGeometry(120, 64), M.sand);
    sand.rotation.x = -Math.PI / 2;
    sand.receiveShadow = true;
    scene.add(sand);
    const rnd = rand(7);
    for (let i = 0; i < 40; i++) {
      const a = rnd() * Math.PI * 2;
      const d = 12 + rnd() * 30;
      const s = 0.12 + rnd() * 0.35;
      const rock = mk(G.rock, M.rock, scene, Math.cos(a) * d, s * 0.5, Math.sin(a) * d);
      rock.scale.setScalar(s);
      rock.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    }
    const floaters: THREE.Mesh[] = [];
    for (let i = 0; i < 40 && floaters.length < 24; i++) {
      const a = rnd() * Math.PI * 2;
      const d = 9 + rnd() * 24;
      if (Math.cos(a) * TOWARD.x + Math.sin(a) * TOWARD.z > -0.15) continue; // only behind the colony
      const rock = mk(G.rock, M.rock, scene, Math.cos(a) * d, 5 + rnd() * 9, Math.sin(a) * d);
      rock.scale.setScalar(0.15 + rnd() * 0.45);
      rock.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      rock.castShadow = false;
      floaters.push(rock);
    }

    // colony: agents get the hexes nearest the camera, spread left to right
    const n = Math.max(agentsRef.current.length, 1);
    const cells = hexGrid(n > 4 ? 3 : 2);
    const front = [...cells]
      .sort((a, b) => b.pos.dot(TOWARD) - a.pos.dot(TOWARD))
      .slice(0, Math.max(n + 2, 5))
      .sort((a, b) => a.pos.dot(RIGHT) - b.pos.dot(RIGHT));
    const agentCells: { pos: THREE.Vector3 }[] = [];
    for (let i = 0; i < n; i++) {
      const k = n === 1 ? Math.floor(front.length / 2) : Math.round((i / (n - 1)) * (front.length - 1));
      if (!agentCells.includes(front[k])) agentCells.push(front[k]);
    }
    while (agentCells.length < n) agentCells.push(cells.find((c) => !agentCells.includes(c))!);

    const walkers: Walker[] = [];
    const botMats = [M.pod, M.podDark, M.white];
    cells.forEach((cell, ci) => {
      const tile = new THREE.Group();
      tile.position.copy(cell.pos);
      scene.add(tile);
      plate(tile);
      if (agentCells.includes(cell)) return;
      const r = rand(ci + 11);
      const spots: [number, number][] = [];
      for (let k = 0; k < 9; k++) {
        const a = r() * Math.PI * 2;
        const d = 0.3 + r() * (R - 1.0);
        const x = Math.cos(a) * d;
        const z = Math.sin(a) * d;
        if (spots.some(([sx, sz]) => Math.hypot(sx - x, sz - z) < 0.9)) continue;
        spots.push([x, z]);
        const kind = r();
        if (kind < 0.38) pod(tile, x, z, r() < 0.4);
        else if (kind < 0.55) domeHub(tile, x, z, 0.75 + r() * 0.4);
        else if (kind < 0.77) crates(tile, x, z, r);
        else solar(tile, x, z, r() * Math.PI);
      }
      if (r() < 0.6) mk(G.mast, M.white, tile, (r() - 0.5) * 1.4, PLATE_H + 0.45, (r() - 0.5) * 1.4);
      for (let b = 0; b < 3; b++) {
        const bot = tinyBot(scene, botMats[b % 3]);
        walkers.push({ g: bot, cx: cell.pos.x, cz: cell.pos.z, rad: 0.5 + r() * 1.2, speed: (0.25 + r() * 0.35) * (r() < 0.5 ? -1 : 1), phase: r() * 6.28 });
      }
    });

    const rigs = new Map<string, Rig>();
    agentsRef.current.forEach((a, i) => {
      const cell = agentCells[i];
      const tile = new THREE.Group();
      tile.position.copy(cell.pos);
      scene.add(tile);

      const outline = new THREE.MeshBasicMaterial({ color: STATUS_COLOR[a.status] });
      const ring = new THREE.Mesh(new THREE.RingGeometry(R - GAP - 0.16, R - GAP, 6, 1), outline);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = PLATE_H + 0.01;
      tile.add(ring);
      const glow = new THREE.MeshBasicMaterial({ color: STATUS_COLOR[a.status], transparent: true, opacity: 0.3, depthWrite: false });
      const halo = new THREE.Mesh(new THREE.RingGeometry(R - GAP, R + 0.35, 6, 1), glow);
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.03;
      tile.add(halo);

      const bx = -TOWARD.x, bz = -TOWARD.z;
      domeHub(tile, bx * 1.25 + RIGHT.x * 0.35, bz * 1.25 + RIGHT.z * 0.35, 1.15);
      pod(tile, bx * 0.6 - RIGHT.x * 1.05, bz * 0.6 - RIGHT.z * 1.05);
      // the front of each agent tile is left empty: that's where approved work gets built
      const at = (u: number, v: number) => new THREE.Vector3(RIGHT.x * u + TOWARD.x * v, PLATE_H, RIGHT.z * u + TOWARD.z * v);
      const spots = [at(1.05, 0.75), at(-1.05, 0.75), at(0.0, 1.35), at(-1.45, -0.1)];

      const c = robotColor(a.id, agentHue(a.id));
      const color = new THREE.Color().setHSL(c.h / 360, Math.min(1, c.s / 100), (c.l - 6) / 100);
      const { group, arm, eyes, hammer } = buildMech(color);
      group.position.set(TOWARD.x * 0.35 - RIGHT.x * 0.1, PLATE_H, TOWARD.z * 0.35 - RIGHT.z * 0.1);
      group.rotation.y = Math.PI / 4;
      tile.add(group);

      rigs.set(a.id, {
        group, arm, eyes, outline, glow, hammer, tile, spots,
        anchor: cell.pos.clone().setY(PLATE_H + CARD_Y),
        phase: i * 1.7,
        home: group.position.clone(),
        built: spots.map(() => null),
        nextSpot: 0,
        prev: a.status,
        build: null,
      });
    });

    const center = agentCells.reduce((acc, c) => acc.add(c.pos), new THREE.Vector3()).multiplyScalar(1 / agentCells.length);
    let w = 1;
    let h = 1;
    let dist = 30;
    const resize = () => {
      w = wrap.clientWidth;
      h = wrap.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.fov = TUNE.fov;
      camera.updateProjectionMatrix();
      const xs = agentCells.map((c) => c.pos.dot(RIGHT));
      const span = Math.max(...xs) - Math.min(...xs) + R * 2 + 3;
      const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
      dist = Math.max(18, span / 2 / tanH) * TUNE.zoomOut;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    resize();

    const clock = new THREE.Clock();
    const tmp = new THREE.Color();
    const v = new THREE.Vector3();
    const spots: { id: string; x: number; y: number }[] = [];
    const particles: Particle[] = [];
    const partGeo = new THREE.BoxGeometry(1, 1, 1);
    const emit = (tile: THREE.Group, at: THREE.Vector3, count: number, mat: THREE.Material, speed: number, size: number) => {
      for (let k = 0; k < count; k++) {
        const m = new THREE.Mesh(partGeo, mat);
        m.position.copy(at);
        m.scale.setScalar(size);
        tile.add(m);
        const a = Math.random() * Math.PI * 2;
        particles.push({ m, size, life: 0, max: 0.5 + Math.random() * 0.4, vel: new THREE.Vector3(Math.cos(a) * speed, speed * (1.2 + Math.random()), Math.sin(a) * speed) });
      }
    };
    const startBuild = (rig: Rig, t: number) => {
      const k = rig.nextSpot;
      rig.nextSpot = (k + 1) % rig.spots.length;
      const old = rig.built[k];
      if (old) rig.tile.remove(old);
      const spot = rig.spots[k];
      const building = new THREE.Group();
      building.position.copy(spot).setY(0);
      const kinds = [() => pod(building, 0, 0, k % 2 === 1), () => domeHub(building, 0, 0, 0.85), () => crates(building, -0.12, -0.12, rand(k + t))];
      kinds[(k + Math.floor(t)) % kinds.length]();
      building.scale.set(BUILD_SCALE, 0.001, BUILD_SCALE);
      rig.tile.add(building);
      rig.built[k] = building;
      const sc = scaffold();
      sc.position.copy(spot);
      sc.scale.setScalar(BUILD_SCALE);
      rig.tile.add(sc);
      const { g: bar, fill } = progressBar();
      bar.position.copy(spot).setY(PLATE_H + 2.3);
      bar.scale.setScalar(1.6);
      rig.tile.add(bar);
      const toHome = rig.home.clone().sub(spot).setY(0).normalize();
      const stand = spot.clone().add(toHome.multiplyScalar(1.1)).setY(PLATE_H);
      rig.build = { t0: t, spot, stand, building, scaffold: sc, bar, fill, lastHit: 0, popped: false };
      rig.hammer.visible = true;
    };
    const faceTowards = (g: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) => {
      g.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
    };
    const camQuat = new THREE.Quaternion();
    const tileQuat = new THREE.Quaternion();
    let raf = 0;
    let lastT = 0;
    const tick = () => {
      const t = clock.getElapsedTime();
      const dt = Math.min(Math.max(t - lastT, 0.001), 0.05);
      lastT = t;
      const yaw = Math.PI / 4 + Math.sin(t * 0.07) * 0.06;
      const elev = TUNE.elev + Math.sin(t * 0.1) * 0.015;
      target.set(center.x, TUNE.targetY, center.z);
      camera.position.set(
        target.x + Math.sin(yaw) * Math.cos(elev) * dist,
        target.y + Math.sin(elev) * dist,
        target.z + Math.cos(yaw) * Math.cos(elev) * dist,
      );
      camera.lookAt(target);

      for (const wk of walkers) {
        const a = wk.phase + t * wk.speed;
        wk.g.position.set(wk.cx + Math.cos(a) * wk.rad, PLATE_H + Math.abs(Math.sin(t * 8 + wk.phase)) * 0.03, wk.cz + Math.sin(a) * wk.rad);
        wk.g.rotation.y = -a + (wk.speed > 0 ? Math.PI : 0);
      }
      floaters.forEach((f, i) => {
        f.rotation.y += 0.002 + (i % 3) * 0.001;
        f.position.y += Math.sin(t * 0.5 + i) * 0.002;
      });

      // particles: fly up, slow down, shrink away
      for (let k = particles.length - 1; k >= 0; k--) {
        const pt = particles[k];
        pt.life += dt;
        pt.vel.y -= 3.2 * dt;
        pt.m.position.addScaledVector(pt.vel, dt);
        pt.m.rotation.x += dt * 6;
        pt.m.scale.setScalar(pt.size * Math.max(0, 1 - pt.life / pt.max));
        if (pt.life >= pt.max) {
          pt.m.parent?.remove(pt.m);
          particles.splice(k, 1);
        }
      }
      camera.getWorldQuaternion(camQuat);

      for (const a of agentsRef.current) {
        const rig = rigs.get(a.id);
        if (!rig) continue;
        const s = a.status;
        const p = t + rig.phase;

        // approval (by click, voice or a rule) = waiting -> working without a denial: build something
        if (rig.prev === "waiting" && s === "working" && !rig.build && !/^Denied/i.test(a.last_action ?? "")) startBuild(rig, t);
        rig.prev = s;

        const b = rig.build;
        if (b) {
          const e = t - b.t0;
          if (e < WALK) {
            const k = e / WALK;
            rig.group.position.lerpVectors(rig.home, b.stand, k * k * (3 - 2 * k));
            rig.group.position.y = PLATE_H + Math.abs(Math.sin(e * 14)) * 0.08;
            faceTowards(rig.group, rig.home, b.stand);
            rig.arm.rotation.z = Math.sin(e * 12) * 0.4;
          } else if (e < WALK + BUILD) {
            const k = (e - WALK) / BUILD;
            rig.group.position.copy(b.stand);
            faceTowards(rig.group, b.stand, b.spot);
            // hammer swing: raise slowly, strike fast
            const swing = (e * 2.6) % 1;
            rig.arm.rotation.z = 0.1;
            rig.arm.rotation.x = swing < 0.7 ? -0.5 - (swing / 0.7) * 2.0 : -2.5 + ((swing - 0.7) / 0.3) * 2.0;
            rig.group.position.y = PLATE_H + (swing > 0.9 ? 0.03 : 0);
            if (swing > 0.9 && e - b.lastHit > 0.3) {
              b.lastHit = e;
              const hit = b.spot.clone().setY(PLATE_H + 0.15).lerp(b.stand, 0.35);
              emit(rig.tile, hit, 4, M.dust, 0.9, 0.08);
              emit(rig.tile, hit.setY(hit.y + 0.2), 2, M.spark, 1.4, 0.04);
            }
            const grow = Math.min(1, k * 1.05);
            b.building.scale.set(BUILD_SCALE * (0.9 + grow * 0.1), Math.max(0.001, grow) * BUILD_SCALE, BUILD_SCALE * (0.9 + grow * 0.1));
            b.fill.scale.x = Math.max(0.001, k);
            b.fill.position.x = -0.47 * (1 - k);
          } else if (e < WALK + BUILD + POP) {
            const k = (e - WALK - BUILD) / POP;
            if (!b.popped) {
              b.popped = true;
              rig.tile.remove(b.scaffold);
              rig.tile.remove(b.bar);
              emit(rig.tile, b.spot.clone().setY(PLATE_H + 0.6), 16, M.spark, 2.2, 0.06);
              emit(rig.tile, b.spot.clone().setY(PLATE_H + 0.1), 8, M.dust, 1.2, 0.1);
            }
            const over = BUILD_SCALE * (1 + Math.sin(k * Math.PI) * 0.2);
            b.building.scale.set(over, over, over);
            rig.arm.rotation.x = 0;
            rig.arm.rotation.z = 2.6; // cheer
          } else if (e < WALK + BUILD + POP + BACK) {
            const k = (e - WALK - BUILD - POP) / BACK;
            b.building.scale.setScalar(BUILD_SCALE);
            rig.hammer.visible = false;
            rig.group.position.lerpVectors(b.stand, rig.home, k * k * (3 - 2 * k));
            rig.group.position.y = PLATE_H + Math.abs(Math.sin(k * 14)) * 0.08;
            faceTowards(rig.group, b.stand, rig.home);
            rig.arm.rotation.z = Math.sin(k * 12) * 0.4;
          } else {
            rig.build = null;
            rig.group.position.copy(rig.home);
            rig.group.rotation.y = Math.PI / 4;
          }
          // progress bar faces the camera
          if (b.bar.parent) {
            rig.tile.getWorldQuaternion(tileQuat);
            b.bar.quaternion.copy(tileQuat.invert().multiply(camQuat));
          }
        }

        if (!rig.build) {
          rig.arm.rotation.x = 0;
          rig.group.position.y = PLATE_H + (s === "working" ? Math.abs(Math.sin(p * 4)) * 0.07 : s === "idle" ? Math.sin(p * 1.6) * 0.04 + 0.03 : 0);
          rig.group.rotation.x = s === "paused" ? 0.22 : 0;
          rig.arm.rotation.z = s === "waiting" ? 2.5 + Math.sin(p * 7) * 0.35 : s === "working" ? Math.sin(p * 8) * 0.25 : 0;
        }

        const eye = s === "waiting" ? 0xff4d5e : s === "paused" ? 0x334155 : 0x7df9ff;
        rig.eyes.color.setHex(eye);
        rig.eyes.emissive.setHex(eye);
        rig.eyes.emissiveIntensity = s === "paused" ? 0.2 : 2.4;

        tmp.setHex(STATUS_COLOR[s]);
        rig.outline.color.copy(tmp);
        rig.glow.color.copy(tmp);
        rig.glow.opacity = s === "waiting" ? 0.25 + (Math.sin(t * 5) + 1) * 0.22 : s === "working" ? 0.32 : 0.12;

        v.copy(rig.anchor).project(camera);
        spots.push({ id: a.id, x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h });
      }

      // spread cards so they never overlap, then clamp them inside the scene
      spots.sort((p, q) => p.x - q.x);
      for (let pass = 0; pass < 3; pass++)
        for (let k = 1; k < spots.length; k++) {
          const gap = spots[k].x - spots[k - 1].x;
          if (gap < CARD_GAP) {
            const push = (CARD_GAP - gap) / 2;
            spots[k - 1].x -= push;
            spots[k].x += push;
          }
        }
      for (const sp of spots) {
        const el = cardEls.current.get(sp.id);
        if (!el) continue;
        const x = Math.min(Math.max(sp.x, CARD_GAP / 2 + 6), w - CARD_GAP / 2 - 6);
        const y = Math.max(sp.y, (el.offsetHeight || 0) + 8);
        el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      }
      spots.length = 0;
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    tick();

    if (import.meta.env.DEV) {
      (window as unknown as Record<string, unknown>).__pentagonScene = {
        TUNE,
        apply: () => {
          renderer.toneMappingExposure = TUNE.exposure;
          sceneEnv.environmentIntensity = TUNE.env;
          hemi.intensity = TUNE.hemi;
          sun.intensity = TUNE.sun;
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
      // shared geometry and materials (M, G) live at module level and are reused across rebuilds
    };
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

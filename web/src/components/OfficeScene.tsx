import { useEffect, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { MapControls } from "three/examples/jsm/controls/MapControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { agentHue } from "../format";
import type { Agent, AgentStatus } from "../types";
import { robotColor } from "./Robot";

/**
 * The office as a small explorable village: each agent has its own house on a round plot, a mech at
 * the door and a yard where approved work gets built (walk over, hammer, scaffolding, pop). A Pentagon
 * HQ tower stands in the middle. Navigation is map-style: drag to move, right-drag to tilt and turn,
 * scroll to zoom at the cursor, click an agent to fly to it, N for the next one waiting on you.
 * Flat 2D cards float above each agent and are re-projected every frame.
 */

const PLOT_R = 3.1;
const DECK_H = 0.32;
const SPACING = 7.2;
const CARD_Y = 3.4;
const CARD_GAP = 248;
const RIGHT = new THREE.Vector3(1, 0, -1).normalize();
const TOWARD = new THREE.Vector3(1, 0, 1).normalize();

const STATUS_COLOR: Record<AgentStatus, number> = {
  working: 0x4ade80,
  waiting: 0xff3b3b,
  idle: 0x94a3b8,
  paused: 0x64748b,
};

const M = {
  ground: new THREE.MeshStandardMaterial({ color: 0xa8cf7e, roughness: 1 }),
  cliff: new THREE.MeshStandardMaterial({ color: 0x8b6f58, roughness: 1, flatShading: true }),
  cliffDark: new THREE.MeshStandardMaterial({ color: 0x6b5443, roughness: 1, flatShading: true }),
  soil: new THREE.MeshStandardMaterial({ color: 0x7a5c45, roughness: 1 }),
  cloud: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.92 }),
  deck: new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.8 }),
  deckSide: new THREE.MeshStandardMaterial({ color: 0xcdc3b3, roughness: 0.9 }),
  path: new THREE.MeshStandardMaterial({ color: 0xe0d2bd, roughness: 1 }),
  wall: new THREE.MeshPhysicalMaterial({ color: 0xfbfaf7, roughness: 0.55, clearcoat: 0.2 }),
  trim: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 }),
  door: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 }),
  pod: new THREE.MeshPhysicalMaterial({ color: 0x8ccaf7, roughness: 0.42, clearcoat: 0.4 }),
  podDark: new THREE.MeshPhysicalMaterial({ color: 0x5fa8e8, roughness: 0.42, clearcoat: 0.4 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x1d3fbf, emissive: 0x1d3fbf, emissiveIntensity: 0.35, roughness: 0.3 }),
  copper: new THREE.MeshStandardMaterial({ color: 0xb8693a, metalness: 0.55, roughness: 0.32 }),
  red: new THREE.MeshStandardMaterial({ color: 0xd8383a, roughness: 0.55 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x6aa84f, roughness: 0.9, flatShading: true }),
  leafDark: new THREE.MeshStandardMaterial({ color: 0x4d8a3a, roughness: 0.9, flatShading: true }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 1 }),
  rock: new THREE.MeshStandardMaterial({ color: 0xa8978a, roughness: 1, flatShading: true }),
  hq: new THREE.MeshPhysicalMaterial({ color: 0x1f2937, roughness: 0.25, metalness: 0.3, clearcoat: 1 }),
  hqGlow: new THREE.MeshStandardMaterial({ color: 0x5eead4, emissive: 0x2dd4bf, emissiveIntensity: 1.6 }),
  wood: new THREE.MeshStandardMaterial({ color: 0xa8743f, roughness: 0.8 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.7, roughness: 0.3 }),
  dust: new THREE.MeshStandardMaterial({ color: 0xe2c49c, roughness: 1 }),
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
  rock: new THREE.DodecahedronGeometry(1, 0),
  cone: new THREE.ConeGeometry(0.55, 1.1, 7),
  ball: new THREE.IcosahedronGeometry(0.5, 0),
  trunk: new THREE.CylinderGeometry(0.08, 0.11, 0.5, 6),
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
  let s = Math.floor(Math.abs(seed * 9301 + 49297)) % 233280;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

// ---------- models (all original, built from primitives) ----------

function pod(parent: THREE.Object3D, x: number, z: number, dark = false) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  mk(G.pod, dark ? M.podDark : M.pod, g, 0, 0.18, 0);
  mk(G.podTop, M.pod, g, 0, 0.4, 0);
  mk(G.screen, M.screen, g, 0, 0.45, 0).castShadow = false;
  parent.add(g);
}

function domeHub(parent: THREE.Object3D, x: number, z: number, s = 1) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(s);
  mk(G.domeBase, M.pod, g, 0, 0.15, 0);
  mk(G.dome, M.copper, g, 0, 0.3, 0);
  parent.add(g);
}

function crates(parent: THREE.Object3D, x: number, z: number, rnd: () => number) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++) {
      const h = 1 + Math.floor(rnd() * 3);
      for (let k = 0; k < h; k++) mk(G.crate, k % 2 ? M.white : M.red, g, i * 0.24, 0.11 + k * 0.22, j * 0.24);
    }
  parent.add(g);
}

/**
 * A house built in stages, one stage per approval:
 * 0 foundation + frame, 1 walls, 2 roof, 3 door, 4 lit windows, 5 chimney + fence, 6 flag (finished).
 */
const STAGES = 6;
function buildHouse(roofColor: THREE.Color) {
  const g = new THREE.Group();
  const roof = new THREE.MeshPhysicalMaterial({ color: roofColor, roughness: 0.35, clearcoat: 0.7 });
  const flagMat = new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.6, side: THREE.DoubleSide });
  const windowMat = new THREE.MeshStandardMaterial({ color: 0x111827, emissive: 0x4ade80, emissiveIntensity: 1.2 });
  const part = () => {
    const p = new THREE.Group();
    g.add(p);
    return p;
  };
  const stages = [part(), part(), part(), part(), part(), part(), part()];

  // 0: slab, doorstep, wooden frame
  mk(new THREE.BoxGeometry(2.0, 0.1, 1.7), M.trim, stages[0], 0, 0.05, 0);
  mk(new THREE.BoxGeometry(0.9, 0.06, 0.5), M.deckSide, stages[0], 0, 0.03, 1.05);
  const frame = new THREE.Group();
  for (const [x, z] of [[-0.9, -0.75], [0.9, -0.75], [-0.9, 0.75], [0.9, 0.75]]) mk(new THREE.BoxGeometry(0.08, 1.15, 0.08), M.wood, frame, x, 0.62, z);
  mk(new THREE.BoxGeometry(1.88, 0.07, 0.07), M.wood, frame, 0, 1.18, 0.75);
  mk(new THREE.BoxGeometry(1.88, 0.07, 0.07), M.wood, frame, 0, 1.18, -0.75);
  stages[0].add(frame);
  // 1: walls
  mk(new THREE.BoxGeometry(1.9, 1.15, 1.6), M.wall, stages[1], 0, 0.625, 0);
  // 2: roof (triangular prism, ridge left to right)
  const r = mk(new THREE.CylinderGeometry(0.95, 0.95, 2.25, 3), roof, stages[2], 0, 1.65, 0);
  r.rotation.z = Math.PI / 2;
  r.rotation.x = -Math.PI / 2;
  // 3: door
  mk(new THREE.BoxGeometry(0.42, 0.72, 0.06), M.door, stages[3], 0, 0.46, 0.81).castShadow = false;
  // 4: windows, lit by the agent's status
  for (const x of [-0.58, 0.58]) mk(new THREE.BoxGeometry(0.4, 0.34, 0.06), windowMat, stages[4], x, 0.72, 0.81).castShadow = false;
  for (const x of [-0.96, 0.96]) mk(new THREE.BoxGeometry(0.06, 0.34, 0.4), windowMat, stages[4], x, 0.72, 0).castShadow = false;
  // 5: chimney + little fence
  mk(new THREE.BoxGeometry(0.22, 0.6, 0.22), M.trim, stages[5], 0.55, 2.05, -0.25);
  for (let k = 0; k < 7; k++) mk(new THREE.BoxGeometry(0.05, 0.3, 0.05), M.white, stages[5], -0.9 + k * 0.3, 0.15, 1.45);
  mk(new THREE.BoxGeometry(1.9, 0.04, 0.04), M.white, stages[5], 0, 0.24, 1.45);
  // 6: flag: finished
  mk(new THREE.CylinderGeometry(0.03, 0.03, 1.3, 6), M.steel, stages[6], -1.25, 0.65, 0.95);
  const flag = mk(new THREE.PlaneGeometry(0.55, 0.34), flagMat, stages[6], -0.97, 1.12, 0.95);
  flag.castShadow = false;

  const setStage = (n: number) => {
    stages.forEach((p, k) => {
      p.visible = k <= n;
      p.scale.set(1, 1, 1);
    });
    frame.visible = n < 1; // the bare frame goes once the walls are up
  };
  setStage(0);
  return { group: g, windows: windowMat, stages, setStage, flag };
}

/** A sleek humanoid robot: white shell, accent panels in the agent's color, dark joints, glowing visor. */
function buildMech(color: THREE.Color) {
  const shell = new THREE.MeshPhysicalMaterial({ color: 0xf5f7fa, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.15 });
  const accent = new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, clearcoat: 0.9 });
  const joint = new THREE.MeshStandardMaterial({ color: 0x2b3240, roughness: 0.45, metalness: 0.4 });
  const visorMat = new THREE.MeshPhysicalMaterial({ color: 0x070b14, roughness: 0.05, metalness: 0.5, clearcoat: 1 });
  const eyes = new THREE.MeshStandardMaterial({ color: 0x7df9ff, emissive: 0x7df9ff, emissiveIntensity: 2.4 });
  const g = new THREE.Group();

  const limb = (parent: THREE.Object3D, upperMat: THREE.Material, r: number, len: number, footed: boolean) => {
    // upper segment, knee/elbow, lower segment, hand/foot; pivot is the group's origin
    mk(new THREE.CapsuleGeometry(r, len, 6, 14), upperMat, parent, 0, -len / 2 - r * 0.6, 0);
    mk(new THREE.SphereGeometry(r * 0.95, 14, 10), joint, parent, 0, -len - r * 1.2, 0);
    mk(new THREE.CapsuleGeometry(r * 0.9, len, 6, 14), shell, parent, 0, -len * 1.5 - r * 1.9, 0);
    if (footed) mk(new THREE.BoxGeometry(r * 2.1, r * 1.0, r * 3.6), joint, parent, 0, -len * 2 - r * 3.0, r * 0.8);
    else mk(new THREE.SphereGeometry(r * 1.05, 14, 10), joint, parent, 0, -len * 2 - r * 2.7, 0);
  };

  // legs (pivot at the hip)
  const legL = new THREE.Group();
  legL.position.set(-0.13, 0.95, 0);
  limb(legL, accent, 0.085, 0.3, true);
  g.add(legL);
  const legR = new THREE.Group();
  legR.position.set(0.13, 0.95, 0);
  limb(legR, accent, 0.085, 0.3, true);
  g.add(legR);

  // pelvis, torso, chest plate with a light strip
  mk(new THREE.CapsuleGeometry(0.12, 0.2, 6, 14), joint, g, 0, 1.0, 0).rotation.z = Math.PI / 2;
  const torso = mk(new THREE.CapsuleGeometry(0.2, 0.3, 8, 20), shell, g, 0, 1.33, 0);
  torso.scale.set(1.15, 1, 0.82);
  mk(new THREE.BoxGeometry(0.28, 0.2, 0.06), accent, g, 0, 1.4, 0.15);
  mk(new THREE.BoxGeometry(0.16, 0.025, 0.02), eyes, g, 0, 1.36, 0.185).castShadow = false;

  // shoulders + arms (pivot at the shoulder)
  for (const x of [-0.27, 0.27]) mk(new THREE.SphereGeometry(0.1, 16, 12), accent, g, x, 1.55, 0);
  const armL = new THREE.Group();
  armL.position.set(-0.3, 1.55, 0);
  limb(armL, shell, 0.062, 0.22, false);
  armL.rotation.z = -0.12;
  g.add(armL);
  const arm = new THREE.Group();
  arm.position.set(0.3, 1.55, 0);
  limb(arm, shell, 0.062, 0.22, false);
  g.add(arm);
  const hammer = new THREE.Group();
  hammer.position.set(0, -0.68, 0.06);
  mk(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 8), M.wood, hammer, 0, -0.1, 0);
  mk(new THREE.BoxGeometry(0.24, 0.11, 0.11), M.steel, hammer, 0, -0.3, 0);
  hammer.visible = false;
  arm.add(hammer);

  // neck, head with a visor band, glowing eyes, ear disks
  mk(new THREE.CylinderGeometry(0.055, 0.065, 0.1, 12), joint, g, 0, 1.72, 0);
  const head = mk(new THREE.SphereGeometry(0.2, 32, 22), shell, g, 0, 1.93, 0);
  head.scale.set(1, 1.08, 1.04);
  const visor = mk(new THREE.SphereGeometry(0.206, 32, 16, Math.PI / 2 - 1.0, 2.0, 1.15, 0.75), visorMat, g, 0, 1.93, 0);
  visor.scale.set(1, 1.08, 1.04);
  visor.castShadow = false;
  const eyeGeo = new THREE.CapsuleGeometry(0.022, 0.03, 4, 8);
  mk(eyeGeo, eyes, g, -0.065, 1.93, 0.205).castShadow = false;
  mk(eyeGeo, eyes, g, 0.065, 1.93, 0.205).castShadow = false;
  for (const x of [-0.205, 0.205]) mk(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 16), accent, g, x, 1.94, 0).rotation.z = Math.PI / 2;

  g.scale.setScalar(1.15);
  return { group: g, arm, armL, legL, legR, eyes, hammer };
}

function tree(parent: THREE.Object3D, x: number, z: number, rnd: () => number) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const s = 0.8 + rnd() * 0.7;
  g.scale.setScalar(s);
  mk(G.trunk, M.trunk, g, 0, 0.25, 0);
  if (rnd() < 0.6) {
    mk(G.cone, rnd() < 0.5 ? M.leaf : M.leafDark, g, 0, 0.95, 0);
    mk(G.cone, M.leaf, g, 0, 1.45, 0).scale.setScalar(0.75);
  } else {
    mk(G.ball, rnd() < 0.5 ? M.leaf : M.leafDark, g, 0, 0.95, 0).scale.setScalar(1.25);
  }
  g.rotation.y = rnd() * Math.PI;
  parent.add(g);
}

function buildHQ() {
  const g = new THREE.Group();
  mk(new THREE.CylinderGeometry(1.5, 1.7, 0.4, 5), M.deckSide, g, 0, 0.2, 0);
  mk(new THREE.CylinderGeometry(0.9, 1.15, 2.6, 5), M.hq, g, 0, 1.7, 0);
  mk(new THREE.CylinderGeometry(0.95, 0.95, 0.16, 5), M.hqGlow, g, 0, 3.05, 0).castShadow = false;
  mk(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 6), M.steel, g, 0, 3.7, 0);
  const beacon = mk(new THREE.SphereGeometry(0.14, 16, 12), M.hqGlow, g, 0, 4.35, 0);
  beacon.castShadow = false;
  return g;
}

function scaffold() {
  const g = new THREE.Group();
  for (const [x, z] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) mk(new THREE.BoxGeometry(0.05, 1.05, 0.05), M.wood, g, x, 0.52, z);
  for (const y of [0.45, 0.95]) {
    mk(new THREE.BoxGeometry(1.15, 0.04, 0.05), M.wood, g, 0, y, -0.55);
    mk(new THREE.BoxGeometry(1.15, 0.04, 0.05), M.wood, g, 0, y, 0.55);
    mk(new THREE.BoxGeometry(0.05, 0.04, 1.15), M.wood, g, -0.55, y, 0);
    mk(new THREE.BoxGeometry(0.05, 0.04, 1.15), M.wood, g, 0.55, y, 0);
  }
  mk(new THREE.BoxGeometry(0.04, 1.3, 0.04), M.wood, g, 0, 0.5, 0.56).rotation.z = 0.78;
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

// ---------- state ----------

type Job = "up" | "complete" | "reset";

interface Build {
  t0: number;
  kind: Job;
  to: number; // stage being built
  spot: THREE.Vector3; // house center
  stand: THREE.Vector3;
  scaffold: THREE.Group;
  bar: THREE.Group;
  fill: THREE.Mesh;
  lastHit: number;
  popped: boolean;
}

interface Rig {
  plot: THREE.Group;
  group: THREE.Group;
  arm: THREE.Group;
  armL: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  eyes: THREE.MeshStandardMaterial;
  hammer: THREE.Group;
  windows: THREE.MeshStandardMaterial;
  outline: THREE.MeshBasicMaterial;
  glow: THREE.MeshBasicMaterial;
  anchor: THREE.Vector3;
  home: THREE.Vector3;
  house: ReturnType<typeof buildHouse>;
  housePos: THREE.Vector3;
  side: THREE.Vector3;
  out: THREE.Vector3;
  stage: number; // what the house shows now
  planned: number; // stage after queued jobs
  queue: Job[];
  task: string | null;
  prev: AgentStatus;
  build: Build | null;
  phase: number;
}

interface Particle {
  m: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  max: number;
  size: number;
}

const WALK = 0.8;
const BUILD = 3.4;
const POP = 0.45;
const BACK = 0.8;

export interface SceneApi {
  flyTo: (id: string | null) => void;
  toggleOrbit: () => boolean;
}

interface Props {
  agents: Agent[];
  renderCard: (agent: Agent, selected: boolean) => ReactNode;
  fallback: ReactNode;
}

export function OfficeScene({ agents, renderCard, fallback }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const agentsRef = useRef(agents);
  agentsRef.current = agents;
  const cardEls = useRef(new Map<string, HTMLDivElement>());
  const buildEls = useRef(new Map<string, HTMLDivElement>());
  const apiRef = useRef<SceneApi | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [orbit, setOrbit] = useState(false);
  const selectedRef = useRef<string | null>(null);
  selectedRef.current = selected;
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
    renderer.toneMappingExposure = 0.95;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = "scene__canvas";
    wrap.prepend(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xd6ecfb, 60, 150);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    (scene as unknown as { environmentIntensity: number }).environmentIntensity = 0.35;

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 400);
    scene.add(new THREE.HemisphereLight(0xe0ecff, 0xe9c9a3, 0.65));
    const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
    sun.position.set(-10, 18, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, far: 90 });
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    // village layout: HQ in the middle, one plot per agent, evenly spaced around it
    const n = Math.max(agentsRef.current.length, 1);
    const ring = Math.max(7.6, (n * (PLOT_R * 2 + 1.6)) / (2 * Math.PI));
    const hqPos = new THREE.Vector3(0, 0, 0);
    // the first agent sits nearest the camera, the rest go round
    const plotDir = agentsRef.current.map((_, i) => {
      const a = Math.atan2(TOWARD.x, TOWARD.z) + (i * Math.PI * 2) / n + (n === 3 ? Math.PI / 3 : 0);
      return new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
    });
    const plotPos = plotDir.map((d) => d.clone().multiplyScalar(ring));
    const islandR = ring + PLOT_R + 4.2;

    // the floating island: grassy top, soil rim, craggy rock underneath
    const island = new THREE.Group();
    scene.add(island);
    const top = mk(new THREE.CylinderGeometry(islandR, islandR - 0.25, 0.5, 72), [M.soil, M.ground, M.soil], island, 0, -0.25, 0);
    top.castShadow = false;
    const under = mk(new THREE.ConeGeometry(islandR - 0.2, islandR * 1.05, 11, 3), M.cliff, island, 0, -0.5 - (islandR * 1.05) / 2, 0);
    under.rotation.x = Math.PI;
    const urnd = rand(5);
    for (let k = 0; k < 14; k++) {
      const a = urnd() * Math.PI * 2;
      const d = urnd() * islandR * 0.7;
      const s2 = 1 + urnd() * 2.4;
      const chunk = mk(G.rock, urnd() < 0.5 ? M.cliff : M.cliffDark, island, Math.cos(a) * d, -1.2 - urnd() * islandR * 0.5, Math.sin(a) * d);
      chunk.scale.set(s2, s2 * 1.6, s2);
      chunk.rotation.set(urnd(), urnd() * 3, urnd());
    }
    // rocks along the rim
    for (let k = 0; k < 26; k++) {
      const a = (k / 26) * Math.PI * 2 + urnd() * 0.2;
      const s2 = 0.25 + urnd() * 0.5;
      const r = mk(G.rock, M.rock, island, Math.cos(a) * (islandR - 0.4), s2 * 0.3, Math.sin(a) * (islandR - 0.4));
      r.scale.setScalar(s2);
      r.rotation.set(urnd() * 3, urnd() * 3, urnd() * 3);
    }

    // clouds and small floating rocks drifting around
    const drifters: { o: THREE.Object3D; speed: number; bob: number; base: number }[] = [];
    for (let k = 0; k < 9; k++) {
      const cloud = new THREE.Group();
      for (let j = 0; j < 4; j++) {
        const puff = mk(new THREE.SphereGeometry(1, 14, 10), M.cloud, cloud, j * 1.2 - 1.8, urnd() * 0.5, (urnd() - 0.5) * 1.2);
        puff.scale.setScalar(0.9 + urnd() * 0.9);
        puff.castShadow = false;
        puff.receiveShadow = false;
      }
      const a = urnd() * Math.PI * 2;
      const d = islandR + 6 + urnd() * 18;
      cloud.position.set(Math.cos(a) * d, -6 + urnd() * 10, Math.sin(a) * d);
      cloud.scale.setScalar(1 + urnd() * 1.2);
      scene.add(cloud);
      drifters.push({ o: cloud, speed: 0.02 + urnd() * 0.03, bob: urnd() * 6, base: cloud.position.y });
    }
    for (let k = 0; k < 10; k++) {
      const a = urnd() * Math.PI * 2;
      const d = islandR + 3 + urnd() * 10;
      const rk = mk(G.rock, urnd() < 0.5 ? M.cliff : M.cliffDark, scene, Math.cos(a) * d, -2 + urnd() * 6, Math.sin(a) * d);
      rk.scale.setScalar(0.4 + urnd() * 0.9);
      drifters.push({ o: rk, speed: 0.01 + urnd() * 0.02, bob: urnd() * 6, base: rk.position.y });
    }

    const hq = buildHQ();
    hq.position.copy(hqPos);
    scene.add(hq);

    // paths from the HQ out to each plot
    for (const d of plotDir) {
      const len = ring - PLOT_R - 1.5;
      const mid = d.clone().multiplyScalar(1.5 + len / 2);
      const path = mk(new THREE.BoxGeometry(1.1, 0.04, len), M.path, scene, mid.x, 0.02, mid.z);
      path.rotation.y = Math.atan2(d.x, d.z);
      path.castShadow = false;
    }

    // trees, kept off the plots, paths and HQ, inside the island
    const rnd = rand(42);
    const onPath = (x: number, z: number) =>
      plotDir.some((d) => {
        const along = x * d.x + z * d.z;
        const across = Math.abs(x * d.z - z * d.x);
        return along > 0 && along < ring && across < 1.3;
      });
    const clear = (x: number, z: number) =>
      plotPos.every((p) => Math.hypot(p.x - x, p.z - z) > PLOT_R + 1.0) && Math.hypot(x, z) > 2.8 && Math.hypot(x, z) < islandR - 1.2 && !onPath(x, z);
    for (let i = 0, placed = 0; i < 500 && placed < 34; i++) {
      const a = rnd() * Math.PI * 2;
      const d = 2 + rnd() * islandR;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (!clear(x, z)) continue;
      placed++;
      if (rnd() < 0.85) tree(scene, x, z, rnd);
      else {
        const s2 = 0.25 + rnd() * 0.45;
        const r = mk(G.rock, M.rock, scene, x, s2 * 0.4, z);
        r.scale.setScalar(s2);
        r.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      }
    }

    // one plot per agent
    const rigs = new Map<string, Rig>();
    const pickables: THREE.Object3D[] = [];
    agentsRef.current.forEach((a, i) => {
      const plot = new THREE.Group();
      plot.position.copy(plotPos[i]);
      plot.userData.agentId = a.id;
      scene.add(plot);

      const deck = mk(new THREE.CylinderGeometry(PLOT_R, PLOT_R + 0.1, DECK_H, 48), [M.deckSide, M.deck, M.deckSide], plot, 0, DECK_H / 2, 0);
      deck.castShadow = false;
      deck.userData.agentId = a.id;
      pickables.push(deck);

      const outline = new THREE.MeshBasicMaterial({ color: STATUS_COLOR[a.status] });
      const rim = new THREE.Mesh(new THREE.RingGeometry(PLOT_R - 0.14, PLOT_R, 64), outline);
      rim.rotation.x = -Math.PI / 2;
      rim.position.y = DECK_H + 0.01;
      plot.add(rim);
      const glow = new THREE.MeshBasicMaterial({ color: STATUS_COLOR[a.status], transparent: true, opacity: 0.3, depthWrite: false });
      const halo = new THREE.Mesh(new THREE.RingGeometry(PLOT_R + 0.1, PLOT_R + 0.7, 64), glow);
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.03;
      plot.add(halo);

      const c = robotColor(a.id, agentHue(a.id));
      const color = new THREE.Color().setHSL(c.h / 360, Math.min(1, c.s / 100), (c.l - 6) / 100);

      const on = new THREE.Group(); // everything standing on the deck
      on.position.y = DECK_H;
      plot.add(on);
      const out = plotDir[i];
      const side = new THREE.Vector3(out.z, 0, -out.x);
      // u = sideways, v = toward the HQ
      const at = (u: number, v: number) => new THREE.Vector3(side.x * u - out.x * v, 0, side.z * u - out.z * v);

      const houseKit = buildHouse(color);
      const house = houseKit.group;
      const windows = houseKit.windows;
      const housePos = at(0, -1.05);
      house.position.copy(housePos);
      house.rotation.y = Math.atan2(-out.x, -out.z); // door faces the HQ
      house.traverse((o) => (o.userData.agentId = a.id));
      pickables.push(house);
      on.add(house);
      // every house starts as a foundation and frame; approvals build it up
      const startStage = 0;
      houseKit.setStage(startStage);
      pod(on, at(-2.0, -0.6).x, at(-2.0, -0.6).z, i % 2 === 0);

      const { group, arm, armL, legL, legR, eyes, hammer } = buildMech(color);
      const home = at(0.15, 1.0);
      group.position.copy(home);
      group.rotation.y = Math.PI / 4;
      group.traverse((o) => (o.userData.agentId = a.id));
      pickables.push(group);
      on.add(group);

      rigs.set(a.id, {
        plot: on,
        group, arm, armL, legL, legR, eyes, hammer, windows, outline, glow,
        anchor: plotPos[i].clone().setY(DECK_H + CARD_Y),
        home: home.clone(),
        house: houseKit,
        housePos,
        side: side.clone(),
        out: out.clone(),
        stage: startStage,
        planned: startStage,
        queue: [],
        task: a.current_task,
        prev: a.status,
        build: null,
        phase: i * 1.7,
      });
    });

    // ---------- camera: map-style controls ----------
    const center = new THREE.Vector3(0, 0, 0);
    const controls = new MapControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.screenSpacePanning = false;
    (controls as unknown as { zoomToCursor: boolean }).zoomToCursor = true;
    controls.minDistance = 6;
    controls.maxDistance = 110;
    controls.maxPolarAngle = 1.75; // tilt past the horizon to see under the island
    controls.minPolarAngle = 0.25;
    controls.autoRotateSpeed = 0.6;
    controls.target.copy(center).setY(1);

    let w = 1;
    let h = 1;
    let overviewDist = 30;
    const overviewPos = () => {
      const dir = TOWARD.clone().multiplyScalar(Math.cos(0.78)).setY(Math.sin(0.78)).normalize();
      return center.clone().setY(1).add(dir.multiplyScalar(overviewDist));
    };
    const resize = () => {
      w = wrap.clientWidth;
      h = wrap.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const span = islandR * 2 + 2;
      const fitW = span / 2 / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
      const fitH = (span * 0.75) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      overviewDist = Math.max(22, fitW, fitH) * 1.02;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    resize();
    camera.position.copy(overviewPos());
    controls.update();

    // smooth flights
    let flight: { t0: number; fromT: THREE.Vector3; fromP: THREE.Vector3; toT: THREE.Vector3; toP: THREE.Vector3 } | null = null;
    let now = 0;
    const flyTo = (id: string | null) => {
      const fromT = controls.target.clone();
      const fromP = camera.position.clone();
      let toT: THREE.Vector3;
      let toP: THREE.Vector3;
      if (id && rigs.has(id)) {
        const i = agentsRef.current.findIndex((a) => a.id === id);
        toT = plotPos[i].clone().setY(1.2);
        // keep the current heading, come in close and a little low: a third-person look
        const heading = fromP.clone().sub(fromT).setY(0).normalize();
        if (heading.lengthSq() < 0.01) heading.copy(TOWARD);
        toP = toT.clone().add(heading.multiplyScalar(9.5)).setY(6.2);
      } else {
        toT = center.clone().setY(1);
        toP = overviewPos();
      }
      flight = { t0: now, fromT, fromP, toT, toP };
    };
    controls.addEventListener("start", () => {
      flight = null;
    });

    // click to select (ignore drags)
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let downAt: [number, number] | null = null;
    const onDown = (e: PointerEvent) => (downAt = [e.clientX, e.clientY]);
    const onUp = (e: PointerEvent) => {
      if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5 || e.button !== 0) return;
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(pickables, true)[0];
      const id = (hit?.object.userData.agentId as string | undefined) ?? null;
      setSelected(id);
      flyTo(id);
    };
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);

    apiRef.current = {
      flyTo: (id) => {
        setSelected(id);
        flyTo(id);
      },
      toggleOrbit: () => {
        controls.autoRotate = !controls.autoRotate;
        return controls.autoRotate;
      },
    };

    // ---------- build animation ----------
    const particles: Particle[] = [];
    const partGeo = new THREE.BoxGeometry(1, 1, 1);
    const emit = (parent: THREE.Object3D, at: THREE.Vector3, count: number, mat: THREE.Material, speed: number, size: number) => {
      for (let k = 0; k < count; k++) {
        const m = new THREE.Mesh(partGeo, mat);
        m.position.copy(at);
        m.scale.setScalar(size);
        parent.add(m);
        const a = Math.random() * Math.PI * 2;
        particles.push({ m, size, life: 0, max: 0.5 + Math.random() * 0.4, vel: new THREE.Vector3(Math.cos(a) * speed, speed * (1.2 + Math.random()), Math.sin(a) * speed) });
      }
    };
    const startJob = (rig: Rig, t: number, kind: Job) => {
      const to = kind === "reset" ? 0 : kind === "complete" ? STAGES : Math.min(STAGES, rig.stage + 1);
      const spot = rig.housePos.clone();
      const sc = scaffold();
      sc.position.copy(spot);
      sc.rotation.y = Math.PI / 4;
      sc.scale.set(2.0, kind === "reset" ? 0.001 : 2.3, 1.75);
      if (kind !== "reset") rig.plot.add(sc);
      const { g: bar, fill } = progressBar();
      bar.position.copy(spot).setY(3.3);
      bar.scale.setScalar(1.7);
      if (kind !== "reset") rig.plot.add(bar);
      // stand beside the house, toward the camera
      const stand = spot.clone().add(rig.side.clone().multiplyScalar(1.75)).add(rig.out.clone().multiplyScalar(-0.9));
      rig.build = { t0: t, kind, to, spot, stand, scaffold: sc, bar, fill, lastHit: 0, popped: false };
      if (kind === "reset") {
        emit(rig.plot, spot.clone().setY(0.6), 18, M.dust, 1.6, 0.14);
        rig.house.setStage(0);
        rig.stage = 0;
        rig.build.t0 = t - (WALK + BUILD); // skip straight to the pop
      } else {
        rig.hammer.visible = true;
        // the part(s) being built start flat and rise
        for (let k = rig.stage + 1; k <= to; k++) {
          rig.house.stages[k].visible = true;
          rig.house.stages[k].scale.set(1, 0.001, 1);
        }
      }
    };
    const walk = (rig: Rig, ph: number) => {
      const sw = Math.sin(ph) * 0.55;
      rig.legL.rotation.x = sw;
      rig.legR.rotation.x = -sw;
      rig.armL.rotation.x = -sw * 0.7;
      rig.arm.rotation.set(sw * 0.7, 0, 0.05);
    };
    const stand = (rig: Rig) => {
      rig.legL.rotation.x = 0;
      rig.legR.rotation.x = 0;
      rig.armL.rotation.x = 0;
    };
    const face = (g: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) => {
      g.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
    };

    // ---------- loop ----------
    const clock = new THREE.Clock();
    const tmp = new THREE.Color();
    const v = new THREE.Vector3();
    const camQuat = new THREE.Quaternion();
    const spots: { id: string; x: number; y: number; visible: boolean }[] = [];
    let lastT = 0;
    let raf = 0;
    const tick = () => {
      const t = clock.getElapsedTime();
      now = t;
      const dt = Math.min(Math.max(t - lastT, 0.001), 0.05);
      lastT = t;

      if (flight) {
        const k = Math.min(1, (t - flight.t0) / 1.1);
        const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        controls.target.lerpVectors(flight.fromT, flight.toT, e);
        camera.position.lerpVectors(flight.fromP, flight.toP, e);
        if (k >= 1) flight = null;
      }
      controls.update();
      camera.getWorldQuaternion(camQuat);
      for (const d of drifters) {
        const r0 = Math.hypot(d.o.position.x, d.o.position.z);
        const a0 = Math.atan2(d.o.position.z, d.o.position.x) + d.speed * dt;
        d.o.position.set(Math.cos(a0) * r0, d.base + Math.sin(t * 0.4 + d.bob) * 0.4, Math.sin(a0) * r0);
      }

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

      for (const a of agentsRef.current) {
        const rig = rigs.get(a.id);
        if (!rig) continue;
        const s = a.status;
        const p = t + rig.phase;

        // each approval (click, voice or rule) adds a stage; finishing a task completes the house;
        // a new task starts a new one
        // only approvals drive the house: each one adds the next stage, in order. A finished house stays
        // finished; the approval after that starts a new one.
        if (rig.prev === "waiting" && s === "working" && !/^Denied/i.test(a.last_action ?? "")) {
          if (rig.planned >= STAGES) {
            rig.queue.push("reset");
            rig.planned = 0;
          }
          rig.queue.push("up");
          rig.planned++;
        }
        rig.prev = s;
        if (!rig.build && rig.queue.length) startJob(rig, t, rig.queue.shift()!);

        const b = rig.build;
        if (b) {
          const e = t - b.t0;
          if (b.kind === "reset" && e >= WALK + BUILD + POP) {
            rig.build = null;
          } else if (e < WALK) {
            const k = e / WALK;
            rig.group.position.lerpVectors(rig.home, b.stand, k * k * (3 - 2 * k));
            rig.group.position.y = Math.abs(Math.sin(e * 14)) * 0.08;
            face(rig.group, rig.home, b.stand);
            walk(rig, e * 11);
          } else if (e < WALK + BUILD) {
            stand(rig);
            const k = (e - WALK) / BUILD;
            rig.group.position.copy(b.stand);
            face(rig.group, b.stand, b.spot);
            const swing = (e * 2.6) % 1;
            rig.arm.rotation.set(swing < 0.7 ? -0.5 - (swing / 0.7) * 2.0 : -2.5 + ((swing - 0.7) / 0.3) * 2.0, 0, 0.1);
            rig.group.position.y = swing > 0.9 ? 0.03 : 0;
            if (swing > 0.9 && e - b.lastHit > 0.3) {
              b.lastHit = e;
              const hit = b.spot.clone().setY(0.15).lerp(b.stand, 0.35);
              emit(rig.plot, hit, 4, M.dust, 0.9, 0.08);
              emit(rig.plot, hit.setY(hit.y + 0.2), 2, M.spark, 1.4, 0.04);
            }
            const grow = Math.max(0.001, Math.min(1, k * 1.05));
            for (let s2 = rig.stage + 1; s2 <= b.to; s2++) rig.house.stages[s2].scale.set(1, grow, 1);
            b.fill.scale.x = Math.max(0.001, k);
            b.fill.position.x = -0.47 * (1 - k);
            b.bar.quaternion.copy(camQuat);
          } else if (e < WALK + BUILD + POP) {
            const k = (e - WALK - BUILD) / POP;
            if (!b.popped) {
              b.popped = true;
              rig.plot.remove(b.scaffold);
              rig.plot.remove(b.bar);
              if (b.kind !== "reset") {
                rig.house.setStage(b.to);
                rig.stage = b.to;
                const big = b.to >= STAGES;
                emit(rig.plot, b.spot.clone().setY(1.6), big ? 40 : 16, M.spark, big ? 3.2 : 2.2, 0.07);
                if (big) emit(rig.plot, b.spot.clone().setY(1.6), 24, rig.house.flag.material as THREE.Material, 3, 0.09);
                emit(rig.plot, b.spot.clone().setY(0.1), 8, M.dust, 1.2, 0.1);
              }
            }
            if (b.kind !== "reset") rig.house.group.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.08);
            rig.arm.rotation.set(0, 0, 2.6);
          } else if (e < WALK + BUILD + POP + BACK) {
            const k = (e - WALK - BUILD - POP) / BACK;
            rig.house.group.scale.setScalar(1);
            rig.hammer.visible = false;
            rig.group.position.lerpVectors(b.stand, rig.home, k * k * (3 - 2 * k));
            rig.group.position.y = Math.abs(Math.sin(k * 14)) * 0.08;
            face(rig.group, b.stand, rig.home);
            walk(rig, k * 9);
          } else {
            rig.build = null;
            stand(rig);
            rig.group.position.copy(rig.home);
            rig.group.rotation.y = Math.PI / 4;
          }
        } else {
          rig.group.position.y = s === "working" ? Math.abs(Math.sin(p * 4)) * 0.07 : s === "idle" ? Math.sin(p * 1.6) * 0.04 + 0.03 : 0;
          stand(rig);
          rig.group.rotation.x = s === "paused" ? 0.16 : 0;
          rig.arm.rotation.set(0, 0, s === "waiting" ? 2.5 + Math.sin(p * 7) * 0.35 : s === "working" ? Math.sin(p * 8) * 0.25 : 0);
        }

        rig.house.flag.rotation.y = Math.sin(t * 3 + rig.phase) * 0.25;
        const eye = s === "waiting" ? 0xff4d5e : s === "paused" ? 0x334155 : 0x7df9ff;
        rig.eyes.color.setHex(eye);
        rig.eyes.emissive.setHex(eye);
        rig.eyes.emissiveIntensity = s === "paused" ? 0.2 : 2.4;
        tmp.setHex(STATUS_COLOR[s]);
        rig.windows.emissive.copy(tmp);
        rig.windows.emissiveIntensity = s === "waiting" ? 0.6 + (Math.sin(t * 6) + 1) * 0.6 : s === "paused" ? 0.1 : 1.1;
        rig.outline.color.copy(tmp);
        rig.glow.color.copy(tmp);
        rig.glow.opacity = s === "waiting" ? 0.25 + (Math.sin(t * 5) + 1) * 0.22 : s === "working" ? 0.3 : 0.1;

        const counter = buildEls.current.get(a.id);
        if (counter) {
          const busy = rig.build && rig.build.kind !== "reset" && !rig.build.popped;
          const shown = busy ? rig.build!.to : rig.stage;
          const label = shown >= STAGES && !busy ? `House done ${STAGES}/${STAGES}` : busy ? `Building ${shown}/${STAGES}…` : `House ${shown}/${STAGES}`;
          if (counter.dataset.label !== label) {
            counter.dataset.label = label;
            (counter.firstChild as HTMLElement).textContent = label;
            counter.classList.toggle("is-done", shown >= STAGES && !busy);
          }
          const pct = busy ? ((rig.stage + Math.min(1, (t - rig.build!.t0 - WALK) / BUILD)) / STAGES) * 100 : (rig.stage / STAGES) * 100;
          (counter.lastChild as HTMLElement).style.width = `${Math.max(0, Math.min(100, pct))}%`;
        }

        v.copy(rig.anchor);
        v.y = DECK_H + CARD_Y;
        v.project(camera);
        spots.push({ id: a.id, x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, visible: v.z < 1 && v.x > -1.3 && v.x < 1.3 && v.y > -1.3 && v.y < 1.5 });
      }

      // spread cards so they don't overlap, keep them on screen, hide ones behind the camera
      spots.sort((p, q) => p.x - q.x);
      for (let pass = 0; pass < 3; pass++)
        for (let k = 1; k < spots.length; k++) {
          const gap = spots[k].x - spots[k - 1].x;
          const near = Math.abs(spots[k].y - spots[k - 1].y) < 180;
          if (near && gap < CARD_GAP) {
            const push = (CARD_GAP - gap) / 2;
            spots[k - 1].x -= push;
            spots[k].x += push;
          }
        }
      for (const sp of spots) {
        const el = cardEls.current.get(sp.id);
        if (!el) continue;
        el.style.visibility = sp.visible ? "visible" : "hidden";
        const x = Math.min(Math.max(sp.x, 130), w - 130);
        const y = Math.min(Math.max(sp.y, (el.offsetHeight || 0) + 8), h - 8);
        el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      }
      spots.length = 0;

      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onUp);
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      apiRef.current = null;
    };
  }, [idsKey]);

  // keyboard: N = next agent waiting on you, 0 / Esc = overview, O = orbit
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;
      const api = apiRef.current;
      if (!api) return;
      if (e.key === "n" || e.key === "N") {
        const waiting = agentsRef.current
          .filter((a) => a.pending_approval)
          .sort((x, y) => x.pending_approval!.created_at.localeCompare(y.pending_approval!.created_at));
        if (!waiting.length) return;
        const cur = waiting.findIndex((a) => a.id === selectedRef.current);
        api.flyTo(waiting[(cur + 1) % waiting.length].id);
      } else if (e.key === "Escape" || e.key === "0") api.flyTo(null);
      else if (e.key === "o" || e.key === "O") setOrbit(api.toggleOrbit());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (failed) return <>{fallback}</>;

  return (
    <div className="scene" ref={wrapRef}>
      <div className="scene__head">
        <span className="office-head__eyebrow">Pentagon village</span>
        <h2>
          They ask. <b>You answer.</b>
        </h2>
      </div>

      <nav className="scene__nav">
        <button className={selected === null ? "is-on" : ""} onClick={() => apiRef.current?.flyTo(null)}>
          Overview
        </button>
        {agents.map((a) => (
          <button key={a.id} className={`${selected === a.id ? "is-on" : ""} ${a.pending_approval ? "is-alert" : ""}`} onClick={() => apiRef.current?.flyTo(a.id)}>
            {a.pending_approval && <span className="scene__nav-dot" />}
            {a.name}
          </button>
        ))}
        <button className={orbit ? "is-on" : ""} onClick={() => setOrbit(apiRef.current?.toggleOrbit() ?? false)} title="Slowly circle the village (O)">
          Orbit
        </button>
      </nav>
      <p className="scene__hint">Drag to move · Right-drag to turn · Scroll to zoom · Click an agent · N next waiting</p>

      <div className="scene__cards">
        {agents.map((a) => (
          <div
            key={a.id}
            className={`scene__card${selected === a.id ? " is-selected" : ""}`}
            ref={(el) => {
              if (el) cardEls.current.set(a.id, el);
              else cardEls.current.delete(a.id);
            }}
          >
            {renderCard(a, selected === a.id)}
            <div
              className="scene__build"
              ref={(el) => {
                if (el) buildEls.current.set(a.id, el);
                else buildEls.current.delete(a.id);
              }}
            >
              <span>House 0/{STAGES}</span>
              <i />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

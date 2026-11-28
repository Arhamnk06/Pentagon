import { useEffect, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { agentHue } from "../format";
import type { Agent, AgentStatus } from "../types";
import { robotColor } from "./Robot";

/**
 * The office as a real 3D scene: glossy robots standing at desks on an angled platform,
 * joined by glowing paths. The live UI (desk cards) floats above each robot as flat 2D HTML,
 * positioned by projecting the robot's head into screen space.
 */

const RIGHT = new THREE.Vector3(1, 0, -1).normalize(); // screen-right on the floor
const TOWARD = new THREE.Vector3(1, 0, 1).normalize(); // toward the camera on the floor
const SPACING = 4.6; // world units between desks
const VIEW_WIDTH = 15.5; // world units visible across the canvas
const HEAD_Y = 2.15; // card anchor height above the floor

const STATUS_COLOR: Record<AgentStatus, number> = {
  working: 0x10b981,
  waiting: 0xef4444,
  idle: 0x94a3b8,
  paused: 0x52525b,
};

function slot(i: number, n: number) {
  const offset = i - (n - 1) / 2;
  return RIGHT.clone().multiplyScalar(offset * SPACING);
}

interface RobotRig {
  group: THREE.Group;
  arm: THREE.Group;
  eyes: THREE.MeshStandardMaterial;
  screen: THREE.MeshStandardMaterial;
  ring: THREE.MeshBasicMaterial;
  ringMesh: THREE.Mesh;
  anchor: THREE.Vector3;
  phase: number;
}

function glossy(color: THREE.ColorRepresentation) {
  return new THREE.MeshPhysicalMaterial({ color, metalness: 0.15, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 });
}

function buildRobot(color: THREE.Color): { group: THREE.Group; arm: THREE.Group; eyes: THREE.MeshStandardMaterial } {
  const body = glossy(color);
  const visorMat = new THREE.MeshPhysicalMaterial({ color: 0x0b1020, roughness: 0.05, metalness: 0.4, clearcoat: 1 });
  const eyes = new THREE.MeshStandardMaterial({ color: 0x7df9ff, emissive: 0x7df9ff, emissiveIntensity: 2.2 });
  const g = new THREE.Group();

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = g) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  // legs, torso, left arm
  add(new THREE.CapsuleGeometry(0.11, 0.22, 6, 12), body, -0.15, 0.2, 0);
  add(new THREE.CapsuleGeometry(0.11, 0.22, 6, 12), body, 0.15, 0.2, 0);
  add(new THREE.CapsuleGeometry(0.34, 0.32, 8, 20), body, 0, 0.78, 0);
  const armL = add(new THREE.CapsuleGeometry(0.09, 0.32, 6, 12), body, -0.46, 0.8, 0);
  armL.rotation.z = -0.15;

  // right arm on a shoulder pivot so it can wave
  const arm = new THREE.Group();
  arm.position.set(0.42, 1.0, 0);
  g.add(arm);
  const armR = add(new THREE.CapsuleGeometry(0.09, 0.32, 6, 12), body, 0.04, -0.22, 0, arm);
  armR.rotation.z = 0.15;

  // head: a squashed glossy sphere with a dark visor and glowing eyes
  const head = add(new THREE.SphereGeometry(0.52, 40, 28), body, 0, 1.62, 0);
  head.scale.set(1.18, 0.92, 1);
  const visor = add(new THREE.SphereGeometry(0.42, 40, 28), visorMat, 0, 1.6, 0.2);
  visor.scale.set(1.12, 0.66, 0.78);
  const eyeGeo = new THREE.CapsuleGeometry(0.055, 0.09, 4, 10);
  add(eyeGeo, eyes, -0.15, 1.62, 0.52);
  add(eyeGeo, eyes, 0.15, 1.62, 0.52);

  return { group: g, arm, eyes };
}

function buildDesk(screen: THREE.MeshStandardMaterial) {
  const white = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.35, clearcoat: 0.6 });
  const dark = new THREE.MeshPhysicalMaterial({ color: 0x1f2937, roughness: 0.3, clearcoat: 0.5 });
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  add(new THREE.BoxGeometry(2.1, 0.1, 1.05), white, 0, 0.82, 0);
  for (const [x, z] of [[-0.95, -0.42], [0.95, -0.42], [-0.95, 0.42], [0.95, 0.42]]) add(new THREE.BoxGeometry(0.07, 0.8, 0.07), white, x, 0.4, z);
  add(new THREE.BoxGeometry(0.08, 0.32, 0.08), dark, 0, 1.03, -0.25);
  add(new THREE.BoxGeometry(1.15, 0.7, 0.06), dark, 0, 1.45, -0.27);
  const scr = add(new THREE.PlaneGeometry(1.04, 0.6), screen, 0, 1.45, -0.235);
  scr.castShadow = false;
  add(new THREE.BoxGeometry(0.6, 0.03, 0.22), white, 0, 0.885, 0.2); // keyboard
  return g;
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
  const [anchors, setAnchors] = useState<Record<string, { x: number; y: number }>>({});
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
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = "scene__canvas";
    wrap.prepend(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    camera.position.set(10, 9.2, 10);
    camera.lookAt(0, 0.6, 0);

    scene.add(new THREE.HemisphereLight(0xffffff, 0xdfe5ee, 0.9));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(4, 12, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -12;
    sun.shadow.camera.right = 12;
    sun.shadow.camera.top = 12;
    sun.shadow.camera.bottom = -12;
    sun.shadow.bias = -0.0004;
    scene.add(sun);

    // floor + platform
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.1 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    const grid = new THREE.GridHelper(40, 40, 0xd5dbe4, 0xe3e7ee);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.55;
    grid.position.y = 0.001;
    scene.add(grid);

    const n = Math.max(agentsRef.current.length, 1);
    const platformLen = SPACING * (n - 1) + 4.2;
    const platform = new THREE.Mesh(
      new THREE.BoxGeometry(platformLen, 0.22, 4.4),
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.5, clearcoat: 0.4 }),
    );
    platform.rotation.y = Math.PI / 4;
    platform.position.y = 0.11;
    platform.receiveShadow = true;
    platform.castShadow = true;
    scene.add(platform);
    const top = 0.22;

    // glowing paths: a teal line around the platform's front edge and between desks
    const glowCore = new THREE.MeshBasicMaterial({ color: 0x2dd4bf });
    const glowHalo = new THREE.MeshBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.25, depthWrite: false });
    const pathPts = [] as THREE.Vector3[];
    for (let i = 0; i < n; i++) pathPts.push(slot(i, n).add(TOWARD.clone().multiplyScalar(1.35)).setY(top + 0.01));
    if (n === 1) pathPts.push(pathPts[0].clone().add(RIGHT.clone().multiplyScalar(1)));
    const ends = [
      pathPts[0].clone().add(RIGHT.clone().multiplyScalar(-1.8)),
      pathPts[pathPts.length - 1].clone().add(RIGHT.clone().multiplyScalar(1.8)),
    ];
    const curve = new THREE.CatmullRomCurve3([ends[0], ...pathPts, ends[1]]);
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 120, 0.025, 8), glowCore));
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 120, 0.12, 8), glowHalo));

    // one desk + robot + status ring per agent
    const rigs = new Map<string, RobotRig>();
    agentsRef.current.forEach((a, i) => {
      const base = slot(i, n);
      const c = robotColor(a.id, agentHue(a.id));
      const color = new THREE.Color().setHSL(c.h / 360, c.s / 100, c.l / 100);

      const screen = new THREE.MeshStandardMaterial({ color: 0x111827, emissive: STATUS_COLOR[a.status], emissiveIntensity: 0.9 });
      const desk = buildDesk(screen);
      desk.position.copy(base.clone().add(RIGHT.clone().multiplyScalar(0.55)).add(TOWARD.clone().multiplyScalar(-0.5))).setY(top);
      desk.rotation.y = Math.PI / 4;
      scene.add(desk);

      const { group, arm, eyes } = buildRobot(color);
      group.position.copy(base.clone().add(RIGHT.clone().multiplyScalar(-0.95)).add(TOWARD.clone().multiplyScalar(0.45))).setY(top);
      group.rotation.y = Math.PI / 4;
      scene.add(group);

      const ring = new THREE.MeshBasicMaterial({ color: STATUS_COLOR[a.status], transparent: true, opacity: 0.45, depthWrite: false });
      const ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.78, 48), ring);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.copy(group.position).setY(top + 0.012);
      scene.add(ringMesh);

      rigs.set(a.id, { group, arm, eyes, screen, ring, ringMesh, anchor: base.clone().setY(top + HEAD_Y), phase: i * 1.7 });
    });

    // size + card anchors
    const resize = () => {
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      const viewH = VIEW_WIDTH * (h / w);
      camera.left = -VIEW_WIDTH / 2;
      camera.right = VIEW_WIDTH / 2;
      // put the floor low in the frame so the cards have room above the robots
      camera.top = viewH * 0.74;
      camera.bottom = -viewH * 0.26;
      camera.updateProjectionMatrix();

      const next: Record<string, { x: number; y: number }> = {};
      for (const [id, rig] of rigs) {
        const p = rig.anchor.clone().project(camera);
        next[id] = { x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h };
      }
      setAnchors(next);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    resize();

    // animation
    const clock = new THREE.Clock();
    const color = new THREE.Color();
    let raf = 0;
    const tick = () => {
      const t = clock.getElapsedTime();
      for (const a of agentsRef.current) {
        const rig = rigs.get(a.id);
        if (!rig) continue;
        const s = a.status;
        const p = t + rig.phase;
        const baseY = top;
        rig.group.position.y = baseY + (s === "working" ? Math.abs(Math.sin(p * 4)) * 0.06 : s === "idle" ? Math.sin(p * 1.6) * 0.05 + 0.04 : 0);
        rig.group.rotation.z = s === "paused" ? -0.12 : 0;
        rig.group.rotation.x = s === "paused" ? 0.18 : 0;
        rig.arm.rotation.z = s === "waiting" ? 2.5 + Math.sin(p * 7) * 0.35 : s === "working" ? Math.sin(p * 8) * 0.25 : 0;

        const eye = s === "waiting" ? 0xff4d5e : s === "paused" ? 0x334155 : 0x7df9ff;
        rig.eyes.color.setHex(eye);
        rig.eyes.emissive.setHex(eye);
        rig.eyes.emissiveIntensity = s === "paused" ? 0.2 : 2.2 * (Math.sin(p * 0.9) > 0.97 ? 0.1 : 1);

        color.setHex(STATUS_COLOR[s]);
        rig.screen.emissive.copy(color);
        rig.screen.emissiveIntensity = s === "waiting" ? 0.6 + (Math.sin(t * 6) + 1) * 0.5 : s === "paused" ? 0.15 : 0.8;
        rig.ring.color.copy(color);
        const pulse = s === "waiting" ? 1 + (Math.sin(t * 5) + 1) * 0.12 : 1;
        rig.ringMesh.scale.setScalar(pulse);
        rig.ring.opacity = s === "waiting" ? 0.75 : 0.4;
      }
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    tick();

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
    // Rebuild only when the set of agents changes; status changes are read live from agentsRef.
  }, [idsKey]);

  if (failed) return <>{fallback}</>;

  return (
    <div className="scene" ref={wrapRef}>
      <div className="scene__head">
        <span className="office-head__eyebrow">Live office</span>
        <h2>
          They ask. <b>You answer.</b>
        </h2>
      </div>
      <div className="scene__cards">
        {agents.map((a) => {
          const pos = anchors[a.id];
          if (!pos) return null;
          return (
            <div key={a.id} className="scene__card" style={{ left: pos.x, top: pos.y }}>
              {renderCard(a)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

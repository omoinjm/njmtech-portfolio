"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { OmoiState } from "@/lib/omoi-states";
import { logger } from "@/utils/logger";

const OMOI_MODEL = "/omoi/omoi.glb";
const FRAME_INTERVAL_MS = 1000 / 30;

type Omoi3DProps = {
  state: OmoiState;
  /** Called once the model has drawn its first frame. */
  onReady: () => void;
  /** Called when 3D can't be shown (no WebGL, failed load, lost context). */
  onError: () => void;
};

type Rotation = [x: number, y: number, z: number];

type Pose = {
  head: Rotation;
  armL: Rotation;
  armR: Rotation;
  bodyY: number;
  turn: number;
};

/** Target pose for a state at time `t` (seconds). */
const getPose = (state: OmoiState, t: number): Pose => {
  const breath = Math.sin(t * 1.8);
  const pose: Pose = {
    head: [breath * 0.02, Math.sin(t * 0.7) * 0.14, 0],
    armL: [0, 0, 0.05 + breath * 0.03],
    armR: [0, 0, -0.05 - breath * 0.03],
    bodyY: breath * 0.01,
    turn: -0.28,
  };

  switch (state) {
    case "ready":
      pose.head = [0.04, 0, 0.1 + breath * 0.02];
      pose.turn = 0;
      break;
    case "thinking":
      pose.head = [0.06, -0.2 + Math.sin(t * 5) * 0.06, -0.16];
      pose.armR = [-2.3, 0, 0.05];
      pose.turn = 0.2 + Math.sin(t * 2.5) * 0.04;
      break;
    case "speaking":
      pose.head = [Math.sin(t * 8) * 0.07, Math.sin(t * 2.2) * 0.1, 0];
      pose.armL = [-0.35, 0, 0.35 + Math.sin(t * 4) * 0.15];
      pose.armR = [-0.35, 0, -0.35 + Math.sin(t * 4 + 1) * 0.15];
      pose.bodyY = Math.abs(Math.sin(t * 4)) * 0.04;
      pose.turn = 0;
      break;
    case "guide":
      pose.head = [0, 0, -0.1];
      pose.armL = [0, 0, 1.35 + Math.sin(t * 9) * 0.3];
      pose.turn = 0;
      break;
  }

  return pose;
};

const dampRotation = (
  part: THREE.Object3D,
  [x, y, z]: Rotation,
  delta: number,
) => {
  part.rotation.x = THREE.MathUtils.damp(part.rotation.x, x, 9, delta);
  part.rotation.y = THREE.MathUtils.damp(part.rotation.y, y, 9, delta);
  part.rotation.z = THREE.MathUtils.damp(part.rotation.z, z, 9, delta);
};

const disposeModel = (model: THREE.Object3D) => {
  model.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    node.geometry.dispose();
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    materials.forEach((material) => material.dispose());
  });
};

export const Omoi3D = ({ state, onReady, onError }: Omoi3DProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef(state);
  const callbacksRef = useRef({ onReady, onError });

  useEffect(() => {
    stateRef.current = state;
    callbacksRef.current = { onReady, onError };
  }, [state, onReady, onError]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch (error) {
      logger.warn("Omoi 3D unavailable, keeping sprite:", error);
      callbacksRef.current.onError();
      return undefined;
    }

    renderer.setClearAlpha(0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      24,
      container.clientWidth / (container.clientHeight || 1),
      0.1,
      20,
    );
    camera.position.set(0, 1.2, 5.3);
    camera.lookAt(0, 1.02, 0);

    const keyLight = new THREE.DirectionalLight("#ffffff", 2.2);
    keyLight.position.set(2, 3.5, 4);
    const rimLight = new THREE.DirectionalLight("#60a5fa", 1.6);
    rimLight.position.set(-3, 2, -2);
    scene.add(new THREE.HemisphereLight("#ffffff", "#64748b", 1.9), keyLight, rimLight);

    let model: THREE.Object3D | null = null;
    let animationFrame = 0;
    let previousTime = 0;
    let isReady = false;
    let isDisposed = false;

    const animate = (now: number) => {
      animationFrame = window.requestAnimationFrame(animate);
      if (!model || now - previousTime < FRAME_INTERVAL_MS - 2) return;

      const delta = Math.min((now - previousTime) / 1000, 0.1);
      previousTime = now;

      const pose = getPose(stateRef.current, now / 1000);
      const head = model.getObjectByName("head");
      const armL = model.getObjectByName("arm_l");
      const armR = model.getObjectByName("arm_r");
      if (head) dampRotation(head, pose.head, delta);
      if (armL) dampRotation(armL, pose.armL, delta);
      if (armR) dampRotation(armR, pose.armR, delta);
      model.position.y = THREE.MathUtils.damp(model.position.y, pose.bodyY, 12, delta);
      model.rotation.y = THREE.MathUtils.damp(model.rotation.y, pose.turn, 6, delta);

      renderer.render(scene, camera);

      if (!isReady) {
        isReady = true;
        callbacksRef.current.onReady();
      }
    };

    const handleVisibility = () => {
      window.cancelAnimationFrame(animationFrame);
      if (!document.hidden) animationFrame = window.requestAnimationFrame(animate);
    };

    const handleContextLost = () => {
      window.cancelAnimationFrame(animationFrame);
      callbacksRef.current.onError();
    };

    document.addEventListener("visibilitychange", handleVisibility);
    renderer.domElement.addEventListener("webglcontextlost", handleContextLost);

    new GLTFLoader().load(
      OMOI_MODEL,
      (gltf) => {
        if (isDisposed) {
          disposeModel(gltf.scene);
          return;
        }
        model = gltf.scene;
        scene.add(model);
        handleVisibility();
      },
      undefined,
      (error) => {
        if (isDisposed) return;
        logger.warn("Omoi 3D model failed to load, keeping sprite:", error);
        callbacksRef.current.onError();
      },
    );

    return () => {
      isDisposed = true;
      window.cancelAnimationFrame(animationFrame);
      document.removeEventListener("visibilitychange", handleVisibility);
      renderer.domElement.removeEventListener("webglcontextlost", handleContextLost);
      if (model) disposeModel(model);
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={containerRef} className="h-full w-full" aria-hidden="true" />;
};

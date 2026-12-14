import * as THREE from 'three';
import type { InspectableRef } from '../core/types';

export interface InteractionCallbacks {
  onHover?: (ref: InspectableRef | null, clientX: number, clientY: number) => void;
  onSelect?: (ref: InspectableRef | null) => void;
  onPointerNdc?: (nx: number, ny: number) => void;
}

export class InteractionManager {
  private camera: THREE.PerspectiveCamera;
  private domElement: HTMLElement;
  private targets: THREE.Object3D[];
  private callbacks: InteractionCallbacks;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private downPos = { x: 0, y: 0 };
  private hoveredRef: InspectableRef | null = null;
  private selectedRef: InspectableRef | null = null;

  readonly reticleGroup: THREE.Group;
  private reticleRing: THREE.Mesh;

  constructor(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    targets: THREE.Object3D[],
    callbacks: InteractionCallbacks = {},
  ) {
    this.camera = camera;
    this.domElement = domElement;
    this.targets = targets;
    this.callbacks = callbacks;

    this.reticleGroup = new THREE.Group();
    this.reticleGroup.name = 'InteractionReticles';
    this.reticleGroup.visible = false;

    this.reticleRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.38, 32),
      new THREE.MeshBasicMaterial({
        color: '#ebd08c',
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.reticleRing.rotation.x = -Math.PI / 2;
    this.reticleGroup.add(this.reticleRing);
    scene.add(this.reticleGroup);

    this.bindEvents();
  }

  setSelected(ref: InspectableRef | null): void {
    this.selectedRef = ref;
    if (!ref || !ref.object) {
      this.reticleGroup.visible = false;
    } else {
      this.reticleGroup.visible = true;
    }
  }

  private resolveInspectable(hitObj: THREE.Object3D | null): InspectableRef | null {
    let cur: THREE.Object3D | null = hitObj;
    while (cur) {
      if (cur.userData?.inspectable) {
        return cur.userData.inspectable as InspectableRef;
      }
      cur = cur.parent;
    }
    return null;
  }

  private pick(clientX: number, clientY: number): InspectableRef | null {
    const rect = this.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.targets, true);
    for (const h of hits) {
      const ref = this.resolveInspectable(h.object);
      if (ref) return ref;
    }
    return null;
  }

  private bindEvents(): void {
    this.domElement.addEventListener('pointerdown', (e) => {
      this.downPos.x = e.clientX;
      this.downPos.y = e.clientY;
    });

    this.domElement.addEventListener('pointermove', (e) => {
      const ref = this.pick(e.clientX, e.clientY);
      this.hoveredRef = ref;
      this.domElement.style.cursor = ref ? 'pointer' : 'grab';
      this.callbacks.onPointerNdc?.(this.pointer.x, this.pointer.y);
      this.callbacks.onHover?.(ref, e.clientX, e.clientY);
    });

    this.domElement.addEventListener('pointerleave', () => {
      this.hoveredRef = null;
      this.callbacks.onHover?.(null, 0, 0);
    });

    this.domElement.addEventListener('pointerup', (e) => {
      const dx = e.clientX - this.downPos.x;
      const dy = e.clientY - this.downPos.y;
      if (dx * dx + dy * dy > 36) return; // Dragged camera, not a click
      const ref = this.pick(e.clientX, e.clientY);
      this.setSelected(ref);
      this.callbacks.onSelect?.(ref);
    });
  }

  update(elapsed: number): void {
    const active = this.selectedRef ?? this.hoveredRef;
    if (!active?.object) {
      this.reticleGroup.visible = false;
      return;
    }
    const wp = new THREE.Vector3();
    active.object.getWorldPosition(wp);
    this.reticleGroup.visible = true;
    this.reticleGroup.position.set(wp.x, wp.y + 0.04, wp.z);
    const pulse = 1 + Math.sin(elapsed * 4.5) * 0.1;
    this.reticleRing.scale.set(pulse, pulse, 1);
    this.reticleRing.rotation.z = elapsed * 0.7;
  }
}

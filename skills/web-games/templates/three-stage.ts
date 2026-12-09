import * as THREE from 'three';

/**
 * A Three.js canvas that fills its container, stays sharp without melting phones, pauses completely,
 * and frees GPU memory when destroyed. Build the scene on `stage.scene` and put per-frame work in `onFrame`.
 */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  private last = -1; // time of the previous frame in ms; -1 = none yet
  private elapsed = 0;
  private running = false;
  private observer: ResizeObserver;

  constructor(
    private container: HTMLElement,
    private onFrame: (dt: number, elapsed: number) => void,
    options: { maxPixelRatio?: number; fov?: number } = {},
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // full density costs too much on 3x phones; 2 looks sharp and keeps 60 fps
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, options.maxPixelRatio ?? 2));
    this.renderer.domElement.style.display = 'block';
    container.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(options.fov ?? 60, 1, 0.1, 1000);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(container);
    this.resize();
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = -1;
    this.renderer.setAnimationLoop((time) => {
      // own timing rather than THREE.Clock (deprecated in recent releases); clamp so a long hitch doesn't teleport things
      const dt = this.last < 0 ? 0 : Math.min((time - this.last) / 1000, 1 / 20);
      this.last = time;
      this.elapsed += dt;
      this.onFrame(dt, this.elapsed);
      this.renderer.render(this.scene, this.camera);
    });
  }

  /** Stops the loop entirely: no frames, no updates. Timers and audio belong to the game and must pause too. */
  pause(): void {
    if (!this.running) return;
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }

  resize(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = `${w}px`;
    this.renderer.domElement.style.height = `${h}px`;
    this.camera.aspect = w / h;
    // keep the same horizontal view in portrait, so the road or field isn't cropped on phones
    this.camera.fov = w < h ? 75 : 60;
    this.camera.updateProjectionMatrix();
    if (!this.running) this.renderer.render(this.scene, this.camera);
  }

  /** Frees every geometry, material and texture in the scene, then the renderer. */
  destroy(): void {
    this.pause();
    this.observer.disconnect();
    this.scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      mesh.geometry?.dispose();
      const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      for (const material of materials) {
        for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
        material.dispose();
      }
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

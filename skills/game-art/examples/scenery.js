// Painted scenery for a Three.js game (from Moto Multiply). Textures come from scripts/prep_scenery.py.
// Everything painted is unlit and not tone-mapped, so it keeps the colours of the title picture.
import * as THREE from 'three';

const loader = new THREE.TextureLoader();
export function painted(url, wrapS = THREE.ClampToEdgeWrapping, wrapT = THREE.ClampToEdgeWrapping) {
  const t = loader.load(url);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.wrapS = wrapS;
  t.wrapT = wrapT;
  return t;
}
export const flat = (extra) => new THREE.MeshBasicMaterial({ toneMapped: false, ...extra });

/** Sky colour plus the far hills. Add it to the scene and copy camera.position into it every frame.
 *  horizonRow is the row of the picture that sits at eye level. */
export function paintedSky(url, { skyColour, horizonRow, width = 1536, height = 864, radius = 800 }) {
  const sky = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(radius + 100, 24, 12), flat({ color: skyColour, side: THREE.BackSide, depthWrite: false, fog: false }));
  dome.renderOrder = -3;
  const perPx = (Math.PI * 2 * radius) / 4 / width; // four copies, every other one mirrored: no seam
  const tex = painted(url, THREE.MirroredRepeatWrapping);
  tex.repeat.x = 4;
  const hills = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, height * perPx, 96, 1, true),
    flat({ map: tex, side: THREE.BackSide, transparent: true, depthWrite: false, fog: false }),
  );
  hills.position.y = (horizonRow - height / 2) * perPx;
  hills.renderOrder = -2;
  sky.add(dome, hills);
  return sky;
}

/** Plants as upright cards that always face the camera: two triangles each, one draw call per kind.
 *  atlas is plants.json; places is { kind: [{ x, y, z, h }] } with y at ground level and h the height. */
export function plantCards(url, atlas, places) {
  const material = flat({ map: painted(url), alphaTest: 0.5, side: THREE.DoubleSide });
  material.alphaToCoverage = true;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
      vec3 base = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      float size = length(instanceMatrix[1].xyz);
      vec3 face = cameraPosition - base;
      face.y = 0.0;
      face = normalize(face);
      vec3 wp = base + vec3(face.z, 0.0, -face.x) * transformed.x * size + vec3(0.0, transformed.y * size, 0.0);
      vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
      gl_Position = projectionMatrix * mvPosition;`);
  };
  const [W, H] = atlas.size;
  const group = new THREE.Group();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), at = new THREE.Vector3(), scale = new THREE.Vector3();
  for (const [kind, list] of Object.entries(places)) {
    if (!list.length) continue;
    const [x0, y0, x1, y1] = atlas.rects[kind];
    const g = new THREE.PlaneGeometry((x1 - x0) / (y1 - y0), 1).translate(0, 0.5, 0);
    const uv = g.attributes.uv;
    for (let v = 0; v < uv.count; v++) uv.setXY(v, (uv.getX(v) ? x1 : x0) / W, 1 - (uv.getY(v) ? y0 : y1) / H);
    const mesh = new THREE.InstancedMesh(g, material, list.length);
    list.forEach((p, n) => mesh.setMatrixAt(n, m.compose(at.set(p.x, p.y, p.z), q, scale.set(p.h, p.h, p.h))));
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return group;
}

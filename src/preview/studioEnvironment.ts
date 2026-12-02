import * as THREE from 'three';

/**
 * Generates a high-contrast photographic Studio Softbox IBL environment texture
 * using PMREMGenerator (zero external HDRI files).
 * Dark charcoal studio walls + bright softbox strips give machined aluminum, steel,
 * anodized collars, and matte Nylon PA-CF authentic specular roll-off and edge contrast
 * against the warm #FAF7F2 page canvas.
 */
export function buildStudioSoftboxEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  // Dark studio room base is essential so reflective metals show rich dark-to-bright gradients
  envScene.background = new THREE.Color(0x23262c);

  const disposables: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material }> = [];
  const addPanel = (
    w: number,
    h: number,
    pos: [number, number, number],
    lookAt: [number, number, number],
    colorHex: number,
    intensity: number
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat =
      intensity > 0
        ? new THREE.MeshBasicMaterial({
            color: new THREE.Color(colorHex).multiplyScalar(intensity),
            side: THREE.DoubleSide,
          })
        : new THREE.MeshBasicMaterial({
            color: colorHex,
            side: THREE.DoubleSide,
          });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    envScene.add(mesh);
    disposables.push({ geometry: geo, material: mat });
  };

  // Warm #FAF7F2 studio table bounce underneath
  addPanel(26, 26, [0, -7, 0], [0, 0, 0], 0xe8dfd3, 1.35);

  // Main overhead diffused softbox (illuminates horizontal machined flanges & bevels)
  addPanel(12, 12, [0, 11, 1.5], [0, 0, 0], 0xffffff, 5.8);

  // Crisp front-right key strip softbox (sharp vertical specular ribbon on cylindrical collars)
  addPanel(4.2, 13, [9.5, 4.5, 8.5], [0, 0.3, 0], 0xfffdf8, 6.4);

  // Warm front-left fill softbox
  addPanel(6.5, 9.5, [-10.0, 2.8, 7.0], [0, 0.2, 0], 0xf3ebe0, 3.1);

  // Back-left & back-right rim strips (separates dark PA-CF & navy cotton edges cleanly)
  addPanel(5.2, 12, [-7.2, 5.2, -9.5], [0, 0.4, 0], 0xeaf2ff, 5.0);
  addPanel(4.5, 11, [7.8, 4.5, -9.2], [0, 0.4, 0], 0xfff5e9, 4.0);

  // Deep matte black negative-fill flags on sides/rear for razor-sharp metallic contrast
  addPanel(9, 13, [11.5, 0.8, -1.5], [0, 0, 0], 0x0e1013, 0);
  addPanel(9, 13, [-11.5, 0.8, -1.5], [0, 0, 0], 0x101216, 0);
  addPanel(16, 7, [0, 1.0, -12.5], [0, 0, 0], 0x14161a, 0);

  const renderTarget = pmrem.fromScene(envScene, 0.025);

  for (const item of disposables) {
    item.geometry.dispose();
    item.material.dispose();
  }
  pmrem.dispose();

  return renderTarget;
}

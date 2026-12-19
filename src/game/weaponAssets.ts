import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { assetUrl } from '../utils/assets';

let m16Promise: Promise<GLTF> | null = null;
let m16Asset: GLTF | null = null;
let m16Attempts = 0;

export function loadM16Asset(onProgress?: (percent: number) => void): Promise<GLTF> {
  if (m16Asset) return Promise.resolve(m16Asset);
  if (!m16Promise) {
    m16Attempts++;
    m16Promise = new Promise((resolve, reject) => {
      new GLTFLoader().load(
        assetUrl('assets/models/m16_a2_assault_rifle_-_animated.glb'),
        (gltf) => {
          gltf.scene.updateMatrixWorld(true);
          let meshes = 0;
          gltf.scene.traverse((object) => {
            if ((object as { isMesh?: boolean }).isMesh) meshes++;
          });
          if (meshes === 0) {
            reject(new Error('M16A2 asset loaded without visible meshes.'));
            return;
          }
          m16Asset = gltf;
          resolve(gltf);
        },
        (event) => {
          if (event.total > 0) onProgress?.(Math.min(99, Math.floor((event.loaded / event.total) * 100)));
        },
        (error) => reject(error),
      );
    });
    void m16Promise.catch(() => {
      m16Promise = null;
    });
  }
  return m16Promise;
}

export function getCachedM16Asset(): GLTF | null {
  return m16Asset;
}

export function createM16Instance(): GLTF | null {
  if (!m16Asset) return null;
  return {
    ...m16Asset,
    scene: cloneSkeleton(m16Asset.scene),
  };
}

export function retryM16Asset(onProgress?: (percent: number) => void): Promise<GLTF> {
  m16Promise = null;
  m16Asset = null;
  m16Attempts++;
  return loadM16Asset(onProgress);
}

export function m16LoadAttemptCount() {
  return m16Attempts;
}

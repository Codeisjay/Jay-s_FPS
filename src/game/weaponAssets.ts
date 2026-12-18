import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

let m16Promise: Promise<GLTF> | null = null;

export function loadM16Asset(): Promise<GLTF> {
  if (!m16Promise) {
    m16Promise = new Promise((resolve, reject) => {
      new GLTFLoader().load(
        '/assets/models/m16_a2_assault_rifle_-_animated.glb',
        resolve,
        undefined,
        reject,
      );
    });
  }
  return m16Promise;
}

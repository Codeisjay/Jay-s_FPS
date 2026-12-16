/* Verifies the character rig: IK hand placement, gun position, muzzle direction, crouch/jump poses. */
function fakeCtx(): unknown {
  const grad = { addColorStop: () => undefined };
  return new Proxy(
    {},
    {
      get(_t, p) {
        if (p === 'createLinearGradient' || p === 'createRadialGradient') return () => grad;
        return () => undefined;
      },
      set() {
        return true;
      },
    },
  );
}
(globalThis as unknown as { document: unknown }).document = { createElement: () => ({ width: 256, height: 64, getContext: () => fakeCtx() }) };
(globalThis as unknown as { window: unknown }).window = {};

import * as THREE from 'three';
import { buildCharacter, updateCharacter, headHeight } from './src/game/character';

let failures = 0;
const ok = (c: boolean, m: string) => {
  console.log((c ? '  ✓ ' : '  ✗ ') + m);
  if (!c) failures++;
};

for (const team of ['blue', 'red'] as const) {
  for (const kind of ['rifle', 'smg', 'dmr'] as const) {
    const rig = buildCharacter(team, 'tester', kind);
    const state = {
      dt: 1 / 60,
      time: 0.5,
      speed: 0,
      moving: false,
      sprinting: false,
      crouch: 0,
      airborne: false,
      aimPitch: 0,
      aiming: false,
      reloadProgress: -1,
      fireKick: 0,
      dead: false,
      deathT: 0,
      yaw: 0,
    };
    updateCharacter(rig, state);
    rig.root.position.set(0, 0, 0);
    rig.root.rotation.y = 0;
    rig.root.updateMatrixWorld(true);

    const upper = new THREE.Vector3().setFromMatrixPosition(rig.upper.matrixWorld);
    const gunPos = new THREE.Vector3().setFromMatrixPosition(rig.gun.matrixWorld);
    const muzzleLocal = rig.muzzle.position;
    const muzzleWorld = rig.muzzle.getWorldPosition(new THREE.Vector3());
    const gloveR = rig.armR.elbow.children[1].getWorldPosition(new THREE.Vector3());
    const gloveL = rig.armL.elbow.children[1].getWorldPosition(new THREE.Vector3());
    const bootL = rig.legL.ankle.children[0].getWorldPosition(new THREE.Vector3());
    const head = rig.head.getWorldPosition(new THREE.Vector3());
    const pointerMaterial = rig.enemyPointer.material;

    // expected grip targets in upper space
    const gripR = new THREE.Vector3(-0.15, -0.08, 0.11).add(upper);
    const gripL = new THREE.Vector3(-0.02, -0.02, 0.44).add(upper);
    const errR = gloveR.distanceTo(gripR);
    const errL = gloveL.distanceTo(gripL);

    console.log(`\n[${team} ${kind}]`);
    ok(errR < 0.09, `right hand near pistol grip (err ${errR.toFixed(3)}m)`);
    ok(errL < 0.12, `left hand near foregrip (err ${errL.toFixed(3)}m)`);
    ok(muzzleWorld.z > 0.4 && Math.abs(muzzleWorld.x) < 0.5, `muzzle forward of body (z=${muzzleWorld.z.toFixed(2)}, x=${muzzleWorld.x.toFixed(2)})`);
    ok(gunPos.z > 0 && gunPos.y > upper.y - 0.3, `gun held in front of chest (z=${gunPos.z.toFixed(2)})`);
    ok(Math.abs(bootL.y) < 0.25, `boot near ground level (y=${bootL.y.toFixed(2)})`);
    ok(Math.abs(head.y - headHeight(0)) < 0.2, `head height sane (${head.y.toFixed(2)})`);
    ok(muzzleLocal.z > 0.5, 'muzzle offset local to mount');
    ok(!rig.enemyPointer.visible && rig.enemyPointer.position.y > headHeight(0), 'enemy pointer starts hidden above the head');
    ok(
      pointerMaterial instanceof THREE.SpriteMaterial && pointerMaterial.depthTest && !pointerMaterial.sizeAttenuation,
      'enemy pointer keeps depth occlusion and a stable distant size',
    );

    // muzzle direction should follow the aim pitch
    state.aimPitch = 0.6;
    state.aiming = true;
    updateCharacter(rig, state);
    rig.root.updateMatrixWorld(true);
    const up2 = rig.muzzle.getWorldPosition(new THREE.Vector3());
    ok(up2.y > muzzleWorld.y + 0.15, `muzzle rises when aiming up (${up2.y.toFixed(2)} > ${muzzleWorld.y.toFixed(2)})`);

    // crouch pose: head lowers, feet stay down
    state.aimPitch = 0;
    state.crouch = 1;
    state.airborne = false;
    updateCharacter(rig, state);
    rig.root.updateMatrixWorld(true);
    const headC = rig.head.getWorldPosition(new THREE.Vector3()).y;
    const bootC = rig.legL.ankle.children[0].getWorldPosition(new THREE.Vector3()).y;
    ok(headC < head.y - 0.1, `crouch lowers head (${headC.toFixed(2)})`);
    ok(Math.abs(bootC) < 0.35, `crouch keeps boots near ground (${bootC.toFixed(2)})`);

    // reload animation moves the support hand
    state.crouch = 0;
    state.reloadProgress = 0.5;
    updateCharacter(rig, state);
    rig.root.updateMatrixWorld(true);
    const gloveLr = rig.armL.elbow.children[1].getWorldPosition(new THREE.Vector3());
    ok(gloveLr.distanceTo(gripL) > 0.08, `reload moves support hand off the foregrip (${gloveLr.distanceTo(gripL).toFixed(2)})`);

    // death pose
    state.reloadProgress = -1;
    state.dead = true;
    state.deathT = 0.8;
    updateCharacter(rig, state);
    ok(rig.body.rotation.z > 1, `death tips the body (${rig.body.rotation.z.toFixed(2)})`);
    rig.dispose();
  }
}

console.log('\n' + (failures === 0 ? 'RIG TESTS PASSED' : failures + ' RIG FAILURES'));
process.exit(failures ? 1 : 0);

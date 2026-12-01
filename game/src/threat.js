// Ember Isle — the night threat: grey wolves with red eyes. They slip
// out of the trees after dusk, hunt the survivor, and scatter at dawn.
// A shelter keeps them at bay; a torch makes them circle instead of
// charging; three axe hits send one down and leave meat behind.

import {
  AXE_ARC,
  AXE_RANGE,
  PALETTE,
  TORCH_WOLF_KEEPOUT,
  WOLF_BITE_COOLDOWN,
  WOLF_BITE_DAMAGE,
  WOLF_BITE_RANGE,
  WOLF_HEALTH,
  WOLF_MAX_ALIVE,
  WOLF_SPEED,
  WOLF_SPAWN_RADIUS,
  boxMesh,
  coneMesh,
  distance2d,
  sphereMesh,
} from './config.js';

function buildWolfMesh() {
  const wolf = new THREE.Group();
  const body = boxMesh(1.5, 0.7, 0.6, PALETTE.wolfFur);
  body.position.y = 0.75;
  wolf.add(body);
  const belly = boxMesh(1.3, 0.3, 0.5, PALETTE.wolfBelly);
  belly.position.y = 0.5;
  wolf.add(belly);
  const head = boxMesh(0.55, 0.5, 0.55, PALETTE.wolfFur);
  head.position.set(0.95, 1.05, 0);
  wolf.add(head);
  const snout = boxMesh(0.35, 0.25, 0.3, PALETTE.wolfBelly);
  snout.position.set(1.35, 0.95, 0);
  wolf.add(snout);
  const earLeft = coneMesh(0.14, 0.3, PALETTE.wolfFur, 4);
  earLeft.position.set(0.85, 1.4, 0.18);
  wolf.add(earLeft);
  const earRight = coneMesh(0.14, 0.3, PALETTE.wolfFur, 4);
  earRight.position.set(0.85, 1.4, -0.18);
  wolf.add(earRight);
  // Red eyes: the first thing you see in the dark.
  const eyeMat = new THREE.MeshBasicMaterial({ color: PALETTE.wolfEye });
  for (const side of [0.16, -0.16]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), eyeMat);
    eye.position.set(1.24, 1.12, side);
    wolf.add(eye);
  }
  const tail = boxMesh(0.6, 0.14, 0.14, PALETTE.wolfFur);
  tail.position.set(-0.95, 0.95, 0);
  tail.rotation.z = 0.5;
  wolf.add(tail);
  const legs = [];
  for (const [lx, lz] of [[0.55, 0.22], [0.55, -0.22], [-0.55, 0.22], [-0.55, -0.22]]) {
    const leg = boxMesh(0.16, 0.55, 0.16, PALETTE.wolfFur);
    leg.position.set(lx, 0.28, lz);
    wolf.add(leg);
    legs.push(leg);
  }
  return { group: wolf, legs };
}

export function createThreat(scene, rng, heightAt) {
  const threat = {
    wolves: [],
    spawnTimer: 6,
  };

  threat.spawnWolf = function spawnWolf(x, z) {
    const built = buildWolfMesh();
    const wolf = {
      x,
      z,
      angle: 0,
      health: WOLF_HEALTH,
      biteTimer: 0,
      walkPhase: rng() * Math.PI * 2,
      flashTimer: 0,
      group: built.group,
      legs: built.legs,
      body: built.group.children[0],
    };
    wolf.group.position.set(x, heightAt(x, z), z);
    scene.add(wolf.group);
    threat.wolves.push(wolf);
    return wolf;
  };

  threat.spawnAtEdge = function spawnAtEdge(playerX, playerZ) {
    const angle = rng() * Math.PI * 2;
    const x = playerX + Math.cos(angle) * WOLF_SPAWN_RADIUS;
    const z = playerZ + Math.sin(angle) * WOLF_SPAWN_RADIUS;
    const clamped = Math.sqrt(x * x + z * z) > 44 ? { x: x * 0.9, z: z * 0.9 } : { x, z };
    return threat.spawnWolf(clamped.x, clamped.z);
  };

  threat.removeWolf = function removeWolf(wolf) {
    scene.remove(wolf.group);
    const index = threat.wolves.indexOf(wolf);
    if (index !== -1) threat.wolves.splice(index, 1);
  };

  // An axe swing hurts every wolf inside range and inside the swing arc.
  // Returns how many wolves were hit.
  threat.axeHit = function axeHit(playerX, playerZ, playerAngle) {
    let hits = 0;
    for (const wolf of [...threat.wolves]) {
      const d = distance2d(playerX, playerZ, wolf.x, wolf.z);
      if (d > AXE_RANGE) continue;
      const toWolf = Math.atan2(wolf.x - playerX, wolf.z - playerZ);
      let diff = toWolf - playerAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) > AXE_ARC / 2 + 0.5) continue;
      wolf.health -= 1;
      wolf.flashTimer = 0.25;
      // A short knockback away from the player: enough to feel, small
      // enough that a second swing still reaches the wolf.
      const kx = (wolf.x - playerX) / Math.max(0.5, d);
      const kz = (wolf.z - playerZ) / Math.max(0.5, d);
      wolf.x += kx * 0.6;
      wolf.z += kz * 0.6;
      hits += 1;
      if (wolf.health <= 0) {
        threat.removeWolf(wolf);
      }
    }
    return hits;
  };

  threat.update = function updateThreat(dt, player, isNight, nearShelter, torches, state) {
    // Spawn pressure: none by day, a steady trickle after dusk.
    if (isNight) {
      threat.spawnTimer -= dt;
      const wanted = Math.min(WOLF_MAX_ALIVE, 1 + Math.floor(state.day / 2));
      if (threat.spawnTimer <= 0 && threat.wolves.length < wanted) {
        threat.spawnAtEdge(player.x, player.z);
        threat.spawnTimer = 13 + rng() * 6;
        state.events.push('wolfSpawned');
      }
    } else {
      // Dawn scatters the pack: wolves flee to the trees and vanish.
      for (const wolf of [...threat.wolves]) {
        const away = Math.atan2(wolf.x - player.x, wolf.z - player.z);
        wolf.x += Math.sin(away) * WOLF_SPEED * 1.4 * dt;
        wolf.z += Math.cos(away) * WOLF_SPEED * 1.4 * dt;
        if (distance2d(wolf.x, wolf.z, player.x, player.z) > 48) threat.removeWolf(wolf);
      }
      threat.spawnTimer = 4;
    }

    for (const wolf of [...threat.wolves]) {
      wolf.biteTimer -= dt;
      wolf.walkPhase += dt * 10;
      const d = distance2d(wolf.x, wolf.z, player.x, player.z);

      // A shelter is safe ground and a torch is a wall of fire: wolves
      // circle at a distance instead of charging in.
      let keepout = 0;
      if (nearShelter) keepout = Math.max(keepout, 9);
      for (const torch of torches) {
        if (distance2d(wolf.x, wolf.z, torch.x, torch.z) < TORCH_WOLF_KEEPOUT + 3) {
          keepout = Math.max(keepout, TORCH_WOLF_KEEPOUT);
        }
      }
      const approachDistance = Math.max(d, keepout + 0.5);

      if (d > 1.4 && approachDistance > 1.4) {
        // Chase the player, or hold at the keep-out ring.
        const targetX = d > keepout ? player.x : wolf.x + (wolf.x - player.x) * 0.1;
        const targetZ = d > keepout ? player.z : wolf.z + (wolf.z - player.z) * 0.1;
        const dx = targetX - wolf.x;
        const dz = targetZ - wolf.z;
        const len = Math.sqrt(dx * dx + dz * dz) || 1;
        const speed = state.shotMode ? WOLF_SPEED * 0.55 : WOLF_SPEED;
        wolf.x += (dx / len) * speed * dt;
        wolf.z += (dz / len) * speed * dt;
        wolf.angle = Math.atan2(dx, dz);
      } else if (d <= WOLF_BITE_RANGE && wolf.biteTimer <= 0 && !state.shotMode) {
        wolf.biteTimer = WOLF_BITE_COOLDOWN;
        state.events.push('wolfBite');
        state.health = Math.max(0, state.health - WOLF_BITE_DAMAGE);
      }

      wolf.group.position.set(wolf.x, heightAt(wolf.x, wolf.z), wolf.z);
      wolf.group.rotation.y = wolf.angle;
      const legSwing = Math.sin(wolf.walkPhase) * 0.5;
      wolf.legs[0].rotation.x = legSwing;
      wolf.legs[3].rotation.x = legSwing;
      wolf.legs[1].rotation.x = -legSwing;
      wolf.legs[2].rotation.x = -legSwing;
      if (wolf.flashTimer > 0) {
        wolf.flashTimer -= dt;
        wolf.body.material.emissive.setHex(0x881111);
      } else {
        wolf.body.material.emissive.setHex(0x000000);
      }
    }
  };

  return threat;
}

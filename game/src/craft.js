// Ember Isle — inventory, crafting and building. Gathering fills the
// pack; the pack becomes a campfire, a shelter or a torch; the campfire
// turns raw meat into a meal worth eating.

import {
  BUILD_COSTS,
  CAMPFIRE_HEAL_RADIUS,
  FOOD,
  PALETTE,
  SHELTER_SAFE_RADIUS,
  boxMesh,
  coneMesh,
  cylinderMesh,
  dodecaMesh,
  distance2d,
  sphereMesh,
} from './config.js';

export function createCraft(scene, heightAt) {
  const craft = {
    structures: [],
    fireLights: [],
  };

  craft.canAfford = function canAfford(inventory, kind) {
    const cost = BUILD_COSTS[kind];
    for (const key of Object.keys(cost)) {
      if ((inventory[key] || 0) < cost[key]) return false;
    }
    return true;
  };

  craft.missingFor = function missingFor(inventory, kind) {
    const cost = BUILD_COSTS[kind];
    const missing = [];
    for (const key of Object.keys(cost)) {
      const have = inventory[key] || 0;
      if (have < cost[key]) missing.push(`${cost[key] - have} more ${key}`);
    }
    return missing.join(' and ');
  };

  function buildCampfireMesh() {
    const group = new THREE.Group();
    for (let i = 0; i < 7; i += 1) {
      const angle = (i / 7) * Math.PI * 2;
      const stone = dodecaMesh(0.28, PALETTE.rockDark);
      stone.position.set(Math.cos(angle) * 0.85, 0.15, Math.sin(angle) * 0.85);
      group.add(stone);
    }
    for (let i = 0; i < 3; i += 1) {
      const log = cylinderMesh(0.12, 0.12, 1.1, PALETTE.treeTrunk, 6);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = (i / 3) * Math.PI;
      log.position.y = 0.25;
      group.add(log);
    }
    const flame = coneMesh(0.45, 1.1, PALETTE.fireOuter, 8, { emissive: 0xff5a00 });
    flame.position.y = 0.8;
    flame.name = 'flame';
    group.add(flame);
    const core = coneMesh(0.24, 0.7, PALETTE.fireCore, 8, { emissive: 0xffc23c });
    core.position.y = 0.75;
    core.name = 'flameCore';
    group.add(core);
    const light = new THREE.PointLight(PALETTE.fireLight, 1.6, 22, 1.6);
    light.position.y = 1.6;
    light.name = 'fireLight';
    group.add(light);
    return group;
  }

  function buildShelterMesh() {
    const group = new THREE.Group();
    // An A-frame lean-to: two slanted roofs meeting at a ridge.
    const leftRoof = boxMesh(0.25, 3.4, 4.2, PALETTE.shelterRoof);
    leftRoof.position.set(-0.85, 1.35, 0);
    leftRoof.rotation.z = 0.55;
    group.add(leftRoof);
    const rightRoof = boxMesh(0.25, 3.4, 4.2, PALETTE.shelterWood);
    rightRoof.position.set(0.85, 1.35, 0);
    rightRoof.rotation.z = -0.55;
    group.add(rightRoof);
    const ridge = cylinderMesh(0.12, 0.12, 4.4, PALETTE.treeTrunk, 6);
    ridge.rotation.x = Math.PI / 2;
    ridge.position.y = 2.75;
    group.add(ridge);
    // A bedroll inside, and a little woodpile by the door.
    const bedroll = boxMesh(0.9, 0.3, 2.0, 0x7a4a3a);
    bedroll.position.set(0, 0.2, 0.4);
    group.add(bedroll);
    for (let i = 0; i < 4; i += 1) {
      const log = cylinderMesh(0.14, 0.14, 0.9, PALETTE.treeTrunk, 6);
      log.rotation.z = Math.PI / 2;
      log.position.set(2.1, 0.16 + Math.floor(i / 2) * 0.3, -1.2 + (i % 2) * 0.5);
      group.add(log);
    }
    return group;
  }

  function buildTorchMesh() {
    const group = new THREE.Group();
    const pole = cylinderMesh(0.09, 0.12, 2.2, PALETTE.treeTrunk, 6);
    pole.position.y = 1.1;
    group.add(pole);
    const wrap = cylinderMesh(0.16, 0.12, 0.4, PALETTE.playerPants, 6);
    wrap.position.y = 2.2;
    group.add(wrap);
    const flame = coneMesh(0.3, 0.8, PALETTE.fireOuter, 8, { emissive: 0xff5a00 });
    flame.position.y = 2.7;
    flame.name = 'flame';
    group.add(flame);
    const light = new THREE.PointLight(PALETTE.fireLight, 1.1, 14, 1.8);
    light.position.y = 2.7;
    light.name = 'fireLight';
    group.add(light);
    return group;
  }

  // Place a structure in front of the player. Returns the structure or
  // null when the pack cannot pay for it.
  craft.build = function buildStructure(kind, inventory, x, z, facing) {
    if (!craft.canAfford(inventory, kind)) return null;
    const cost = BUILD_COSTS[kind];
    for (const key of Object.keys(cost)) inventory[key] -= cost[key];
    let mesh;
    if (kind === 'campfire') mesh = buildCampfireMesh();
    else if (kind === 'shelter') mesh = buildShelterMesh();
    else mesh = buildTorchMesh();
    const forward = 2.6;
    const px = x + Math.sin(facing) * forward;
    const pz = z + Math.cos(facing) * forward;
    mesh.position.set(px, heightAt(px, pz), pz);
    mesh.rotation.y = facing + Math.PI / 2;
    scene.add(mesh);
    const structure = { kind, x: px, z: pz, group: mesh };
    craft.structures.push(structure);
    if (kind === 'campfire' || kind === 'torch') {
      craft.fireLights.push(structure);
    }
    return structure;
  };

  craft.nearestStructure = function nearestStructure(kind, x, z, range) {
    let best = null;
    let bestDistance = range;
    for (const s of craft.structures) {
      if (kind && s.kind !== kind) continue;
      const d = distance2d(x, z, s.x, s.z);
      if (d < bestDistance) {
        bestDistance = d;
        best = s;
      }
    }
    return best;
  };

  craft.nearCampfire = function nearCampfire(x, z) {
    return craft.nearestStructure('campfire', x, z, CAMPFIRE_HEAL_RADIUS) !== null;
  };

  craft.nearShelter = function nearShelter(x, z) {
    return craft.nearestStructure('shelter', x, z, SHELTER_SAFE_RADIUS) !== null;
  };

  // Eating: berries are safe, raw meat is a gamble, cooked meat is best.
  craft.eat = function eatFood(inventory, kind, state) {
    if ((inventory[kind] || 0) <= 0) return false;
    const food = FOOD[kind];
    if (!food) return false;
    inventory[kind] -= 1;
    state.hunger = Math.min(100, state.hunger + food.hunger);
    state.health = Math.max(0, Math.min(100, state.health + food.health));
    return true;
  };

  // Cooking at a campfire turns raw meat into a proper meal.
  craft.cook = function cookMeat(inventory) {
    if ((inventory.meat || 0) <= 0) return false;
    inventory.meat -= 1;
    inventory.cooked = (inventory.cooked || 0) + 1;
    return true;
  };

  // Firelight flicker: flames breathe, lights dance a little.
  craft.update = function updateCraft(time) {
    for (const s of craft.fireLights) {
      const flame = s.group.getObjectByName('flame');
      const core = s.group.getObjectByName('flameCore');
      const light = s.group.getObjectByName('fireLight');
      const flicker = 0.85 + Math.sin(time * 11 + s.x) * 0.1 + Math.sin(time * 23 + s.z) * 0.05;
      if (flame) flame.scale.set(1, flicker, 1);
      if (core) core.scale.set(1, 2 - flicker, 1);
      if (light) light.intensity = (s.kind === 'campfire' ? 1.6 : 1.1) * flicker;
    }
  };

  return craft;
}

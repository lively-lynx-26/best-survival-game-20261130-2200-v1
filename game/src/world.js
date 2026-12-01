// Ember Isle — the island itself: terrain, sea, sky, sun, moon, stars,
// clouds and the small life that makes the island feel lived-in.
// The terrain height is one pure function so the player, the wolves,
// the trees and the campfire all stand on the same ground.

import { ISLAND_RADIUS, PALETTE, TERRAIN_SEGMENTS, TERRAIN_SIZE, clamp, coneMesh, lambert, lerp } from './config.js';

function baseHeight(x, z) {
  const r = Math.sqrt(x * x + z * z);
  const hills =
    1.6 * Math.sin(x * 0.08) * Math.cos(z * 0.06) +
    0.9 * Math.sin(x * 0.21 + 1.7) * Math.sin(z * 0.17 + 0.6) +
    0.35 * Math.sin(x * 0.5) * Math.cos(z * 0.45);
  // The shore falls away into the sea past the island's edge.
  const edge = clamp((r - ISLAND_RADIUS) / 10, 0, 1);
  return lerp(hills, -1.8, edge * edge);
}

export function createWorld(scene, rng) {
  const world = {
    clouds: [],
    stars: null,
    starMaterial: null,
    fireflies: null,
    fireflyMaterial: null,
    fireflyBase: [],
    moon: null,
    sunDisc: null,
    time: 0,
  };

  world.heightAt = function heightAt(x, z) {
    return baseHeight(x, z);
  };

  // Terrain: a displaced plane with vertex colours — green hills,
  // a sand ring at the shore, darker green in the hollows.
  const terrainGeo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, TERRAIN_SEGMENTS, TERRAIN_SEGMENTS);
  terrainGeo.rotateX(-Math.PI / 2);
  const positions = terrainGeo.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  const grass = new THREE.Color(PALETTE.grass);
  const grassDark = new THREE.Color(PALETTE.grassDark);
  const sand = new THREE.Color(PALETTE.sand);
  const tmpColor = new THREE.Color();
  for (let i = 0; i < positions.count; i += 1) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    const h = baseHeight(x, z);
    positions.setY(i, h);
    const r = Math.sqrt(x * x + z * z);
    if (h < 0.35 || r > ISLAND_RADIUS - 4) tmpColor.copy(sand);
    else tmpColor.copy(grass).lerp(grassDark, clamp(0.5 - h * 0.25, 0, 0.7));
    // A patchy meadow: a little noise in the green itself.
    const patch = 0.5 + 0.5 * Math.sin(x * 0.35 + 2.0) * Math.sin(z * 0.31);
    tmpColor.multiplyScalar(0.92 + patch * 0.16);
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();
  const terrain = new THREE.Mesh(terrainGeo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  terrain.receiveShadow = true;
  scene.add(terrain);

  // The sea around the island, two tones of blue.
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(600, 600),
    lambert(PALETTE.sea, { transparent: true, opacity: 0.94 }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -0.55;
  scene.add(sea);
  const seaDeep = new THREE.Mesh(
    new THREE.PlaneGeometry(140, 140),
    lambert(PALETTE.seaDeep, { transparent: true, opacity: 0.5 }),
  );
  seaDeep.rotation.x = -Math.PI / 2;
  seaDeep.position.y = -0.45;
  scene.add(seaDeep);

  // Sun disc and moon, moved by the day/night module.
  world.sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(3.2, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xffe9a8, fog: false }),
  );
  scene.add(world.sunDisc);
  world.moon = new THREE.Mesh(
    new THREE.SphereGeometry(2.4, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xe8ecff, fog: false }),
  );
  scene.add(world.moon);

  // Stars: a shell of points that fades in after dusk.
  const starCount = 420;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i += 1) {
    const theta = rng() * Math.PI * 2;
    const phi = rng() * Math.PI * 0.45;
    const radius = 180;
    starPositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = radius * Math.cos(phi) + 8;
    starPositions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  world.starMaterial = new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false });
  world.stars = new THREE.Points(starGeo, world.starMaterial);
  scene.add(world.stars);

  // Fireflies drift low over the grass at night.
  const flyCount = 70;
  const flyPositions = new Float32Array(flyCount * 3);
  for (let i = 0; i < flyCount; i += 1) {
    const x = (rng() * 2 - 1) * 40;
    const z = (rng() * 2 - 1) * 40;
    flyPositions[i * 3] = x;
    flyPositions[i * 3 + 1] = baseHeight(x, z) + 0.8 + rng() * 1.2;
    flyPositions[i * 3 + 2] = z;
    world.fireflyBase.push({ x, z, phase: rng() * Math.PI * 2 });
  }
  const flyGeo = new THREE.BufferGeometry();
  flyGeo.setAttribute('position', new THREE.BufferAttribute(flyPositions, 3));
  world.fireflyMaterial = new THREE.PointsMaterial({ color: 0xcfff7a, size: 2.4, sizeAttenuation: false, transparent: true, opacity: 0 });
  world.fireflies = new THREE.Points(flyGeo, world.fireflyMaterial);
  scene.add(world.fireflies);

  // Clouds: flat white clusters drifting slowly across the sky.
  for (let i = 0; i < 8; i += 1) {
    const cloud = new THREE.Group();
    const puffs = 2 + Math.floor(rng() * 3);
    for (let p = 0; p < puffs; p += 1) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(2.2 + rng() * 2.2, 8, 6),
        new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }),
      );
      puff.position.set(p * 3.2 - puffs * 1.6, rng() * 1.2, rng() * 2 - 1);
      puff.scale.y = 0.45;
      cloud.add(puff);
    }
    cloud.position.set((rng() * 2 - 1) * 90, 26 + rng() * 10, (rng() * 2 - 1) * 90);
    scene.add(cloud);
    world.clouds.push(cloud);
  }

  // Grass tufts and wildflowers: cheap little cones and dots that make
  // the ground read as a meadow instead of a flat green sheet.
  const tuftGeo = new THREE.ConeGeometry(0.22, 0.7, 5);
  const tuftMat = lambert(PALETTE.grassDark);
  const tuftMatLight = lambert(PALETTE.treeLeafLight);
  for (let i = 0; i < 130; i += 1) {
    const x = (rng() * 2 - 1) * ISLAND_RADIUS;
    const z = (rng() * 2 - 1) * ISLAND_RADIUS;
    if (Math.sqrt(x * x + z * z) > ISLAND_RADIUS - 3) continue;
    const tuft = new THREE.Mesh(tuftGeo, rng() > 0.5 ? tuftMat : tuftMatLight);
    tuft.position.set(x, baseHeight(x, z) + 0.3, z);
    tuft.rotation.y = rng() * Math.PI;
    scene.add(tuft);
  }
  const flowerColors = [0xe86a8a, 0xffd23c, 0xffffff, 0xc98af0];
  for (let i = 0; i < 36; i += 1) {
    const x = (rng() * 2 - 1) * (ISLAND_RADIUS - 6);
    const z = (rng() * 2 - 1) * (ISLAND_RADIUS - 6);
    const flower = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 5), lambert(PALETTE.grassDark));
    stem.position.y = 0.25;
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 8, 6),
      lambert(flowerColors[Math.floor(rng() * flowerColors.length)], { emissive: 0x222222 }),
    );
    head.position.y = 0.55;
    flower.add(stem);
    flower.add(head);
    flower.position.set(x, baseHeight(x, z), z);
    scene.add(flower);
  }

  // Rain: one points cloud, hidden until the weather turns.
  const rainCount = 500;
  const rainPositions = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i += 1) {
    rainPositions[i * 3] = (rng() * 2 - 1) * 55;
    rainPositions[i * 3 + 1] = rng() * 30;
    rainPositions[i * 3 + 2] = (rng() * 2 - 1) * 55;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  world.rainMaterial = new THREE.PointsMaterial({ color: 0xaaccee, size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0 });
  world.rain = new THREE.Points(rainGeo, world.rainMaterial);
  world.rain.visible = false;
  scene.add(world.rain);
  world.rainCount = rainCount;

  world.update = function updateWorld(dt, playerX, playerZ, nightFactor, raining) {
    world.time += dt;
    for (const cloud of world.clouds) {
      cloud.position.x += dt * 0.55;
      if (cloud.position.x > 100) cloud.position.x = -100;
    }
    // Fireflies wander and blink after dark.
    if (nightFactor > 0.05) {
      world.fireflyMaterial.opacity = nightFactor * 0.9;
      const pos = world.fireflies.geometry.attributes.position;
      for (let i = 0; i < world.fireflyBase.length; i += 1) {
        const base = world.fireflyBase[i];
        pos.setX(i, base.x + Math.sin(world.time * 0.7 + base.phase) * 1.6);
        pos.setZ(i, base.z + Math.cos(world.time * 0.5 + base.phase) * 1.6);
        pos.setY(i, baseHeight(base.x, base.z) + 0.9 + Math.sin(world.time * 1.3 + base.phase) * 0.5);
      }
      pos.needsUpdate = true;
    } else {
      world.fireflyMaterial.opacity = 0;
    }
    // Rain falls around the player.
    if (raining) {
      world.rain.visible = true;
      world.rainMaterial.opacity = 0.65;
      world.rain.position.x = playerX;
      world.rain.position.z = playerZ;
      const pos = world.rain.geometry.attributes.position;
      for (let i = 0; i < world.rainCount; i += 1) {
        let y = pos.getY(i) - dt * 26;
        if (y < 0) y = 28;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
    } else {
      world.rain.visible = false;
    }
  };

  return world;
}

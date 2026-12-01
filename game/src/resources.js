// Ember Isle — the things you gather: pine trees for wood, boulders
// for stone, berry bushes for food. Hit a node, it shakes and shrinks;
// empty it and it grows back somewhere nearby after a while.

import {
  GATHER_RANGE,
  ISLAND_RADIUS,
  NODE_HITS,
  NODE_RESPAWN_SECONDS,
  NODE_YIELD,
  PALETTE,
  boxMesh,
  coneMesh,
  cylinderMesh,
  dodecaMesh,
  distance2d,
  sphereMesh,
} from './config.js';

function scatterPosition(rng, minRadius) {
  for (let tries = 0; tries < 40; tries += 1) {
    const angle = rng() * Math.PI * 2;
    const radius = minRadius + rng() * (ISLAND_RADIUS - 6 - minRadius);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (Math.sqrt(x * x + z * z) < ISLAND_RADIUS - 4) return { x, z };
  }
  return { x: 10, z: -8 };
}

function buildTreeMesh() {
  const tree = new THREE.Group();
  const trunk = cylinderMesh(0.28, 0.42, 2.2, PALETTE.treeTrunk, 7);
  trunk.position.y = 1.1;
  tree.add(trunk);
  const leaves = coneMesh(1.7, 3.4, PALETTE.treeLeaf, 8);
  leaves.position.y = 3.4;
  tree.add(leaves);
  const top = coneMesh(1.2, 2.4, PALETTE.treeLeafLight, 8);
  top.position.y = 5.0;
  tree.add(top);
  return tree;
}

function buildRockMesh(rng) {
  const rock = new THREE.Group();
  const main = dodecaMesh(1.1 + rng() * 0.4, PALETTE.rock);
  main.position.y = 0.7;
  main.scale.y = 0.75;
  rock.add(main);
  const small = dodecaMesh(0.55, PALETTE.rockDark);
  small.position.set(0.9, 0.35, 0.4);
  rock.add(small);
  return rock;
}

function buildBushMesh(rng) {
  const bush = new THREE.Group();
  const leaves = sphereMesh(1.15, PALETTE.berryLeaf, 9, 7);
  leaves.position.y = 0.8;
  leaves.scale.y = 0.8;
  bush.add(leaves);
  for (let i = 0; i < 7; i += 1) {
    const berry = sphereMesh(0.14, PALETTE.berryFruit, 7, 6);
    const angle = rng() * Math.PI * 2;
    berry.position.set(Math.cos(angle) * 0.95, 0.6 + rng() * 0.7, Math.sin(angle) * 0.95);
    bush.add(berry);
  }
  return bush;
}

export function createResources(scene, rng, heightAt) {
  const resources = {
    nodes: [],
  };

  function addNode(kind, x, z) {
    let mesh;
    if (kind === 'tree') mesh = buildTreeMesh();
    else if (kind === 'rock') mesh = buildRockMesh(rng);
    else mesh = buildBushMesh(rng);
    mesh.position.set(x, heightAt(x, z), z);
    mesh.rotation.y = rng() * Math.PI * 2;
    scene.add(mesh);
    const node = {
      kind,
      x,
      z,
      hitsLeft: NODE_HITS[kind],
      maxHits: NODE_HITS[kind],
      mesh,
      alive: true,
      shake: 0,
      respawnAt: 0,
    };
    resources.nodes.push(node);
    return node;
  }

  // The starting island: enough of everything within a short walk.
  const counts = { tree: 34, rock: 16, bush: 14 };
  for (const kind of ['tree', 'rock', 'bush']) {
    for (let i = 0; i < counts[kind]; i += 1) {
      const pos = scatterPosition(rng, 6);
      addNode(kind, pos.x, pos.z);
    }
  }

  resources.nearestNode = function nearestNode(x, z, range) {
    let best = null;
    let bestDistance = range;
    for (const node of resources.nodes) {
      if (!node.alive) continue;
      const d = distance2d(x, z, node.x, node.z);
      if (d < bestDistance) {
        bestDistance = d;
        best = node;
      }
    }
    return best;
  };

  // One axe hit on a node. Returns the yield when the node is emptied,
  // or null while it still stands.
  resources.hitNode = function hitNode(node) {
    if (!node.alive) return null;
    node.hitsLeft -= 1;
    node.shake = 0.35;
    const scale = 0.55 + (0.45 * node.hitsLeft) / node.maxHits;
    node.mesh.scale.setScalar(scale);
    if (node.hitsLeft > 0) return null;
    node.alive = false;
    node.mesh.visible = false;
    node.respawnAt = 0; // set by the caller from the game clock
    return NODE_YIELD[node.kind];
  };

  resources.respawnDue = function respawnDue(now) {
    for (const node of resources.nodes) {
      if (node.alive || node.respawnAt === 0 || now < node.respawnAt) continue;
      const pos = scatterPosition(rng, 6);
      node.x = pos.x;
      node.z = pos.z;
      node.mesh.position.set(pos.x, heightAt(pos.x, pos.z), pos.z);
      node.hitsLeft = node.maxHits;
      node.mesh.scale.setScalar(1);
      node.mesh.visible = true;
      node.alive = true;
      node.respawnAt = 0;
    }
  };

  resources.scheduleRespawn = function scheduleRespawn(node, now) {
    node.respawnAt = now + NODE_RESPAWN_SECONDS;
  };

  resources.update = function updateResources(dt) {
    for (const node of resources.nodes) {
      if (!node.alive || node.shake <= 0) continue;
      node.shake -= dt;
      node.mesh.rotation.z = Math.sin(node.shake * 40) * 0.06 * (node.shake / 0.35);
      if (node.shake <= 0) node.mesh.rotation.z = 0;
    }
  };

  resources.countAlive = function countAlive(kind) {
    let count = 0;
    for (const node of resources.nodes) if (node.alive && node.kind === kind) count += 1;
    return count;
  };

  resources.gatherRange = GATHER_RANGE;
  return resources;
}

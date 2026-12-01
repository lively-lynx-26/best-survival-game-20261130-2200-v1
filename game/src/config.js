// Ember Isle — shared tuning, palette, seeded random and mesh helpers.
// Every number that shapes the game lives here so the rest of the code
// reads like the design: gather, build, survive the night, repeat.

export const GAME_TITLE = 'Ember Isle';
export const GAME_SUBTITLE = 'Survive five days on a wild island';

// One game day in seconds of real time. Five days is the win line.
export const DAY_LENGTH = 150;
export const WIN_DAY = 6;

// World size: the island is a disc of grass ringed by sand and sea.
export const ISLAND_RADIUS = 46;
export const TERRAIN_SIZE = 140;
export const TERRAIN_SEGMENTS = 64;

// Player movement and survival drains.
export const PLAYER_WALK_SPEED = 6.0;
export const PLAYER_RUN_SPEED = 8.6;
export const PLAYER_RADIUS = 0.9;
export const HUNGER_DRAIN_PER_SECOND = 0.24;
export const RUN_HUNGER_MULTIPLIER = 1.8;
export const NIGHT_HUNGER_MULTIPLIER = 1.2;
export const STARVE_DAMAGE_PER_SECOND = 2.0;
export const CAMPFIRE_HEAL_PER_SECOND = 2.0;
export const SHELTER_HEAL_PER_SECOND = 1.5;
export const IDLE_HEAL_PER_SECOND = 0.3;

// Gathering: how many hits a node takes and what it drops.
export const NODE_HITS = { tree: 3, rock: 3, bush: 2 };
export const NODE_YIELD = { tree: { wood: 3 }, rock: { stone: 2 }, bush: { berry: 3 } };
export const NODE_RESPAWN_SECONDS = 45;
export const GATHER_RANGE = 3.0;
export const AXE_RANGE = 3.4;
export const AXE_ARC = 1.9; // radians of swing arc in front of the player

// Building costs. A campfire answers the cold and the dark, a shelter
// answers the wolves, a torch answers the night itself.
export const BUILD_COSTS = {
  campfire: { wood: 5, stone: 3 },
  shelter: { wood: 8, stone: 2 },
  torch: { wood: 2, stone: 1 },
};
export const BUILD_LABELS = {
  campfire: 'Campfire',
  shelter: 'Shelter',
  torch: 'Torch',
};
export const CAMPFIRE_HEAL_RADIUS = 6;
export const SHELTER_SAFE_RADIUS = 8;
export const TORCH_WOLF_KEEPOUT = 4.5;

// Wolves: the night threat. They hunt after dusk and leave at dawn.
export const WOLF_HEALTH = 3;
export const WOLF_SPEED = 4.4;
export const WOLF_BITE_DAMAGE = 12;
export const WOLF_BITE_COOLDOWN = 1.2;
export const WOLF_BITE_RANGE = 1.9;
export const WOLF_SPAWN_RADIUS = 40;
export const WOLF_MAX_ALIVE = 4;

// Food: berries are safe, raw meat is a gamble, cooked meat is the prize.
export const FOOD = {
  berry: { hunger: 20, health: 0 },
  meat: { hunger: 15, health: -4 },
  cooked: { hunger: 50, health: 8 },
};

// Earthy palette shared by the 3D world and the DOM HUD.
export const PALETTE = {
  grass: 0x5d8a4a,
  grassDark: 0x4a7038,
  sand: 0xd9c08a,
  sea: 0x2e6f8e,
  seaDeep: 0x1d4e68,
  treeTrunk: 0x6b4a2f,
  treeLeaf: 0x3f7031,
  treeLeafLight: 0x5d9440,
  rock: 0x8d8d94,
  rockDark: 0x6e6e76,
  berryLeaf: 0x2f5d2a,
  berryFruit: 0xc23b4e,
  playerSkin: 0xe8b98a,
  playerTunic: 0xb8643c,
  playerPants: 0x4a3b2e,
  playerHair: 0x3a2a1a,
  axeHandle: 0x7a5230,
  axeHead: 0xb8bcc4,
  wolfFur: 0x4a4a52,
  wolfBelly: 0x8a8a92,
  wolfEye: 0xff2a22,
  fireCore: 0xffc23c,
  fireOuter: 0xff6a1e,
  fireLight: 0xff9a3c,
  shelterWood: 0x8a6a42,
  shelterRoof: 0x6b8a4a,
  skyDay: 0x87bfe8,
  skyDusk: 0xe8905a,
  skyNight: 0x0b1026,
  skyDawn: 0xf2a56b,
  sunDay: 0xfff2cc,
  moonLight: 0x8fa8ff,
};

// Deterministic random: the same seed grows the same island, so every
// screenshot preset and every replay starts from the same world.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function distance2d(ax, az, bx, bz) {
  const dx = ax - bx;
  const dz = az - bz;
  return Math.sqrt(dx * dx + dz * dz);
}

// Small mesh helpers so the world builders stay readable. All materials
// are flat Lambert: cheap, and the low-poly look is the game's art style.
export function lambert(color, extra) {
  const options = { color };
  if (extra) Object.assign(options, extra);
  return new THREE.MeshLambertMaterial(options);
}

export function boxMesh(width, height, depth, color, extra) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), lambert(color, extra));
  mesh.castShadow = true;
  return mesh;
}

export function coneMesh(radius, height, color, segments, extra) {
  const mesh = new THREE.Mesh(new THREE.ConeGeometry(radius, height, segments || 8), lambert(color, extra));
  mesh.castShadow = true;
  return mesh;
}

export function cylinderMesh(topRadius, bottomRadius, height, color, segments, extra) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(topRadius, bottomRadius, height, segments || 8),
    lambert(color, extra),
  );
  mesh.castShadow = true;
  return mesh;
}

export function sphereMesh(radius, color, widthSegments, heightSegments, extra) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius, widthSegments || 10, heightSegments || 8),
    lambert(color, extra),
  );
  mesh.castShadow = true;
  return mesh;
}

export function dodecaMesh(radius, color, extra) {
  const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(radius, 0), lambert(color, extra));
  mesh.castShadow = true;
  return mesh;
}

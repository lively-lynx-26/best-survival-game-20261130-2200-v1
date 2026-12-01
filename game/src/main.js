// Ember Isle — the game itself: a survivor, an island, five days.
// This file wires the modules together and runs the loop: move, gather,
// build, fight, eat, sleep through the night, and do it again until
// dawn of day six — or until the wolves win.

import { createAudio } from './audio.js';
import {
  AXE_RANGE,
  CAMPFIRE_HEAL_RADIUS,
  DAY_LENGTH,
  GATHER_RANGE,
  HUNGER_DRAIN_PER_SECOND,
  IDLE_HEAL_PER_SECOND,
  NIGHT_HUNGER_MULTIPLIER,
  PLAYER_RUN_SPEED,
  PLAYER_WALK_SPEED,
  RUN_HUNGER_MULTIPLIER,
  SHELTER_HEAL_PER_SECOND,
  CAMPFIRE_HEAL_PER_SECOND,
  STARVE_DAMAGE_PER_SECOND,
  WIN_DAY,
  clamp,
  mulberry32,
} from './config.js';
import { createCraft } from './craft.js';
import { createDayNight } from './daynight.js';
import { createHud } from './hud.js';
import { createInput } from './input.js';
import { createPlayer } from './player.js';
import { createResources } from './resources.js';
import { applyShotPreset, runSelfTest } from './shots.js';
import { createThreat } from './threat.js';
import { createWorld } from './world.js';

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || 1;
const shotName = params.get('shot');
const selfTest = params.get('selftest') === '1';

const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 400);

const rng = mulberry32(seed);
const audio = createAudio();
const world = createWorld(scene, rng);
const dayNight = createDayNight(scene, world, rng);
const player = createPlayer(scene, world.heightAt);
const resources = createResources(scene, rng, world.heightAt);
const craft = createCraft(scene, world.heightAt);
const threat = createThreat(scene, rng, world.heightAt);

const state = {
  phase: 'title',
  time: 0,
  day: 1,
  dayTime: 0.2,
  health: 100,
  hunger: 100,
  clockLabel: '08:48',
  inventory: { wood: 0, stone: 0, berry: 0, meat: 0, cooked: 0 },
  builtCounts: { campfire: 0, shelter: 0, torch: 0 },
  kills: 0,
  gathered: 0,
  events: [],
  shotMode: false,
  wolfCount: 0,
  running: false,
};

const game = {
  state,
  player,
  resources,
  craft,
  threat,
  dayNight,
  world,
  step,
};

function refreshBuiltCounts() {
  state.builtCounts.campfire = craft.structures.filter((s) => s.kind === 'campfire').length;
  state.builtCounts.shelter = craft.structures.filter((s) => s.kind === 'shelter').length;
  state.builtCounts.torch = craft.structures.filter((s) => s.kind === 'torch').length;
}

function tryGather() {
  const nearest = resources.nearestNode(player.x, player.z, GATHER_RANGE);
  if (!nearest) return false;
  player.startSwing();
  audio.playChop();
  const yieldBack = resources.hitNode(nearest);
  if (!yieldBack) return true;
  for (const key of Object.keys(yieldBack)) {
    state.inventory[key] = (state.inventory[key] || 0) + yieldBack[key];
    hud.pulseInventory(key);
    hud.logMessage(`+${yieldBack[key]} ${key === 'wood' ? 'Wood' : key === 'stone' ? 'Stone' : 'Berries'}`);
  }
  state.gathered += 1;
  resources.scheduleRespawn(nearest, state.time);
  audio.playPickup();
  return true;
}

function swingAxe() {
  if (!player.startSwing()) return;
  audio.playSwing();
  const wolvesBefore = threat.wolves.length;
  const hits = threat.axeHit(player.x, player.z, player.angle);
  if (hits > 0) {
    audio.playHit();
    if (threat.wolves.length < wolvesBefore) {
      state.kills += 1;
      state.inventory.meat = (state.inventory.meat || 0) + 1;
      hud.pulseInventory('meat');
      hud.logMessage('Wolf down! +1 Raw Meat');
      audio.playWolfDie();
    } else {
      hud.logMessage('You hit the wolf!');
    }
  }
}

function tryBuild(kind) {
  if (state.phase !== 'play') return;
  if (!craft.canAfford(state.inventory, kind)) {
    hud.logMessage(`Not enough to build: ${craft.missingFor(state.inventory, kind)}`);
    return;
  }
  const built = craft.build(kind, state.inventory, player.x, player.z, player.angle);
  if (!built) return;
  refreshBuiltCounts();
  audio.playBuild();
  const names = { campfire: 'Campfire lit — warmth and light', shelter: 'Shelter raised — the wolves keep their distance', torch: 'Torch planted — the dark pulls back' };
  hud.logMessage(names[kind]);
}

function tryCook() {
  if (!craft.nearCampfire(player.x, player.z)) return;
  if (!craft.cook(state.inventory)) {
    hud.logMessage('No raw meat to cook.');
    return;
  }
  hud.pulseInventory('cooked');
  hud.logMessage('Cooked meat — a proper meal.');
  audio.playCook();
}

function tryEat(kind) {
  if (state.phase !== 'play') return;
  if (!craft.eat(state.inventory, kind, state)) {
    hud.logMessage(kind === 'berry' ? 'No berries in your pack.' : 'Nothing to eat.');
    return;
  }
  audio.playEat();
  const names = { berry: 'Ate berries (+20 food)', meat: 'Ate raw meat — risky (+15 food, -4 health)', cooked: 'Ate cooked meat (+50 food, +8 health)' };
  hud.logMessage(names[kind]);
}

const hud = createHud(document, {
  canAfford: (kind) => craft.canAfford(state.inventory, kind),
  nearCampfire: () => craft.nearCampfire(player.x, player.z),
  onStart: () => {
    audio.unlock();
    state.phase = 'play';
    hud.hideAllScreens();
    hud.logMessage('Day 1. Gather wood and stone before dark.');
  },
  onRestart: () => window.location.reload(),
  onResume: () => {
    state.phase = 'play';
    hud.hideAllScreens();
  },
  onBuild: tryBuild,
  onCook: tryCook,
  onEat: tryEat,
});

const input = createInput(canvas, () => {
  if (state.phase !== 'play') return;
  if (!tryGather()) swingAxe();
}, () => {
  if (state.phase === 'play') {
    state.phase = 'paused';
    hud.show('pause-screen');
  } else if (state.phase === 'paused') {
    state.phase = 'play';
    hud.hideAllScreens();
  }
});

window.addEventListener('keydown', () => audio.unlock(), { once: true });
window.addEventListener('mousedown', () => audio.unlock(), { once: true });
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function drainEvents() {
  for (const event of state.events) {
    if (event === 'wolfBite') {
      audio.playHurt();
      hud.flashDamage();
      player.flashHurt();
      hud.logMessage('A wolf bit you! -12 health');
    } else if (event === 'wolfSpawned') {
      audio.playGrowl();
      hud.logMessage('A wolf slips out of the trees…');
    } else if (event === 'duskWarning') {
      audio.playDusk();
      hud.logMessage('Dusk falls. The wolves will come.');
    } else if (event === 'dawnBreak') {
      audio.playDawn();
      hud.logMessage('Dawn breaks. You survived another night.');
    } else if (event === 'rainStart') {
      hud.logMessage('Rain rolls in over the island.');
    } else if (event === 'rainEnd') {
      hud.logMessage('The rain passes.');
    }
  }
  state.events.length = 0;
}

function step(dt) {
  state.time += dt;
  const playing = state.phase === 'play';

  if (playing) {
    // Movement.
    const move = input.moveVector();
    state.running = input.isRunning() && (move.x !== 0 || move.z !== 0);
    const speed = state.running ? PLAYER_RUN_SPEED : PLAYER_WALK_SPEED;
    player.update(dt, move.x, move.z, speed, state.running);

    // Gather / attack from the keyboard.
    if (input.consumeInteract()) tryGather();
    if (input.consumeAttack()) swingAxe();
    if (input.consumeClick()) {
      // Clicks are handled by the canvas handler; nothing to do here.
    }
    if (input.keys.KeyC) {
      if (!step.cookHeld) {
        step.cookHeld = true;
        tryCook();
      }
    } else {
      step.cookHeld = false;
    }
    if (input.keys.KeyF) {
      if (!step.eatHeld) {
        step.eatHeld = true;
        tryEat('berry');
      }
    } else {
      step.eatHeld = false;
    }
    if (input.keys.KeyG) {
      if (!step.eatHeldG) {
        step.eatHeldG = true;
        tryEat('cooked');
      }
    } else {
      step.eatHeldG = false;
    }
    if (input.keys.Digit1) {
      if (!step.buildHeld1) {
        step.buildHeld1 = true;
        tryBuild('campfire');
      }
    } else {
      step.buildHeld1 = false;
    }
    if (input.keys.Digit2) {
      if (!step.buildHeld2) {
        step.buildHeld2 = true;
        tryBuild('shelter');
      }
    } else {
      step.buildHeld2 = false;
    }
    if (input.keys.Digit3) {
      if (!step.buildHeld3) {
        step.buildHeld3 = true;
        tryBuild('torch');
      }
    } else {
      step.buildHeld3 = false;
    }

    // Hunger, health and healing.
    const nightNow = dayNight.isNight(state.dayTime);
    let drain = HUNGER_DRAIN_PER_SECOND;
    if (state.running) drain *= RUN_HUNGER_MULTIPLIER;
    if (nightNow) drain *= NIGHT_HUNGER_MULTIPLIER;
    state.hunger = clamp(state.hunger - drain * dt, 0, 100);
    if (state.hunger <= 0) {
      state.health = clamp(state.health - STARVE_DAMAGE_PER_SECOND * dt, 0, 100);
    }
    let heal = 0;
    if (craft.nearCampfire(player.x, player.z)) heal += CAMPFIRE_HEAL_PER_SECOND;
    if (craft.nearShelter(player.x, player.z)) heal += SHELTER_HEAL_PER_SECOND;
    if (heal === 0 && state.hunger > 60) heal += IDLE_HEAL_PER_SECOND;
    if (heal > 0) state.health = clamp(state.health + heal * dt, 0, 100);

    // The clock, the weather and the win line.
    const clock = dayNight.update(dt, state);
    state.clockLabel = dayNight.clockLabel(state.dayTime);
    if (state.day >= WIN_DAY) {
      state.phase = 'won';
      hud.showEnd(true, state);
    } else if (state.health <= 0) {
      state.phase = 'over';
      hud.showEnd(false, state);
    }

    // The world keeps turning: nodes regrow, wolves hunt, fires flicker.
    resources.respawnDue(state.time);
    resources.update(dt);
    const nearShelter = craft.nearShelter(player.x, player.z);
    const torches = craft.structures.filter((s) => s.kind === 'torch');
    threat.update(dt, player, dayNight.isNight(state.dayTime), nearShelter, torches, state);
    state.wolfCount = threat.wolves.length;
    craft.update(state.time);
    world.update(dt, player.x, player.z, clock.night, dayNight.raining);
    audio.updateFireCrackle(dt, craft.nearCampfire(player.x, player.z));
    drainEvents();
  } else if (state.phase === 'title') {
    // Behind the title screen the island turns slowly in the morning light.
    state.dayTime = 0.2;
    state.clockLabel = dayNight.clockLabel(state.dayTime);
    dayNight.update(0, state);
    world.update(dt, 0, 0, 0, false);
    craft.update(state.time);
  } else {
    // Paused, over or won: the world holds still, the fire still burns.
    craft.update(state.time);
  }

  // Camera: a high three-quarter view that follows the survivor and
  // always shows the ground ahead, where the danger comes from.
  const targetX = player.x;
  const targetZ = player.z;
  if (state.phase === 'title') {
    const orbit = state.time * 0.08;
    camera.position.set(Math.cos(orbit) * 55, 30, Math.sin(orbit) * 55);
    camera.lookAt(0, 0, 0);
  } else {
    // Closer than a map view, higher than eye level: the survivor reads
    // as a character, and the ground ahead stays in frame.
    const desiredX = targetX;
    const desiredY = world.heightAt(targetX, targetZ) + 15;
    const desiredZ = targetZ + 11;
    camera.position.x += (desiredX - camera.position.x) * Math.min(1, dt * 4);
    camera.position.y += (desiredY - camera.position.y) * Math.min(1, dt * 4);
    camera.position.z += (desiredZ - camera.position.z) * Math.min(1, dt * 4);
    camera.lookAt(targetX, world.heightAt(targetX, targetZ) + 1, targetZ - 1.5);
  }

  // The HUD reads the nearest node for its prompt line.
  const nearest = resources.nearestNode(player.x, player.z, GATHER_RANGE);
  hud.update(state, dayNight.phaseOf(state.dayTime), nearest);
}

// Boot: title screen for people, a chosen moment for screenshots,
// or the self-test for the headless runner.
if (selfTest) {
  state.phase = 'play';
  hud.hideAllScreens();
  renderer.render(scene, camera);
  runSelfTest(game);
  renderer.render(scene, camera);
} else if (shotName) {
  applyShotPreset(game, shotName);
  hud.hideAllScreens();
  camera.position.set(player.x, world.heightAt(player.x, player.z) + 15, player.z + 11);
  camera.lookAt(player.x, world.heightAt(player.x, player.z) + 1, player.z - 1.5);
  renderer.render(scene, camera);
} else {
  hud.show('title-screen');
  camera.position.set(55, 30, 0);
  camera.lookAt(0, 0, 0);
  renderer.render(scene, camera);
}

let lastNow = performance.now();
function frame(now) {
  const dt = clamp((now - lastNow) / 1000, 0, 0.05);
  lastNow = now;
  step(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
if (!selfTest) requestAnimationFrame(frame);

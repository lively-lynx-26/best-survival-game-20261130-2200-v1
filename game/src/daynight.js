// Ember Isle — the day/night rhythm that the whole game hangs on.
// Days are for gathering and building; dusk is the warning; night is
// when the wolves come out. Rain sometimes rolls in and greys the sky.

import { DAY_LENGTH, PALETTE, clamp, lerp } from './config.js';

const SKY_DAY = new THREE.Color(PALETTE.skyDay);
const SKY_DUSK = new THREE.Color(PALETTE.skyDusk);
const SKY_NIGHT = new THREE.Color(PALETTE.skyNight);
const SKY_DAWN = new THREE.Color(PALETTE.skyDawn);
const SUN_DAY = new THREE.Color(PALETTE.sunDay);
const SUN_DUSK = new THREE.Color(0xff9a4a);
const MOON = new THREE.Color(PALETTE.moonLight);

export function createDayNight(scene, world, rng) {
  const dayNight = {
    sunLight: null,
    hemiLight: null,
    rainUntil: 0,
    nextRainAt: 60 + rng() * 60,
    raining: false,
    announcedDusk: false,
    announcedDawn: false,
  };

  dayNight.sunLight = new THREE.DirectionalLight(0xfff2cc, 1.1);
  dayNight.sunLight.position.set(40, 60, 20);
  dayNight.sunLight.castShadow = true;
  dayNight.sunLight.shadow.mapSize.set(1024, 1024);
  dayNight.sunLight.shadow.camera.left = -60;
  dayNight.sunLight.shadow.camera.right = 60;
  dayNight.sunLight.shadow.camera.top = 60;
  dayNight.sunLight.shadow.camera.bottom = -60;
  dayNight.sunLight.shadow.camera.far = 220;
  scene.add(dayNight.sunLight);
  scene.add(dayNight.sunLight.target);

  dayNight.hemiLight = new THREE.HemisphereLight(0xbfd9ff, 0x4a7038, 0.75);
  scene.add(dayNight.hemiLight);

  scene.background = new THREE.Color(PALETTE.skyDay);
  scene.fog = new THREE.Fog(PALETTE.skyDay, 70, 190);

  // dayTime 0..1: 0 = dawn, 0.05..0.55 = day, 0.55..0.68 = dusk,
  // 0.68..0.95 = night, 0.95..1 = dawn again.
  dayNight.phaseOf = function phaseOf(dayTime) {
    if (dayTime < 0.05 || dayTime >= 0.95) return 'dawn';
    if (dayTime < 0.55) return 'day';
    if (dayTime < 0.68) return 'dusk';
    return 'night';
  };

  dayNight.isNight = function isNight(dayTime) {
    return dayNight.phaseOf(dayTime) === 'night' || dayNight.phaseOf(dayTime) === 'dusk';
  };

  dayNight.nightFactor = function nightFactor(dayTime) {
    const phase = dayNight.phaseOf(dayTime);
    if (phase === 'night') return 1;
    if (phase === 'dusk') return lerp(0.25, 1, (dayTime - 0.55) / 0.13);
    if (phase === 'dawn') {
      if (dayTime >= 0.95) return lerp(1, 0.25, (dayTime - 0.95) / 0.05);
      return lerp(0.25, 0, dayTime / 0.05);
    }
    return 0;
  };

  dayNight.clockLabel = function clockLabel(dayTime) {
    // The island day runs 06:00 to 06:00.
    const hours = 6 + dayTime * 24;
    const h = Math.floor(hours) % 24;
    const m = Math.floor((hours - Math.floor(hours)) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  };

  dayNight.update = function updateDayNight(dt, state) {
    const before = dayNight.phaseOf(state.dayTime);
    state.dayTime += dt / DAY_LENGTH;
    if (state.dayTime >= 1) {
      state.dayTime -= 1;
      state.day += 1;
      dayNight.announcedDawn = false;
      dayNight.announcedDusk = false;
    }
    const phase = dayNight.phaseOf(state.dayTime);
    const night = dayNight.nightFactor(state.dayTime);

    // Dusk and dawn are the two moments the game announces.
    if (phase === 'dusk' && before !== 'dusk' && !dayNight.announcedDusk) {
      dayNight.announcedDusk = true;
      state.events.push('duskWarning');
    }
    if (phase === 'dawn' && before !== 'dawn' && !dayNight.announcedDawn && state.day > 1) {
      dayNight.announcedDawn = true;
      state.events.push('dawnBreak');
    }

    // Weather: rain rolls in on its own schedule and greys everything.
    if (!dayNight.raining && state.time > dayNight.nextRainAt) {
      dayNight.raining = true;
      dayNight.rainUntil = state.time + 18 + rng() * 14;
      state.events.push('rainStart');
    }
    if (dayNight.raining && state.time > dayNight.rainUntil) {
      dayNight.raining = false;
      dayNight.nextRainAt = state.time + 70 + rng() * 80;
      state.events.push('rainEnd');
    }

    // Sky colour: day blue, dusk orange, night deep blue, dawn gold.
    const sky = new THREE.Color();
    if (phase === 'day') sky.copy(SKY_DAY);
    else if (phase === 'dusk') sky.copy(SKY_DUSK).lerp(SKY_NIGHT, (state.dayTime - 0.55) / 0.13);
    else if (phase === 'night') sky.copy(SKY_NIGHT);
    else if (state.dayTime >= 0.95) sky.copy(SKY_NIGHT).lerp(SKY_DAWN, (state.dayTime - 0.95) / 0.05);
    else sky.copy(SKY_DAWN).lerp(SKY_DAY, state.dayTime / 0.05);
    if (dayNight.raining) sky.lerp(new THREE.Color(0x5a6a78), 0.45);
    scene.background.copy(sky);
    scene.fog.color.copy(sky);

    // The sun arcs across the sky; the moon takes over at night.
    const sunAngle = state.dayTime * Math.PI * 2 - Math.PI / 2;
    const sunHeight = Math.sin(sunAngle);
    const sunX = Math.cos(sunAngle) * 90;
    const sunY = Math.max(6, sunHeight * 80);
    world.sunDisc.position.set(sunX, sunY, 30);
    world.sunDisc.visible = sunHeight > -0.08;
    world.moon.position.set(-sunX, Math.max(10, -sunHeight * 70), -30);
    world.moon.visible = night > 0.15;

    const sunColor = new THREE.Color();
    if (phase === 'day') sunColor.copy(SUN_DAY);
    else if (phase === 'dusk' || phase === 'dawn') sunColor.copy(SUN_DUSK);
    else sunColor.copy(MOON);
    dayNight.sunLight.color.copy(sunColor);
    dayNight.sunLight.intensity = lerp(1.15, 0.12, night);
    dayNight.sunLight.position.set(sunX, sunY, 30);
    dayNight.hemiLight.intensity = lerp(0.75, 0.22, night);
    world.starMaterial.opacity = night * 0.95;

    return { phase, night };
  };

  return dayNight;
}

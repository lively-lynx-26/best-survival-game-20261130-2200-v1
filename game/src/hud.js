// Ember Isle — the HUD, drawn as DOM over the 3D canvas in the same
// earthy art as the world: health and hunger bars, the day and clock,
// the pack, the build buttons, the prompt line and the event log.

import { BUILD_COSTS, BUILD_LABELS, WIN_DAY } from './config.js';

const FOOD_NAMES = { berry: 'Berries', meat: 'Raw Meat', cooked: 'Cooked Meat' };

export function createHud(document, callbacks) {
  const hud = {
    elements: {},
    lastLog: [],
  };

  const ids = [
    'health-fill', 'health-text', 'hunger-fill', 'hunger-text',
    'day-label', 'clock-label', 'phase-label', 'objective-label',
    'prompt', 'log', 'flash', 'title-screen', 'pause-screen',
    'over-screen', 'won-screen', 'over-stats', 'won-stats',
    'inv-wood', 'inv-stone', 'inv-berry', 'inv-meat', 'inv-cooked',
    'build-campfire', 'build-shelter', 'build-torch', 'cook-button',
    'start-button', 'restart-button', 'again-button', 'resume-button',
  ];
  for (const id of ids) hud.elements[id] = document.getElementById(id);

  hud.show = function showScreen(name) {
    for (const screen of ['title-screen', 'pause-screen', 'over-screen', 'won-screen']) {
      const el = hud.elements[screen];
      if (el) el.classList.toggle('hidden', screen !== name);
    }
  };

  hud.hideAllScreens = function hideAllScreens() {
    hud.show(null);
  };

  hud.update = function updateHud(state, phase, nearest) {
    const el = hud.elements;
    const health = Math.max(0, Math.round(state.health));
    const hunger = Math.max(0, Math.round(state.hunger));
    el['health-fill'].style.width = `${health}%`;
    el['health-text'].textContent = `${health}`;
    el['hunger-fill'].style.width = `${hunger}%`;
    el['hunger-text'].textContent = `${hunger}`;
    el['health-fill'].classList.toggle('low', health < 30);
    el['hunger-fill'].classList.toggle('low', hunger < 30);
    el['day-label'].textContent = `Day ${state.day} / ${WIN_DAY - 1}`;
    el['clock-label'].textContent = state.clockLabel;
    const phaseNames = { dawn: 'Dawn', day: 'Day', dusk: 'Dusk — wolves soon', night: 'Night — wolves hunt' };
    el['phase-label'].textContent = phaseNames[phase] || phase;
    el['phase-label'].classList.toggle('danger', phase === 'night' || phase === 'dusk');

    const built = state.builtCounts;
    let objective = 'Gather wood and stone, then build a campfire before dark.';
    if (built.campfire > 0 && built.shelter === 0) objective = 'Campfire lit. Build a shelter — it keeps the wolves away.';
    else if (built.shelter > 0) objective = `Shelter up. Survive until dawn of day ${WIN_DAY - 1} — ${WIN_DAY - 1 - state.day + 1} more night(s).`;
    el['objective-label'].textContent = objective;

    el['inv-wood'].textContent = state.inventory.wood || 0;
    el['inv-stone'].textContent = state.inventory.stone || 0;
    el['inv-berry'].textContent = state.inventory.berry || 0;
    el['inv-meat'].textContent = state.inventory.meat || 0;
    el['inv-cooked'].textContent = state.inventory.cooked || 0;

    // Build buttons: affordable ones glow, the rest show what is missing.
    for (const kind of ['campfire', 'shelter', 'torch']) {
      const button = el[`build-${kind}`];
      const cost = BUILD_COSTS[kind];
      const costText = Object.entries(cost).map(([k, v]) => `${v} ${k}`).join(' + ');
      button.textContent = `${BUILD_LABELS[kind]} (${costText})`;
      button.classList.toggle('affordable', callbacks.canAfford(kind));
    }
    const nearFire = callbacks.nearCampfire();
    el['cook-button'].classList.toggle('hidden', !(nearFire && (state.inventory.meat || 0) > 0));

    // The prompt line: what the button under the player's feet does.
    let prompt = '';
    if (nearest) {
      const names = { tree: 'pine tree', rock: 'boulder', bush: 'berry bush' };
      prompt = nearest.hitsLeft > 1
        ? `Press E or click to chop the ${names[nearest.kind]} (${nearest.hitsLeft} hits left)`
        : `Press E or click — one more hit and the ${names[nearest.kind]} is yours`;
    } else if (nearFire && (state.inventory.meat || 0) > 0) {
      prompt = 'Press C to cook raw meat at the campfire';
    } else if (state.wolfCount > 0) {
      prompt = 'Wolf! Press Space or click to swing your axe';
    }
    el.prompt.textContent = prompt;
  };

  hud.logMessage = function logMessage(text) {
    hud.lastLog.push(text);
    if (hud.lastLog.length > 3) hud.lastLog.shift();
    hud.elements.log.innerHTML = hud.lastLog.map((line) => `<div>${line}</div>`).join('');
  };

  hud.flashDamage = function flashDamage() {
    const flash = hud.elements.flash;
    flash.classList.remove('hidden');
    flash.classList.add('hurt');
    setTimeout(() => flash.classList.add('hidden'), 180);
  };

  hud.pulseInventory = function pulseInventory(kind) {
    const slot = hud.elements[`inv-${kind}`];
    if (!slot) return;
    const parent = slot.closest('.slot');
    if (!parent) return;
    parent.classList.remove('pulse');
    // Force the animation to restart.
    void parent.offsetWidth;
    parent.classList.add('pulse');
  };

  hud.showEnd = function showEnd(won, state) {
    const stats = `You survived ${state.day - 1} day(s) · ${state.kills} ${state.kills === 1 ? 'wolf' : 'wolves'} driven off · ${state.gathered} things gathered · ${state.builtCounts.campfire + state.builtCounts.shelter + state.builtCounts.torch} things built`;
    if (won) {
      hud.elements['won-stats'].textContent = stats;
      hud.show('won-screen');
    } else {
      hud.elements['over-stats'].textContent = stats;
      hud.show('over-screen');
    }
  };

  // Wire the buttons once; the game logic lives in main.js.
  hud.elements['start-button'].addEventListener('click', () => callbacks.onStart());
  hud.elements['restart-button'].addEventListener('click', () => callbacks.onRestart());
  hud.elements['again-button'].addEventListener('click', () => callbacks.onRestart());
  hud.elements['resume-button'].addEventListener('click', () => callbacks.onResume());
  hud.elements['build-campfire'].addEventListener('click', () => callbacks.onBuild('campfire'));
  hud.elements['build-shelter'].addEventListener('click', () => callbacks.onBuild('shelter'));
  hud.elements['build-torch'].addEventListener('click', () => callbacks.onBuild('torch'));
  hud.elements['cook-button'].addEventListener('click', () => callbacks.onCook());
  // The slot is the clickable thing; the count span sits inside it, so
  // only the slot gets a listener — one click, one bite.
  for (const kind of ['berry', 'meat', 'cooked']) {
    const slot = hud.elements[`inv-${kind}`].closest('.slot');
    if (slot) slot.addEventListener('click', () => callbacks.onEat(kind));
  }

  return hud;
}

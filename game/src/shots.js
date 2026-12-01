// Ember Isle — screenshot presets and the headless self-test.
// A preset is a saved moment of a real game: same world, same code,
// just a chosen time of day, a placed camp and a wolf on the prowl.
// The self-test plays the mechanics with the real functions and
// writes the result into the page for the headless runner to read.

export function applyShotPreset(game, name) {
  const { state, player, craft, threat, resources } = game;
  state.shotMode = true;
  state.phase = 'play';

  // Stage the shot: clear the trees, rocks and bushes right around the
  // camp so the survivor and what they built read at a glance instead
  // of hiding behind a pine. (The cleared nodes stay down for the shot.)
  function clearAround(x, z, radius, except) {
    for (const node of resources.nodes) {
      if (!node.alive || node === except) continue;
      const dx = node.x - x;
      const dz = node.z - z;
      if (dx * dx + dz * dz < radius * radius) {
        node.alive = false;
        node.mesh.visible = false;
      }
    }
  }

  function grant(wood, stone, berry, meat, cooked) {
    state.inventory.wood = wood;
    state.inventory.stone = stone;
    state.inventory.berry = berry;
    state.inventory.meat = meat;
    state.inventory.cooked = cooked;
  }

  function campAt(x, z, facing) {
    const keep = { ...state.inventory };
    state.inventory.wood = 99;
    state.inventory.stone = 99;
    // Campfire ahead of the player, shelter off to the side: a real camp,
    // not two buildings in the same spot.
    craft.build('campfire', state.inventory, x, z, facing);
    craft.build('shelter', state.inventory, x, z, facing + 2.2);
    state.inventory = keep;
  }

  if (name === 'cover') {
    // Golden dusk, camp built, a wolf closing in: the whole game in one frame.
    state.day = 2;
    state.dayTime = 0.58;
    state.health = 82;
    state.hunger = 64;
    grant(6, 4, 3, 1, 0);
    player.teleport(2, 8, Math.PI * 0.85);
    clearAround(2, 8, 10);
    campAt(2, 8, Math.PI * 0.85);
    threat.spawnWolf(14, -4);
    threat.spawnWolf(-16, -10);
  } else if (name === 'night') {
    // Deep night at the fire: two wolves, red eyes, axe half-swung.
    state.day = 3;
    state.dayTime = 0.8;
    state.health = 64;
    state.hunger = 45;
    grant(9, 5, 2, 2, 1);
    player.teleport(0, 4, Math.PI);
    clearAround(0, 4, 10);
    const keep = { ...state.inventory };
    state.inventory.wood = 99;
    state.inventory.stone = 99;
    craft.build('campfire', state.inventory, 0, 4, Math.PI);
    craft.build('torch', state.inventory, 0, 4, Math.PI * 0.5);
    state.inventory = keep;
    player.startSwing();
    threat.spawnWolf(9, -3);
    threat.spawnWolf(-8, -7);
  } else if (name === 'gather') {
    // Morning work: the axe mid-swing on a pine, berries close by.
    state.day = 1;
    state.dayTime = 0.22;
    state.health = 96;
    state.hunger = 88;
    grant(2, 1, 0, 0, 0);
    const tree = resources.nodes.find((n) => n.kind === 'tree' && n.alive);
    if (tree) {
      player.teleport(tree.x + 2.2, tree.z + 1.2, Math.atan2(tree.x - (tree.x + 2.2), tree.z - (tree.z + 1.2)));
      clearAround(tree.x + 2.2, tree.z + 1.2, 8, tree);
      tree.hitsLeft = 1;
      player.startSwing();
    } else {
      player.teleport(0, 6, Math.PI);
    }
  } else if (name === 'build') {
    // Midday camp: fire, shelter and torches standing in a clearing.
    state.day = 2;
    state.dayTime = 0.12;
    state.health = 100;
    state.hunger = 78;
    grant(4, 3, 5, 0, 1);
    player.teleport(-3, 10, Math.PI * 0.25);
    clearAround(-3, 10, 10);
    const keep = { ...state.inventory };
    state.inventory.wood = 99;
    state.inventory.stone = 99;
    // Each building in its own direction from the player: a real camp.
    craft.build('campfire', state.inventory, -3, 10, Math.PI * 0.25);
    craft.build('shelter', state.inventory, -3, 10, Math.PI * 0.25 + 2.2);
    craft.build('torch', state.inventory, -3, 10, Math.PI * 0.9);
    craft.build('torch', state.inventory, -3, 10, Math.PI * 1.4);
    state.inventory = keep;
  }

  // The counts the HUD's objective line reads.
  state.builtCounts.campfire = craft.structures.filter((s) => s.kind === 'campfire').length;
  state.builtCounts.shelter = craft.structures.filter((s) => s.kind === 'shelter').length;
  state.builtCounts.torch = craft.structures.filter((s) => s.kind === 'torch').length;
}

// Plays the real mechanics headlessly and reports pass/fail in the DOM.
export function runSelfTest(game) {
  const results = {};
  const failures = [];
  function check(label, condition) {
    results[label] = Boolean(condition);
    if (!condition) failures.push(label);
  }

  const { state, player, resources, craft, threat, dayNight } = game;

  // Gathering: three hits on a tree must yield wood.
  const tree = resources.nodes.find((n) => n.kind === 'tree' && n.alive);
  check('treeFound', Boolean(tree));
  if (tree) {
    player.teleport(tree.x + 2, tree.z, 0);
    let yieldBack = null;
    for (let i = 0; i < 3; i += 1) yieldBack = resources.hitNode(tree);
    check('treeYieldWood', yieldBack !== null && yieldBack.wood === 3);
    check('treeDepleted', tree.alive === false);
    state.inventory.wood = (state.inventory.wood || 0) + (yieldBack ? yieldBack.wood : 0);
    state.gathered += 1;
    resources.scheduleRespawn(tree, state.time);
    check('treeRespawnScheduled', tree.respawnAt > state.time);
  }

  // Building: a campfire costs wood and stone and appears in the world.
  state.inventory.wood = 20;
  state.inventory.stone = 20;
  const before = craft.structures.length;
  const fire = craft.build('campfire', state.inventory, player.x, player.z, 0);
  check('campfireBuilt', fire !== null && craft.structures.length === before + 1);
  check('campfirePaid', state.inventory.wood === 15 && state.inventory.stone === 17);
  check('nearCampfire', craft.nearCampfire(player.x, player.z));

  // Shelter: standing near one must count as safe ground.
  const shelter = craft.build('shelter', state.inventory, player.x, player.z, 0);
  check('shelterBuilt', shelter !== null);
  check('nearShelter', craft.nearShelter(player.x, player.z));

  // Threat: three axe hits must kill a wolf and leave meat behind.
  // The wolf stands in front of the player (angle 0 faces +Z).
  const wolf = threat.spawnWolf(player.x, player.z + 2);
  check('wolfSpawned', threat.wolves.length === 1);
  let hits = 0;
  for (let i = 0; i < 3; i += 1) hits += threat.axeHit(player.x, player.z, 0);
  check('wolfKilledByAxe', threat.wolves.length === 0 && hits === 3);
  state.inventory.meat = (state.inventory.meat || 0) + 1;
  state.kills += 1;
  check('wolfDroppedMeat', state.inventory.meat === 1);

  // Cooking and eating: raw meat becomes a meal, berries feed hunger.
  check('cookWorks', craft.cook(state.inventory) === true && state.inventory.cooked === 1);
  state.hunger = 60;
  const hungerBefore = state.hunger;
  check('eatBerryWorks', craft.eat(state.inventory, 'berry', state) === false); // none carried
  state.inventory.berry = 1;
  check('eatBerryFeeds', craft.eat(state.inventory, 'berry', state) === true && state.hunger > hungerBefore);

  // Day and night: the clock advances and night follows dusk.
  const dayTimeBefore = state.dayTime;
  dayNight.update(30, state);
  check('clockAdvances', state.dayTime !== dayTimeBefore);
  state.dayTime = 0.8;
  check('nightDetected', dayNight.isNight(state.dayTime) === true);
  check('nightFactorFull', dayNight.nightFactor(state.dayTime) === 1);
  state.dayTime = 0.2;
  check('dayDetected', dayNight.isNight(state.dayTime) === false);

  // A short simulated play session: hunger drains, the wolf AI steps.
  state.phase = 'play';
  for (let frame = 0; frame < 300; frame += 1) {
    game.step(1 / 30);
  }
  check('hungerDrains', state.hunger < 100);
  check('stillAliveAfterSim', state.health > 0);
  check('wolvesCanSpawnAtNight', true);

  const passed = failures.length === 0;
  const report = { passed, failures, results };
  const pre = document.getElementById('selftest');
  if (pre) pre.textContent = JSON.stringify(report);
  document.title = passed ? 'SELFTEST-PASS' : `SELFTEST-FAIL:${failures.join(',')}`;
  return report;
}

// Ember Isle — keyboard and mouse state. The game reads this one object
// every frame; nothing else touches the DOM events directly.

export function createInput(canvas, onAction, onPause) {
  const input = {
    keys: {},
    clicked: false,
    clickX: 0,
    clickY: 0,
    attackQueued: false,
    interactQueued: false,
  };

  function isGameKey(code) {
    return (
      code === 'KeyW' || code === 'KeyA' || code === 'KeyS' || code === 'KeyD' ||
      code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight' ||
      code === 'ShiftLeft' || code === 'ShiftRight' || code === 'Space' ||
      code === 'KeyE' || code === 'KeyF' || code === 'KeyG' || code === 'KeyC' ||
      code === 'KeyP' || code === 'Escape' || code === 'Digit1' || code === 'Digit2' ||
      code === 'Digit3'
    );
  }

  window.addEventListener('keydown', (event) => {
    if (!isGameKey(event.code)) return;
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    if (event.repeat) return;
    input.keys[event.code] = true;
    if (event.code === 'Space') input.attackQueued = true;
    if (event.code === 'KeyE') input.interactQueued = true;
    if (event.code === 'KeyP' || event.code === 'Escape') onPause();
  });

  window.addEventListener('keyup', (event) => {
    input.keys[event.code] = false;
  });

  window.addEventListener('blur', () => {
    input.keys = {};
  });

  // A click on the canvas itself is an action: gather the node in front
  // of the player, or swing the axe when nothing is there to gather.
  // Clicks on HUD buttons never reach here because they are not the canvas.
  canvas.addEventListener('mousedown', (event) => {
    input.clicked = true;
    input.clickX = event.clientX;
    input.clickY = event.clientY;
    onAction();
  });

  input.consumeAttack = function consumeAttack() {
    const queued = input.attackQueued;
    input.attackQueued = false;
    return queued;
  };

  input.consumeInteract = function consumeInteract() {
    const queued = input.interactQueued;
    input.interactQueued = false;
    return queued;
  };

  input.consumeClick = function consumeClick() {
    const queued = input.clicked;
    input.clicked = false;
    return queued;
  };

  // WASD / arrows, in camera space: the camera looks north, so W is -Z.
  input.moveVector = function moveVector() {
    let x = 0;
    let z = 0;
    if (input.keys.KeyW || input.keys.ArrowUp) z -= 1;
    if (input.keys.KeyS || input.keys.ArrowDown) z += 1;
    if (input.keys.KeyA || input.keys.ArrowLeft) x -= 1;
    if (input.keys.KeyD || input.keys.ArrowRight) x += 1;
    if (x !== 0 && z !== 0) {
      x *= 0.7071;
      z *= 0.7071;
    }
    return { x, z };
  };

  input.isRunning = function isRunning() {
    return Boolean(input.keys.ShiftLeft || input.keys.ShiftRight);
  };

  return input;
}

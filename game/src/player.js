// Ember Isle — the survivor: a low-poly islander with an axe, built
// from boxes and cones, with a walk cycle, a swing and a hurt flash.

import { PALETTE, PLAYER_RADIUS, boxMesh, coneMesh, cylinderMesh, sphereMesh } from './config.js';

export function createPlayer(scene, heightAt) {
  const player = {
    x: 0,
    z: 6,
    angle: Math.PI, // facing north (-Z) at spawn
    speed: 0,
    walkPhase: 0,
    swingTimer: 0,
    swingDuration: 0.45,
    hurtTimer: 0,
    group: new THREE.Group(),
    parts: {},
  };

  // Body: tunic torso, head, hair, arms, legs, and the axe in the right hand.
  const torso = boxMesh(0.85, 1.0, 0.5, PALETTE.playerTunic);
  torso.position.y = 1.15;
  player.group.add(torso);

  const head = sphereMesh(0.36, PALETTE.playerSkin, 10, 8);
  head.position.y = 1.95;
  player.group.add(head);

  const hair = coneMesh(0.38, 0.5, PALETTE.playerHair, 8);
  hair.position.y = 2.2;
  player.group.add(hair);

  const leftArm = boxMesh(0.22, 0.85, 0.22, PALETTE.playerSkin);
  leftArm.position.set(-0.56, 1.2, 0);
  player.group.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.56, 1.55, 0);
  const armMesh = boxMesh(0.22, 0.85, 0.22, PALETTE.playerSkin);
  armMesh.position.y = -0.35;
  rightArm.add(armMesh);
  // The axe hangs from the right hand.
  const axe = new THREE.Group();
  const handle = cylinderMesh(0.05, 0.05, 0.9, 0x7a5230, 6);
  axe.add(handle);
  const axeHead = boxMesh(0.34, 0.22, 0.06, 0xb8bcc4);
  axeHead.position.set(0.16, 0.38, 0);
  axe.add(axeHead);
  axe.position.set(0, -0.8, 0.1);
  axe.rotation.z = 0.5;
  rightArm.add(axe);
  player.group.add(rightArm);

  const leftLeg = boxMesh(0.26, 0.7, 0.26, PALETTE.playerPants);
  leftLeg.position.set(-0.2, 0.35, 0);
  player.group.add(leftLeg);
  const rightLeg = boxMesh(0.26, 0.7, 0.26, PALETTE.playerPants);
  rightLeg.position.set(0.2, 0.35, 0);
  player.group.add(rightLeg);

  player.parts = { torso, head, leftArm, rightArm, leftLeg, rightLeg, axe };
  player.group.position.set(player.x, heightAt(player.x, player.z), player.z);
  scene.add(player.group);

  player.teleport = function teleportPlayer(x, z, angle) {
    player.x = x;
    player.z = z;
    if (angle !== undefined) player.angle = angle;
    player.group.position.set(x, heightAt(x, z), z);
    player.group.rotation.y = player.angle;
  };

  player.startSwing = function startSwing() {
    if (player.swingTimer > 0) return false;
    player.swingTimer = player.swingDuration;
    return true;
  };

  player.flashHurt = function flashHurt() {
    player.hurtTimer = 0.35;
  };

  player.update = function updatePlayer(dt, moveX, moveZ, speed, running) {
    const moving = moveX !== 0 || moveZ !== 0;
    if (moving) {
      const targetAngle = Math.atan2(moveX, moveZ);
      // Turn toward the walk direction on the short way round.
      let diff = targetAngle - player.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.angle += diff * Math.min(1, dt * 12);
      player.x += moveX * speed * dt;
      player.z += moveZ * speed * dt;
      // Stay on the island, out of the sea.
      const r = Math.sqrt(player.x * player.x + player.z * player.z);
      if (r > 44) {
        player.x *= 44 / r;
        player.z *= 44 / r;
      }
      player.walkPhase += dt * (running ? 13 : 9);
    }
    player.group.position.set(player.x, heightAt(player.x, player.z), player.z);
    player.group.rotation.y = player.angle;

    // Walk cycle: legs swing, arms counter-swing, body bobs.
    const swing = moving ? Math.sin(player.walkPhase) * 0.55 : 0;
    player.parts.leftLeg.rotation.x = swing;
    player.parts.rightLeg.rotation.x = -swing;
    player.parts.leftArm.rotation.x = -swing * 0.8;
    player.group.position.y += moving ? Math.abs(Math.sin(player.walkPhase)) * 0.08 : 0;

    // Axe swing: the right arm sweeps across in front of the body.
    if (player.swingTimer > 0) {
      player.swingTimer -= dt;
      const progress = 1 - player.swingTimer / player.swingDuration;
      const sweep = Math.sin(progress * Math.PI);
      player.parts.rightArm.rotation.x = -2.2 * sweep;
      player.parts.rightArm.rotation.z = -0.6 * sweep;
    } else {
      player.parts.rightArm.rotation.x = swing * 0.8;
      player.parts.rightArm.rotation.z = 0;
    }

    // Hurt flash: the whole survivor blinks red for a moment.
    if (player.hurtTimer > 0) {
      player.hurtTimer -= dt;
      const on = Math.floor(player.hurtTimer * 12) % 2 === 0;
      player.parts.torso.material.emissive.setHex(on ? 0x881111 : 0x000000);
    }
  };

  player.radius = PLAYER_RADIUS;
  return player;
}

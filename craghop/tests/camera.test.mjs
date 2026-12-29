import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CameraMotion, angleDelta } from '../src/camera-motion.js';
import { createDefaultSave, validateAndNormalize } from '../src/save.js';
const idle = {moveX:0, moveY:0, yawDelta:0, pitchDelta:0, orbitActive:false};
const right = {...idle, moveX:1};
test('auto follows a held strafe without changing its world movement basis', () => {
  const cam = new CameraMotion();
  for (let i=0;i<180;i++) assert.equal(cam.update(right,1/60),0);
  assert.ok(Math.abs(angleDelta(cam.yaw,-Math.PI/2))<0.01);
  cam.update(idle,1/60);
  assert.ok(Math.abs(cam.update({...idle,moveY:-1},1/60)-cam.yaw)<0.01);
});
test('manual orbit takes priority and disabled follow stays fixed', () => {
  const cam = new CameraMotion();
  cam.update({...idle,yawDelta:0.8,orbitActive:true},1/60);
  for(let i=0;i<120;i++) cam.update(right,1/60);
  assert.equal(cam.yaw,0.8);
  for(let i=0;i<180;i++) cam.update(right,1/60,false);
  assert.equal(cam.yaw,0.8);
});
test('shortest angle and frame rate independence', () => {
  assert.ok(Math.abs(angleDelta(Math.PI-0.05,-Math.PI+0.05)-0.1)<1e-8);
  const sample = fps => {const cam = new CameraMotion();for(let i=0;i<fps;i++)cam.update(right,1/fps);return cam.yaw;};
  assert.ok(Math.abs(sample(30)-sample(144))<0.04);
});
test('old saves default to auto-follow and opt-out persists', () => {
  const save=createDefaultSave();
  delete save.accessibility.autoFollowCamera;
  assert.equal(validateAndNormalize(save).accessibility.autoFollowCamera,true);
  save.accessibility.autoFollowCamera=false;
  assert.equal(validateAndNormalize(save).accessibility.autoFollowCamera,false);
});

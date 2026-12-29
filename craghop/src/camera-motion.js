// Stable camera-relative movement during a held input, with optional auto-follow.
export function angleDelta(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

export class CameraMotion {
  constructor(yaw = 0) { this.reset(yaw); }
  reset(yaw) {
    this.yaw = this.basis = this.goal = yaw;
    this.lastX = this.lastY = 0;
    this.manualTime = 0;
  }
  update(snap, dt, auto = true, reduceMotion = false, followYaw) {
    const active = Math.hypot(snap.moveX, snap.moveY) > 0.12;
    const wasActive = Math.hypot(this.lastX, this.lastY) > 0.12;
    const manual = snap.orbitActive || Math.abs(snap.yawDelta) + Math.abs(snap.pitchDelta) > 0.0001;
    if (manual) {
      this.yaw += snap.yawDelta;
      this.goal = this.yaw;
      this.manualTime = 2.5;
    } else {
      this.manualTime = Math.max(0, this.manualTime - dt);
    }
    // Rebase when beginning or decisively changing direction; holding a stick/key
    // keeps its world direction while the view turns, preventing a circular path.
    const directionChanged = active && wasActive &&
      (snap.moveX * this.lastX + snap.moveY * this.lastY) /
      (Math.hypot(snap.moveX, snap.moveY) * Math.hypot(this.lastX, this.lastY)) < 0.82;
    if (!active || !wasActive || directionChanged || manual || !auto) {
      this.basis = this.yaw;
      this.lastX = snap.moveX;
      this.lastY = snap.moveY;
    }
    if (auto && this.manualTime === 0) {
      if (active) this.goal = this.basis + Math.atan2(-snap.moveX, -snap.moveY);
      else if (Number.isFinite(followYaw)) this.goal = followYaw;
      const diff = angleDelta(this.yaw, this.goal);
      const maxStep = (reduceMotion ? 0.9 : 2.2) * dt;
      this.yaw += Math.max(-maxStep, Math.min(maxStep, diff * (1 - Math.exp(-4.5 * dt))));
    } else {
      this.goal = this.yaw;
    }
    return this.basis;
  }
}

# GPU Articulation & Fauna AI Patterns

## 1. Arc-Length Preserving Fish Spine Integration (GLSL)

```glsl
uniform float beat, effort, bend;

float heading(float d) {
  return smoothstep(.01, .98, d) * (.76 * effort * sin(beat - 5.8 * d) + bend);
}

void main() {
  float d = max(0., .412 - position.x);
  float stepSize = d / 6.;
  vec2 center = vec2(position.x + d, 0.);

  for (int i = 0; i < 6; i++) {
    float a = heading((float(i) + .5) * stepSize);
    center += vec2(-cos(a), sin(a)) * stepSize;
  }

  float a = heading(d);
  vec3 p = position;
  p.xz = center + vec2(sin(a), cos(a)) * p.z;
  n.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * n.xz;
}
```

## 2. Three-Joint Articulated Bird Wing (GLSL)

```glsl
uniform vec4 pose; // (shoulderAngle, elbowAngle, wristAngle, recoveryFold)

#ifdef WING
float s = sign(p.z);
float z = abs(p.z);
vec3 lengths = vec3(min(z, .393), clamp(z - .393, 0., .382), max(z - .775, 0.));
vec3 sweep = pose.w * vec3(.075, -.27, .91);
vec3 rise = sin(pose.xyz) * lengths;
vec3 run = cos(pose.xyz) * lengths;
float twist = mix(pose.x, pose.y, smoothstep(.31, .48, z));
twist = mix(twist, pose.z, smoothstep(.68, .91, z));
float flip = pose.w * smoothstep(.05, 1.25, z);
float dy = p.y - .39 * flip * (p.x + .19);
p.x += dot(run, sin(sweep));
p.y = rise.x + rise.y + rise.z + dy * cos(twist);
p.z = s * (dot(run, cos(sweep)) - dy * sin(twist));
n.yz = mat2(cos(twist), -s * sin(twist), s * sin(twist), cos(twist)) * n.yz;
#endif
```

## 3. Curvature-Based Flight Banking (JS)

Sample the flight path symmetrically at `t - 0.055`, `t`, `t + 0.055`:
```js
forward.subVectors(nextPos, prevPos).normalize();
prevPos.add(nextPos).addScaledVector(crane.position, -2); // discrete 2nd derivative (acceleration)
const bank = THREE.MathUtils.clamp((forward.x * prevPos.z - forward.z * prevPos.x) * 83, -0.39, 0.39);
crane.rotation.set(bank, Math.atan2(forward.z, -forward.x), -Math.asin(forward.y), 'YZX');
```

## 4. Predictive Collision Avoidance (Boids)

```js
relVel.subVectors(state.velocity, other.userData.velocity);
const tClosest = Math.min(1.37, Math.max(0, -relVel.dot(diff) / (relVel.lengthSq() + 0.001)));
const inFront = diff.dot(forward) < 0;
const minSep = diff.addScaledVector(relVel, tClosest).length();
if (inFront && minSep < 0.69) {
  const urgency = (1 - smoothstep(0.17, 0.69, minSep)) * (1 - smoothstep(0.35, 1.38, tClosest));
  const dodgeSide = diff.dot(sideVec) > 0.02 ? 1 : -1;
  steer.addScaledVector(sideVec, dodgeSide * urgency * 1.74);
  targetSpeed *= 1 - 0.48 * urgency;
}
```

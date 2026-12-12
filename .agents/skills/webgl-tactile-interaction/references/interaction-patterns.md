# Tactile Interaction Implementation Patterns

## 1. Length-Preserving Stem Rotation (Vertex Shader)

```glsl
attribute vec2 flex;

vec3 rotatePart(vec3 v, vec3 axis, float a) {
  float c = cos(a);
  return v * c + sin(a) * cross(axis, v) + axis * dot(axis, v) * (1. - c);
}

// Inside main():
if (dot(flex, flex) > .0000001) {
  float angle = length(flex);
  vec3 axis = normalize(vec3(flex.y, kind == 4. ? .57 * angle : 0., -flex.x));
  vec3 d = p - origin;
  if (kind == 5.) angle *= .68 + .32 * smoothstep(0., .22, position.y - origin.y);
  if (kind == 8.) angle *= .52;
  p = origin + rotatePart(d, axis, angle);
  vNormal = rotatePart(normal, axis, angle);
}
```

## 2. Sub-Stepped Spring-Damper + Chunked GPU Upload

```js
for (const stem of activeStems) {
  const omega = (stem.k === 8 ? 5 : stem.k === 4 ? 16 : stem.k === 6 ? 8 : 12) * (1 + stem.seed * 0.39);
  const damp = omega * (stem.k === 4 ? 0.41 : 0.51);
  const maxBend = stem.k === 8 ? 0.19 : 0.73;

  for (let rem = dt; rem > 0; rem -= 0.009) {
    const step = Math.min(rem, 0.009);
    stem.vx -= (stem.x * omega * omega + 2 * damp * stem.vx) * step;
    stem.vz -= (stem.z * omega * omega + 2 * damp * stem.vz) * step;
    stem.x += stem.vx * step;
    stem.z += stem.vz * step;

    const mag = Math.hypot(stem.x, stem.z);
    if (mag > maxBend) {
      stem.x *= maxBend / mag;
      stem.z *= maxBend / mag;
      stem.vx *= 0.35;
      stem.vz *= 0.35;
    }
  }

  if (Math.abs(stem.x) + Math.abs(stem.z) + 0.09 * (Math.abs(stem.vx) + Math.abs(stem.vz)) < 0.001) {
    activeStems.delete(stem);
    stem.x = stem.z = stem.vx = stem.vz = 0;
  }

  const flexAttr = stem.flex;
  for (let v = stem.start; v < stem.end; v++) flexAttr.setXY(v, stem.x, stem.z);

  if (!dirtyRanges.has(flexAttr)) dirtyRanges.set(flexAttr, new Set());
  for (let chunk = stem.start >> 9; chunk <= (stem.end - 1) >> 9; chunk++) {
    dirtyRanges.get(flexAttr).add(chunk);
  }
}

for (const [attr, chunks] of dirtyRanges) {
  for (const chunk of chunks) {
    attr.addUpdateRange(chunk * 1024, Math.min(1024, attr.array.length - chunk * 1024));
  }
  attr.needsUpdate = true;
}
dirtyRanges.clear();
```

## 3. Frame-Rate-Independent Exponential Camera Damping

```js
const rate = slowEase ? (prefersReducedMotion ? 5 : 1.12) : key === 'focus' ? 2.8 : 11.2;
currentView[key] = lerp(currentView[key], targetView[key], 1 - Math.exp(-dt * rate));
```

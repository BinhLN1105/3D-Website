# Procedural Geometry Blueprints & Formulas

## 1. Interleaved `MeshBuilder` Buffer Layout

```js
// Stride = 12 floats per vertex: position(3), normal(3), pigment(3), traits(3)
const geometry = new THREE.BufferGeometry();
const interleaved = new THREE.InterleavedBuffer(data.slice(0, vertexCount * 12), 12);
['position', 'normal', 'pigment', 'traits'].forEach((name, idx) => {
  geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(interleaved, 3, idx * 3));
});
geometry.setAttribute('origin', new THREE.BufferAttribute(roots.slice(0, 3 * vertexCount), 3));
geometry.setIndex(new THREE.BufferAttribute(indices.slice(0, indexCount), 1));
```

### `traits` Channel Conventions
| Channel | Meaning | Example Usage |
| :--- | :--- | :--- |
| `traits.x` | `SurfaceKind` integer ID | Drives shader material branch & brush stiffness |
| `traits.y` | Tip / progress weight `[0..1]` | `0` at base, `1` at leaf/blade tip (controls wind flutter & sun translucency) |
| `traits.z` | Growth delay or hero tag | `> 0.9` tags hero tree for trunk-up regrowth; dynamic plants store bloom delay in seconds |

## 2. SDF + Surface Nets Hollow Rock

```js
// Smooth minimum (polynomial)
function smin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

// Smooth subtraction of cavities from rock body
d = -smin(-d, holes, 0.079);
```

**Surface Nets Steps:**
1. Evaluate `sdf(x, y, z)` on a regular `(nx, ny, nz)` grid.
2. For each voxel cell whose 8 corners straddle `0` (`mask !== 0 && mask !== 255`), average all zero-crossing edge interpolations `t = d0 / (d0 - d1)` to place one smooth dual vertex.
3. Compute gradient normal via finite differences (`eps = 0.012`) and bake cheap cavity AO by sampling `sdf(p + n * 0.123)`.
4. For each of the 3 sign-changing interior edges `(x, y, z)`, emit a quad connecting the 4 dual vertices of the adjacent cells sharing that edge (flip winding based on sign).

## 3. Parallel-Transport Tube with Bark Corrugation

- Track an orthogonal frame `(tangent, side, frameUp)`; re-orthogonalize each ring (switch fallback axis to `(0,0,1)` if `|frameUp · tangent| > 0.98`).
- Modulate radius & pigment brightness per ring vertex with `barkWave = sin(s * 42.2 + i * 0.3) * roughness` to create fluted bark ridges with zero textures.

## 4. Curved Upturned Roof Parameterization

For a regular `N`-sided pavilion bay spanning sector `[a0, a0 + 2π/N]`, parameterize `(u, v) ∈ [0, 1]²` (`u` across bay, `v` apex→eave):
```js
const edgeWeight = Math.abs(u * 2 - 1);
const radius = 1.605 * v;
const y = baseY
  + 1.177 * Math.pow(Math.max(1 - v, 0), 2.68)      // concave pagoda slope
  + 0.329 * Math.pow(v, 3.1) * Math.pow(edgeWeight, 2.75); // corner upturned sweep
```
Interpolate linearly between the two corner radial lines at `(radius, y)` to form crisp hip ridges.

## 5. Golden-Angle Foliage Scattering

Use the golden angle (`~2.4 rad` / `137.5°`) inside loops for tree twigs, shrub clusters, rosette leaves, fern fronds, and planted wildflower rings so clusters look naturally balanced without clumping or grid artifacts.

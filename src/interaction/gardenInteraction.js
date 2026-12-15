import * as THREE from 'three';
import { TAU, polar, rand, pick, hexToRgb } from '../core/math.js';
import { MeshBuilder, SurfaceKind } from '../core/MeshBuilder.js';
import { terrainHeight } from '../geometry/terrain.js';
import { addFlower, addLotusPad, addFern } from '../geometry/flora.js';
import { createBrushPhysics } from './brushPhysics.js';

/**
 * High-level click/tap garden interactions:
 * - Click pavilion -> returns `"hall"` (camera focus toggle)
 * - Click ancient pine -> returns `"tree"` (cycle season or long-press regrow)
 * - Click water -> ripples, attracts koi, blooms lotus pads & lotus flowers
 * - Click rock -> spreads animated moss & sprouts rock ferns
 * - Click ground/shrub -> sprouts wildflowers & foliage tufts
 */
export function createGardenInteraction(renderer, terrainMesh, treesMesh, audio, pavilionMesh, floraMesh) {
  const { cam, scene, u: uniforms } = renderer;
  const plantedMeshes = [];
  let rippleCursor = 0;
  let mossCursor = 0;

  const physics = createBrushPhysics(renderer, [terrainMesh, pavilionMesh, treesMesh, floraMesh], ripple);

  function ripple(x, z, strength = 1, delay = 0) {
    uniforms.ripples.value[rippleCursor++ % 8].set(x, z, uniforms.time.value + delay, strength);
  }

  function removePlanted(mesh) {
    mesh.userData.onRemove();
    scene.remove(mesh);
    mesh.geometry.dispose();
    mesh.material.dispose();
  }

  function touch(clientX, clientY, holdDuration) {
    const hit = physics.pick(clientX, clientY);
    if (!hit) return;
    if (hit.mesh === pavilionMesh) return 'hall';

    const isWater = hit.kind === -1 || hit.kind === 8 || hit.point.y < 0.086;
    const isTreeMesh = hit.mesh === treesMesh;
    const pt = hit.point;
    const now = uniforms.time.value;

    if (isTreeMesh) {
      if (!hit.old) return;
      if (holdDuration > 1.4) return 'tree_regrow';
      physics.shakeTree(pt);
      audio.pluck(pick([5, 7, 8]), 0.036);
      audio.pluck(pick([9, 10]), 0.022, 0.12);
      return 'tree_shake';
    }

    const builder = new MeshBuilder();

    if (isWater) {
      pt.y = 0.017;
      renderer.fish.attract(pt);
      ripple(pt.x, pt.z, 0.79);
      ripple(pt.x, pt.z, 0.36, 0.56);

      const scale = Math.min(1.54, Math.max(0.92, cam.position.distanceTo(pt) / 48));
      for (let i = 0; i < 7; i++) {
        const padPos = pt.clone().add(polar(2.4 * i, scale * rand(0.11, 0.64), rand(0.002, 0.019)));
        builder.delay = 0.14 + rand(0.16, 1.1);
        addLotusPad(builder, padPos, scale * rand(0.069, 0.19));
      }

      const lotusHex = pick([16752044, 16708066, 16756158]);
      const blossomCount = holdDuration > 0.48 ? 4 : 2;
      for (let i = 0; i < blossomCount; i++) {
        const flowerPos = pt.clone().add(polar(2.4 * i, scale * 0.197 * i));
        builder.delay = 0.5 + 0.61 * i;
        addFlower(builder, flowerPos, (i === 0 ? 0.18 : 0.109) * scale, (i === 0 ? 0.178 : rand(0.08, 0.13)) * scale, lotusHex, true);
      }
      audio.pluck(pick([6, 7, 9]), 0.032, 0.17);
    } else if (hit.mesh === terrainMesh && hit.kind === SurfaceKind.ROCK) {
      uniforms.moss.value[mossCursor++ % 12].set(pt.x, pt.y, pt.z, now);
      addFern(builder, pt, 0.27, rand(0, TAU), 8);
      audio.pluck(pick([0, 2, 3]), 0.042);
    } else {
      const flowerHex = pick([16737161, 16750269, 16771018, 16760624]);
      const radius = holdDuration > 0.48 ? 0.95 : 0.53;
      const flowerCount = isTreeMesh ? 12 : 21;

      for (let i = 0; i < flowerCount; i++) {
        const angle = i * 2.4;
        const dist = rand(0, radius);
        const pos = pt.clone().add(polar(angle, dist));
        if (isTreeMesh) {
          pos.y -= dist * 0.32;
        } else {
          pos.y = terrainHeight(pos.x, pos.z) - 0.012;
        }
        builder.delay = dist * 2.74 + rand(0, 0.53);
        if (pos.y >= 0.01) {
          addFlower(builder, pos, isTreeMesh ? rand(0.09, 0.23) : rand(0.26, 0.48), rand(0.038, 0.083), i % 3 ? flowerHex : 16773614);
        }
      }

      for (let i = 0; i < 16; i++) {
        const angle = i * 2.4;
        builder.kind = SurfaceKind.GRASS_STEM;
        builder.root = pt;
        builder.delay = rand(0.1, 0.75);
        builder.leaf(pt, polar(angle, rand(0.12, 0.35), rand(0.1, 0.38)), polar(angle + 1.57, rand(0.024, 0.054)), hexToRgb(4285986), hexToRgb(10598455), 0.086);
      }
      audio.pluck(pick([3, 4, 5, 7]), 0.042, 0.08);
    }

    const plantMat = renderer.makeMaterial({
      plant: { value: new THREE.Vector4(pt.x, pt.z, now, pt.y + 1) },
    });
    const mesh = builder.mesh(plantMat);
    mesh.layers.set(2);
    scene.add(mesh);

    if (plantedMeshes.length >= 38) {
      removePlanted(plantedMeshes.shift());
    }
    physics.register(mesh);
    plantedMeshes.push(mesh);
    renderer.refresh();
  }

  return {
    touch,
    interaction: physics,
    ripple,
    clear() {
      plantedMeshes.forEach(removePlanted);
      plantedMeshes.length = 0;
      for (const slot of uniforms.moss.value) {
        slot.w = -100;
      }
    },
  };
}

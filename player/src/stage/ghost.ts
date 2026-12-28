// Blocks in the camera's way are drawn as ghosts: only some of their pixels, so that who is filmed
// shows through. A block is a ghost as a whole cell.

import * as THREE from 'three';

const ROOM = 0.25, NEAR = 0.45, LENS = 1, SHOWN = 0.3;

const glsl = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

const VERTEX = `uniform vec3 ghostEye; uniform vec3 ghostTo[2]; uniform int ghostCount; varying float vGhost;
  float ghostOf(vec3 middle) {
    if (length(max(abs(ghostEye - middle) - 0.5, 0.0)) < ${glsl(LENS)}) return 1.0;
    for (int i = 0; i < 2; i++) {
      if (i >= ghostCount) break;
      vec3 way = ghostTo[i] - ghostEye;
      way *= max(0.0, 1.0 - ${glsl(NEAR)} / length(way));
      vec3 inv = 1.0 / (way + 1e-6), a = (middle - ${glsl(0.5 + ROOM)} - ghostEye) * inv, b = (middle + ${glsl(0.5 + ROOM)} - ghostEye) * inv;
      vec3 lo = min(a, b), hi = max(a, b);
      float enter = max(max(lo.x, lo.y), lo.z), leave = min(min(hi.x, hi.y), hi.z);
      if (leave >= max(enter, 0.0) && enter <= 1.0) return 1.0;
    }
    return 0.0;
  }
`;
const FRAGMENT = `varying float vGhost;
  float ghostBayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
  float ghostBayer(vec2 a) { return ghostBayer2(0.5 * a) * 0.25 + ghostBayer2(a); }
`;

export class Ghosts {
  private readonly uniforms = { ghostEye: { value: new THREE.Vector3() }, ghostTo: { value: [new THREE.Vector3(), new THREE.Vector3()] }, ghostCount: { value: 0 } };

  of(material: THREE.Material): THREE.Material {
    const ghost = material.clone();
    ghost.customProgramCacheKey = () => 'ghostly';
    ghost.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = VERTEX + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vec4 ghostMiddle = vec4(0.0, 0.0, 0.0, 1.0);
        #ifdef USE_INSTANCING
          ghostMiddle = instanceMatrix * ghostMiddle;
        #endif
        vGhost = ghostOf(floor((modelMatrix * ghostMiddle).xyz) + 0.5);`);
      shader.fragmentShader = FRAGMENT + shader.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (vGhost > 0.5 && ghostBayer(gl_FragCoord.xy) >= ${glsl(SHOWN)}) discard;`);
    };
    return ghost;
  }

  aim(eye: THREE.Vector3, filmed: THREE.Vector3[]): void {
    this.uniforms.ghostEye.value.copy(eye);
    filmed.slice(0, 2).forEach((at, i) => this.uniforms.ghostTo.value[i]!.copy(at));
    this.uniforms.ghostCount.value = Math.min(2, filmed.length);
  }
}

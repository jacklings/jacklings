// A jackling's portrait: a still picture of its jack, for where no stage is. It looks as on the
// stage: the same look, in the stage's light.

import * as THREE from 'three';
import type { JacklingLook as Look } from '@jacklings/scene';
import { jack } from './jack.ts';
import { daylight } from './space.ts';

const WIDE = 180, HIGH = 240;
const FOV = 24, MARGIN = 1.12;

const made = new Map<string, string>();
let studio: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera } | undefined;

export function portrait(look: Look): string {
  const key = JSON.stringify(look);
  let picture = made.get(key);
  if (picture === undefined && (picture = taken(look))) made.set(key, picture);
  return picture;
}

function taken(look: Look): string {
  try {
    if (!studio) {
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setSize(WIDE, HIGH, false);
      const scene = new THREE.Scene();
      scene.add(...daylight());
      studio = { renderer, scene, camera: new THREE.PerspectiveCamera(FOV, WIDE / HIGH, 0.1, 50) };
    }
    const { renderer, scene, camera } = studio, { object, tall, own } = jack(look);
    const far = tall * MARGIN / 2 / Math.tan(FOV / 2 * Math.PI / 180);
    camera.position.set(far * 0.3, tall * 0.62, far * 0.95);
    camera.lookAt(0, tall / 2, 0);
    scene.add(object);
    renderer.render(scene, camera);
    const picture = renderer.getContext().isContextLost() ? '' : renderer.domElement.toDataURL('image/png');
    scene.remove(object);
    own.dispose();
    return picture;
  } catch {
    return '';
  }
}

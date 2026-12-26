/**
 * The parts of three.js the workbench's result view draws with (three-mesh-renderer-v2.js, three-primitive-picker.js), given to it by whoever starts the
 * workbench. Only these, by name, so that the build leaves the rest of the library out.
 */
import {
  BufferAttribute, BufferGeometry, Camera, DoubleSide, Mesh, MeshBasicMaterial, OrthographicCamera, Raycaster, Scene, Vector2, WebGLRenderer,
} from 'three';

export const LAFEA_THREE = Object.freeze({
  BufferAttribute, BufferGeometry, Camera, DoubleSide, Mesh, MeshBasicMaterial, OrthographicCamera, Raycaster, Scene, Vector2, WebGLRenderer,
});

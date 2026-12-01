/** Premium-skin materials: a soft metal sheen with a view-angle rim, and the shared pulsing lights role. */
import { MeshStandardMaterial } from "three";

import { foliageMaterial, lightsMaterial, windowMaterial } from "./environment/materials";

export const skinSolidMaterial = new MeshStandardMaterial({ roughness: 0.55, metalness: 0.25, vertexColors: true });
skinSolidMaterial.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <emissivemap_fragment>",
    `#include <emissivemap_fragment>
    #ifdef USE_COLOR
      float vilaFresnel = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.0);
      totalEmissiveRadiance += vColor.rgb * vilaFresnel * 0.22;
    #endif`
  );
};
skinSolidMaterial.customProgramCacheKey = () => "vila-skin-solid";

/** The shared twinkle shader, a little stronger for the premium emissive trim. */
export const skinLightsMaterial = lightsMaterial.clone();
skinLightsMaterial.emissiveIntensity = 1.8;

export const SKIN_MATERIAL = {
  solid: skinSolidMaterial,
  lights: skinLightsMaterial,
  glow: windowMaterial,
  sway: foliageMaterial,
} as const;

// Compatibility entry for existing Three.js games.
import * as THREE from 'three';
import {buildFirstPersonCockpitWithBackend} from './injected.mjs';
export function buildFirstPersonCockpit(cockpitMat,hullMat,skin){
  return buildFirstPersonCockpitWithBackend(THREE,cockpitMat,hullMat,skin);
}
export {buildFirstPersonCockpitWithBackend};

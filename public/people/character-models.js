// Character models imported in the Character Editor (editor/workspaces/character-editor,
// launched with scripts/world-editor.sh) join the game's own (people-cast.js) from
// data/models.js:
//   { version: 1, models: { [Name]: { file: 'model-Name.glb', woman?, height? } } }
// Each is a rigged body saved beside the others (public/models/people) in the game's form: Mixamo's
// bone names (the usual ones), centimetres under a 0.01 scale, feet on the ground, facing +z, so every clip plays
// on it. It has one level of detail, used near and far; height scales it against the game's
// people (1 = as tall). A person plays one when their settings name it (character-settings.js).
// One that is not valid, or is named like a built-in model, is left out.
import IMPORTED from '../data/models.js';
import { WOMEN, MEN } from './people-cast.js';

// The game's own models, each with a light version (-low): the cast and the uniformed roles.
export const BUILT_IN_MODELS = [...WOMEN, ...MEN, 'Chad', 'Jennifer'];
// How high the hips are (metres) in the body the clips are made for (animations.json's hips).
export const HIPS_HEIGHT = 0.927;
// How long each one's legs are against that: their hips are this much higher or lower, and their
// strides this much longer or shorter.
export const MODEL_LEGS = {
  Adam: 1.007,
  Alex: 1.133,
  Brian: 1.082,
  Bryce: 0.948,
  Chad: 1.107,
  Elizabeth: 0.934,
  James: 1.054,
  Jennifer: 1,
  Jody: 0.942,
  Josh: 1.123,
  Kate: 0.881,
  Leonard: 0.991,
  Louise: 0.852,
  Martha: 0.921,
  Megan: 0.946,
  Shannon: 0.931,
  Sophie: 0.913,
};
export const legsOf = (name) => MODEL_LEGS[name] ?? 1;
export const MODEL_NAME = /^[A-Z][A-Za-z0-9]{0,39}$/;
// Whether an imported model's entry can be used.
export const validModel = (name, model) =>
  MODEL_NAME.test(name) &&
  !BUILT_IN_MODELS.includes(name) &&
  model?.file === 'model-' + name + '.glb' &&
  (model.woman === undefined || typeof model.woman === 'boolean') &&
  (model.height === undefined ||
    (Number.isFinite(model.height) && model.height >= 0.5 && model.height <= 1.3));
// The imported models that can be used, by name.
export function importedModels(saved = IMPORTED) {
  return Object.fromEntries(
    Object.entries(saved?.models || {}).filter(([name, model]) => {
      const ok = validModel(name, model);
      if (!ok) console.warn(`Imported model "${name}" left out: its entry is not valid.`);
      return ok;
    }),
  );
}
export const IMPORTED_MODELS = importedModels();
// Whether a model can play someone (a setting naming one since removed falls back to the cast).
export const knownModel = (name) => BUILT_IN_MODELS.includes(name) || name in IMPORTED_MODELS;
// Whether a model is a woman's body, whoever it plays: which way of walking suits it.
export const isWomansBody = (name) =>
  WOMEN.includes(name) || name === 'Jennifer' || !!IMPORTED_MODELS[name]?.woman;
// The file (without .glb) a model is drawn from, far away (low) or near.
export const modelFile = (name, low = false) =>
  name in IMPORTED_MODELS ? IMPORTED_MODELS[name].file.slice(0, -4) : name + (low ? '-low' : '');
// Whether a file is one of an imported model or clip, rather than of the game's own people.
export const isImported = (file) => /^(model|clip)-/.test(file);
// How tall a model is drawn, against the game's people.
export const modelHeight = (name) => IMPORTED_MODELS[name]?.height ?? 1;

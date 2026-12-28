import { bst } from "./bst.ts";
import { collision } from "./collision.ts";
import { incline } from "./incline.ts";
import { pendulum } from "./pendulum.ts";
import { projectile } from "./projectile.ts";
import { sorting } from "./sorting.ts";
import type { SceneModule } from "./types.ts";

/** Add a scene here and the model's form, the validation and the controls all pick it up. */
export const SCENES = { projectile, incline, pendulum, collision, bst, sorting } as const satisfies Record<string, SceneModule<any>>;

export type SceneType = keyof typeof SCENES;
export const SCENE_TYPES = Object.keys(SCENES) as [SceneType, ...SceneType[]];
export const getScene = (type: SceneType): SceneModule => SCENES[type];

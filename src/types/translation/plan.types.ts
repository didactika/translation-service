import type BlockPlanner from "../../modules/content/block-planner";
import type { RouteUsed } from "./translation.types";

/** What the plan decided for one target language. */
export interface TargetPlan {
    readonly language: string;
    readonly blocks: ReturnType<typeof BlockPlanner.plan>;
    readonly copied: number;
    readonly untranslated: number;
    readonly routes: RouteUsed[];
    readonly unsupported: boolean;
}

import { Module } from "@nestjs/common";
import { EngineModule } from "../engine/engine.module";
import { EventsModule } from "../events/events.module";
import { QueueModule } from "../queue/queue.module";
import { RequestsModule } from "../requests/requests.module";
import { AssemblyRunner } from "./assembly.runner";
import { BlockRunner } from "./block.runner";
import { PlanRunner } from "./plan.runner";

/** The jobs of a translation: plan, blocks and the assembly of each target language. */
@Module({
    imports: [EngineModule, EventsModule, QueueModule, RequestsModule],
    providers: [PlanRunner, BlockRunner, AssemblyRunner],
    exports: [PlanRunner, BlockRunner, AssemblyRunner, RequestsModule],
})
export class TranslationModule {}

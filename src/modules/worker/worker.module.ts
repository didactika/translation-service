import { Module } from "@nestjs/common";
import { EngineModule } from "../engine/engine.module";
import { EventsModule } from "../events/events.module";
import { QueueModule } from "../queue/queue.module";
import { TranslationModule } from "../translation/translation.module";
import { RetentionRunner } from "./runners/retention.runner";
import { ServiceWorker } from "./service.worker";

/** The background worker and the jobs it runs. */
@Module({
    imports: [EngineModule, EventsModule, QueueModule, TranslationModule],
    providers: [ServiceWorker, RetentionRunner],
    exports: [ServiceWorker],
})
export class WorkerModule {}

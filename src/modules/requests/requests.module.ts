import { Module } from "@nestjs/common";
import { EventsModule } from "../events/events.module";
import { QueueModule } from "../queue/queue.module";
import { JobFailureNotice } from "./job-failure-notice";
import { OrderIntakeRunner } from "./order-intake.runner";
import { RequestLedger } from "./request-ledger";
import { RequestsService } from "./requests.service";

/** Requests: asking for, canceling and reading translations, whatever way they arrive. */
@Module({
    imports: [EventsModule, QueueModule],
    providers: [RequestsService, RequestLedger, OrderIntakeRunner, JobFailureNotice],
    exports: [RequestsService, RequestLedger, OrderIntakeRunner, JobFailureNotice],
})
export class RequestsModule {}

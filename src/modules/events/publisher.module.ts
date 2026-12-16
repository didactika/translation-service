import { Module } from "@nestjs/common";
import { EventPublisherService } from "./event-publisher.service";
import { EventStores } from "./event-stores";
import { EventsModule } from "./events.module";
import { OutboxAbandonment } from "./outbox-abandonment";

/**
 * The publisher process: the outbox and the connection to the broker, and the
 * alert it raises when it gives up on an order.
 */
@Module({
    imports: [EventsModule],
    providers: [EventStores, EventPublisherService, OutboxAbandonment],
    exports: [EventPublisherService],
})
export class PublisherModule {}

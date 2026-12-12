import "reflect-metadata";
import RuntimeContext from "./runtime/runtime-context";
import { OrderSubscriberService } from "./modules/orders/order-subscriber.service";

/**
 * The subscriber runtime: takes the orders `translate_content` and
 * `cancel_translation` from the bus and stores them as requests.
 */
async function bootstrap(): Promise<void> {
    const context = await RuntimeContext.create("subscriber");

    await context.get(OrderSubscriberService).start();
    await RuntimeContext.stopOn(["SIGINT", "SIGTERM"], async () => await context.close());
}

RuntimeContext.run("Subscriber", bootstrap);

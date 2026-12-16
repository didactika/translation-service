import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { ProcessStatus, ProcessType } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/database/prisma.service";
import { OrderIntake } from "../../src/modules/orders/order-intake";
import { OrderSubscriberService } from "../../src/modules/orders/order-subscriber.service";
import { CancelTranslationOrderSchema, TranslateContentOrderSchema } from "../../src/modules/requests/request.schemas";
import { FakeEngine } from "../support/fake-engine";
import { drainQueue } from "../support/queue-drain";
import { createTestApplication, outboxEvents, resetDatabase } from "../support/test-application";
import type { Json } from "../support/types/translations.types";

describe("the orders, in any order", () => {
    const engine = new FakeEngine();
    const requestUuid = "2e7a1c94-5b2d-4f86-9a0e-6c4b8d2f1a70";
    let app: NestFastifyApplication;
    let intake: OrderIntake;

    const translate = (orderUuid: string, firedAt: string, text: string) => ({ name: "translate_content" as const, order: TranslateContentOrderSchema.parse({ uuid: orderUuid, fired_at: firedAt, request: { uuid: requestUuid, reference: "example-100020" }, source_language: "es", target_languages: ["en", "fr"], content: { type: "texts", items: [text] } }) });
    const cancel = (orderUuid: string, firedAt: string) => ({ name: "cancel_translation" as const, order: CancelTranslationOrderSchema.parse({ uuid: orderUuid, fired_at: firedAt, request: { uuid: requestUuid } }) });
    const take = async (one: { name: "translate_content" | "cancel_translation"; order: unknown }) => await intake.accept(OrderSubscriberService.recordOf(one.name, one.order as Json));
    const permutations = <T>(items: readonly T[]): T[][] => items.length <= 1 ? [[...items]] : items.flatMap((item, index) => permutations([...items.slice(0, index), ...items.slice(index + 1)]).map((rest) => [item, ...rest]));

    beforeAll(async () => {
        await engine.start();
        app = await createTestApplication();
        intake = new OrderIntake(app.get(PrismaService));
    });

    afterAll(async () => {
        await app.close();
        await engine.stop();
    });

    beforeEach(async () => {
        await resetDatabase(app);
        engine.reset();
    });

    it("ends canceled, with one translation_canceled and no work left, whatever the order and the fired_at of a cancellation and two requests", async () => {
        const orders = [
            translate("1a7a1c94-5b2d-4f86-9a0e-6c4b8d2f1a71", "2026-12-11T09:00:05.000Z", "Hola"),
            cancel("1b7a1c94-5b2d-4f86-9a0e-6c4b8d2f1a72", "2026-12-11T09:00:00.000Z"),
            translate("1c7a1c94-5b2d-4f86-9a0e-6c4b8d2f1a73", "2026-12-11T09:00:10.000Z", "Adiós"),
        ];
        const prisma = app.get(PrismaService);

        for (const batched of [false, true]) {
            for (const permutation of permutations(orders)) {
                await resetDatabase(app);

                for (const one of permutation) {
                    await take(one);
                    if (!batched) await drainQueue(app, [ProcessType.ORDER_INTAKE]);
                }

                await drainQueue(app);

                const label = `${batched ? "batch" : "one by one"}: ${permutation.map((one) => one.name).join(", ")}`;

                expect((await prisma.request.findUniqueOrThrow({ where: { uuid: requestUuid } })).status, label).toBe("CANCELED");
                expect((await outboxEvents(app)).map((event) => event.name), label).toEqual(["translation_canceled"]);
                expect(await prisma.processQueue.count({ where: { status: { in: [ProcessStatus.PENDING, ProcessStatus.RETRYING, ProcessStatus.PROCESSING] } } }), label).toBe(0);
                expect(await prisma.result.count(), label).toBe(0);
                expect(engine.translations(), label).toEqual([]);
            }
        }
    });

    it("keeps the first request of a request.uuid: a repeated or older order, delivered again or late, changes nothing", async () => {
        const first = translate("2a7a1c94-5b2d-4f86-9a0e-6c4b8d2f1a74", "2026-12-11T09:00:05.000Z", "Hola");
        const prisma = app.get(PrismaService);

        for (const [label, later] of [["again", first], ["older", translate("2b7a1c94-5b2d-4f86-9a0e-6c4b8d2f1a75", "2026-12-11T09:00:00.000Z", "Antes")], ["newer", translate("2c7a1c94-5b2d-4f86-9a0e-6c4b8d2f1a76", "2026-12-11T09:00:09.000Z", "Después")]] as const) {
            await resetDatabase(app);
            await take(first);
            await drainQueue(app, [ProcessType.ORDER_INTAKE]);
            await take(later);
            await drainQueue(app);

            expect((await prisma.request.findUniqueOrThrow({ where: { uuid: requestUuid } })).status, label).toBe("COMPLETED");
            expect((await prisma.result.findMany({ orderBy: { language: "asc" }, select: { content: true } })).map((one) => one.content), label).toEqual([{ type: "texts", items: [{ text: "en: Hola" }] }, { type: "texts", items: [{ text: "fr: Hola" }] }]);
            expect(await prisma.processQueue.count({ where: { type: ProcessType.TRANSLATION_PLAN } }), label).toBe(1);
            expect((await outboxEvents(app)).filter((event) => event.name === "translation_request_completed"), label).toHaveLength(1);
        }
    });

    it("writes each order alone when the database refuses the batch it came in, so that one bad order never fails the others", async () => {
        const prisma = app.get(PrismaService);
        const good = (orderUuid: string) => OrderSubscriberService.recordOf("translate_content", translate(orderUuid, "2026-12-11T09:00:00.000Z", "Hola").order as unknown as Json);
        const poisoned = { ...good("4b7a1c94-5b2d-4f86-9a0e-6c4b8d2f1a81"), order: { note: "a\u0000b" } };
        const outcomes = await Promise.allSettled([intake.accept(good("4a7a1c94-5b2d-4f86-9a0e-6c4b8d2f1a80")), intake.accept(poisoned), intake.accept(good("4c7a1c94-5b2d-4f86-9a0e-6c4b8d2f1a82"))]);

        expect(outcomes.map((outcome) => outcome.status)).toEqual(["fulfilled", "rejected", "fulfilled"]);
        expect((await prisma.processQueue.findMany({ where: { type: ProcessType.ORDER_INTAKE }, select: { dedupeKey: true }, orderBy: { id: "asc" } })).map((row) => row.dedupeKey)).toEqual(["ORDER_INTAKE|4a7a1c94-5b2d-4f86-9a0e-6c4b8d2f1a80", "ORDER_INTAKE|4c7a1c94-5b2d-4f86-9a0e-6c4b8d2f1a82"]);
    });

    it("changes nothing when a cancellation arrives after its translation ended, however old or new its fired_at", async () => {
        const prisma = app.get(PrismaService);

        for (const firedAt of ["2026-12-11T08:00:00.000Z", "2026-12-11T10:00:00.000Z"]) {
            await resetDatabase(app);
            await take(translate("3a7a1c94-5b2d-4f86-9a0e-6c4b8d2f1a77", "2026-12-11T09:00:00.000Z", "Hola"));
            await drainQueue(app);
            await take(cancel(`3b7a1c94-5b2d-4f86-9a0e-6c4b8d2f1a7${firedAt.startsWith("2026-12-11T08") ? "8" : "9"}`, firedAt));
            await drainQueue(app);

            expect((await prisma.request.findUniqueOrThrow({ where: { uuid: requestUuid } })).status, firedAt).toBe("COMPLETED");
            expect(await prisma.result.count(), firedAt).toBe(2);
            expect((await outboxEvents(app)).map((event) => event.name), firedAt).not.toContain("translation_canceled");
        }
    });
});

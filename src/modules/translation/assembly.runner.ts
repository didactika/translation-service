import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { BlockStatus, RequestStatus, TargetStatus, type Prisma, type ProcessQueue } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { activeClient, runTransaction } from "../../database/transaction-context";
import ContentParts from "../assembly/content-parts";
import ContentUnitsBuilder from "../content/content-units";
import { EventOutbox } from "../events/event-outbox";
import { RequestLedger } from "../requests/request-ledger";
import type { ServiceEvent } from "../../types/events/event.types";
import type { TargetJobDetails } from "../../types/queue/process-details.types";
import type { ProcessOutcome, ProcessRunner } from "../../types/queue/process-queue.types";
import type { Content, RouteUsed } from "../../types/translation/translation.types";

/**
 * `TRANSLATION_ASSEMBLY`: once every block of a target language is done, puts
 * the translated units back into a content of the same kind as the one asked
 * for (texts, segments with their times, or the document in its format),
 * keeps it with its fingerprint, publishes `translation_completed` in as many
 * ordered parts as `EVENT_MAX_BYTES` needs, and closes the request when it was
 * the last open language. A language that fails does not hold back the others.
 */
@Injectable()
export class AssemblyRunner implements ProcessRunner {
    private readonly retentionHours: number;

    private readonly eventMaxBytes: number;

    public constructor(
        config: ConfigService,
        private readonly prisma: PrismaService,
        private readonly ledger: RequestLedger,
        private readonly outbox: EventOutbox,
    ) {
        this.retentionHours = config.getOrThrow<number>("RESULT_RETENTION_HOURS");
        this.eventMaxBytes = config.getOrThrow<number>("EVENT_MAX_BYTES");
    }

    /**
     * Runs the job.
     *
     * @param process - The job.
     * @returns How it went.
     */
    public async run(process: ProcessQueue): Promise<ProcessOutcome> {
        const { requestUuid, language } = process.details as unknown as TargetJobDetails;
        const [request, target] = await Promise.all([
            this.prisma.request.findUnique({ where: { uuid: requestUuid } }),
            this.prisma.target.findUnique({ where: { requestUuid_language: { requestUuid, language } } }),
        ]);

        if (!request || request.status !== RequestStatus.TRANSLATING || !request.content) return { id: process.id, result: "skipped", reason: `the request is ${request?.status.toLowerCase() ?? "gone"}` };
        if (!target || (target.status !== TargetStatus.TRANSLATING && target.status !== TargetStatus.ASSEMBLING)) {
            return { id: process.id, result: "skipped", reason: `the target is ${target?.status.toLowerCase() ?? "gone"}` };
        }

        const blocks = await this.prisma.block.findMany({ where: { requestUuid, language }, orderBy: { index: "asc" } });

        if (blocks.length < target.blocksTotal || blocks.some((block) => block.status !== BlockStatus.DONE)) {
            return { id: process.id, result: "notYet", reason: "some blocks are not done yet" };
        }

        await this.prisma.target.updateMany({ where: { requestUuid, language, status: TargetStatus.TRANSLATING }, data: { status: TargetStatus.ASSEMBLING } });

        const content = request.content as unknown as Content;
        const units = ContentUnitsBuilder.of(content, request.sourceLanguage);
        const texts = units.units.map((unit) => unit.text);
        const translated = new Set<number>();

        for (const block of blocks) {
            const positions = block.units as unknown as number[];
            const translations = (block.translations ?? []) as unknown as string[];

            positions.forEach((position, at) => {
                texts[position] = translations[at] ?? "";
                translated.add(position);
            });
        }

        const kept = new Map(units.units.filter((unit) => unit.language !== language && !translated.has(unit.index)).map((unit) => [unit.index, unit.language] as const));
        const result = ContentUnitsBuilder.assemble(content, units, texts, kept);
        const fingerprint = ContentParts.fingerprint(result);
        const routes = (target.routes ?? []) as unknown as RouteUsed[];
        const computeMs = blocks.reduce((sum, block) => sum + (block.computeMs ?? 0), 0);
        const shell = {
            request: RequestLedger.referenceOf(request),
            target: { language, routes, copied: target.copied, untranslated: target.untranslated, ...fingerprint, part: { index: 999_999, count: 999_999 } },
            metrics: { duration_ms: Date.now() - (request.startedAt ?? request.createdAt).getTime() },
        };
        const parts = ContentParts.split(result, shell, this.eventMaxBytes);

        const done = await runTransaction(async () => {
            const { count } = await activeClient().target.updateMany({
                where: { requestUuid, language, status: TargetStatus.ASSEMBLING },
                data: { status: TargetStatus.DONE, finishedAt: new Date() },
            });

            if (count === 0) return false;

            await activeClient().result.create({
                data: {
                    requestUuid,
                    language,
                    content: result as unknown as Prisma.InputJsonValue,
                    itemCount: fingerprint.item_count,
                    sha256: fingerprint.sha256,
                    bytes: fingerprint.bytes,
                    routes: routes as unknown as Prisma.InputJsonValue,
                    computeMs,
                    expiresAt: new Date(Date.now() + this.retentionHours * 3_600_000),
                },
            });
            await activeClient().block.deleteMany({ where: { requestUuid, language } });

            const events: ServiceEvent[] = parts.map((part, index) => ({
                name: "translation_completed",
                body: { request: shell.request, target: { ...shell.target, part: { index, count: parts.length }, content: part }, metrics: shell.metrics },
            }));

            await this.outbox.record(events);
            await this.ledger.closeIfDone(requestUuid);

            return true;
        });

        if (!done) return { id: process.id, result: "skipped", reason: "the target was canceled while it was assembled" };

        return { id: process.id, result: "succeeded", reason: `${fingerprint.item_count} items in ${parts.length} parts` };
    }
}

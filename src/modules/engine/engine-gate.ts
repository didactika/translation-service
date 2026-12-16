import { EngineError } from "./engine.error";

/**
 * Lets through at most as many calls to the engine as this process may send,
 * and makes the rest wait here, in order, instead of being refused by the
 * engine.
 *
 * The engine refuses a call with `engine_full` when every slot is busy; a
 * worker that sends more calls than there are slots only turns that into
 * answers to wait for. The size is the share of the slots of the engine this
 * process may use. An urgent call (someone waits for it through the API) goes
 * ahead of the calls already waiting, and waits at most the deadline it is
 * given: past it, it is refused as busy, so that the API answers at once
 * instead of holding its caller.
 */
export class EngineGate {
    private running = 0;

    private readonly waiting: (() => void)[] = [];

    /**
     * @param size - How many calls may run at once; at least one.
     */
    public constructor(private size: number) {
        this.size = Math.max(1, size);
    }

    /** How many calls may run at once. */
    public get limit(): number {
        return this.size;
    }

    /** How many calls are running now. */
    public get busy(): number {
        return this.running;
    }

    /** How many calls are waiting for a slot. */
    public get queued(): number {
        return this.waiting.length;
    }

    /**
     * Changes how many calls may run at once; calls waiting go through at once
     * when the new size leaves room for them.
     *
     * @param size - The new size; at least one.
     */
    public resize(size: number): void {
        this.size = Math.max(1, size);
        this.wake();
    }

    /**
     * Runs a call once a slot is free, and frees the slot when it ends.
     *
     * @param work - The call.
     * @param urgent - Go ahead of the calls already waiting.
     * @param waitMs - The longest the call waits for a slot; without it, as long as it takes.
     * @returns What the call gives.
     * @throws EngineError `engine_busy` when no slot freed up within `waitMs`.
     */
    public async run<T>(work: () => Promise<T>, urgent = false, waitMs?: number): Promise<T> {
        await this.acquire(urgent, waitMs);

        try {
            return await work();
        } finally {
            this.running -= 1;
            this.wake();
        }
    }

    private async acquire(urgent: boolean, waitMs?: number): Promise<void> {
        if (this.running < this.size && this.waiting.length === 0) {
            this.running += 1;

            return;
        }

        await new Promise<void>((resolve, reject) => {
            let timer: NodeJS.Timeout | null = null;
            const wake = (): void => {
                if (timer) clearTimeout(timer);

                this.running += 1;
                resolve();
            };

            if (urgent) this.waiting.unshift(wake);
            else this.waiting.push(wake);

            if (waitMs === undefined) return;

            timer = setTimeout(() => {
                const at = this.waiting.indexOf(wake);

                if (at < 0) return;

                this.waiting.splice(at, 1);
                reject(new EngineError("busy", "engine_busy", `No slot of the engine freed up within ${waitMs} ms`, true));
            }, waitMs);
        });
    }

    private wake(): void {
        while (this.running < this.size && this.waiting.length > 0) this.waiting.shift()!();
    }
}

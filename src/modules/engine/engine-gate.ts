/**
 * Lets through at most as many calls to the engine as it has slots, and makes
 * the rest wait here, in order, instead of being refused by the engine.
 *
 * The engine refuses a call with `engine_full` when every slot is busy; a
 * worker that sends more calls than there are slots only turns that into
 * answers to wait for. The size follows the slots the engine says it has. An
 * urgent call (someone waits for it through the API) goes ahead of the calls
 * already waiting.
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
     * @returns What the call gives.
     */
    public async run<T>(work: () => Promise<T>, urgent = false): Promise<T> {
        await this.acquire(urgent);

        try {
            return await work();
        } finally {
            this.running -= 1;
            this.wake();
        }
    }

    private async acquire(urgent: boolean): Promise<void> {
        if (this.running < this.size && this.waiting.length === 0) {
            this.running += 1;

            return;
        }

        await new Promise<void>((resolve) => {
            const wake = (): void => {
                this.running += 1;
                resolve();
            };

            if (urgent) this.waiting.unshift(wake);
            else this.waiting.push(wake);
        });
    }

    private wake(): void {
        while (this.running < this.size && this.waiting.length > 0) this.waiting.shift()!();
    }
}

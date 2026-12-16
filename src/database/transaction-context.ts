import { AsyncLocalStorage } from "node:async_hooks";
import type { Prisma, PrismaClient } from "@prisma/client";
import type { DatabaseClient } from "../types/database/transaction-context.types";

const transactionStorage = new AsyncLocalStorage<Prisma.TransactionClient>();
let rootClient: PrismaClient | null = null;

/**
 * Registers the singleton PrismaClient instance for ambient lookups outside DI.
 */
export function registerPrismaClient(client: PrismaClient): void {
    rootClient = client;
}

/**
 * Returns the registered root PrismaClient, throwing if it has not booted yet.
 */
export function requirePrismaClient(): PrismaClient {
    if (!rootClient) {
        throw new Error("The database client has not been created yet");
    }

    return rootClient;
}

/**
 * Returns the active interactive transaction client when executing inside
 * `runTransaction`, or undefined otherwise.
 */
export function getActiveTransaction(): Prisma.TransactionClient | undefined {
    return transactionStorage.getStore();
}

/**
 * Returns the ambient transaction client if inside a transaction, or falls back
 * to the singleton PrismaClient (or optional explicit client).
 */
export function activeClient(fallback?: PrismaClient): DatabaseClient {
    return transactionStorage.getStore() ?? fallback ?? requirePrismaClient();
}

/**
 * Runs a callback inside a Prisma interactive transaction propagated through
 * AsyncLocalStorage, reusing an outer transaction when already active.
 */
export async function runTransaction<T>(
    work: (tx: Prisma.TransactionClient) => Promise<T>,
    options?: { maxWait?: number; timeout?: number },
): Promise<T> {
    const existing = transactionStorage.getStore();
    if (existing) {
        return work(existing);
    }

    const client = requirePrismaClient();

    return client.$transaction(
        async (tx) => transactionStorage.run(tx, () => work(tx)),
        options,
    );
}

let savepoints = 0;

/**
 * Runs a callback inside a savepoint of the transaction in progress: when it
 * throws, only what it wrote is rolled back, the transaction goes on, and the
 * error is thrown again for the caller to account for. A statement that fails
 * inside a PostgreSQL transaction aborts the whole of it otherwise, so one bad
 * item of a batch would undo every other.
 *
 * Raw SQL because Prisma has no savepoints of its own.
 *
 * @param work - What to run.
 * @returns What the callback gives.
 * @throws Error when no transaction is open, or what the callback threw.
 */
export async function runSavepoint<T>(work: () => Promise<T>): Promise<T> {
    const transaction = transactionStorage.getStore();

    if (!transaction) throw new Error("A savepoint needs a transaction in progress");

    savepoints = (savepoints + 1) % 1_000_000;

    const name = `savepoint_${savepoints}`;

    await transaction.$executeRawUnsafe(`SAVEPOINT ${name}`);

    try {
        const result = await work();

        await transaction.$executeRawUnsafe(`RELEASE SAVEPOINT ${name}`);

        return result;
    } catch (error) {
        await transaction.$executeRawUnsafe(`ROLLBACK TO SAVEPOINT ${name}`);

        throw error;
    }
}

import { describe, it, expect, vi, afterEach } from 'vitest';
import { RunLoop } from '../../src/RunLoop';

describe('Memory Leak Investigation', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('should not leak memory over 200,000 RunLoop iterations', () => {
        const timeouts: Array<() => void> = [];
        const stopObject = { reason: "" };
        const vm = {
            vmGetStopObject: () => stopObject,
            vmStop: (reason: string) => { stopObject.reason = reason; }
        };

        const runLoop = new RunLoop({
            vm,
            execute: () => {},
            handlers: {
                "": () => {}
            },
            getInitialDelay: () => 0,
            setTimeout: (fn) => { timeouts.push(fn); return timeouts.length; },
            onExit: () => {},
            onStateChange: () => {},
            onUnknownReason: () => {}
        });

        const initialMemory = process.memoryUsage().heapUsed;
        runLoop.start();

        const iterations = 200000;
        for (let i = 0; i < iterations; i += 1) {
            const fn = timeouts.shift();
            if (fn) fn();
        }
        runLoop.stop();

        const finalMemory = process.memoryUsage().heapUsed;
        const totalDiffMb = (finalMemory - initialMemory) / 1024 / 1024;
        expect(totalDiffMb).toBeLessThan(200);
    });
});

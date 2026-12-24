import { describe, it, expect, vi, afterEach } from 'vitest';
import { RunLoop } from '../../src/RunLoop';

describe('RunLoop Memory Test', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('should run 100,000 loops of RunLoop without crashing', () => {
        const timeouts: Array<() => void> = [];
        const stopObject = { reason: "" };
        const vm = {
            vmGetStopObject: () => stopObject,
            vmStop: (reason: string) => { stopObject.reason = reason; }
        };

        const runLoop = new RunLoop({
            vm,
            execute: () => { stopObject.reason = "timer"; },
            handlers: {
                timer: () => { stopObject.reason = ""; }
            },
            getInitialDelay: () => 0,
            setTimeout: (fn) => { timeouts.push(fn); return timeouts.length; },
            onExit: () => {},
            onStateChange: () => {},
            onUnknownReason: () => {}
        });

        runLoop.start();

        let count = 0;
        const limit = 100000;
        while (timeouts.length > 0 && count < limit) {
            const fn = timeouts.shift();
            if (fn) fn();
            count += 1;
        }
        runLoop.stop();
        expect(count).toBe(limit);
    });
});

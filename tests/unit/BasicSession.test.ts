import { describe, it, expect, vi, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { BasicSession } from '../../src/BasicSession';
import { NullCanvas } from '../../src/NullCanvas';

describe('BasicSession Unit Tests', () => {
	let session: BasicSession | undefined;

	afterEach(() => {
		session?.dispose();
		session = undefined;
		vi.useRealTimers();
	});

	it('decodes plain ASCII BASIC source', () => {
		const raw = new TextEncoder().encode('10 PRINT "HI"\r\n20 END\r\n');
		const decoded = BasicSession.decodeProgramBytes(raw);
		expect(decoded.isTokenized).toBe(false);
		expect(decoded.amsdosName).toBeUndefined();
		expect(decoded.source).toBe('10 PRINT "HI"\n20 END\n');
	});

	it('decodes AMSDOS-headered tokenized BASIC file', () => {
		const bombardPath = path.resolve(__dirname, '../../../bomber/public/BOMBARD.BAS');
		if (!fs.existsSync(bombardPath)) {
			return;
		}
		const bytes = new Uint8Array(fs.readFileSync(bombardPath));
		const decoded = BasicSession.decodeProgramBytes(bytes);
		expect(decoded.isTokenized).toBe(true);
		expect(decoded.amsdosName).toBe('BOMBARD.BAS');
		expect(decoded.source).toContain('BOMBARDERO');
		expect(decoded.source.trim().split('\n').length).toBeGreaterThanOrEqual(60);
	});

	it('runs, hits breakpoint, steps into/over/out, evaluates, and resumes automatically', () => {
		vi.useFakeTimers();
		session = new BasicSession({
			canvasVm: new NullCanvas(),
			debugMode: true,
			speed: 100
		});

		const program = [
			'10 x = 1',
			'20 GOSUB 100',
			'30 x = x + 10',
			'40 END',
			'100 x = x + 1',
			'110 x = x + 2',
			'120 RETURN'
		].join('\n');

		const loadOut = session.loadSource(program);
		expect(loadOut.error).toBeUndefined();

		session.debugger.addBreakpoint(20);
		session.run();
		vi.runAllTimers();

		expect(session.debugger.getSnapshot().state).toBe('paused');
		expect(session.debugger.getSnapshot().line).toBe(20);
		expect(session.getVariables().xR).toBe(1);

		// Step into GOSUB 100 without manually restarting run loop
		session.stepInto();
		vi.runAllTimers();
		expect(session.debugger.getSnapshot().line).toBe(100);
		expect(session.debugger.getCallStack().length).toBe(2);

		// Step into line 110
		session.stepInto();
		vi.runAllTimers();
		expect(session.debugger.getSnapshot().line).toBe(110);
		expect(session.debugger.eval('x*2').value).toBe(4);

		// Step out back to line 30
		session.stepOut();
		vi.runAllTimers();
		expect(session.debugger.getSnapshot().line).toBe(30);
		expect(session.getVariables().xR).toBe(4);

		// Resume to END without manually calling startContinue
		session.resume();
		vi.runAllTimers();
		expect(session.getVariables().xR).toBe(14);
	});

	it('handles BOMBER.BAS missing bomber.bak via ON ERROR GOTO 80 and persists virtual files', () => {
		vi.useFakeTimers();
		session = new BasicSession({
			canvasVm: new NullCanvas(),
			debugMode: true,
			speed: 100
		});

		const bomberPath = path.resolve(__dirname, '../../basic/BOMBER.BAS');
		const bomberSource = fs.readFileSync(bomberPath, 'utf8');
		const errors: Error[] = [];
		session.dispose();
		session = new BasicSession({
			canvasVm: new NullCanvas(),
			debugMode: true,
			speed: 100,
			onError: (err) => errors.push(err)
		});

		const loadOut = session.loadSource(bomberSource);
		expect(loadOut.error).toBeUndefined();

		// Break at line 80 (Skill menu reached after ON ERROR catches missing bomber.bak)
		session.debugger.addBreakpoint(80);
		session.run();

		// Advance until instructions wait at line 610 (INKEY$ loop), then press Space
		let pressed = false;
		for (let i = 0; i < 40; i += 1) {
			vi.advanceTimersByTime(25);
			if (!pressed && session.debugger.getSnapshot().line === 610) {
				session.pressKey(' ');
				pressed = true;
			}
			if (session.debugger.getSnapshot().state === 'paused') {
				break;
			}
		}

		expect(pressed).toBe(true);
		expect(errors).toHaveLength(0);
		expect(session.debugger.getSnapshot().state).toBe('paused');
		expect(session.debugger.getSnapshot().line).toBe(80);

		// Verify virtual file persistence API
		session.setVirtualFile('bomber.bak', '150\r\n');
		expect(session.getVirtualFile('BOMBER.BAK')).toBe('150\r\n');
	});
});

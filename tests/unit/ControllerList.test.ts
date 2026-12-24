import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Engine } from '../../src/Engine';
import { Controller } from '../../src/ui/Controller';
import { View } from '../../src/ui/View';
import { createTestConfig } from '../utils/createTestConfig';

describe('Controller fnList', () => {
    let controller: Controller;
    let mockView: any;

    beforeEach(() => {
        document.body.innerHTML = '<div id="cpcArea"><canvas id="cpcCanvas"></canvas><div id="textText"></div><div id="noCanvas"></div></div><div id="dropZone"></div><input id="fileInput" type="file">';
        vi.stubGlobal('AudioContext', vi.fn().mockImplementation(() => ({
            createGain: vi.fn(() => ({ connect: vi.fn(), gain: { value: 0 } })),
            createOscillator: vi.fn(() => ({ connect: vi.fn(), start: vi.fn(), stop: vi.fn() })),
            createChannelMerger: vi.fn(() => ({ connect: vi.fn(), disconnect: vi.fn() })),
            destination: {},
            currentTime: 0,
            state: 'suspended',
            resume: vi.fn().mockResolvedValue(undefined),
            suspend: vi.fn().mockResolvedValue(undefined),
            close: vi.fn().mockResolvedValue(undefined),
            onstatechange: null
        })));

        const engine = new Engine(createTestConfig({
            canvasType: 'none',
            basicVersion: '1.1',
            showCpc: false,
            sound: false,
        }));

        mockView = {
            getAreaValue: vi.fn(() => ''),
            setAreaValue: vi.fn(),
            setAreaScrollTop: vi.fn(),
            setSelectValue: vi.fn(),
            getSelectValue: vi.fn(() => ''),
            setHidden: vi.fn(),
            setSelectOptions: vi.fn(),
            setSelectTitleFromSelectedOption: vi.fn(),
            getInputChecked: vi.fn(() => false),
            setInputChecked: vi.fn(),
            getInputValue: vi.fn(() => ''),
            setInputValue: vi.fn(),
            addFileSelectHandler: vi.fn(),
            setDisabled: vi.fn(),
            addEventListenerById: vi.fn(),
            removeEventListenerById: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            fnAttachPointerEvents: vi.fn(() => ({ down: 'pointerdown', move: 'pointermove', up: 'pointerup', cancel: 'pointercancel', out: 'pointerout', type: 'pointer' })),
            setEditorChangeHandler: vi.fn(),
            refreshAreaEditor: vi.fn(),
        };

        controller = new Controller(engine, mockView as View);
    });

    afterEach(() => {
        controller?.dispose();
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it('escapes control characters in list command', () => {
        const inputWithControlChars = '10 PRINT "Hello\x00World"';
        const expectedOutputLine = '10 PRINT "Hello\x01\x00World"';

        mockView.getAreaValue.mockReturnValue(inputWithControlChars);

        const vm = controller.getVm();
        const printSpy = vi.spyOn(vm, 'print').mockImplementation(() => {});

        (controller as any).fnList({ stream: 0, first: 0, last: 65535 });
        expect(printSpy).toHaveBeenCalledWith(0, expectedOutputLine, "\r\n");
    });

    it('handles multiple control characters', () => {
        const input = '20 A$="\x01\x1f"';
        const expected = '20 A$="\x01\x01\x01\x1f"';

        mockView.getAreaValue.mockReturnValue(input);

        const vm = controller.getVm();
        const printSpy = vi.spyOn(vm, 'print').mockImplementation(() => {});

        (controller as any).fnList({ stream: 0 });
        expect(printSpy).toHaveBeenCalledWith(0, expected, "\r\n");
    });

    it('does not escape standard characters', () => {
        const input = '30 PRINT "Normal Text"';
        const expected = '30 PRINT "Normal Text"';

        mockView.getAreaValue.mockReturnValue(input);

        const vm = controller.getVm();
        const printSpy = vi.spyOn(vm, 'print').mockImplementation(() => {});

        (controller as any).fnList({ stream: 0 });
        expect(printSpy).toHaveBeenCalledWith(0, expected, "\r\n");
    });
});

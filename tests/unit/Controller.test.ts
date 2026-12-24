import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Engine } from '../../src/Engine';
import { Controller } from '../../src/ui/Controller';
import { View } from '../../src/ui/View';
import { ModelPropID } from '../../src/Constants';
import { createTestConfig } from '../utils/createTestConfig';

function createMockView() {
    return {
        getAreaValue: vi.fn(() => ''),
        setAreaValue: vi.fn(),
        setAreaScrollTop: vi.fn(),
        setAreaSelection: vi.fn(),
        setSelectValue: vi.fn(),
        getSelectValue: vi.fn(() => ''),
        setSelectOptions: vi.fn(),
        setSelectTitleFromSelectedOption: vi.fn(),
        setHidden: vi.fn(),
        getHidden: vi.fn(() => true),
        getInputChecked: vi.fn(() => false),
        setInputChecked: vi.fn(),
        getInputValue: vi.fn(() => ''),
        setInputValue: vi.fn(),
        setDisabled: vi.fn(),
        addFileSelectHandler: vi.fn(),
        addEventListenerById: vi.fn(),
        removeEventListenerById: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        fnAttachPointerEvents: vi.fn(() => ({ down: 'pointerdown', move: 'pointermove', up: 'pointerup', cancel: 'pointercancel', out: 'pointerout', type: 'pointer' })),
        fnDetachPointerEvents: vi.fn(),
        toggleClass: vi.fn(),
        setAreaInputList: vi.fn(),
        getSelectOptions: vi.fn(() => []),
        setFocus: vi.fn(),
        setBlur: vi.fn(),
        setEditorChangeHandler: vi.fn(),
        refreshAreaEditor: vi.fn(),
    } as unknown as View;
}

describe('Controller Unit Tests', () => {
    let controller: Controller;
    let engine: Engine;
    let mockView: View;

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

        engine = new Engine(createTestConfig({
            canvasType: 'none',
            basicVersion: '1.1',
            showCpc: false,
            sound: false,
            speed: 100,
            trace: false,
            debugMode: false
        }));
        mockView = createMockView();
        controller = new Controller(engine, mockView);
    });

    afterEach(() => {
        controller?.dispose();
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it('should initialize correctly', () => {
        expect(controller).toBeDefined();
        expect(controller.getVm()).toBeDefined();
        expect(controller.getDebugger()).toBeDefined();
        expect(controller.getRuntime()).toBeDefined();
    });

    it('should update speed correctly', () => {
        expect((controller as any).initialLoopTimeout).toBe(0);
        engine.core.getModel().setProperty(ModelPropID.speed, 50);
        controller.fnSpeed();
        expect((controller as any).initialLoopTimeout).toBe(500);
    });

    it('should update trace option', () => {
        const codeGen = (controller.getRuntime() as any).codeGeneratorJs;
        expect(codeGen.getOptions().trace).toBe(false);
        engine.core.getModel().setProperty(ModelPropID.trace, true);
        controller.fnTrace();
        expect(codeGen.getOptions().trace).toBe(true);
    });

    it('should update debugMode option', () => {
        const codeGen = (controller.getRuntime() as any).codeGeneratorJs;
        expect(codeGen.getOptions().debug).toBe(false);
        engine.core.getModel().setProperty(ModelPropID.debugMode, true);
        controller.fnDebugMode();
        expect(codeGen.getOptions().debug).toBe(true);
    });

    it('should dispose debugger when disposed', () => {
        const debuggerDisposeSpy = vi.spyOn(controller.getDebugger(), 'dispose');
        controller.dispose();
        expect(debuggerDisposeSpy).toHaveBeenCalled();
    });
});

// BasicSession.ts - High-level embeddable CPC BASIC emulator & debugger session

import { BasicTokenizer } from "./BasicTokenizer";
import type { CpcVm } from "./CpcVm";
import type { Debugger } from "./Debugger";
import type { ExecutionState } from "./ExecutionState";
import type { ICanvasVm, IKeyboard, IOutput, ISound, VariableValue } from "./Interfaces";
import { NullCanvas } from "./NullCanvas";
import { Runtime } from "./Runtime";
import { Utils } from "./Utils";
import { Canvas } from "./ui/Canvas";
import { cpcCharset } from "./ui/cpcCharset";
import { Keyboard } from "./ui/Keyboard";
import { Sound } from "./ui/Sound";

export interface DecodedProgram {
	source: string;
	isTokenized: boolean;
	amsdosName?: string;
}

export interface LoadedBinaryProgram extends DecodedProgram {
	output: IOutput;
}

export interface BasicSessionOptions {
	canvas?: HTMLCanvasElement;
	container?: HTMLElement;
	canvasVm?: ICanvasVm;
	keyboardTarget?: EventTarget;
	keyboard?: IKeyboard;
	sound?: ISound;
	palette?: "color" | "green" | "grey";
	soundEnabled?: boolean;
	debugMode?: boolean;
	speed?: number;
	emulationSpeed?: number;
	basicVersion?: string;
	randomMode?: "cpc" | "minstd";
	storagePrefix?: string;
	onError?: (error: Error) => void;
	onStateChange?: (state: ExecutionState) => void;
	onPrint?: (text: string) => void;
	onFileChange?: (name: string, data: string) => void;
}

function readLocalStorage(key: string): string | null {
	try {
		if (typeof window !== "undefined" && window.localStorage) {
			return window.localStorage.getItem(key);
		}
	} catch {
		// ignore storage access errors
	}
	return null;
}

function writeLocalStorage(key: string, value: string): void {
	try {
		if (typeof window !== "undefined" && window.localStorage) {
			window.localStorage.setItem(key, value);
		}
	} catch {
		// ignore storage access errors
	}
}

export class BasicSession {
	readonly runtime: Runtime;
	readonly vm: CpcVm;
	readonly debugger: Debugger;
	readonly canvasVm: ICanvasVm;
	readonly keyboard: IKeyboard;
	readonly sound: ISound;

	private readonly ownCanvas?: Canvas;
	private readonly ownKeyboard?: Keyboard;
	private readonly ownSound?: Sound;
	private readonly storagePrefix?: string;
	private readonly files = new Map<string, string>();
	private readonly onError?: (error: Error) => void;
	private readonly onPrint?: (text: string) => void;
	private readonly onFileChange?: (name: string, data: string) => void;

	private source = "";
	private debugMode: boolean;
	private speed: number;
	private emulationSpeed: number;
	private soundEnabled: boolean;
	private palette: "color" | "green" | "grey";
	private lastOutBufferLen = 0;
	private disposed = false;

	constructor(options: BasicSessionOptions = {}) {
		this.debugMode = options.debugMode ?? true;
		this.speed = options.speed ?? 100;
		this.emulationSpeed = options.emulationSpeed && options.emulationSpeed > 0 && Number.isFinite(options.emulationSpeed)
			? options.emulationSpeed
			: 0;
		this.soundEnabled = options.soundEnabled ?? true;
		this.palette = options.palette ?? "color";
		this.storagePrefix = options.storagePrefix;
		this.onError = options.onError;
		this.onPrint = options.onPrint;
		this.onFileChange = options.onFileChange;

		if (options.canvasVm) {
			this.canvasVm = options.canvasVm;
		} else if (options.canvas) {
			this.ownCanvas = new Canvas({
				canvas: options.canvas,
				container: options.container,
				charset: cpcCharset,
				palette: this.palette
			});
			this.canvasVm = this.ownCanvas;
		} else {
			this.canvasVm = new NullCanvas();
		}

		if (options.keyboard) {
			this.keyboard = options.keyboard;
		} else {
			this.ownKeyboard = new Keyboard({
				target: options.keyboardTarget || options.canvas
			});
			this.ownKeyboard.setActive(true);
			this.keyboard = this.ownKeyboard;
		}

		if (options.sound) {
			this.sound = options.sound;
		} else {
			const AudioCtor = (typeof window !== "undefined" && (window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)) as typeof AudioContext;
			this.ownSound = new Sound({
				AudioContextConstructor: AudioCtor
			});
			this.sound = this.ownSound;
		}

		this.runtime = new Runtime({
			canvas: this.canvasVm,
			keyboard: this.keyboard,
			sound: this.sound,
			randomMode: options.randomMode ?? "cpc",
			arrayBounds: false,
			basicVersion: options.basicVersion ?? "1.1",
			trace: false,
			debugMode: this.debugMode,
			implicitLines: false,
			integerOverflow: false,
			prettyLowercaseVars: false,
			onClickKey: (key: string) => {
				this.pressKey(key);
			},
			outputError: (error: Error) => {
				this.onError?.(error);
				return error.message;
			},
			logger: Utils.console,
			handlers: {
				waitKey: () => {
					this.runtime.handleWaitKey(() => this.soundEnabled && Boolean(this.ownSound?.isActivatedByUser()));
					if (this.vm.vmGetStopObject().reason === "waitKey") {
						this.runtime.setNextDelay(Math.min(this.runtime.runLoop.nextDelay, 40));
					}
				},
				waitSound: () => {
					this.runtime.handleWaitSound(this.soundEnabled && Boolean(this.ownSound?.isActivatedByUser()));
				},
				waitInput: () => {
					this.runtime.handleWaitInput({
						onInvalid: (err) => { this.onError?.(err); },
						startMainLoop: () => { this.runtime.startMainLoop(); },
						continueExecution: () => { this.runtime.startMainLoop(); }
					});
					if (this.vm.vmGetStopObject().reason === "waitInput") {
						this.runtime.setNextDelay(25);
					}
				},
				fileLoad: () => {
					this.handleFileLoad();
				},
				fileSave: () => {
					this.handleFileSave();
				}
			},
			getInitialDelay: () => 0,
			setTimeout: (callback, delay) => setTimeout(callback, delay),
			onExit: () => {
				this.flushPrintBuffer();
				this.ownCanvas?.flush();
			},
			onExecutionState: (state) => {
				this.flushPrintBuffer();
				this.ownCanvas?.flush();
				options.onStateChange?.(state);
			},
			onUnknownReason: (reason) => {
				Utils.console.warn("BasicSession: Unknown stop reason:", reason);
			},
			onMemoryError: (err) => {
				Utils.console.warn("BasicSession: Memory error:", err);
			},
			programHost: {
				getSource: () => this.source,
				prepareCompileOutput: (output) => output.text
			}
		});

		this.vm = this.runtime.vm;
		this.debugger = this.runtime.debugger;
		this.debugger.setSpeed(this.speed);
		this.vm.vmSetEmulationSpeed(this.emulationSpeed);
		this.ownSound?.reset();
	}

	static decodeProgramBytes(bytes: Uint8Array): DecodedProgram {
		let isTokenized = false;
		let amsdosName: string | undefined;
		let payload = bytes;

		if (bytes.length >= 128) {
			let checksum = 0;
			for (let i = 0; i < 67; i += 1) {
				checksum += bytes[i];
			}
			const storedChecksum = bytes[67] | (bytes[68] << 8);
			if (checksum === storedChecksum) {
				const rawName = Array.from(bytes.subarray(1, 12), (b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : "")).join("").trim();
				const base = rawName.slice(0, 8).trim();
				const ext = rawName.slice(8).trim();
				amsdosName = ext ? `${base}.${ext}` : base;

				const fileType = bytes[18];
				const logicalLength = bytes[64] | (bytes[65] << 8);
				const end = logicalLength > 0 && 128 + logicalLength <= bytes.length ? 128 + logicalLength : bytes.length;
				payload = bytes.subarray(128, end);
				isTokenized = fileType === 0 || fileType === 1;
			}
		}

		if (isTokenized) {
			const tokenizer = new BasicTokenizer();
			let binaryString = "";
			for (let i = 0; i < payload.length; i += 1) {
				binaryString += String.fromCharCode(payload[i]);
			}
			const source = tokenizer.decode(binaryString).replace(/\r\n/g, "\n");
			return { source, isTokenized: true, amsdosName };
		}

		const decoder = new TextDecoder("latin1");
		const source = decoder.decode(payload).replace(/\r\n/g, "\n");
		return { source, isTokenized: false, amsdosName };
	}

	private fileKey(name: string): string {
		return name.trim().toLowerCase();
	}

	private readVirtualFile(name: string): string | null {
		const key = this.fileKey(name);
		if (this.files.has(key)) {
			return this.files.get(key) ?? null;
		}
		if (this.storagePrefix) {
			const stored = readLocalStorage(this.storagePrefix + key);
			if (stored !== null) {
				this.files.set(key, stored);
				return stored;
			}
		}
		return null;
	}

	private writeVirtualFile(name: string, data: string): void {
		const key = this.fileKey(name);
		this.files.set(key, data);
		if (this.storagePrefix) {
			writeLocalStorage(this.storagePrefix + key, data);
		}
		this.onFileChange?.(key, data);
	}

	setVirtualFile(name: string, data: string): void {
		this.writeVirtualFile(name, data);
	}

	getVirtualFile(name: string): string | null {
		return this.readVirtualFile(name);
	}

	private handleFileLoad(): void {
		const inFile = this.vm.vmGetInFileObject();
		if (!inFile.open) {
			this.vm.vmStop("", 0, true);
			return;
		}
		const content = this.readVirtualFile(inFile.name);
		if (content !== null) {
			inFile.fnFileCallback?.(content);
			this.vm.vmStop("", 0, true);
			return;
		}
		const fileName = inFile.name;
		inFile.fnFileCallback?.(null);
		this.vm.vmStop("", 0, true);
		const error = this.vm.vmComposeError(Error(), 32, fileName + " not found");
		if (error.hidden) {
			if (this.debugger.getSnapshot().state !== "paused") {
				this.vm.vmStop("", 0, true);
			}
		} else {
			this.onError?.(error);
		}
	}

	private handleFileSave(): void {
		const outFile = this.vm.vmGetOutFileObject();
		if (outFile.open) {
			const data = outFile.fileData.join("");
			this.writeVirtualFile(outFile.name, data);
			if (outFile.fnFileCallback) {
				try {
					outFile.fnFileCallback(data);
				} catch (err) {
					Utils.console.warn("BasicSession: fileSave callback failed:", err);
				}
			}
			this.vm.vmResetOutFileHandling();
		}
		this.vm.vmStop("", 0, true);
	}

	private flushPrintBuffer(): void {
		if (!this.onPrint) {
			return;
		}
		const buf = this.vm.vmGetOutBuffer();
		if (buf.length > this.lastOutBufferLen) {
			this.onPrint(buf.slice(this.lastOutBufferLen));
			this.lastOutBufferLen = buf.length;
		} else if (buf.length < this.lastOutBufferLen) {
			this.lastOutBufferLen = buf.length;
		}
	}

	getSource(): string {
		return this.source;
	}

	loadSource(source: string): IOutput {
		this.source = source;
		this.runtime.reset();
		this.lastOutBufferLen = 0;
		this.runtime.invalidateProgram();
		const output = this.runtime.compileProgram(source);
		this.ownCanvas?.flush();
		return output;
	}

	loadBinary(bytes: Uint8Array): LoadedBinaryProgram {
		const decoded = BasicSession.decodeProgramBytes(bytes);
		const output = this.loadSource(decoded.source);
		return { ...decoded, output };
	}

	run(): IOutput {
		if (this.disposed) {
			return { text: "" };
		}
		this.runtime.runLoop.stop();
		this.debugger.reset();
		this.lastOutBufferLen = 0;
		this.runtime.setDebugMode(this.debugMode);
		const output = this.runtime.compileAndStartProgram({
			clearVariables: true,
			clearBeforeRun: true
		});
		if (output.error) {
			this.onError?.(output.error);
			return output;
		}
		this.ownCanvas?.startUpdateCanvas();
		this.debugger.setSpeed(this.speed);
		this.vm.vmSetEmulationSpeed(this.emulationSpeed);
		this.debugger.resume();
		this.runtime.startMainLoop();
		return output;
	}

	pause(): void {
		this.debugger.pause();
		this.ownCanvas?.flush();
	}

	resume(): void {
		this.vm.vmResetThrottle();
		this.debugger.resume();
	}

	stepInto(): void {
		this.debugger.stepInto();
	}

	stepOver(): void {
		this.debugger.stepOver();
	}

	stepOut(): void {
		this.debugger.stepOut();
	}

	reset(): void {
		this.runtime.reset();
		this.vm.vmResetThrottle();
		this.lastOutBufferLen = 0;
		this.ownCanvas?.flush();
	}

	setDebugMode(enabled: boolean): void {
		this.debugMode = enabled;
		this.runtime.setDebugMode(enabled);
	}

	setSpeed(speed: number): void {
		this.speed = Math.max(0, Math.min(100, speed));
		this.debugger.setSpeed(this.speed);
	}

	setEmulationSpeed(multiplier: number): void {
		this.emulationSpeed = multiplier > 0 && Number.isFinite(multiplier) ? multiplier : 0;
		this.vm.vmSetEmulationSpeed(this.emulationSpeed);
	}

	getEmulationSpeed(): number {
		return this.vm.vmGetEmulationSpeed();
	}

	setSoundEnabled(enabled: boolean): void {
		this.soundEnabled = enabled;
		if (!this.ownSound) {
			return;
		}
		if (enabled && this.ownSound.isActivatedByUser()) {
			this.ownSound.soundOn();
		} else {
			this.ownSound.soundOff();
		}
	}

	activateSound(): void {
		if (!this.ownSound) {
			return;
		}
		this.ownSound.setActivatedByUser();
		if (this.soundEnabled) {
			this.ownSound.soundOn();
		}
	}

	setPalette(palette: "color" | "green" | "grey"): void {
		this.palette = palette;
		this.ownCanvas?.setOptions({ palette });
		this.ownCanvas?.flush();
	}

	pressKey(key: string): void {
		for (let i = 0; i < key.length; i += 1) {
			this.keyboard.putKeyInBuffer(key.charAt(i), true);
		}
	}

	getVariables(): Record<string, VariableValue> {
		return { ...this.vm.vmGetAllVariables() };
	}

	getMemory(start = 0, length = 65536): Uint8Array {
		const out = new Uint8Array(length);
		for (let i = 0; i < length; i += 1) {
			out[i] = this.vm.peek((start + i) & 0xffff) & 0xff;
		}
		return out;
	}

	getExecutionState(): ExecutionState {
		return this.runtime.getExecutionState();
	}

	flushCanvas(): void {
		this.ownCanvas?.flush();
	}

	dispose(): void {
		if (this.disposed) {
			return;
		}
		this.disposed = true;
		this.runtime.dispose();
		this.ownCanvas?.stopUpdateCanvas();
		this.ownKeyboard?.dispose();
		this.ownSound?.dispose();
	}
}

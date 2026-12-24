// main.ts - CpcLoco Docs App Entry Point (powered by upstream Engine + Controller + UiDebugger)

import {
    ConfigType,
    Engine,
    ICpcVmRsx,
    ModelPropID,
    UiUtils,
    Utils
} from "cpclocots";
import { Controller, View } from "cpclocots/ui";
import { cpcconfig } from "./cpcconfig";
import { UiDebugger } from "./UiDebugger";

type RedirectExamplesType = Record<string, Record<"database" | "example", string>>;

const defaultConfig: ConfigType = {
    arrayBounds: false,
    autorun: true,
    basicVersion: "1.1",
    canvasType: "graphics",
    databaseDirs: "examples",
    database: "examples",
    debug: 0,
    debugMode: false,
    example: "cpcbasic",
    exampleIndex: "0index.js",
    implementation: "",
    implicitLines: false,
    input: "",
    integerOverflow: false,
    kbdLayout: "alphanum",
    linesOnLoad: true,
    dragElements: false,
    palette: "color",
    prettyBrackets: true,
    prettyColons: true,
    prettyLowercaseVars: false,
    prettySpace: false,
    processFileImports: true,
    random: "cpc",
    selectDataFiles: false,
    showConsoleLog: false,
    showCpc: true,
    showDisass: false,
    showExport: false,
    showGallery: false,
    showInput: true,
    showInp2: false,
    showKbd: false,
    showKbdSettings: false,
    showMore: false,
    showOutput: false,
    showPretty: false,
    showRenum: false,
    showResult: false,
    showSettings: false,
    showVariable: false,
    showView: false,
    sound: true,
    speed: 100,
    trace: false
};

export class CpcLoco {
    public static engine: Engine;
    public static view: View;
    public static controller: Controller;
    public static uiDebugger?: UiDebugger;

    static addIndex(dir: string, input: Record<string, unknown> | (() => void)) {
        return CpcLoco.engine.core.addIndex(dir, input);
    }

    static addItem(key: string, input: string | (() => void)) {
        return CpcLoco.engine.core.addItem(key, input);
    }

    static addRsx(key: string, RsxConstructor: new () => ICpcVmRsx) {
        return CpcLoco.engine.core.addRsx(key, RsxConstructor);
    }

    private static decodeUri(s: string): string {
        try {
            return decodeURIComponent(s.replace(/\+/g, " "));
        } catch (err) {
            Utils.console.error(err);
            return "";
        }
    }

    private static parseUri(urlQuery: string, config: ConfigType): string[] {
        const rSearch = /([^&=]+)=?([^&]*)/g;
        const args: string[] = [];
        let match: RegExpExecArray | null;
        while ((match = rSearch.exec(urlQuery)) !== null) {
            const name = CpcLoco.decodeUri(match[1]);
            const value = CpcLoco.decodeUri(match[2]);
            if (Object.prototype.hasOwnProperty.call(config, name)) {
                args.push(name + "=" + value);
            }
        }
        return args;
    }

    static fnDoStop() {
        if (CpcLoco.controller) {
            CpcLoco.controller.dispose();
        }
        (CpcLoco as unknown as Record<string, unknown>).engine = undefined;
        (CpcLoco as unknown as Record<string, unknown>).controller = undefined;
        (CpcLoco as unknown as Record<string, unknown>).view = undefined;
        (CpcLoco as unknown as Record<string, unknown>).uiDebugger = undefined;
    }

    static fnDoStart(overrides: Partial<ConfigType> = {}) {
        const winCpcConfig = (typeof window !== "undefined" && (window as unknown as { cpcConfig?: Record<string, unknown> }).cpcConfig) || {};
        const merged = {
            ...defaultConfig,
            ...cpcconfig,
            ...winCpcConfig,
            ...overrides
        } as ConfigType & { redirectExamples?: RedirectExamplesType };

        const redirectExamples = merged.redirectExamples;
        delete merged.redirectExamples;

        const engine = new Engine(merged);
        const core = engine.core;
        const model = core.getModel();

        if (typeof window !== "undefined" && window.location?.search) {
            const args = CpcLoco.parseUri(window.location.search.substring(1), model.getAllProperties());
            core.parseArgs(args, model.getAllProperties());
        }

        const debug = Number(model.getAllProperties()[ModelPropID.debug]);
        core.setDebug(debug);
        UiUtils.setDebug(debug);

        if (redirectExamples) {
            core.fnRedirectExamples(redirectExamples);
        }
        core.init();

        const view = new View();
        const controller = new Controller(engine, view);

        CpcLoco.engine = engine;
        CpcLoco.view = view;
        CpcLoco.controller = controller;

        if (typeof document !== "undefined" && document.getElementById("debugArea")) {
            CpcLoco.uiDebugger = new UiDebugger(controller, view);
        }

        controller.onDatabaseSelectChange();
    }

    static fnOnLoad() {
        Utils.console.log("CpcLoco started at", Utils.dateFormat(new Date()));
        CpcLoco.fnDoStart();
    }
}

declare global {
    interface Window {
        CpcLoco: typeof CpcLoco;
        cpcBasic: {
            addIndex: typeof CpcLoco.addIndex;
            addItem: typeof CpcLoco.addItem;
            addRsx: typeof CpcLoco.addRsx;
        };
        cpcConfig: Record<string, unknown>;
    }
}

if (typeof window !== "undefined") {
    window.CpcLoco = CpcLoco;
    window.cpcBasic = {
        addIndex: CpcLoco.addIndex,
        addItem: CpcLoco.addItem,
        addRsx: CpcLoco.addRsx
    };
    window.onload = () => {
        CpcLoco.fnOnLoad();
    };
}

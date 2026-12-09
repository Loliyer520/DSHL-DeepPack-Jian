// packages/host-bridge/index.js
import { randomUUID as randomUUID2 } from "node:crypto";

// packages/host-bridge/lib/engine-client.js
import fs from "node:fs";
import path from "node:path";
var SERVICE = "djian-engine";
var DEFAULT_PORT = 5180;
function candidatePorts(cwd = process.cwd()) {
  const ports = [];
  const push = (p5) => {
    const n = Number(p5);
    if (Number.isInteger(n) && n > 0 && n < 65536 && !ports.includes(n)) ports.push(n);
  };
  try {
    push(JSON.parse(process.env.DSHL_SERVICE_PORTS ?? "{}")[SERVICE]);
  } catch {
  }
  try {
    push(JSON.parse(fs.readFileSync(path.join(cwd, ".dshl-service-ports.json"), "utf8"))[SERVICE]);
  } catch {
  }
  if (process.env.DJIAN_ENGINE_URL) {
    try {
      push(new URL(process.env.DJIAN_ENGINE_URL).port);
    } catch {
    }
  }
  for (const home of [process.env.DJIAN_DATA_DIR, process.env.HOME && path.join(process.env.HOME, ".djian"), path.join(cwd, ".djian")]) {
    if (!home) continue;
    try {
      push(JSON.parse(fs.readFileSync(path.join(home, "engine-port.json"), "utf8")).port);
    } catch {
    }
  }
  for (let p5 = DEFAULT_PORT; p5 <= DEFAULT_PORT + 10; p5++) push(p5);
  return ports;
}
async function isEngine(base, timeoutMs = 1200) {
  try {
    const r = await fetch(base + "/api/health", { signal: AbortSignal.timeout(timeoutMs) });
    const j = await r.json().catch(() => null);
    return r.ok && j?.service === SERVICE && j?.protocol >= 2 ? j : null;
  } catch {
    return null;
  }
}
var EngineError = class extends Error {
  constructor(status, message, body) {
    super(message);
    this.status = status;
    this.body = body;
  }
};
var EngineClient = class {
  constructor({ clientId = "djian-host", cwd } = {}) {
    this.clientId = clientId;
    this.cwd = cwd ?? process.cwd();
    this.base = null;
    this.discovering = null;
    this.lastFailure = 0;
  }
  async discover(force = false) {
    if (this.base && !force) return this.base;
    if (this.discovering) return this.discovering;
    this.discovering = (async () => {
      for (const port of candidatePorts(this.cwd)) {
        const base = "http://127.0.0.1:" + port;
        if (await isEngine(base)) {
          this.base = base;
          return base;
        }
      }
      throw new EngineError(503, "\u627E\u4E0D\u5230 D\u526A \u5F15\u64CE\u670D\u52A1\uFF085180\u20135190 \u5747\u65E0\u54CD\u5E94\uFF09\u3002\u8BF7\u786E\u8BA4\u6574\u5408\u5305\u670D\u52A1\u5DF2\u542F\u52A8\uFF0C\u6216\u91CD\u542F D\u526A\u3002");
    })().finally(() => {
      this.discovering = null;
    });
    return this.discovering;
  }
  async request(method, url, { body, timeoutMs = 3e4, signal, raw = false } = {}) {
    const base = await this.discover();
    const signals = [AbortSignal.timeout(timeoutMs), signal].filter(Boolean);
    let response;
    try {
      response = await fetch(base + url, {
        method,
        signal: signals.length > 1 ? AbortSignal.any(signals) : signals[0],
        headers: { "X-Djian-Client": this.clientId, ...body !== void 0 ? { "Content-Type": "application/json" } : {} },
        body: body === void 0 ? void 0 : JSON.stringify(body)
      });
    } catch (e) {
      if (e?.name === "TimeoutError" || e?.name === "AbortError" || Date.now() - this.lastFailure < 1e4) throw new EngineError(504, "\u5F15\u64CE\u8BF7\u6C42\u5931\u8D25\uFF1A" + (e?.message ?? e));
      this.lastFailure = Date.now();
      this.base = null;
      return this.request(method, url, { body, timeoutMs, signal, raw });
    }
    if (raw && response.ok) return response;
    const text = await response.text();
    let data;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { error: text };
    }
    if (!response.ok) throw new EngineError(response.status, data?.error ?? "HTTP " + response.status, data);
    return data;
  }
  get(url, opts) {
    return this.request("GET", url, opts);
  }
  post(url, body, opts) {
    return this.request("POST", url, { ...opts, body });
  }
  /** 会话 → 项目（幂等绑定，结果缓存） */
  async projectFor(sessionId) {
    this.projects ??= /* @__PURE__ */ new Map();
    if (this.projects.has(sessionId)) return this.projects.get(sessionId);
    const r = await this.post("/api/session-project", { sessionId });
    const project = r.project;
    this.projects.set(sessionId, project);
    return project;
  }
};

// packages/engine/dist/operationRegistry.js
var OP_NAMES = [
  "addClip",
  "removeClip",
  "updateClip",
  "moveClip",
  "reorderClips",
  "splitClip",
  "duplicateClip",
  "addAudio",
  "removeAudio",
  "updateAudioTrack",
  "addTrack",
  "removeTrack",
  "updateTrack",
  "moveTrack",
  "addOverlay",
  "removeOverlay",
  "updateOverlay",
  "splitOverlay",
  "arrangeOverlay",
  "transform",
  "addSlide",
  "updateGroup",
  "removeGroup",
  "setDesignScene",
  "removeDesignScene",
  "putDesignScenes",
  "setDesign",
  "bindDesignRole",
  "applyDesignLayout",
  "typesetText",
  "putDesign",
  "setTheme",
  "bindStyle",
  "saveComponent",
  "instantiateComponent",
  "setComponentParams",
  "detachComponent",
  "removeComponent",
  "putComponent",
  "putTheme",
  "replaceAsset",
  "adaptCanvas",
  "setMeta",
  "saveAnimation",
  "applyAnimation",
  "removeAnimation",
  "putAnimation",
  "setKeyframe",
  "removeKeyframe",
  "clearKeyframes",
  "addMarker",
  "updateMarker",
  "removeMarker",
  "putClip",
  "putOverlay",
  "putTrack",
  "putMarker",
  "putMeta",
  "putGroupState",
  "replaceTimeline"
];
var SYSTEM_OPS = /* @__PURE__ */ new Set(["putDesignScenes", "putDesign", "putComponent", "putTheme", "putClip", "putOverlay", "putTrack", "putMarker", "putMeta", "putGroupState", "putAnimation", "replaceTimeline"]);
var PUBLIC_OP_NAMES = OP_NAMES.filter((name3) => !SYSTEM_OPS.has(name3));
var OP_REQUIRED = { setDesignScene: ["id"], removeDesignScene: ["id"], addClip: ["src"], addAudio: ["src"], updateClip: ["id", "patch"], updateOverlay: ["patch"], updateTrack: ["id", "patch"], reorderClips: ["order"] };
var OP_REGISTRY = Object.fromEntries(OP_NAMES.map((name3) => [name3, { name: name3, visibility: SYSTEM_OPS.has(name3) ? "system" : "public", required: OP_REQUIRED[name3] ?? [] }]));
var NUM = { type: "number" };
var OPS_PARAMETERS = {
  type: "object",
  properties: {
    ops: {
      type: "array",
      minItems: 1,
      maxItems: 200,
      description: '\u64CD\u4F5C\u5217\u8868\uFF0C\u6BCF\u9879\u5F62\u5982 {"op":"\u64CD\u4F5C\u540D", ...\u53C2\u6570}',
      items: {
        type: "object",
        properties: {
          op: { type: "string", enum: PUBLIC_OP_NAMES },
          id: { type: "string" },
          src: { type: "string" },
          track: { type: "string" },
          index: { type: "integer" },
          inPoint: NUM,
          clipDuration: NUM,
          duration: NUM,
          atSeconds: NUM,
          startSeconds: NUM,
          endSeconds: NUM,
          text: { type: "string" },
          patch: { type: "object" },
          order: { type: "array", items: { type: "string" } },
          channel: { type: "string" },
          t: NUM,
          v: NUM,
          label: { type: "string" },
          kind: { type: "string" },
          x: NUM,
          y: NUM,
          w: NUM,
          h: NUM,
          group: { type: "string" },
          to: { type: "string" },
          template: { type: "string" },
          theme: { type: ["string", "object"] },
          from: { type: "string" },
          width: NUM,
          height: NUM,
          mode: { type: "string" },
          values: { type: "object" },
          component: { type: "object" },
          role: { type: ["string", "null"] },
          textFill: { type: ["object", "string", "null"], description: "\u6587\u5B57\u586B\u5145\uFF1A\u7EAF\u8272\u6216 2\u20138 \u8272\u6807\u7684 linear/radial \u6E10\u53D8\uFF0C\u53EF\u542B keyframes\uFF1Bnull \u6062\u590D color" },
          textStrokeFill: { type: ["object", "string", "null"], description: "\u6587\u5B57\u63CF\u8FB9\u586B\u5145\uFF0C\u540C textFill\uFF1B\u9700 stroke.width \u5F00\u542F\u63CF\u8FB9" },
          shape: { type: "object" },
          image: { type: "object" },
          video: { type: "object", description: "\u5143\u7D20\u5C42\u89C6\u9891\uFF1Asrc,inPoint,speed,muted,volume,fit,radius,freeze\uFF1B\u4E0E\u56FE\u6587\u7EDF\u4E00\u6392\u5E8F" },
          icon: { type: "object" },
          chart: { type: "object" },
          items: { type: "array", items: { type: "object" } },
          shadow: { description: "\u5143\u7D20\u539F\u751F\u9634\u5F71/\u53D1\u5149\uFF0C\u4F18\u5148\u4E8E\u590D\u5236\u5F62\u72B6\uFF1B\u5BF9\u8C61\u4E3A\u5355\u5C42\uFF0C\u6570\u7EC4\u4E3A\u591A\u5C42\uFF0Cfalse \u5173\u95ED", oneOf: [
            { type: "boolean", enum: [false] },
            { type: "object", properties: { color: { type: "string" }, blur: { type: "number", minimum: 0, maximum: 200 }, opacity: { type: "number", minimum: 0, maximum: 1 }, spread: { type: "number", minimum: -100, maximum: 200 }, inset: { type: "boolean" }, x: NUM, y: NUM }, required: ["color", "blur"] },
            { type: "array", minItems: 1, maxItems: 8, items: { type: "object", properties: { color: { type: "string" }, blur: NUM, opacity: NUM, spread: NUM, inset: { type: "boolean" }, x: NUM, y: NUM }, required: ["color", "blur"] } }
          ] },
          sceneId: { type: "string" },
          start: NUM,
          end: NUM,
          designLocks: { type: ["array", "null"], items: { enum: ["position", "size", "fontSize", "color", "fontFamily", "lineBreaks"] } },
          textFit: { type: ["object", "null"] },
          time: NUM,
          balance: { type: "boolean" },
          ids: { type: "array", items: { type: "string" } },
          design: { type: "object" },
          typography: { type: "object" },
          layout: { type: "string" },
          preset: { type: "string" },
          name: { type: "string" },
          fit: { type: "string" },
          merge: { type: "boolean" },
          composition: { type: ["object", "null"] },
          scene3d: { type: ["object", "null"] },
          cues: { type: ["array", "null"], items: { type: "object" } },
          styleRole: { type: ["string", "null"] },
          particles: { type: ["object", "null"], properties: { preset: { enum: ["snow", "stars", "rain", "confetti", "sparks"] }, count: NUM, seed: NUM, speed: NUM, size: NUM, colors: { type: "array", items: { type: "string" } } } },
          audioReactive: { type: ["object", "null"], properties: { source: { type: "string" }, src: { type: "string" }, rate: NUM, values: { type: "array", items: NUM }, channel: { enum: ["scale", "opacity", "rotation"] }, amount: NUM, smoothing: NUM, waveform: { type: "boolean" } } },
          motionBlur: { type: ["object", "null"], properties: { samples: { type: "integer", minimum: 2, maximum: 16 }, shutterAngle: { type: "number", minimum: 0, maximum: 720 } } },
          autoSize: { type: ["object", "null"], properties: { maxWidth: NUM, minWidth: NUM, padding: NUM } },
          layoutExclude: { type: "boolean" },
          trackMatte: { type: ["object", "null"], properties: { source: { type: "string" }, mode: { enum: ["alpha", "luma"] }, invert: { type: "boolean" }, hideSource: { type: "boolean" } } },
          sweep: { type: ["object", "null"], properties: { color: { type: "string" }, width: NUM, softness: NUM, angle: NUM, opacity: NUM, position: NUM } },
          glass: { type: ["object", "null"], properties: { blur: NUM, saturation: NUM, brightness: NUM, tint: { type: "string" }, opacity: NUM, radius: NUM, borderOpacity: NUM } },
          shared: { type: ["object", "null"], properties: { key: { type: "string" }, duration: NUM, ease: {} } },
          state: { type: ["object", "null"], description: "\u66FF\u6362\u7EC4\u5408\u6574\u4F53\u52A8\u753B\u72B6\u6001\uFF1BpivotX/pivotY/rotate/scale/opacity/transform3d/effects/animations/motionPath/mask/stagger" },
          mask: { type: ["object", "null"], properties: { type: { type: "string", enum: ["ellipse", "rect", "path"] }, x: NUM, y: NUM, w: NUM, h: NUM, feather: NUM, invert: { type: "boolean" }, path: { type: "string" } } },
          follow: { type: ["object", "null"], properties: { target: { type: "string" }, rotation: { type: "boolean" }, scale: { type: "boolean" } }, required: ["target"] },
          connector: { type: ["object", "null"], properties: { from: { type: "string" }, to: { type: "string" }, fromAnchor: { type: "string" }, toAnchor: { type: "string" } }, required: ["from", "to"] },
          e: { oneOf: [{ type: "string" }, { type: "array", items: NUM, minItems: 4, maxItems: 4 }, { type: "object", properties: { type: { const: "spring" }, stiffness: NUM, damping: NUM, mass: NUM, velocity: NUM }, required: ["type"] }] },
          motionPath: { type: ["object", "null"], properties: { path: { type: "string" }, autoRotate: { type: "boolean" }, rotationOffset: NUM } },
          transform3d: { type: "object", properties: { rotateX: NUM, rotateY: NUM, z: NUM, perspective: NUM, backface: { type: "string", enum: ["visible", "hidden"] } }, description: "\u8F7B\u91CF 3D \u900F\u89C6\u5E73\u9762\uFF1B\u652F\u6301 rotationX/rotationY/z/perspective \u5173\u952E\u5E27" },
          filter: { type: "object", properties: { blur: NUM, brightness: NUM, contrast: NUM, saturate: NUM, grayscale: NUM, sepia: NUM, hueRotate: NUM } },
          blendMode: { type: "string", enum: ["normal", "multiply", "screen", "overlay", "darken", "lighten", "color-dodge", "color-burn", "hard-light", "soft-light", "difference", "exclusion"] },
          tex: { type: "string" },
          plot: { type: "object" },
          morph: { type: "object" },
          formula: { type: "string" },
          fn: { type: "string" }
        },
        required: ["op"],
        additionalProperties: true
      }
    },
    requestId: { type: "string", minLength: 1, maxLength: 80, description: "\u540C\u4E00\u903B\u8F91\u8BF7\u6C42\u91CD\u8BD5\u65F6\u4FDD\u6301\u76F8\u540C\uFF1B\u4E0D\u540C\u8BF7\u6C42\u5FC5\u987B\u66F4\u6362" },
    conflictPolicy: { type: "string", enum: ["reject", "warn"], description: "\u9ED8\u8BA4 reject\uFF1A\u62D2\u7EDD\u8986\u76D6\u8BFB\u53D6\u540E\u88AB\u5176\u4ED6\u7F16\u8F91\u8005\u6539\u8FC7\u7684\u5B57\u6BB5" },
    label: { type: "string", description: "\u8FD9\u6279\u4FEE\u6539\u7684\u4E00\u53E5\u8BDD\u8BF4\u660E\uFF08\u663E\u793A\u5728\u7528\u6237\u7684\u5386\u53F2\u8BB0\u5F55\u91CC\uFF09\uFF0C\u5982\u201C\u6309\u8282\u594F\u91CD\u6392\u5F00\u573A\u201D" }
  },
  required: ["ops"]
};
OPS_PARAMETERS.properties.ops.items.allOf = Object.entries(OP_REQUIRED).map(([name3, required]) => ({ if: { properties: { op: { const: name3 } } }, then: { required } }));
var OP_SIGNATURES = PUBLIC_OP_NAMES.map((name3) => name3 + "{" + (OP_REQUIRED[name3] ?? []).join(",") + "}").join(" \xB7 ");

// packages/host-bridge/lib/ops-doc.js
var OPS_DOC = [
  "\u5F15\u64CE\u64CD\u4F5C\u76EE\u5F55\uFF08\u81EA\u52A8\u751F\u6210\uFF09\uFF1A" + OP_SIGNATURES,
  "\u5BF9\u5F53\u524D\u4F1A\u8BDD\u7ED1\u5B9A\u7684\u526A\u8F91\u9879\u76EE\u5E94\u7528\u4E00\u6279\u64CD\u4F5C\uFF08\u6309\u987A\u5E8F\u6267\u884C\uFF0C\u6BCF\u6761\u72EC\u7ACB\u56DE\u6267\uFF09\u3002\u65F6\u95F4\u5355\u4F4D\u4E00\u5F8B\u4E3A\u79D2\uFF1B\u6240\u6709\u5B9E\u4F53\u7528\u7A33\u5B9A id \u5BFB\u5740\uFF08\u5148\u7528 djian_timeline \u770B id\uFF09\u3002",
  "\u3010\u7247\u6BB5\u3011",
  "addClip{src, inPoint?, clipDuration?, track?, index?, atSeconds?, box?, transition?, volume?, speed?, filter?, animationPreset?, effects?, animations?, crop?, flipH?, flipV?, opacity?, blendMode?, fit?, freeze?, transform3d?, fadeIn?, fadeOut?, id?}",
  '  \xB7 track \u7701\u7565/"main" \u52A0\u5230\u4E3B\u8F68\uFF08\u4E32\u884C\uFF09\uFF1Aindex \u6307\u5B9A\u63D2\u5165\u4F4D\u7F6E\uFF0C\u6216\u7ED9 atSeconds \u63D2\u5230\u6700\u8FD1\u7684\u526A\u8F91\u70B9\uFF0C\u90FD\u4E0D\u7ED9\u5219\u8FFD\u52A0\u5230\u672B\u5C3E',
  '  \xB7 track:"pip"\uFF08\u6216\u53E0\u52A0\u8F68 id\u3001"new"\uFF09\u52A0\u5230\u753B\u4E2D\u753B\u53E0\u52A0\u8F68\uFF1AatSeconds \u4E3A\u7EDD\u5BF9\u8D77\u70B9\uFF0Cbox{x,y,w,h} \u4E3A 0\u20131 \u753B\u5E03\u5206\u6570\u77E9\u5F62\uFF08\u9ED8\u8BA4\u53F3\u4E0B 30%\uFF09',
  "removeClip{id}\uFF08\u89C6\u9891/\u97F3\u9891\u7247\u6BB5\u901A\u7528\uFF09 \xB7 updateClip{id, patch}\uFF08patch \u5B57\u6BB5\u540C addClip\uFF0C\u503C\u5199 null \u8868\u793A\u6E05\u9664\uFF1B\u753B\u4E2D\u753B\u53EF patch.track \u6362\u8F68\uFF09 \xB7 moveClip{id, index}\uFF08\u4E3B\u8F68\u6362\u4F4D\uFF09\u6216 moveClip{id, atSeconds}\uFF08\u753B\u4E2D\u753B/\u97F3\u9891\u79FB\u52A8\uFF09",
  "reorderClips{order:[\u4E3B\u8F68 id\u2026]}\uFF08\u672A\u5217\u51FA\u7684\u7247\u6BB5\u4FDD\u6301\u539F\u987A\u5E8F\u63A5\u5728\u540E\u9762\uFF09 \xB7 splitClip{id, atSeconds}\uFF08\u5168\u5C40\u65F6\u95F4\u5207\u70B9\uFF09 \xB7 duplicateClip{id, atSeconds?}",
  "\u3010\u97F3\u9891\u3011addAudio{src, duration?, inPoint?, atSeconds?, volume?, speed?, track?, fadeIn?, fadeOut?, animations?{volume:[\u2026]}} \xB7 removeAudio{id}",
  '\u3010\u8F68\u9053\u3011addTrack{kind:"video"|"audio", name?, role?} \xB7 updateTrack{id, patch:{name?, volume?, muted?, hidden?, locked?, role?:"music"|"voice"|"sfx", duck?:{level, ramp?}}} \xB7 moveTrack{id, index} \xB7 removeTrack{id}',
  '  \xB7 \u7ED9\u914D\u4E50\u8F68\u8BBE duck:{level:0.25} \u5E76\u628A\u4EBA\u58F0\u8F68 role \u8BBE\u4E3A "voice"\uFF0C\u4EBA\u58F0\u51FA\u73B0\u65F6\u914D\u4E50\u81EA\u52A8\u538B\u4F4E\uFF08\u95EA\u907F\uFF09',
  "  \xB7 \u88AB\u7528\u6237\u9501\u5B9A(locked)\u7684\u8F68\u9053\u4E0D\u80FD\u4FEE\u6539\uFF1B\u5C0A\u91CD\u9501\u5B9A\uFF0C\u4E0D\u8981\u64C5\u81EA\u89E3\u9501",
  '\u3010\u5143\u7D20\u5C42\u89C6\u9891\u3011addOverlay{kind:"video",video:{src:"\u7D20\u6750.mp4",inPoint:0,speed:1,muted:true,volume:1,fit:"contain",radius:16},startSeconds:0,endSeconds:4,x:0.5,y:0.5,w:0.6,h:0.4}\uFF1B\u4E0E\u6587\u5B57/\u56FE\u5F62\u5171\u7528 overlays \u987A\u5E8F\uFF0Cindex/arrangeOverlay \u63A7\u5236\u906E\u6321\uFF0C\u53EF\u5206\u7EC4/\u9884\u5408\u6210/\u52A8\u753B/\u906E\u7F69\u3002\u9ED8\u8BA4\u9759\u97F3\uFF0C\u8BBE muted:false \u5F00\u539F\u58F0\u3002\u6E90\u65F6\u957F\u9700\u8986\u76D6 (endSeconds-startSeconds)*speed+inPoint\uFF1B\u4E0D\u5FAA\u73AF\uFF0C\u5B9A\u683C\u4F7F\u7528 freeze:true\u3002\u66F4\u65B0\u7528 updateOverlay.patch.video\u3002',
  '\u3010\u6587\u5B57/\u5B57\u5E55\u3011addOverlay{text, startSeconds, endSeconds, position?, fontSize?, color?, fontFamily?, fontWeight?, x?, y?, align?, maxWidth?, stroke?{color,width}, shadow?{color,blur,x?,y?,opacity?,spread?,inset?}|[\u9634\u5F71\u5C42\u2026]|false, background?{color,opacity?,padding?,radius?}, animationPreset?, kind?:"subtitle"|"title"}',
  "  \xB7 removeOverlay{id} \xB7 updateOverlay{id, patch} \xB7 splitOverlay{id, atSeconds}\uFF1Bx/y \u4E3A\u6587\u5B57\u4E2D\u5FC3\u7684\u753B\u5E03\u5206\u6570\u4F4D\u7F6E\uFF08\u7ED9\u51FA\u540E\u8986\u76D6 position\uFF09",
  "\u3010\u5E7B\u706F\u7247\u5143\u7D20\u3011overlays \u91CC\u6BCF\u9879\u90FD\u662F\u4E00\u4E2A\u5143\u7D20\uFF0Ckind\uFF1Asubtitle \u5B57\u5E55\uFF08\u6C38\u8FDC\u6700\u4E0A\u5C42\uFF09/ title \u6807\u9898 / text \u6587\u672C\u6846 / shape \u5F62\u72B6 / image \u56FE\u7247 / icon \u56FE\u6807 / chart \u56FE\u8868 / math \u516C\u5F0F / plot \u5750\u6807\u7CFB / camera \u955C\u5934\u3002\u5168\u90E8\u7528 addOverlay/updateOverlay/removeOverlay\uFF0C\u539F\u751F\u53EF\u7F16\u8F91\u2014\u2014\u4E0D\u8981\u628A\u6587\u5B57\u6216\u56FE\u5F62\u505A\u6210\u56FE\u7247\u518D\u5BFC\u5165\u3002",
  "  \xB7 \u76D2\u5B50\uFF1Ax/y=\u4E2D\u5FC3\u4F4D\u7F6E\u3001w/h=\u5BBD\u9AD8\uFF08\u753B\u5E03\u5BBD/\u9AD8\u7684\u6BD4\u4F8B\uFF0C\u53EF\u7565\u51FA\u753B\u5E03 -1\u20132\uFF09\uFF1Brotate \u5EA6\uFF1Bopacity\uFF1Bname \u56FE\u5C42\u540D\uFF1Bgroup \u540C\u7EC4\uFF08\u4E00\u9875\u5E7B\u706F\u7247\uFF09\u4E00\u8D77\u79FB\u52A8\uFF1B\u5B57\u53F7/\u63CF\u8FB9/\u5706\u89D2/\u5185\u8FB9\u8DDD\u5355\u4F4D\u662F\u753B\u5E03\u50CF\u7D20",
  "  \xB7 \u901A\u7528\u5916\u89C2\uFF08\u5B57\u5E55/\u6587\u5B57/\u5F62\u72B6/\u56FE\u7247/\u56FE\u6807/\u56FE\u8868/\u516C\u5F0F/\u5750\u6807\u7CFB\u90FD\u652F\u6301\uFF09\uFF1Ashadow:{color,blur,x?,y?,opacity?,spread?,inset?} \u6216\u6700\u591A 8 \u5C42\u7684\u6570\u7EC4\uFF08\u9996\u5C42\u5728\u4E0A\uFF09\uFF0Cfalse \u5173\u95ED\uFF1Bblur 0\u2013200px\u3001\u504F\u79FB \xB11000px\u3001spread -100\u2013200px\u3001opacity 0\u20131\u3002\u989C\u8272\u81EA\u8EAB alpha \u4E0E opacity \u76F8\u4E58\u3002\u4F18\u5148\u7528\u539F\u751F\u9634\u5F71\uFF0C\u4E0D\u8981\u590D\u5236\u591A\u5C42\u534A\u900F\u660E\u5F62\u72B6\u6A21\u62DF\u6295\u5F71\u6216\u53D1\u5149\u3002\u53D1\u5149\u7528\u540C\u8272\u3001x:y:0 \u7684\u4E00\u5C42\u6216\u591A\u5C42 shadow\u3002",
  '  \xB7 \u8F68\u9053\u906E\u7F69\uFF1A\u5143\u7D20\u6216\u89C6\u9891\u7247\u6BB5 trackMatte:{source:"maskId",mode:"alpha"|"luma",invert?:false,hideSource?:true}\u3002\u5148\u6DFB\u52A0\u906E\u7F69\u6E90\uFF0C\u518D\u8BBE\u7F6E\u5F15\u7528\uFF1B\u4F7F\u7528\u540C\u7EC4\u7684\u4E8C\u7EF4\u5F62\u72B6/\u7EAF\u6587\u5B57/\u56FE\u6807/\u56FE\u7247\uFF0C\u89C6\u9891\u906E\u7F69\u6E90\u4E0D\u5206\u7EC4\uFF1B\u6E90\u9ED8\u8BA4\u9690\u85CF\u4F46\u4ECD\u6309\u5176\u52A8\u753B\u548C\u7EDD\u5BF9\u65F6\u95F4\u91C7\u6837\uFF0C\u4E0D\u53EF\u5D4C\u5957\u906E\u7F69\u3002',
  '  \xB7 \u6587\u5B57\u6E10\u53D8\uFF1AtextFill \u4E3A\u5B57\u9762\u586B\u5145\uFF0CtextStrokeFill \u4E3A\u6587\u5B57\u63CF\u8FB9\u586B\u5145\uFF08\u9700\u540C\u65F6\u8BBE\u7F6E stroke:{color,width} \u5F00\u542F\u63CF\u8FB9\uFF09\u3002\u503C\u4E3A\u7EAF\u8272\u6216 {type:"linear"|"radial",angle:0,stops:[{offset:0,color:"#f00"},{offset:0.5,color:"#0f0"},{offset:1,color:"#00f"}]}\uFF0C2\u20138 \u4E2A\u8272\u6807\u3002null \u6062\u590D color / stroke.color\u3002\u5B57\u9762\u6E10\u53D8\u8986\u76D6\u6574\u6BB5\u6587\u5B57\uFF08\u5305\u542B\u5F3A\u8C03\u6587\u5B57\uFF09\uFF1B\u56FE\u6807\u63CF\u8FB9\u4F7F\u7528 icon.strokeFill\uFF0C\u5185\u90E8\u4F7F\u7528 icon.fill\uFF0C\u540C\u6837\u652F\u6301\u591A\u8272\u6E10\u53D8\u3002',
  '  \xB7 \u52A8\u6001\u6E10\u53D8\uFF1AtextFill\u3001textStrokeFill\u3001icon.fill\u3001icon.strokeFill\u3001shape.fill \u6216 shape.stroke.color \u7684\u6E10\u53D8\u5BF9\u8C61\u53EF\u5E26 keyframes:[{t:0,angle:0,stops:[{offset:0,color:"#f00"},{offset:1,color:"#00f"}],e:"inOut"},\u2026]\uFF0Ct \u4E3A\u5143\u7D20\u5185\u79D2\uFF1B\u989C\u8272/\u8272\u6807\u4F4D\u7F6E/\u89D2\u5EA6\u63D2\u503C\u3002gradientAngle\u3001gradientShift\u3001gradientHue \u662F\u76F8\u5BF9\u89D2\u5EA6\u3001\u8272\u6807\u4F4D\u7F6E\u3001\u8272\u76F8\u5173\u952E\u5E27\u901A\u9053\u3002',
  '  \xB7 \u626B\u5149\uFF1Asweep:{color:"#fff",width:0.25,softness:0.65,angle:20,opacity:0.7,position:0.5} \u53EA\u7167\u4EAE\u771F\u5B9E\u8F6E\u5ED3\uFF1B\u7528 animations.sweepProgress \u4ECE 0 \u5230 1 \u79FB\u52A8\u4EAE\u5E26\u3002',
  '  \xB7 \u52A8\u753B\u590D\u7528\uFF1AsaveAnimation{id|group,name} \u628A\u5173\u952E\u5E27\u548C\u5C55\u5F00\u540E\u7684\u9884\u8BBE\u5B58\u5165\u9879\u76EE animationLibrary\uFF1BapplyAnimation{id|group,name,fit?:"stretch"|"original",merge?:false}\uFF0C\u9ED8\u8BA4\u6309\u76EE\u6807\u65F6\u957F\u7F29\u653E\u5E76\u66FF\u6362\u52A8\u753B\uFF1BremoveAnimation{name} \u5220\u9664\u4FDD\u5B58\u7247\u6BB5\u3002\u4E0D\u590D\u5236\u5143\u7D20\u5185\u5BB9\u6216\u5916\u89C2\u8BBE\u7F6E\uFF0C\u626B\u5149/\u6E10\u53D8\u76EE\u6807\u9700\u5148\u914D\u7F6E\u5BF9\u5E94\u5916\u89C2\u3002',
  '  \xB7 \u5185\u9634\u5F71\u7528 shadow.inset:true\uFF1B\u5F62\u72B6 shape.stroke.color \u652F\u6301\u4E0E fill \u76F8\u540C\u7684\u6E10\u53D8\u5BF9\u8C61\u3002glass:{blur:16,saturation:1.2,brightness:1,tint:"#ffffff",opacity:0.12,radius:16,borderOpacity:0.25} \u63D0\u4F9B\u80CC\u666F\u6BDB\u73BB\u7483\uFF1B\u5F62\u72B6\u5E94\u4F7F\u7528\u900F\u660E\u586B\u5145\u4EE5\u770B\u5230\u80CC\u666F\u3002',
  '  \xB7 \u5171\u4EAB\u5143\u7D20\uFF1A\u76F8\u90BB\u573A\u666F\u5143\u7D20\u8BBE\u7F6E shared:{key:"card",duration:0.6,ease:"inOut"}\uFF1B\u540C key \u4E14\u6E90\u7ED3\u675F=\u76EE\u6807\u5F00\u59CB\u81EA\u52A8\u8854\u63A5\uFF0C\u76EE\u6807\u63A7\u5236\u65F6\u957F\u3002\u9002\u5408\u663E\u5F0F\u5BBD\u9AD8\u7684 2D \u5143\u7D20\uFF1B\u624B\u52A8 morph \u4F18\u5148\uFF0C\u91CD\u590D\u5339\u914D\u30013D\u3001\u7EC4\u5408\u906E\u7F69/\u9519\u5CF0\u4E0D\u81EA\u52A8\u5339\u914D\u3002',
  '  \xB7 \u5916\u89C2\u793A\u4F8B\uFF1A\u60AC\u6D6E\u5361\u7247 shadow:[{color:"#000000",blur:8,y:3,opacity:0.12},{color:"#000000",blur:32,y:16,opacity:0.2}]\uFF1B\u84DD\u8272\u5149\u6655 shadow:{color:"#38bdf8",blur:24,y:0,opacity:0.6,spread:2}\u3002\u6269\u5C55\u6309\u5B9E\u9645\u8F6E\u5ED3\u751F\u6548\uFF1B\u8BBE y:0 \u624D\u662F\u65E0\u504F\u79FB\u3002',
  "  \xB7 filter:{blur?,brightness?,contrast?,saturate?,grayscale?,sepia?,hueRotate?} \u9759\u6001\u6EE4\u955C\uFF08blur 0\u201320px\uFF0C\u4EAE\u5EA6/\u5BF9\u6BD4\u5EA6/\u9971\u548C\u5EA6 0\u20133\uFF0C\u7070\u5EA6/\u590D\u53E4 0\u20131\uFF0C\u8272\u76F8 0\u2013360\uFF09\uFF1B\u540C\u540D\u52A8\u753B\u5173\u952E\u5E27\u4F18\u5148\u3002blendMode:normal|multiply|screen|overlay|darken|lighten|color-dodge|color-burn|hard-light|soft-light|difference|exclusion\u3002\u6E05\u9664\u4EFB\u4E00\u5B57\u6BB5\u5199 null\uFF1B\u6E10\u53D8\u652F\u6301 2\u20138 \u4E2A\u8272\u6807\uFF0Coffset \u4E3A 0\u20131\u3002",
  '  \xB7 \u5F62\u72B6 shape{type, fill?, stroke?{color,width,dash?:"dashed"|"dotted"}, radius?, points?, inner?}\uFF1Btype\uFF1Arect ellipse triangle rightTriangle diamond pentagon hexagon octagon star parallelogram trapezoid chevron blockArrow plus heart callout ring line arrow doubleArrow\uFF1Bfill \u4E3A\u989C\u8272\u6216\u6E10\u53D8 {type:"linear"|"radial", angle?, stops:[{offset,color}\u2026]}\uFF1B\u5F62\u72B6\u53EF\u5E26 text\uFF08\u76D2\u5185\u6587\u5B57\uFF0Cvalign/padding/align \u63A7\u5236\uFF09',
  "  \xB7 \u56FE\u7247 image{src(\u7D20\u6750\u540D), fit?:cover|contain|fill, radius?, border?} \xB7 \u56FE\u6807 icon{name, strokeWidth?, fill?}\uFF08\u989C\u8272\u7528 color\uFF1B\u56FE\u6807\u540D\u7528 djian_catalog \u67E5\uFF09\xB7 \u56FE\u8868 chart{type:column|bar|line|area|pie|donut|progress|ring, data:[{label,value,color?}], max?, colors?, showValues?, showLabels?, prefix?, unit?, decimals?}\uFF08\u5B57\u53F7 fontSize\u3001\u6587\u5B57\u8272 color\uFF09",
  '  \xB7 \u6587\u672C\u6846 kind:"text" + w\uFF08h \u53EF\u7701=\u81EA\u52A8\u9AD8\u5EA6\uFF09\uFF1Atext \u652F\u6301 **\u52A0\u7C97**\u3001==\u5F3A\u8C03\u8272==\u3001[#\u8272\u503C]\u5F69\u8272[/]\uFF1Blist:"bullet"|"number"|"check" \u6BCF\u884C\u4E00\u9879\uFF1Baccent \u5F3A\u8C03\u8272\uFF1Bcounter{from,to,decimals?,prefix?,suffix?,separator?} \u6570\u5B57\u6EDA\u52A8\uFF1BtextEffect{type:fadeIn|fadeUp|pop|blur|drop|typewriter, by:char|word|line, interval?, duration?} \u9010\u5B57/\u9010\u8BCD/\u9010\u884C\u5165\u573A',
  '  \xB7 arrangeOverlay{id, to:"front"|"back"|"forward"|"backward"} \u8C03\u6574\u53E0\u653E\uFF08\u540C\u5C42\u6309\u6570\u7EC4\u987A\u5E8F\uFF0C\u540E\u8005\u5728\u4E0A\uFF09',
  '  \xB7 addSlide{template, startSeconds, duration?, theme?, title?, subtitle?, kicker?, items?:[{title,text,value,prefix,suffix,icon,image,label}], chart?, image?, icon?, formula?, fn?, accent?, background?, layer?:"top"} \u4E00\u6B65\u751F\u6210\u6574\u9875\uFF08\u5143\u7D20\u540C group\uFF0C\u53EF\u518D\u9010\u4E2A\u4FEE\u6539\uFF1B\u5143\u7D20 id \u4E3A <group>e<\u5E8F\u53F7>\uFF09\uFF1Btemplate\uFF1Acover section cards bullets stats quote compare timeline steps chart imageText formula graph ending\uFF1Btheme\uFF1Alight dark tech warm fresh bold math',
  "  \xB7 updateGroup{group, startSeconds?\uFF08\u6574\u7EC4\u5E73\u79FB\uFF09, endSeconds?\uFF08\u6574\u7EC4\u6539\u7ED3\u675F\uFF09, ungroup?:true, patch?\uFF08\u9010\u6210\u5458\u4FEE\u6539\uFF09, state?\uFF08\u66FF\u6362\u6574\u4F53\u52A8\u753B\u72B6\u6001\uFF0Cnull \u6E05\u9664\uFF09} \xB7 removeGroup{group}",
  "  \xB7 fontFamily\uFF1Asans \u601D\u6E90\u9ED1\u4F53 / serif \u601D\u6E90\u5B8B\u4F53\uFF08\u4E24\u8005\u53EF\u53D8\u5B57\u91CD fontWeight 100\u2013900\uFF09/ kuaile \u5FEB\u4E50\u4F53 / qingke \u9EC4\u6CB9\u4F53 / mashan \u6BDB\u7B14\u6977",
  "  \xB7 \u7EC4\u5408\u6574\u4F53\u52A8\u753B\uFF1AupdateGroup{group,state:{pivotX?:0.5,pivotY?:0.5,rotate?,scale?,opacity?,transform3d?,effects?,animations?,motionPath?,mask?}}\uFF1B\u5B58\u4E8E timeline.groups[group]\uFF0C\u56F4\u7ED5\u753B\u5E03\u5206\u6570\u5171\u540C\u652F\u70B9\u53D8\u6362\uFF0C\u52A8\u753B\u65F6\u95F4\u4ECE\u6700\u65E9\u6210\u5458\u5F00\u59CB\uFF0C\u6301\u7EED\u5230\u6700\u665A\u6210\u5458\u7ED3\u675F\uFF1B\u6574\u4F53\u6309\u6700\u9AD8\u6210\u5458\u5C42\u7EA7\u53E0\u653E\uFF1B\u6210\u5458\u4FDD\u7559\u72EC\u7ACB\u52A8\u753B\u3002state \u66FF\u6362\u6574\u4E2A\u72B6\u6001\uFF0C\u4FEE\u6539\u524D\u8BFB\u53D6\u5E76\u4FDD\u7559\u65E7\u5B57\u6BB5\u3002",
  '  \xB7 \u5143\u7D20\u906E\u7F69 mask:{type:"ellipse"|"rect"|"path",x?:0.5,y?:0.5,w?:1,h?:1,feather?:0,invert?:false,path?:"M 50 0 L 100 50 L 50 100 L 0 50 Z"}\u3002\u4F4D\u7F6E\u548C\u5C3A\u5BF8\u76F8\u5BF9\u5143\u7D20\u81EA\u8EAB\uFF0Cpath \u4F7F\u7528\u5C40\u90E8 0\u2013100 \u5750\u6807\uFF0Cfeather 0\u2013200px\uFF1B\u7EC4\u5408\u906E\u7F69\u76F8\u5BF9\u753B\u5E03\u3002null \u6E05\u9664\u3002',
  '  \xB7 \u8DEF\u5F84\u8FD0\u52A8 motionPath:{path:"M 0 0 Q 20 -30 40 0",autoRotate?:true,rotationOffset?:0}\uFF1A\u5355\u6761 SVG \u8DEF\u5F84\uFF0C\u5750\u6807\u662F\u539F\u4F4D\u7F6E\u7684\u504F\u79FB\uFF0C100 \u5355\u4F4D=\u753B\u5E03\u5BBD/\u9AD8\uFF1B\u9ED8\u8BA4\u5143\u7D20\u65F6\u957F\u5185\u6309\u50CF\u7D20\u5F27\u957F\u5300\u901F\u4ECE 0 \u8D70\u5230 1\uFF0Canimations.pathProgress \u53EF\u63A7\u5236\u6682\u505C/\u5012\u653E/\u7F13\u52A8\uFF080\u20131\uFF09\u3002\u652F\u6301\u5143\u7D20\u6216\u7EC4\u5408\uFF0C\u4E0D\u4F5C\u7528\u4E8E\u89C6\u9891\u7247\u6BB5\u3002',
  '  \xB7 \u7C92\u5B50\uFF1A\u5F62\u72B6 particles:{preset:\u96EA snow/\u661F stars/\u96E8 rain/\u5F69\u7EB8 confetti/\u706B\u661F sparks,count:100,seed:1,speed:1,size:4,colors:["#ffffff"]}\uFF0C\u56FA\u5B9A\u79CD\u5B50\u53EF\u590D\u73B0\uFF0Cnull \u6E05\u9664\u3002',
  "  \xB7 \u97F3\u9891\u9A71\u52A8\uFF1AaudioReactive:{source:\u97F3\u89C6\u9891\u7247\u6BB5ID,src:\u7D20\u6750\u540D,rate:100,values:\u539F\u7D20\u67500\u20131\u6CE2\u5F62\u6570\u7EC4,channel:scale/opacity/rotation,amount:0.3,smoothing:0.08,waveform:false}\u3002\u4ECE /api/p/:pid/assets/:name/peaks \u8BFB\u53D6 Uint8 \u540E\u9664\u4EE5255\uFF1Brate \u4ECE X-Peaks-Rate \u8BFB\u53D6\u3002\u9762\u677F\u53EF\u81EA\u52A8\u7ED1\u5B9A\u5E76\u6DFB\u52A0\u8D77\u97F3\u6807\u8BB0\u3002",
  "  \xB7 \u8FD0\u52A8\u6A21\u7CCA\uFF1A\u5143\u7D20 motionBlur:{samples:8,shutterAngle:180}\uFF0C\u7EC4\u5408 state.motionBlur \u540C\u683C\u5F0F\uFF1Bsamples 2\u201316\uFF0C\u5FEB\u95E8 0\u2013720 \u5EA6\uFF080 \u5173\u95ED\uFF09\uFF0C\u771F\u5B9E\u591A\u65F6\u523B\u91C7\u6837\u3002\u4EC5\u539F\u751F\u5143\u7D20/\u7EC4\u5408\uFF0C\u4E0D\u7ED9\u89C6\u9891\u7247\u6BB5\u6216\u97F3\u9891\u91CD\u590D\u91C7\u6837\u3002\u7EC4\u5408\u5F00\u542F\u65F6\u4E0D\u518D\u53E0\u52A0\u6210\u5458\u6A21\u7CCA\uFF0Cnull \u6E05\u9664\u5143\u7D20\u914D\u7F6E\u3002",
  "  \xB7 \u81EA\u52A8\u5185\u5BB9\u5C3A\u5BF8\uFF1A\u6587\u5B57/\u5E26\u5B57\u5F62\u72B6 autoSize:{maxWidth:0.6,minWidth:0.04,padding:16}\uFF0C\u6309\u5B57\u5F62\u5BBD\u5EA6\u4F30\u8BA1\u5E76\u6362\u884C\uFF0C\u6587\u5B57\u6216\u5B57\u53F7\u53D8\u5316\u4F1A\u91CD\u65B0\u8BA1\u7B97 w/h\u3002\u7279\u6B8A\u5B57\u4F53\u53EF\u80FD\u9700\u8981\u8C03\u5927 padding\uFF1Bnull \u5173\u95ED\u3002",
  '  \xB7 \u81EA\u52A8\u5E03\u5C40\uFF1AupdateGroup{group,state:{...\u65E7\u5B57\u6BB5,layout:{direction:"row"|"column"|"grid",x:0.5,y:0.5,width?,height?,gap:16,padding:16,align:"center",justify:"start",columns:3,background?:<\u7EC4\u5185\u80CC\u666F\u5143\u7D20id>}}}\u3002\u5BBD\u9AD8\u4E3A\u753B\u5E03\u5206\u6570\uFF0C\u7F3A\u7701\u6309\u5185\u5BB9\u4F38\u7F29\uFF0Cgap/padding \u4E3A\u50CF\u7D20\uFF1Balign start/center/end/stretch\uFF1Bjustify start/center/end/space-between\u3002\u5143\u7D20 layoutExclude:true \u53EF\u4E0D\u53C2\u4E0E\u6392\u5217\uFF0C\u8FDE\u63A5\u5668/\u8DDF\u968F\u5BF9\u8C61\u4E0D\u8FDB\u5165\u6D41\u5F0F\u6392\u5217\uFF1B\u80CC\u666F\u968F\u5185\u5BB9\u5C3A\u5BF8\u8C03\u6574\u3002',
  "  \xB7 \u8DEF\u5F84\u8282\u70B9\u7F16\u8F91\u5668\u5728\u5F62\u72B6\u8DEF\u5F84\u3001\u8FD0\u52A8\u8DEF\u5F84\u548C\u81EA\u5B9A\u4E49\u906E\u7F69\u9762\u677F\u63D0\u4F9B\u53EF\u89C6\u5316\u8282\u70B9/\u63A7\u5236\u67C4\u3001\u589E\u5220\u8282\u70B9\u4E0E\u95ED\u5408\uFF1B\u6570\u636E\u4ECD\u4E3A\u6807\u51C6 SVG path\uFF0C\u53EF\u7EE7\u7EED\u7528 AI \u4FEE\u6539\u3002",
  "\u3010\u52A8\u753B\u7F16\u6392\u3011maskX/maskY/maskW/maskH/maskFeather \u4E3A\u72EC\u7ACB\u5173\u952E\u5E27\u901A\u9053\uFF0C\u8986\u76D6\u906E\u7F69\u4E2D\u5FC3\u3001\u5C3A\u5BF8\u548C\u7FBD\u5316\uFF1B\u5C3A\u5BF8\u5141\u8BB8 0\uFF08\u5B8C\u5168\u9690\u85CF\uFF09\u3002\u652F\u6301\u5143\u7D20\u4E0E\u7EC4\u3002\u7EC4\u5173\u952E\u5E27\u7528 setKeyframe{group,channel,t,v,e?}\uFF0Cremove/clearKeyframes \u540C\u6837\u53EF\u7528 group \u66FF\u4EE3 id\u3002",
  "  \xB7 follow:{target:<\u5143\u7D20id>,rotation?:false,scale?:false} \u5C06\u5143\u7D20\u6392\u7248\u4F4D\u7F6E\u4F5C\u4E3A\u76F8\u5BF9\u504F\u79FB\uFF0C\u8DDF\u968F\u76EE\u6807\u7684 2D \u4F4D\u79FB\uFF1B\u53EF\u9009\u7EE7\u627F\u65CB\u8F6C\u3001\u7F29\u653E\uFF1B\u652F\u6301\u591A\u7EA7\u4F46\u7981\u6B62\u5FAA\u73AF\u3002\u53CC\u65B9\u9700\u540C\u7EC4\u6216\u5747\u4E0D\u5206\u7EC4\uFF0C\u5148\u521B\u5EFA\u76EE\u6807\u518D\u7ED1\u5B9A\uFF1B\u4E0D\u7EE7\u627F\u76EE\u6807\u900F\u660E\u5EA6/3D \u6295\u5F71\u3002null \u89E3\u7ED1\u3002",
  "  \xB7 line/arrow/doubleArrow \u5F62\u72B6\u53EF\u8BBE connector:{from:<id>,to:<id>,fromAnchor?:center|top|bottom|left|right,toAnchor?:...}\uFF1B\u4E24\u7AEF\u968F\u76EE\u6807\u52A8\u753B\u66F4\u65B0\uFF0C\u76EE\u6807\u4E0E\u8FDE\u63A5\u7EBF\u9700\u540C\u7EC4\u3002\u8FDE\u63A5\u7EBF\u7684 x/y/w/rotate \u7531\u7ED1\u5B9A\u9A71\u52A8\u3002",
  "  \xB7 \u7EC4 state.stagger:{interval:0.15,order?:forward|reverse|center,preset?:springRise,duration?:0.6} \u7ED9\u6210\u5458\u53E0\u52A0\u9519\u5CF0\u5165\u573A\uFF0C\u4E0D\u6539\u6210\u5458\u65F6\u95F4\u6216\u539F\u52A8\u753B\uFF1Border \u4F9D\u56FE\u5C42\u6392\u5217\uFF0Cduration \u662F\u5355\u9879\u5165\u573A\u79D2\u6570\uFF0C\u8D85\u51FA\u6210\u5458\u7ED3\u675F\u65F6\u95F4\u90E8\u5206\u4E0D\u663E\u793A\u3002preset \u7528\u5165\u573A\u9884\u8BBE\u3002\u6E05\u9664 stagger \u65F6\u91CD\u5199 state \u5E76\u53BB\u6389\u8BE5\u5B57\u6BB5\u3002",
  '  \xB7 e \u53EF\u8BBE {type:"spring",stiffness?:170,damping?:18,mass?:1,velocity?:0}\uFF1B\u533A\u95F4\u65F6\u957F\u51B3\u5B9A\u7269\u7406\u65F6\u95F4\uFF0C\u7AEF\u70B9\u7CBE\u786E\u5BF9\u9F50\u3002\u521A\u5EA6 1\u20131000\uFF0C\u963B\u5C3C 0.1\u2013100\uFF0C\u8D28\u91CF 0.1\u201320\uFF0C\u521D\u901F\u5EA6 -20\u201320\uFF1B\u963B\u5C3C\u8D8A\u4F4E\u8D8A\u5F39\u3002\u9884\u8BBE springIn/springRise/springTurn\uFF1B\u53EF\u7528\u4E8E\u5173\u952E\u5E27\u3001\u8F6C\u573A\u3001\u5F62\u53D8\u3002',
  "\u3010\u6570\u5B66\u52A8\u753B\u3011\u516C\u5F0F\u3001\u51FD\u6570\u56FE\u50CF\u3001\u63A8\u5BFC\u53D8\u5F62\u3001\u955C\u5934\u90FD\u7528\u539F\u751F\u5143\u7D20\uFF0C\u4E0D\u8981\u7528 Manim/Python \u6E32\u67D3\u6210\u89C6\u9891\u6216\u56FE\u7247\u518D\u5BFC\u5165\u3002",
  '  \xB7 \u516C\u5F0F kind:"math"\uFF1AaddOverlay{tex:"LaTeX", x, y, fontSize, color, effects:[{preset:"write"}]}\uFF08text \u5373 LaTeX\uFF0C\u6309\u5B57\u53F7\u81EA\u7136\u5927\u5C0F\uFF0Cx/y \u4E3A\u4E2D\u5FC3\uFF09\uFF1B\u5C40\u90E8\u4E0A\u8272 {\\color{#58C4DD} x}\uFF1B\u6709 LaTeX \u9519\u8BEF\u65F6\u56DE\u6267\u7ED9\u51FA\u8B66\u544A',
  '  \xB7 \u5750\u6807\u7CFB kind:"plot"\uFF1Aplot{x:[min,max], y:[min,max], xStep?, yStep?, grid?, axes?, ticks?, numbers?, xLabel?, yLabel?, axisColor?, gridColor?, params?:{\u540D:\u6570\u503C|\u5173\u952E\u5E27[{t,v,e?}]}, items:[\u2026]}\uFF1Bitems.type\uFF1Afn{fn:"x^2", id?} param{fx, fy, t?:[a,b]} polar{fn:"r(t)", t?} point{x, y?\uFF08\u7F3A\u7701\u843D\u5728 of \u51FD\u6570\u4E0A\uFF09, of?, guides?} tangent{of?, x, length?} area{of?, from, to} riemann{of?, from, to, n} vector/segment{x0?, y0?, x, y} label{x, y, label}\uFF1B\u901A\u7528 color/width/dash/opacity/size/label\uFF08$\u2026$ \u4E3A\u516C\u5F0F\uFF0C{\u8868\u8FBE\u5F0F} \u5B9E\u65F6\u6570\u503C\uFF09/start/draw/end\uFF08\u5143\u7D20\u5185\u76F8\u5BF9\u79D2\uFF09\u3002\u8868\u8FBE\u5F0F\u53EF\u7528 x\u3001t\u3001\u53C2\u6570\u3001\u5E26 id \u7684\u51FD\u6570\u3001pi\u3001sin\u3001sqrt\u3001ln\u2026\uFF1B\u53C2\u6570\u6253\u5173\u952E\u5E27\u5373\u8054\u52A8',
  "  \xB7 transform{id, atSeconds, patch, duration?:1, ease?, endSeconds?, newId?} \u53D8\u5F62\uFF1A\u5143\u7D20\u5728 atSeconds \u7ED3\u675F\uFF0C\u65B0\u5143\u7D20\uFF08\u56DE\u6267 id\uFF09\u63A5\u4E0A\u5E76\u4ECE\u65E7\u6837\u5B50\u8FDE\u7EED\u53D8\u8FC7\u6765\u2014\u2014\u516C\u5F0F\u6309\u76F8\u540C\u5B57\u7B26\u914D\u5BF9\u79FB\u52A8\uFF0C\u5F62\u72B6\u9010\u70B9\u53D8\u5F62\uFF0C\u5750\u6807\u7CFB\u9010\u9879\u63D2\u503C\uFF0C\u5176\u4ED6\u7EC4\u5408\u4F4D\u7F6E\u5927\u5C0F\u8FC7\u6E21 + \u4EA4\u53C9\u6DE1\u5316\uFF1B\u4E5F\u53EF updateOverlay{patch:{morph:{from:<id>, duration?, ease?}}} \u624B\u52A8\u5173\u8054",
  '  \xB7 \u955C\u5934 kind:"camera"\uFF1AaddOverlay{kind:"camera", group?, x?, y?, w?\uFF08\u53D6\u666F\u5BBD\u5EA6\uFF0C1=\u5168\u753B\u9762\uFF09, animations:{x,y\uFF08\u504F\u79FB\uFF09,scale\uFF080.5=\u653E\u5927 2 \u500D\uFF09}}\uFF1B\u6709 group \u65F6\u53EA\u4F5C\u7528\u4E8E\u8BE5\u9875\u4E14\u7F3A\u7701\u8986\u76D6\u6574\u9875\u65F6\u957F\uFF0C\u6CA1\u6709 group \u4F5C\u7528\u4E8E\u5168\u90E8\u5143\u7D20\uFF08\u5B57\u5E55\u9664\u5916\uFF09',
  '  \xB7 \u81EA\u7531\u8DEF\u5F84 shape{type:"path", path:"SVG \u8DEF\u5F84\uFF08\u76D2\u5B50 0\u2013100 \u5750\u6807\uFF09" | vertices:[[x,y]\u2026], closed?, smooth?, arrow?:"start"|"end"|"both"}\uFF1B\u52A8\u753B\u9884\u8BBE write\uFF08\u516C\u5F0F\u4E66\u5199/\u5750\u6807\u7CFB\u753B\u51FA\uFF09create\uFF08\u5750\u6807\u7CFB\u4F9D\u6B21\u753B\u51FA\uFF09drawIn\uFF08\u8DEF\u5F84\u63CF\u8FB9\uFF09',
  '  \xB7 \u6574\u9875\uFF1AaddSlide{template:"formula", formula:"LaTeX"} / addSlide{template:"graph", fn:"sin(x); cos(x)"}\uFF0Ctheme:"math" \u4E3A\u6570\u5B66\u9ED1\u677F\u914D\u8272',
  '\u3010\u6548\u679C\u3011transition\uFF08\u4F5C\u7528\u4E8E\u201C\u8FDB\u5165\u672C\u7247\u6BB5\u201D\u7684\u526A\u8F91\u70B9\uFF0C\u5C45\u4E2D\u4E8E\u526A\u8F91\u70B9\u3001\u4E0D\u6539\u53D8\u603B\u65F6\u957F\uFF09\uFF1A"none" | "fade"(\u4ECE\u9ED1\u573A\u6DE1\u5165) | {type:"dissolve"|"fadeBlack"|"fadeWhite"|"slide"|"wipe"|"push"|"zoom"|"blur"|"flip"|"cube"|"iris"|"diagonal"|"zoomBlur"|"whip", duration:0.05\u20133, direction?:"left"|"right"|"up"|"down", ease?, intensity?:0.1\u20132}',
  '\u30102.5D\u3011\u6240\u6709\u53EF\u89C1\u5143\u7D20\u4E0E\u89C6\u9891/\u56FE\u7247\u7247\u6BB5\u652F\u6301 transform3d:{rotateX?,rotateY?,z?,perspective?,backface?:"visible"|"hidden"}\uFF1B\u89D2\u5EA6\u5355\u4F4D\u5EA6\uFF0Cz/\u900F\u89C6\u5355\u4F4D px\u3002\u9759\u6001 X/Y \u65CB\u8F6C \xB13600\uFF0Cz -2000\u20131000\uFF0C\u900F\u89C6 200\u20135000\uFF08\u9ED8\u8BA4 1200\uFF09\u3002\u6B63 z \u9760\u8FD1\u955C\u5934\uFF1B\u6E32\u67D3\u4F1A\u9650\u5236\u5230\u900F\u89C6\u8DDD\u79BB\u7684 90%\uFF0C\u907F\u514D\u7A7F\u8FC7\u955C\u5934\u3002null \u6E05\u9664\u3002\u4E0D\u662F 3D \u6A21\u578B\uFF0C\u4E0D\u542B\u51E0\u4F55\u539A\u5EA6/\u706F\u5149/\u9634\u5F71\u6295\u5C04\u3002',
  '  \xB7 3D \u5173\u952E\u5E27\u901A\u9053 rotationX/rotationY/z/perspective \u8986\u76D6\u540C\u540D\u9759\u6001\u503C\uFF1BZ \u8F74\u5E73\u9762\u65CB\u8F6C\u4ECD\u7528 rotation/rotate\u3002\u52A8\u753B\u9884\u8BBE flipInX/flipInY\uFF08\u7FFB\u5165\uFF09\u3001flipOutX/flipOutY\uFF08\u7FFB\u51FA\uFF09\u3001depthIn/depthOut\uFF08\u7EB5\u6DF1\u63A8\u8FDB/\u9000\u573A\uFF09\u3001tilt3d\uFF08\u6447\u6446\uFF09\u3001spin3d\uFF08\u81EA\u8F6C\uFF09\u3002\u4F8B\u5982 addOverlay{shape:"rect",text:"\u5361\u7247",transform3d:{rotateY:-20,perspective:1000},animationPreset:"flipInY"}\u3002',
  '  \xB7 \u9AD8\u7EA7\u8F6C\u573A\uFF1Aflip \u5361\u7247\u7FFB\u8F6C\uFF0Ccube \u7ACB\u65B9\u4F53\u6362\u9762\uFF0Ciris \u5706\u5F62\u5C55\u5F00\uFF0Cdiagonal \u659C\u5411\u64E6\u9664\uFF0CzoomBlur \u53D8\u7126\u6A21\u7CCA\uFF0Cwhip \u7529\u955C\uFF1Bdjian_catalog{what:"transitions"} \u53EF\u67E5\u8BE2\u3002ease \u652F\u6301\u5DF2\u6709\u7F13\u52A8\u6216\u8D1D\u585E\u5C14\uFF1Bintensity \u7528\u4E8E flip/cube \u7684\u900F\u89C6\u4E0E zoomBlur/whip \u7684\u6A21\u7CCA\u5F3A\u5EA6\u3002',
  '  \xB7 animationPreset\uFF1AfadeIn slideInLeft slideInRight slideInUp zoomIn bounceIn spinIn riseUp dropIn popIn blurIn stretchIn wipeInLeft wipeInRight wipeInUp wipeInDown\uFF08\u5165\u573A\uFF09/ fadeOut slideOutLeft slideOutRight zoomOut sinkDown blurOut popOut wipeOutLeft wipeOutRight\uFF08\u51FA\u573A\uFF09/ typewriter drawIn countUp growIn write create\uFF08\u8FDB\u5EA6\uFF1A\u6253\u5B57\u673A\u3001\u5F62\u72B6/\u8DEF\u5F84\u63CF\u8FB9\u7ED8\u5236\u3001\u6570\u5B57\u6EDA\u52A8\u3001\u56FE\u8868\u751F\u957F\u3001\u516C\u5F0F\u9010\u7B14\u4E66\u5199\u3001\u5750\u6807\u7CFB\u4F9D\u6B21\u753B\u51FA\uFF09/ kenBurns kenBurnsOut pop tilt\uFF08\u7EC4\u5408\uFF09/ pulse wobble float spin blink\uFF08\u5FAA\u73AF\uFF09/ "none" \u6E05\u9664\u3002\u9884\u8BBE\u4EE5\u5F15\u7528\u4FDD\u5B58\uFF0C\u88C1\u526A\u540E\u81EA\u52A8\u5BF9\u9F50\u9996\u5C3E\uFF1B\u540C\u7EC4\u66FF\u6362\uFF0C\u5165\u573A+\u51FA\u573A+\u8FDB\u5EA6\u53EF\u5E76\u5B58\uFF08effects:[{preset:"riseUp"},{preset:"countUp"}]\uFF09',
  "  \xB7 filter{brightness,contrast,saturate(0\u20133,1=\u539F),blur(px),grayscale,sepia(0\u20131),hueRotate(\u5EA6)}\uFF1Bspeed 0.1\u201310\uFF08\u5360\u65F6\u4E0D\u53D8\uFF0C\u7D20\u6750\u6309\u500D\u901F\u6D88\u8017\uFF09\uFF1BfadeIn/fadeOut \u4E3A\u58F0\u97F3\u6DE1\u5165\u6DE1\u51FA\u79D2\u6570",
  "  \xB7 \u5173\u952E\u5E27\uFF1AsetKeyframe{id, channel, t, v, e?} / removeKeyframe{id, channel, t} / clearKeyframes{id, channel?}\uFF1Bt \u4E3A\u7247\u6BB5/\u5B57\u5E55\u5185\u76F8\u5BF9\u79D2\uFF1Bchannel\uFF1Ax y\uFF08\u753B\u5E03\u5206\u6570\u504F\u79FB\uFF09scale scaleX scaleY opacity rotation(\u5EA6) rotationX rotationY\uFF083D \u89D2\u5EA6\uFF09z perspective\uFF08px\uFF09volume brightness contrast saturate blur clipL clipR clipT clipB\uFF080\u20131 \u4ECE\u8BE5\u8FB9\u88C1\u6389\u7684\u6BD4\u4F8B\uFF09progress\uFF080\u20131 \u5143\u7D20\u8FDB\u5EA6\uFF09\uFF1Be \u7F13\u52A8\uFF1Alinear in out inOut bounce elastic hold \u6216\u8D1D\u585E\u5C14 [x1,y1,x2,y2]",
  "\u3010\u5236\u4F5C\u7CFB\u7EDF\u3011setTheme{preset:midnight/paper/neon} \u6216 setTheme{theme:{name,background,gap?,roles:{heading/body/accent/card:{color?,fill?,fontFamily?,fontSize?,radius?,padding?,shadow?}}}}\uFF1BbindStyle{id,role} \u5173\u8054\u6837\u5F0F\uFF0Crole:null \u89E3\u9664\u3002\u4E3B\u9898\u66F4\u65B0\u540C\u6B65\u5173\u8054\u5143\u7D20\u3002",
  "\u3010\u8BBE\u8BA1\u4FDD\u62A4\u4E0E\u5B9E\u6D4B\u5BA1\u7247\u3011updateOverlay.patch.designLocks:[position,size,fontSize,fontFamily,color,lineBreaks] \u4FDD\u62A4\u624B\u5DE5\u8BBE\u8BA1\uFF1B\u81EA\u52A8\u6392\u7248\u3001\u4E3B\u9898\u548C AI \u4FEE\u6539\u9075\u5B88\u4FDD\u62A4\u3002djian_design_review measure/time \u8FD4\u56DE\u5B9E\u9645\u5B57\u4F53\u7684\u6D4F\u89C8\u5668\u8FB9\u754C\u4E0E\u5EFA\u8BAE\uFF1Bmotion/ids/sheet \u68C0\u67E5\u6709\u9650\u52A8\u6001\u62BD\u6837\uFF1Bsubmit \u53EF\u5E26\u95EE\u9898\u533A\u57DF\u548C\u4F9D\u636E\u3002\u4FEE\u6539\u524D\u8BA9\u7528\u6237\u9884\u89C8\uFF0C\u4E0D\u80FD\u628A\u62BD\u6837\u901A\u8FC7\u8BF4\u6210\u6574\u7247\u65E0\u95EE\u9898\u3002",
  "\u3010\u573A\u666F\u4E0E\u9002\u914D\u3011setDesignScene{id,name?,start,end,preset?|design?} \u521B\u5EFA\u6216\u66F4\u65B0\u4E0D\u91CD\u53E0\u573A\u666F\uFF1BremoveDesignScene{id} \u6062\u590D\u9879\u76EE\u6837\u5F0F\uFF1BsetDesign/applyDesignLayout \u652F\u6301 sceneId \u6307\u5B9A\u5C40\u90E8\u573A\u666F\uFF1Bsubheading \u662F\u526F\u6807\u9898\u89D2\u8272\u3002updateOverlay.patch.textFit{minFontSize,maxLines,autoShrink,preferredFontSize?} \u8BBE\u7F6E\u6587\u5B57\u7EA6\u675F\uFF0C\u4E0D\u622A\u65AD\u539F\u6587\uFF0C\u8D85\u9650\u9700\u590D\u6838\u3002",
  "\u3010\u8BBE\u8BA1\u3011setDesign{preset:editorial/brand/kinetic\u6216design,ids?,time?}\uFF1BbindDesignRole{id,role:heading/body/caption/accent|null}\uFF1BapplyDesignLayout{layout:editorial/split/poster/cards,ids?,time?}\uFF1BtypesetText{ids?,time?,balance?}\u3002\u5148\u7528\u5236\u4F5C\u5DE5\u5177\u5BF9\u6BD4\u771F\u5B9E\u753B\u9762\u518D\u9009\u65B9\u5411\uFF1Bdjian_design_review inspect \u770B\u56FE\u540E submit \u63D0\u4EA4\u5EFA\u8BAE\uFF0C\u7528\u6237\u9010\u9879\u91C7\u7528\u3002",
  "\u3010\u7EC4\u4EF6\u3011saveComponent{name,group} \u4ECE\u5206\u7EC4\u4FDD\u5B58\u6216\u66F4\u65B0\u7EC4\u4EF6\uFF0C\u540C\u6B65\u5DF2\u6709\u5B9E\u4F8B\uFF1BinstantiateComponent{name,id?,startSeconds?,values?:{\u63D2\u69FDID:{text?,color?,fill?,imageSrc?}}}\uFF1BsetComponentParams{group,values} \u4FEE\u6539\u5B9E\u4F8B\u53C2\u6570\uFF1BdetachComponent{group} \u8F6C\u666E\u901A\u5206\u7EC4\uFF1BremoveComponent{name} \u5220\u9664\u5B9A\u4E49\u4F46\u4FDD\u7559\u5B9E\u4F8B\u753B\u9762\u3002\u63D2\u69FDID\u9ED8\u8BA4\u539F\u5143\u7D20ID\u3002",
  "\u3010\u52A8\u753B\u7F16\u6392\u3011\u5143\u7D20 patch.cues \u6216 updateGroup.state.cues\uFF1A[{id,preset,start,duration,after?,offset?}]\u3002start\u4E3A\u5BF9\u8C61\u5185\u79D2\u6570\uFF1Bafter\u5F15\u7528\u5168\u9879\u76EE\u552F\u4E00cue ID\uFF0C\u8DDF\u968F\u8BE5\u6BB5\u7ED3\u675F+offset\uFF1Bhold\u9884\u8BBE\u4EC5\u4F5C\u505C\u7559\u951A\u70B9\u3002\u5176\u4ED6preset\u6CBF\u7528\u52A8\u753B\u9884\u8BBE\u540D\u3002\u907F\u514D\u5FAA\u73AF\u6216\u540C\u901A\u9053\u91CD\u53E0\uFF0C\u7EC4 state \u4FEE\u6539\u8BF7\u4FDD\u7559\u5176\u4ED6\u5B57\u6BB5\u3002",
  "\u3010\u5D4C\u5957\u5408\u6210\u3011\u5143\u7D20\u53EF\u5E26 composition:{name,timeline:\u5185\u90E8\u65F6\u95F4\u7EBFJSON\u5B57\u7B26\u4E32,inPoint:0,speed:1,volume:1}\uFF0C\u6700\u591A4\u5C42\u3002\u4FDD\u6301\u6E90\u50CF\u7D20\u5E03\u5C40\uFF0C\u5916\u5C42\u53D8\u6362/\u906E\u7F69/\u52A8\u753B\u4F5C\u7528\u4E8E\u6574\u4E2A\u5408\u6210\uFF1B\u5185\u90E8\u97F3\u9891\u6309\u5165\u70B9\u548C\u500D\u901F\u64AD\u653E\u3002\u4E5F\u53EF\u8C03\u7528 djian_project_tools precompose \u5C06\u9009\u4E2D\u7684\u5143\u7D20\u5C01\u88C5\u3002",
  "\u3010\u7D20\u6750\u9002\u914D\u3011replaceAsset{from,to} \u6279\u91CF\u66FF\u6362\u5E76\u4FDD\u7559\u65F6\u957F/\u5E03\u5C40/\u52A8\u753B\uFF0C\u77ED\u97F3\u89C6\u9891\u8C03\u6574\u6E90\u5165\u70B9/\u500D\u901F\uFF1BadaptCanvas{width,height,mode:reflow/contain} \u81EA\u52A8\u8C03\u6574\u6587\u5B57\u548C\u7EC4\u5408\u6392\u7248\u3002\u56FE\u7247 image.focus:{x,y}\u3001\u89C6\u9891 clip.focus:{x,y} \u4E3A\u88C1\u5207\u7126\u70B90\u20131\u3002",
  "\u3010\u771F\u5B9E\u8F7B\u91CF3D\u3011\u5F62\u72B6 scene3d:{camera:{yaw?,pitch?,distance?,fov?,orbit?,target?:[x,y,z]},light:{direction?:[x,y,z],intensity?,ambient?},objects:[{id,geometry:cube/sphere/plane,color:#RRGGBB,position?:[x,y,z],rotation?:[x,y,z],spin?:[x,y,z],scale?,wireframe?,opacity?}]}\uFF1B\u89D2\u5EA6/\u65CB\u8F6C\u901F\u5EA6\u4E3A\u5EA6/\u79D2\uFF0C\u4E16\u754C\u5750\u6807\u4E3A\u76F8\u5BF9\u5355\u4F4D\uFF0C\u6700\u591A32\u5BF9\u8C61\u3002\u652F\u6301\u900F\u89C6\u6295\u5F71\u3001\u65B9\u5411\u5149\u548C\u6DF1\u5EA6\u6392\u5E8F\uFF0C\u65E0\u5916\u90E8\u6A21\u578B\u548C\u6295\u5F71\u9634\u5F71\u3002",
  "\u3010\u753B\u5E03\u4E0E\u6807\u8BB0\u3011setMeta{patch:{fps?, width?, height?, background?}} \xB7 addMarker{t, label?} \xB7 removeMarker{id}",
  "\u56DE\u6267 receipts \u9010\u6761\u7ED9\u51FA applied/partial/ignored/rejected \u4E0E\u539F\u56E0\uFF1Bconflicts \u5217\u51FA\u4F60\u4FEE\u6539\u7684\u5BF9\u8C61\u81EA\u4E0A\u6B21\u8BFB\u53D6\u540E\u88AB\u7528\u6237\u6539\u8FC7\u7684\u60C5\u51B5\u2014\u2014\u6B64\u65F6\u4EE5\u7528\u6237\u7684\u4FEE\u6539\u4E3A\u51C6\uFF0C\u5FC5\u8981\u65F6\u5148 djian_timeline \u518D\u8C03\u6574\u3002"
].join("\n");

// packages/host-bridge/lib/ai-tools.js
var scope = { ids: { type: "array", maxItems: 100, items: { type: "string" } }, time: { type: "number", minimum: 0 }, start: { type: "number", minimum: 0 }, end: { type: "number", minimum: 0 } };
var COMPACT_OPS_PARAMETERS = { type: "object", properties: { ops: { type: "array", minItems: 1, maxItems: 200, items: { type: "object", properties: { op: { type: "string", enum: PUBLIC_OP_NAMES } }, required: ["op"], additionalProperties: true } }, requestId: OPS_PARAMETERS.properties.requestId, conflictPolicy: OPS_PARAMETERS.properties.conflictPolicy, label: OPS_PARAMETERS.properties.label }, required: ["ops"] };
var imageResult = (r) => {
  const { before, after, ...summary } = r;
  return { value: summary, text: JSON.stringify(summary), ...after ? { image: { data: Buffer.from(after.split(",")[1], "base64"), mediaType: "image/jpeg" } } : {} };
};
var AI_TOOLS = [{
  name: "djian_context",
  description: "\u6309\u4EFB\u52A1\u8BFB\u53D6\u7CBE\u7B80\u4E0A\u4E0B\u6587\uFF1A\u5F53\u524D\u9009\u4E2D/\u64AD\u653E\u5934\u6216\u6307\u5B9A ids/\u65F6\u95F4\u6BB5\uFF0C\u5305\u542B\u5206\u7EC4\u3001\u7ED1\u5B9A\u4F9D\u8D56\u3001\u7D20\u6750\u5143\u6570\u636E\u3001\u8BBE\u8BA1\u9501\u548C\u9879\u76EE\u5BA1\u7F8E\u89C4\u8303\u3002task=text/layout/motion/audio/all\u3002wholeProject=true \u8BFB\u53D6\u5168\u9879\u76EE\uFF0Climit \u9ED8\u8BA430\uFF0C\u622A\u65AD\u4F1A\u660E\u793A\u3002\u9700\u8981\u672A\u8FD4\u56DE\u5B57\u6BB5\u65F6\u8BFB djian_timeline full\u3002",
  parameters: { type: "object", properties: { ...scope, task: { type: "string", enum: ["layout", "text", "motion", "audio", "all"] }, wholeProject: { type: "boolean" }, limit: { type: "integer", minimum: 1, maximum: 100 } } },
  async execute(client, ctx, args) {
    const r = await client.post("/api/p/" + encodeURIComponent(ctx.projectId) + "/ai/context", args);
    ctx.observe(r.rev);
    return { value: r, text: JSON.stringify(r) };
  }
}, {
  name: "djian_operation",
  description: "\u6309\u9700\u67E5\u8BE2\u64CD\u4F5C\u53C2\u6570\uFF1Anames \u6307\u5B9A\u6700\u591A5\u4E2A\u64CD\u4F5C\u540D\uFF0C\u8FD4\u56DE\u89C4\u8303\u53C2\u6570\u7ED3\u6784\u3001\u5FC5\u9700\u5B57\u6BB5\u4E0E\u76F8\u5173\u7528\u6CD5\u3002\u4FEE\u6539\u524D\u4E0D\u786E\u5B9A\u53C2\u6570\u65F6\u67E5\u8FD9\u91CC\uFF0C\u907F\u514D\u6BCF\u6B21\u643A\u5E26\u5B8C\u6574\u64CD\u4F5C\u624B\u518C\u3002",
  parameters: { type: "object", properties: { names: { type: "array", minItems: 1, maxItems: 5, items: { type: "string", enum: PUBLIC_OP_NAMES } } }, required: ["names"] },
  async execute(client, ctx, args) {
    if (!Array.isArray(args.names) || !args.names.length || args.names.length > 5 || args.names.some((n) => !PUBLIC_OP_NAMES.includes(n))) throw Error("\u8BF7\u9009\u62E9 1\u20135 \u4E2A\u516C\u5F00\u64CD\u4F5C");
    const names = args.names;
    const lines = OPS_DOC.split("\n");
    const relevant = lines.filter((line) => names.some((name3) => line.includes(name3 + "{")));
    const r = { operations: names.map((name3) => OP_REGISTRY[name3]), parameters: OPS_PARAMETERS.properties.ops.items, examples: relevant.slice(0, 12), notes: "\u53C2\u6570\u7ED3\u6784\u4E3A\u516C\u5F00\u64CD\u4F5C\u5171\u7528\u8D85\u96C6\uFF1B\u6BCF\u4E2A\u64CD\u4F5C\u63A5\u53D7\u7684\u5B57\u6BB5\u4EE5\u7528\u6CD5\u4E3A\u51C6\u3002\u65F6\u95F4\u4E3A\u79D2\uFF0C\u4F4D\u7F6E\u5C3A\u5BF8\u4E3A\u753B\u5E03\u6BD4\u4F8B\uFF1B\u6279\u91CF\u5148\u7528 djian_rehearse \u9884\u6F14\u3002" };
    return { value: r, text: JSON.stringify(r) };
  }
}, {
  name: "djian_rehearse",
  description: "\u6279\u91CF\u4FEE\u6539\u9884\u6F14\uFF1Aaction=preview \u63D0\u4EA4 ops\u3001\u53EF\u9009\u8303\u56F4\uFF0C\u5148\u6821\u9A8C\u56DE\u6267/\u8BBE\u8BA1\u9501/\u8303\u56F4\uFF0C\u5728\u72EC\u7ACB\u5FEB\u7167\u751F\u6210\u524D\u540E\u753B\u9762\u53CA\u53D7\u5F71\u54CD\u68C0\u67E5\uFF0C\u4E0D\u6539\u9879\u76EE\u3002\u6309\u5DEE\u5F02\u81EA\u52A8\u9009\u62E9\u9759\u6001/\u6587\u5B57/\u52A8\u753B\u68C0\u67E5\uFF0C\u97F3\u91CF\u4FEE\u6539\u4E0D\u6E32\u67D3\u753B\u9762\u3002action=show \u7528 id \u770B\u5DF2\u5B58\u9884\u6F14\uFF0Cview=before \u770B\u4FEE\u6539\u524D\u3002action=apply \u7528 id \u91C7\u7528\u5DF2\u68C0\u67E5\u65B9\u6848\uFF0C\u6821\u9A8C\u7248\u672C\u3001\u7D20\u6750\u53CA\u5BA1\u7F8E\u89C4\u8303\uFF1B\u4FDD\u7559\u9884\u6F14\u751F\u6210\u7684\u5143\u7D20 ID\uFF0C\u53EF\u64A4\u9500\u3002\u4E0D\u901A\u8FC7\u65F6\u4FEE\u6B63\u64CD\u4F5C\u91CD\u65B0 preview\u3002",
  parameters: { type: "object", properties: { action: { type: "string", enum: ["preview", "show", "apply"] }, id: { type: "string" }, view: { type: "string", enum: ["before", "after"] }, ops: COMPACT_OPS_PARAMETERS.properties.ops, ...scope, label: { type: "string" }, render: { type: "boolean" }, maxFrames: { type: "integer", minimum: 1, maximum: 12 } }, required: ["action"] },
  async execute(client, ctx, args) {
    const base = "/api/p/" + encodeURIComponent(ctx.projectId) + "/ai/";
    if (args.action === "apply") {
      const r2 = await client.post(base + "apply", { id: args.id, clientId: ctx.clientId });
      ctx.observe(r2.rev, r2.changed);
      return { value: r2, text: JSON.stringify(r2) };
    }
    let r;
    if (args.action === "show") r = await client.post(base + "preview", { id: args.id });
    else {
      if (!Number.isInteger(ctx.lastSeenRev)) {
        const current = await client.get("/api/p/" + encodeURIComponent(ctx.projectId) + "/timeline");
        ctx.observe(current.rev);
      }
      r = await client.post(base + "rehearse", { ...args, baseRev: ctx.lastSeenRev }, { timeoutMs: 3e5 });
      ctx.observe(r.baseRev);
    }
    if (args.view === "before") r = { ...r, after: r.before };
    return imageResult(r);
  }
}];

// packages/host-bridge/lib/delivery-tools.js
var DELIVERY_TOOLS = [{
  name: "djian_delivery",
  description: "\u4EA4\u4ED8\u8D28\u91CF\uFF1Apreflight \u68C0\u67E5\u5BFC\u51FA\u524D\u7D20\u6750/\u5B57\u4F53/\u5206\u8FA8\u7387\u98CE\u9669\uFF1Binspect \u91C7\u6837\u68C0\u67E5\u56FE\u7247\u767D\u5E95\uFF0Caudio=true \u65F6\u5B9E\u6D4B\u97F3\u9891\u8F68\u6E90\u7247\u6BB5 LUFS/\u771F\u5CF0\u503C\uFF0C\u8FD4\u56DE\u589E\u76CA/\u6DE1\u5165\u6DE1\u51FA/\u95EA\u907F\u5EFA\u8BAE\uFF1Bsubtitles \u6309\u6807\u70B9\u8BCD\u8FB9\u754C\u65AD\u884C\u3001\u5B57\u5E55\u5B89\u5168\u533A\u53CA\u5173\u952E\u8BCD\u5F3A\u8C03\uFF0C\u8FD4\u56DE\u9884\u89C8\u5EFA\u8BAE\u3002\u5168\u90E8\u53EA\u8BFB\uFF0C\u91C7\u7528\u8FD4\u56DE ops \u524D\u6838\u5BF9 rev\uFF0C\u4F7F\u7528 djian_apply_ops\u3002\u54CD\u5EA6\u5E76\u975E\u6700\u7EC8\u6DF7\u97F3\uFF1B\u4E0D\u81EA\u52A8\u4FEE\u6539\u3002",
  parameters: { type: "object", properties: { action: { type: "string", enum: ["preflight", "inspect", "subtitles"] }, audio: { type: "boolean" }, maxChars: { type: "integer", minimum: 6, maximum: 40 }, safeBottom: { type: "number", minimum: 0.05, maximum: 0.3 }, keywords: { type: "array", maxItems: 20, items: { type: "string", maxLength: 40 } } }, required: ["action"] },
  async execute(client, ctx, args) {
    const url = "/api/p/" + encodeURIComponent(ctx.projectId) + "/delivery/" + args.action;
    const r = args.action === "preflight" ? await client.get(url) : await client.post(url, args, { timeoutMs: 3e5 });
    ctx.observe(r.rev);
    return { value: r, text: JSON.stringify(r) };
  }
}];

// packages/host-bridge/lib/design-tools.js
var DESIGN_TOOLS = [{
  name: "djian_design_review",
  description: "\u89C6\u89C9\u5BA1\u7247\uFF1Ainspect \u8FD4\u56DE\u771F\u5B9E\u573A\u666F\u5E27\u53CA\u89C4\u5219\u63D0\u793A\uFF1Bmeasure \u5B9E\u6D4B\u6307\u5B9A time \u7684\u6D4F\u89C8\u5668\u6587\u5B57\u8FB9\u754C\u5E76\u751F\u6210\u53EF\u9884\u89C8\u5EFA\u8BAE\uFF1Bmotion \u68C0\u67E5\u52A8\u6001\u91C7\u6837\uFF08\u6709\u9650\u91C7\u6837\uFF0C\u4E0D\u7B49\u4E8E\u9010\u5E27\u5BA1\u67E5\uFF1Bsheet \u6307\u5B9A\u67E5\u770B\u7B2C0\u20133\u5F20\u8054\u7EDC\u56FE\uFF09\uFF1B\u5FC5\u987B\u5B9E\u9645\u770B\u56FE\u518D submit \u63D0\u4EA4 items[{message,time,ops}]\uFF0Cops \u53EA\u5141\u8BB8 updateOverlay \u7684\u89C6\u89C9\u5B57\u6BB5\uFF0C\u7981\u6B62\u4FEE\u6539\u6587\u5B57\u5185\u5BB9\u548C\u65F6\u95F4\u3002\u7528\u6237\u5728\u5236\u4F5C\u5DE5\u5177\u9010\u9879\u9884\u89C8\u91C7\u7528\uFF1B\u5DE5\u5177\u4E0D\u4F1A\u81EA\u52A8\u5E94\u7528\u3002baseRev \u5FC5\u987B\u6765\u81EA\u672C\u6B21 inspect\u3002\u8BBE\u8BA1\u65B9\u6848\u53EF\u5728\u5236\u4F5C\u5DE5\u5177\u5BF9\u6BD4\uFF0C\u8BBE\u8BA1\u89C4\u8303/\u7248\u5F0F\u64CD\u4F5C\u901A\u8FC7 djian_apply_ops \u7684 setDesign\u3001setDesignScene\u3001removeDesignScene\u3001bindDesignRole\u3001applyDesignLayout\u3001typesetText \u4F7F\u7528\u3002",
  parameters: { type: "object", properties: { action: { type: "string", enum: ["inspect", "measure", "motion", "submit"] }, sheet: { type: "integer", minimum: 0, maximum: 3 }, time: { type: "number" }, ids: { type: "array", items: { type: "string" } }, baseRev: { type: "integer" }, items: { type: "array", items: { type: "object", properties: { id: { type: "string" }, region: { type: "object" }, evidence: { type: "string" }, message: { type: "string" }, time: { type: "number" }, ops: { type: "array", items: { type: "object" } } }, required: ["message", "ops"] } } }, required: ["action"] },
  async execute(client, ctx, args) {
    const url = "/api/p/" + encodeURIComponent(ctx.projectId) + "/design/";
    if (args.action === "submit") {
      const r2 = await client.post(url + "submit", { baseRev: args.baseRev, items: args.items });
      return { value: r2, text: JSON.stringify(r2) };
    }
    const r = await client.post(url + (args.action === "measure" ? "measure" : args.action === "motion" ? "motion" : "inspect"), { time: args.time, ids: args.ids }, { timeoutMs: 3e5 });
    ctx.observe(r.baseRev);
    const { frames, sheet, sheets, measurements, ...summary } = r;
    const sheetIndex = sheets?.length ? Math.min(Math.max(0, Math.floor(Number(args.sheet) || 0)), sheets.length - 1) : 0;
    const picture = sheet ?? sheets?.[sheetIndex]?.image;
    summary.sheetCount = sheets?.length ?? 1;
    summary.sheetIndex = sheetIndex;
    const shown = measurements?.filter((f) => !sheets || sheets[summary.sheetIndex]?.times?.includes(f.time)).map((f) => ({ ...f, truncated: f.truncated || f.elements.length > 100, elements: f.elements.slice(0, 100) }));
    return { value: { ...summary, measurements: shown }, text: JSON.stringify({ ...summary, measurements: shown, frameTimes: frames?.map((f) => f.time) }), ...picture ? { image: { data: Buffer.from(picture.split(",")[1], "base64"), mediaType: "image/jpeg" } } : {} };
  }
}];

// packages/host-bridge/lib/project-tools.js
import { randomUUID } from "node:crypto";
import fs2 from "node:fs/promises";
import path2 from "node:path";
var p = (id) => "/api/p/" + encodeURIComponent(id);
async function postEdit(client, url, body) {
  const requestId = body.batchId ?? randomUUID();
  try {
    return { ...await client.post(url, { ...body, batchId: requestId }), requestId };
  } catch (error) {
    error.message += "\uFF1B\u91CD\u8BD5\u540C\u4E00\u4FEE\u6539\u8BF7\u590D\u7528 requestId=" + requestId;
    throw error;
  }
}
async function ensureRevision(client, ctx) {
  if (Number.isInteger(ctx.lastSeenRev)) return ctx.lastSeenRev;
  const current = await client.get(p(ctx.projectId) + "/timeline");
  ctx.observe(current.rev);
  return current.rev;
}
var PROJECT_TOOLS = [{
  name: "djian_project_tools",
  description: "\u5DE5\u7A0B\u5DE5\u5177\uFF1Aprecompose \u5C06 ids \u5143\u7D20\u9884\u5408\u6210\uFF1Bproxies \u540E\u53F0\u751F\u6210720p\u4EE3\u7406\uFF1Bcache \u6E05\u7406\u4EE3\u7406\u548C\u53D6\u5E27\u7F13\u5B58\uFF1Bmissing \u68C0\u67E5\u7F3A\u5931\u7D20\u6750\uFF1Brelink \u7528 to \u66FF\u6362 from \u7684\u5168\u90E8\u5F15\u7528\uFF1Bqueue \u5217\u51FA\u6279\u91CF\u5BFC\u51FA\u4EFB\u52A1\uFF1Bretry/cancel \u64CD\u4F5C jobId\u3002\u5D4C\u5957\u5408\u6210\u53EF\u901A\u8FC7 updateOverlay \u7684 composition{ name,timeline:\u5185\u90E8\u65F6\u95F4\u7EBFJSON\u5B57\u7B26\u4E32,inPoint:0,speed:1,volume:1 } \u7EE7\u7EED\u7F16\u8F91\uFF0C\u6700\u591A4\u5C42\u3002",
  parameters: { type: "object", properties: { action: { type: "string", enum: ["precompose", "proxies", "cache", "missing", "relink", "queue", "retry", "cancel"] }, ids: { type: "array", items: { type: "string" } }, name: { type: "string" }, from: { type: "string" }, to: { type: "string" }, jobId: { type: "string" }, requestId: { type: "string", maxLength: 80 } }, required: ["action"] },
  async execute(client, ctx, args) {
    let result;
    const base = p(ctx.projectId), baseRev = ["precompose", "relink"].includes(args.action) ? await ensureRevision(client, ctx) : ctx.lastSeenRev;
    switch (args.action) {
      case "precompose":
        result = await postEdit(client, base + "/precompose", { ids: args.ids, name: args.name, actor: "ai", clientId: ctx.clientId, baseRev, batchId: args.requestId, conflictPolicy: "reject" });
        break;
      case "proxies":
        result = await client.post(base + "/proxies", {});
        break;
      case "cache":
        result = await client.request("DELETE", base + "/cache");
        break;
      case "relink":
        result = await postEdit(client, base + "/relink", { from: args.from, to: args.to, actor: "ai", clientId: ctx.clientId, baseRev, batchId: args.requestId, conflictPolicy: "reject" });
        break;
      case "retry":
      case "cancel":
        result = await client.post("/api/export/" + encodeURIComponent(args.jobId) + "/" + args.action, {});
        break;
      default:
        result = await client.get(base + "/" + args.action);
    }
    if (Number.isInteger(result?.rev)) ctx.observe(result.rev, result.changed);
    return { value: result, text: JSON.stringify(result) };
  }
}, {
  name: "djian_batch",
  description: "\u7528 CSV/JSON \u5BF9\u8C61\u6570\u7EC4\u6279\u91CF\u586B\u5145\u5F53\u524D\u5DE5\u7A0B\u4E2D\u7684 {{\u5217\u540D}} \u5360\u4F4D\u6587\u5B57/\u989C\u8272/\u7D20\u6750\uFF1B_name \u5217\u6307\u5B9A\u8F93\u51FA\u540D\u3002enqueue=false \u5148\u9A8C\u8BC1\u5E76\u8FD4\u56DE\u9996\u6761\u65F6\u95F4\u7EBF\uFF0Ctrue \u5C06\u6700\u591A100\u4E2A\u5FEB\u7167\u52A0\u5165\u4E32\u884C\u5BFC\u51FA\u961F\u5217\uFF0C\u6E90\u5DE5\u7A0B\u4E0D\u53D8\u3002",
  parameters: { type: "object", properties: { text: { type: "string" }, format: { type: "string", enum: ["csv", "json"] }, enqueue: { type: "boolean" }, scale: { type: "number", enum: [0.5, 1, 2] }, quality: { type: "string", enum: ["draft", "standard", "high"] } }, required: ["text"] },
  async execute(client, ctx, args) {
    const result = await client.post(p(ctx.projectId) + "/batch", args, { timeoutMs: 6e4 });
    return { value: result, text: JSON.stringify(result) };
  }
}];
PROJECT_TOOLS.push({
  name: "djian_project_archive",
  description: "\u628A\u5F53\u524D\u5DE5\u7A0B\u3001\u5F15\u7528\u7D20\u6750\u4E0E\u5B57\u4F53\u4FDD\u5B58\u4E3A\u672C\u5730 .djproj \u4FBF\u643A\u5DE5\u7A0B\u5305\uFF0C\u6216\u4ECE .djproj \u5BFC\u5165\u4E3A\u65B0\u5DE5\u7A0B\u3002path \u5FC5\u987B\u662F\u7EDD\u5BF9\u8DEF\u5F84\uFF1B\u5BFC\u51FA\u62D2\u7EDD\u8986\u76D6\u5DF2\u6709\u6587\u4EF6\uFF0C\u7D20\u6750\u603B\u91CF\u6700\u591A128MB\u3002",
  parameters: { type: "object", properties: { action: { type: "string", enum: ["export", "import"] }, path: { type: "string" } }, required: ["action", "path"] },
  async execute(client, ctx, args) {
    if (!path2.isAbsolute(args.path ?? "")) throw new Error("path \u5FC5\u987B\u4E3A\u7EDD\u5BF9\u8DEF\u5F84");
    if (args.action === "export") {
      const response2 = await client.get(p(ctx.projectId) + "/archive", { raw: true, timeoutMs: 3e5 });
      const data2 = Buffer.from(await response2.arrayBuffer());
      await fs2.writeFile(args.path, data2, { flag: "wx" });
      return { value: { path: args.path, bytes: data2.length }, text: "\u5DF2\u4FDD\u5B58\u5DE5\u7A0B\u5305\uFF1A" + args.path };
    }
    const stat = await fs2.stat(args.path);
    if (stat.size > 128 * 1024 * 1024) throw new Error("\u5DE5\u7A0B\u5305\u8D85\u8FC7128MB");
    const data = await fs2.readFile(args.path);
    const base = await client.discover();
    const response = await fetch(base + "/api/projects/import-archive", { method: "POST", headers: { "X-Djian-Client": client.clientId }, body: data, signal: AbortSignal.timeout(3e5) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "\u5BFC\u5165\u5931\u8D25");
    return { value: result, text: "\u5DF2\u5BFC\u5165\u4E3A\u65B0\u5DE5\u7A0B " + result.id + "\u3002\u539F\u4F1A\u8BDD\u4ECD\u7ED1\u5B9A\u539F\u5DE5\u7A0B\u3002" };
  }
});

// packages/host-bridge/lib/tools.js
import { readFile as readFile2 } from "node:fs/promises";

// packages/host-bridge/lib/outline.js
var s = (v) => (Math.round(v * 100) / 100).toString() + "s";
var pct = (v) => Math.round(v * 100) + "%";
var name = (src) => String(src).split(/[\\/]/).pop();
var tr = (t) => !t || t === "none" ? "" : t === "fade" ? "\u9ED1\u573A\u6DE1\u5165" : t.type + " " + s(t.duration) + (t.direction ? " " + t.direction : "");
var fx = (c) => [
  c.speed && c.speed !== 1 ? "\u901F\u5EA6 " + c.speed + "\xD7" : "",
  c.volume !== void 0 && c.volume !== 1 ? "\u97F3\u91CF " + pct(c.volume) : "",
  c.muted ? "\u9759\u97F3" : "",
  c.filter ? "\u6EE4\u955C " + Object.entries(c.filter).map(([k, v]) => k + "=" + v).join(",") : "",
  c.transform3d ? "3D " + Object.entries(c.transform3d).map(([k, v]) => k + "=" + v).join(",") : "",
  c.trackMatte ? "\u8F68\u9053\u906E\u7F69 " + c.trackMatte.source + " " + (c.trackMatte.mode ?? "alpha") + (c.trackMatte.invert ? " \u53CD\u5411" : "") : "",
  c.mask ? "\u906E\u7F69 " + c.mask.type + (c.mask.feather ? " \u7FBD\u5316" + c.mask.feather + "px" : "") + (c.mask.invert ? " \u53CD\u5411" : "") : "",
  c.motionPath ? "\u8DEF\u5F84\u8FD0\u52A8" + (c.motionPath.autoRotate ? " \u81EA\u52A8\u8F6C\u5411" : "") : "",
  c.effects?.length ? "\u9884\u8BBE " + c.effects.map((e) => e.preset).join("+") : "",
  c.animations ? "\u5173\u952E\u5E27 " + Object.keys(c.animations).join("/") : "",
  c.fadeIn ? "\u6DE1\u5165 " + s(c.fadeIn) : "",
  c.fadeOut ? "\u6DE1\u51FA " + s(c.fadeOut) : "",
  c.crop ? "\u88C1\u5207" : "",
  c.flipH ? "\u6C34\u5E73\u7FFB\u8F6C" : "",
  c.freeze ? "\u5B9A\u683C" : "",
  c.opacity !== void 0 ? "\u4E0D\u900F\u660E " + pct(c.opacity) : ""
].filter(Boolean).join("\uFF0C");
var KIND = { subtitle: "\u5B57\u5E55", title: "\u6807\u9898", text: "\u6587\u672C", shape: "\u5F62\u72B6", image: "\u56FE\u7247", icon: "\u56FE\u6807", chart: "\u56FE\u8868" };
var short = (v, n = 24) => {
  const t = String(v ?? "").replace(/\n/g, "\u23CE");
  return t.length > n ? t.slice(0, n) + "\u2026" : t;
};
var fillText = (f) => !f ? "" : typeof f === "string" ? f : (f.type === "radial" ? "\u5F84\u5411\u6E10\u53D8 " : "\u6E10\u53D8 ") + f.stops.map((x) => x.color).join("\u2192") + (f.keyframes?.length ? " \u52A8\u6001" + f.keyframes.length + "\u5E27" : "");
function elementLine(o, z) {
  const kind = o.kind ?? "subtitle";
  const what = kind === "shape" ? "\u5F62\u72B6\xB7" + (o.shape?.type ?? "rect") : kind === "image" ? "\u56FE\u7247\xB7" + name(o.image?.src ?? "") : kind === "icon" ? "\u56FE\u6807\xB7" + (o.icon?.name ?? "?") : kind === "chart" ? "\u56FE\u8868\xB7" + (o.chart?.type ?? "") + " " + (o.chart?.data ?? []).map((d) => (d.label ? d.label + "=" : "") + d.value).join(",") : KIND[kind] ?? kind;
  const box = o.w !== void 0 ? "(" + pct(o.x ?? 0.5) + "," + pct(o.y ?? 0.5) + ") " + pct(o.w) + "\xD7" + (o.h !== void 0 ? pct(o.h) : "\u81EA\u52A8") : o.x !== void 0 || o.y !== void 0 ? "\u4F4D\u7F6E (" + pct(o.x ?? 0.5) + "," + pct(o.y ?? 0.85) + ")" : { top: "\u9876\u90E8", center: "\u5C45\u4E2D", bottom: "\u5E95\u90E8" }[o.position];
  const style = [
    o.designLocks?.length ? "\u8BBE\u8BA1\u4FDD\u62A4 " + o.designLocks.join("/") : "",
    o.designRole ? "\u8BBE\u8BA1\u89D2\u8272 " + o.designRole : "",
    o.typography ? "\u4E2D\u6587\u6392\u7248" : "",
    o.text?.trim() ? "\u300C" + short(o.text, 40) + "\u300D" : "",
    box,
    o.rotate ? "\u65CB\u8F6C " + o.rotate + "\xB0" : "",
    o.opacity !== void 0 ? "\u4E0D\u900F\u660E " + pct(o.opacity) : "",
    o.text?.trim() || kind === "chart" ? o.fontSize + "px" : "",
    o.textFill ? "\u5B57\u9762" + fillText(o.textFill) : o.color !== "#ffffff" ? o.color : "",
    o.fontFamily ?? "",
    o.video ? "\u89C6\u9891 " + o.video.src + " \u5165\u70B9" + o.video.inPoint + "s \xD7" + o.video.speed + (o.video.muted ? " \u9759\u97F3" : " \u539F\u58F0") : "",
    o.shape ? fillText(o.shape.fill) + (o.shape.stroke ? " \u63CF\u8FB9" + fillText(o.shape.stroke.color) : "") + (o.shape.radius ? " \u5706\u89D2" + o.shape.radius : "") : "",
    o.list ? "\u5217\u8868 " + o.list : "",
    o.counter ? "\u6570\u5B57 " + o.counter.from + "\u2192" + o.counter.to : "",
    o.textEffect ? "\u9010" + { char: "\u5B57", word: "\u8BCD", line: "\u884C" }[o.textEffect.by ?? "char"] + " " + o.textEffect.type : "",
    o.shadow ? "\u9634\u5F71 " + (Array.isArray(o.shadow) ? o.shadow : [o.shadow]).map((s2) => (s2.inset ? "\u5185\u9634\u5F71 " : "") + s2.color + " \u6A21\u7CCA" + s2.blur + " \u504F\u79FB(" + (s2.x ?? 0) + "," + (s2.y ?? (!o.kind || ["subtitle", "title", "text"].includes(o.kind) ? 2 : 4)) + ")" + (s2.opacity !== void 0 ? " " + pct(s2.opacity) : "") + (s2.spread ? " \u6269\u5C55" + s2.spread : "")).join(" / ") : o.shadow === false ? "\u65E0\u9634\u5F71" : "",
    o.filter ? "\u6EE4\u955C " + Object.entries(o.filter).map(([k, v]) => k + "=" + v).join(",") : "",
    o.transform3d ? "3D " + Object.entries(o.transform3d).map(([k, v]) => k + "=" + v).join(",") : "",
    o.follow ? "\u8DDF\u968F " + o.follow.target + (o.follow.rotation ? " \u65CB\u8F6C" : "") + (o.follow.scale ? " \u7F29\u653E" : "") : "",
    o.connector ? "\u8FDE\u63A5 " + o.connector.from + "\u2192" + o.connector.to : "",
    o.trackMatte ? "\u8F68\u9053\u906E\u7F69 " + o.trackMatte.source + " " + (o.trackMatte.mode ?? "alpha") + (o.trackMatte.invert ? " \u53CD\u5411" : "") : "",
    o.scene3d ? "3D\u573A\u666F " + o.scene3d.objects.length + "\u5BF9\u8C61" : "",
    o.styleRole ? "\u4E3B\u9898\u89D2\u8272 " + o.styleRole : "",
    o.cues?.length ? "\u52A8\u753B\u7F16\u6392 " + o.cues.length + "\u6BB5" : "",
    o.sweep ? "\u626B\u5149" : "",
    o.particles ? "\u7C92\u5B50 " + o.particles.preset + " / " + (o.particles.count ?? 100) : "",
    o.audioReactive ? "\u97F3\u9891\u9A71\u52A8 " + o.audioReactive.source + " \u2192 " + (o.audioReactive.channel ?? "scale") : "",
    o.motionBlur ? "\u8FD0\u52A8\u6A21\u7CCA " + (o.motionBlur.shutterAngle ?? 180) + "\xB0 / " + (o.motionBlur.samples ?? 8) + "\u91C7\u6837" : "",
    o.autoSize ? "\u81EA\u52A8\u5185\u5BB9\u5C3A\u5BF8" : "",
    o.layoutExclude ? "\u6392\u9664\u81EA\u52A8\u5E03\u5C40" : "",
    o.mask ? "\u906E\u7F69 " + o.mask.type + " \u7FBD\u5316" + (o.mask.feather ?? 0) + "px" : "",
    o.glass ? "\u6BDB\u73BB\u7483 \u6A21\u7CCA" + (o.glass.blur ?? 16) : "",
    o.shared ? "\u5171\u4EAB\u5143\u7D20 " + o.shared.key : "",
    o.motionPath ? "\u8DEF\u5F84\u8FD0\u52A8" + (o.motionPath.autoRotate ? " \u81EA\u52A8\u8F6C\u5411" : "") : "",
    o.blendMode ? "\u6DF7\u5408 " + o.blendMode : "",
    o.stroke ? "\u6587\u5B57\u63CF\u8FB9" + fillText(o.textStrokeFill ?? o.stroke.color) : "",
    o.background ? "\u5E95\u6846" : "",
    o.effects?.length ? "\u9884\u8BBE " + o.effects.map((e) => e.preset).join("+") : "",
    o.animations ? "\u5173\u952E\u5E27 " + Object.keys(o.animations).join("/") : ""
  ].filter(Boolean).join(" ");
  return o.id + " \u5C42" + z + " " + s(o.startSeconds) + "\u2013" + s(o.endSeconds) + " " + what + (o.name ? "\u300C" + o.name + "\u300D" : "") + " " + style;
}
function outline(timeline, { name: projectName, rev } = {}) {
  const t = timeline;
  const fps = t.meta.fps;
  const lines = [];
  if (t.designScenes) lines.push("\u573A\u666F\u8BBE\u8BA1\uFF1A" + JSON.stringify(t.designScenes));
  if (t.design) lines.push("\u8BBE\u8BA1\u89C4\u8303\uFF1A" + JSON.stringify(t.design));
  let total = 0;
  const main = t.videoTracks[0];
  const starts = [];
  let frames = 0;
  for (const c of main.clips) {
    starts.push(frames / fps);
    frames += Math.round(c.clipDuration * fps);
  }
  total = frames / fps;
  for (const track of t.videoTracks.slice(1)) for (const c of track.clips) total = Math.max(total, (c.atSeconds ?? 0) + c.clipDuration);
  for (const track of t.audioTracks) for (const c of track.clips) total = Math.max(total, c.atSeconds + c.duration);
  for (const o of t.overlays) total = Math.max(total, o.endSeconds);
  lines.push((projectName ? "\u9879\u76EE\u300C" + projectName + "\u300D" : "\u65F6\u95F4\u7EBF") + (rev !== void 0 ? " rev " + rev : "") + " \xB7 \u753B\u5E03 " + t.meta.width + "\xD7" + t.meta.height + " @" + fps + "fps \xB7 \u603B\u957F " + s(total));
  lines.push("\u4E3B\u8F68 " + main.id + (main.locked ? "\uFF08\u5DF2\u9501\u5B9A\uFF09" : "") + "\uFF08" + main.clips.length + " \u6BB5\uFF0C\u9996\u5C3E\u76F8\u63A5\uFF09:");
  main.clips.forEach((c, i) => {
    const extra = [c.inPoint ? "\u5165\u70B9 " + s(c.inPoint) : "", tr(c.transition) ? "\u8F6C\u573A " + tr(c.transition) : "", fx(c)].filter(Boolean).join("\uFF0C");
    lines.push("  " + (i + 1) + ". " + c.id + " " + name(c.src) + (c.type === "image" ? "[\u56FE]" : "") + " " + s(starts[i]) + "\u2013" + s(starts[i] + c.clipDuration) + (extra ? "\uFF08" + extra + "\uFF09" : ""));
  });
  t.videoTracks.slice(1).forEach((track, i) => {
    lines.push("\u53E0\u52A0\u8F68 " + track.id + "\u300C" + (track.name ?? "\u753B\u4E2D\u753B") + "\u300D\u7B2C " + (i + 2) + " \u5C42" + (track.hidden ? "\uFF08\u9690\u85CF\uFF09" : "") + (track.locked ? "\uFF08\u5DF2\u9501\u5B9A\uFF09" : "") + ":");
    for (const c of track.clips) {
      const b = c.box ?? { x: 0.66, y: 0.66, w: 0.3, h: 0.3 };
      const extra = [c.inPoint ? "\u5165\u70B9 " + s(c.inPoint) : "", fx(c)].filter(Boolean).join("\uFF0C");
      lines.push("  - " + c.id + " " + name(c.src) + " " + s(c.atSeconds ?? 0) + "\u2013" + s((c.atSeconds ?? 0) + c.clipDuration) + " \u76D2\u5B50 x" + pct(b.x) + " y" + pct(b.y) + " " + pct(b.w) + "\xD7" + pct(b.h) + (extra ? "\uFF08" + extra + "\uFF09" : ""));
    }
  });
  for (const track of t.audioTracks) {
    lines.push("\u97F3\u9891\u8F68 " + track.id + "\u300C" + (track.name ?? "\u97F3\u9891") + "\u300D\u97F3\u91CF " + pct(track.volume) + (track.muted ? "\uFF08\u9759\u97F3\uFF09" : "") + (track.role ? " \u7528\u9014 " + track.role : "") + (track.duck ? " \u95EA\u907F\u2192" + pct(track.duck.level) : "") + (track.locked ? "\uFF08\u5DF2\u9501\u5B9A\uFF09" : "") + ":");
    for (const c of track.clips) {
      const extra = [c.inPoint ? "\u5165\u70B9 " + s(c.inPoint) : "", fx(c)].filter(Boolean).join("\uFF0C");
      lines.push("  - " + c.id + " " + name(c.src) + " " + s(c.atSeconds) + "\u2013" + s(c.atSeconds + c.duration) + (extra ? "\uFF08" + extra + "\uFF09" : ""));
    }
  }
  if (t.overlays.length) {
    const z = t.overlays.map((o, i) => ({ o, i })).sort((a, b) => (a.o.kind === "subtitle") - (b.o.kind === "subtitle") || (a.o.track ?? 0) - (b.o.track ?? 0) || a.i - b.i).map((x) => x.o);
    const layer = new Map(z.map((o, i) => [o.id, i + 1]));
    const groups = /* @__PURE__ */ new Map();
    for (const o of t.overlays) if (o.group) groups.set(o.group, [...groups.get(o.group) ?? [], o]);
    const loose = t.overlays.filter((o) => !o.group);
    lines.push("\u5143\u7D20\uFF08" + t.overlays.length + " \u4E2A\uFF1B\u201C\u5C42\u201D\u8D8A\u5927\u8D8A\u9760\u4E0A\uFF0C\u5B57\u5E55\u59CB\u7EC8\u5728\u6700\u4E0A\u5C42\uFF09:");
    for (const [g, els] of [...groups].sort((a, b) => Math.min(...a[1].map((o) => o.startSeconds)) - Math.min(...b[1].map((o) => o.startSeconds)))) {
      const a = Math.min(...els.map((o) => o.startSeconds)), b = Math.max(...els.map((o) => o.endSeconds));
      lines.push("  \u5E7B\u706F\u7247/\u5206\u7EC4 " + g + " " + s(a) + "\u2013" + s(b) + "\uFF08" + els.length + " \u4E2A\u5143\u7D20\uFF09:");
      if (t.groups?.[g]) lines.push("    \u6574\u4F53\u52A8\u753B " + JSON.stringify(t.groups[g]));
      for (const o of [...els].sort((x, y) => layer.get(x.id) - layer.get(y.id))) lines.push("    - " + elementLine(o, layer.get(o.id)));
    }
    for (const o of [...loose].sort((a, b) => a.startSeconds - b.startSeconds)) lines.push("  - " + elementLine(o, layer.get(o.id)));
  }
  if (t.markers?.length) lines.push("\u6807\u8BB0: " + t.markers.map((m) => m.id + " " + s(m.t) + (m.label ? "\u300C" + m.label + "\u300D" : "")).join("\uFF1B"));
  if (t.animationLibrary && Object.keys(t.animationLibrary).length) lines.push("\u52A8\u753B\u7247\u6BB5\u5E93: " + Object.entries(t.animationLibrary).map(([name3, a]) => name3 + "\uFF08" + s(a.duration) + "\uFF09").join("\uFF1B"));
  return lines.join("\n");
}

// packages/host-bridge/lib/image.js
import { readFile } from "node:fs/promises";
import path3 from "node:path";
var MAX_IMAGE_BYTES = 24 * 1024 * 1024;
var DEFAULT_BASE_URL = "https://api.openai.com/v1";
var DEFAULT_MODEL = "gpt-image-1";
var str = (v) => typeof v === "string" && v.trim() ? v.trim() : void 0;
var p2 = (pid) => "/api/p/" + encodeURIComponent(pid);
async function engineImageSettings(client) {
  try {
    const health = await client.get("/api/health", { timeoutMs: 3e3 });
    const dir = str(health?.dataDir);
    if (!dir || path3.isAbsolute(dir) === false) return {};
    const raw = JSON.parse(await readFile(path3.join(dir, "settings.json"), "utf8"));
    const image = raw?.image;
    return image && typeof image === "object" ? {
      apiKey: str(image.apiKey),
      baseUrl: str(image.baseUrl),
      model: str(image.model),
      timeoutMs: Number.isFinite(Number(image.timeoutMs)) && Number(image.timeoutMs) > 0 ? Math.round(Number(image.timeoutMs)) : void 0
    } : {};
  } catch {
    return {};
  }
}
async function resolveSettings(client, args, env) {
  const panel = await engineImageSettings(client);
  const apiKey = panel.apiKey ?? str(env.DJIAN_IMAGE_API_KEY);
  if (!apiKey) throw new Error("\u5C1A\u672A\u914D\u7F6E\u56FE\u50CF\u6A21\u578B\uFF1A\u8BF7\u6253\u5F00 D\u526A \u9762\u677F\u300C\u7D20\u6750 \u2192 AI \u751F\u56FE\u8BBE\u7F6E\u300D\u586B\u5199\u4E2D\u8F6C\u7AD9\u5730\u5740\u4E0E\u5BC6\u94A5\uFF1B\u4E5F\u53EF\u7528\u73AF\u5883\u53D8\u91CF DJIAN_IMAGE_API_KEY / DJIAN_IMAGE_BASE_URL / DJIAN_IMAGE_MODEL \u914D\u7F6E\u3002\u914D\u7F6E\u540E\u65E0\u9700\u91CD\u542F\u3002");
  const baseUrl = panel.baseUrl ?? str(env.DJIAN_IMAGE_BASE_URL) ?? DEFAULT_BASE_URL;
  let url;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new Error("\u56FE\u50CF\u63A5\u53E3\u5730\u5740\u4E0D\u662F\u6709\u6548 URL\uFF1A\u8BF7\u68C0\u67E5\u9762\u677F\u300CAI \u751F\u56FE\u8BBE\u7F6E\u300D\u6216 DJIAN_IMAGE_BASE_URL");
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("\u56FE\u50CF\u63A5\u53E3\u5730\u5740\u53EA\u652F\u6301\u4E0D\u5E26\u5185\u5D4C\u51ED\u636E\u7684 http/https URL");
  const timeoutMs = panel.timeoutMs ?? Math.max(1e3, Math.min(6e5, Number(env.DJIAN_IMAGE_TIMEOUT_MS) || 3e5));
  return { apiKey, baseUrl: baseUrl.replace(/\/+$/, ""), model: str(args.model) ?? panel.model ?? str(env.DJIAN_IMAGE_MODEL) ?? DEFAULT_MODEL, timeoutMs };
}
async function request(url, init, timeoutMs) {
  let response;
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    if (e?.name === "TimeoutError" || e?.name === "AbortError") throw new Error("\u56FE\u50CF\u6A21\u578B\u8BF7\u6C42\u8D85\u65F6\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\uFF0C\u6216\u5728\u9762\u677F\u300CAI \u751F\u56FE\u8BBE\u7F6E\u300D\u91CC\u8C03\u5927\u8D85\u65F6");
    throw new Error("\u65E0\u6CD5\u8FDE\u63A5\u56FE\u50CF\u4E2D\u8F6C\u7AD9\uFF1A" + (e?.message ?? e));
  }
  return response;
}
async function responseJson(response) {
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = void 0;
  }
  if (!response.ok) {
    const message = data?.error?.message ?? data?.message ?? text.slice(0, 1e3) ?? "HTTP " + response.status;
    throw new Error("\u56FE\u50CF\u63A5\u53E3 HTTP " + response.status + "\uFF1A" + message);
  }
  if (!data || !Array.isArray(data.data)) throw new Error("\u56FE\u50CF\u63A5\u53E3\u8FD4\u56DE\u683C\u5F0F\u4E0D\u6B63\u786E\uFF1A\u7F3A\u5C11 data \u6570\u7EC4");
  return data;
}
async function download(url, timeoutMs) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("\u56FE\u50CF\u7ED3\u679C URL \u65E0\u6548");
  }
  if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("\u56FE\u50CF\u7ED3\u679C\u53EA\u652F\u6301 http/https URL");
  const response = await request(parsed, {}, timeoutMs);
  if (!response.ok) throw new Error("\u4E0B\u8F7D\u56FE\u50CF\u7ED3\u679C\u5931\u8D25\uFF1AHTTP " + response.status);
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_IMAGE_BYTES) throw new Error("\u56FE\u50CF\u7ED3\u679C\u8D85\u8FC7 24MB \u4E0A\u9650");
  if (!response.body) throw new Error("\u56FE\u50CF\u7ED3\u679C\u4E3A\u7A7A");
  const chunks = [];
  let size = 0;
  const reader = response.body.getReader();
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_IMAGE_BYTES) {
      await reader.cancel();
      throw new Error("\u56FE\u50CF\u7ED3\u679C\u8D85\u8FC7 24MB \u4E0A\u9650");
    }
    chunks.push(Buffer.from(value));
  }
  return { data: Buffer.concat(chunks, size), mediaType: response.headers.get("content-type") ?? "" };
}
function sniffImage(data) {
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return { ext: ".png", mediaType: "image/png" };
  if (data.length >= 3 && data[0] === 255 && data[1] === 216 && data[2] === 255) return { ext: ".jpg", mediaType: "image/jpeg" };
  if (data.length >= 12 && data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP") return { ext: ".webp", mediaType: "image/webp" };
  if (data.length >= 6 && ["GIF87a", "GIF89a"].includes(data.toString("ascii", 0, 6))) return { ext: ".gif", mediaType: "image/gif" };
  throw new Error("\u56FE\u50CF\u63A5\u53E3\u6CA1\u6709\u8FD4\u56DE\u652F\u6301\u7684 PNG/JPEG/WebP/GIF \u56FE\u7247");
}
function outputName(requested, action, index, total, ext) {
  let base = requested ? path3.basename(requested) : "ai-" + action + "-" + Date.now();
  const oldExt = path3.extname(base);
  if (oldExt) base = base.slice(0, -oldExt.length);
  if (total > 1) base += "-" + (index + 1);
  return (base || "ai-image") + ext;
}
function commonFields(args) {
  const prompt = str(args.prompt);
  if (!prompt) throw new Error("prompt \u4E0D\u80FD\u4E3A\u7A7A");
  if (prompt.length > 3e4) throw new Error("prompt \u4E0D\u80FD\u8D85\u8FC7 30000 \u5B57\u7B26");
  const size = str(args.size);
  if (size && !/^(?:auto|\d{2,5}x\d{2,5})$/.test(size)) throw new Error("size \u5E94\u4E3A auto \u6216 \u5BBDx\u9AD8\uFF0C\u4F8B\u5982 1536x1024");
  const n = args.n === void 0 ? 1 : Number(args.n);
  if (!Number.isInteger(n) || n < 1 || n > 4) throw new Error("n \u5FC5\u987B\u662F 1\u20134 \u7684\u6574\u6570");
  return {
    prompt,
    n,
    ...size ? { size } : {},
    ...str(args.quality) ? { quality: str(args.quality) } : {},
    ...str(args.outputFormat) ? { output_format: str(args.outputFormat) } : {}
  };
}
async function loadAsset(client, projectId, name3, assets) {
  const info = assets.assets.find((a) => a.name === name3);
  if (!info || info.type !== "image") throw new Error("\u7D20\u6750\u5E93\u91CC\u6CA1\u6709\u56FE\u7247\u300C" + name3 + "\u300D\uFF0C\u6587\u4EF6\u540D\u4EE5 djian_assets \u8FD4\u56DE\u4E3A\u51C6");
  const root = path3.resolve(assets.assetsDir);
  const file = path3.resolve(root, name3);
  if (path3.dirname(file) !== root) throw new Error("\u56FE\u7247\u7D20\u6750\u8DEF\u5F84\u65E0\u6548");
  const data = await readFile(file);
  if (data.length > MAX_IMAGE_BYTES) throw new Error("\u53C2\u8003\u56FE\u7247\u300C" + name3 + "\u300D\u8D85\u8FC7 24MB \u4E0A\u9650");
  const kind = sniffImage(data);
  return { name: name3, data, kind };
}
async function editBody(client, projectId, args, fields, model) {
  const names = [...new Set([str(args.image), ...Array.isArray(args.images) ? args.images : []].filter(Boolean))];
  if (!names.length) throw new Error("\u6539\u9020\u7D20\u6750\u9700\u8981 image \u6216 images\uFF08\u5F53\u524D\u9879\u76EE\u4E2D\u7684\u56FE\u7247\u6587\u4EF6\u540D\uFF09");
  if (names.length > 4) throw new Error("\u4E00\u6B21\u6700\u591A\u4F7F\u7528 4 \u5F20\u53C2\u8003\u56FE");
  const assets = await client.get(p2(projectId) + "/assets");
  const images = [];
  for (const name3 of names) images.push(await loadAsset(client, projectId, name3, assets));
  const form = new FormData();
  form.append("model", model);
  for (const [key, value] of Object.entries(fields)) form.append(key, String(value));
  for (const image of images) form.append(images.length === 1 ? "image" : "image[]", new Blob([image.data], { type: image.kind.mediaType }), image.name);
  if (str(args.mask)) {
    const mask = await loadAsset(client, projectId, str(args.mask), assets);
    form.append("mask", new Blob([mask.data], { type: mask.kind.mediaType }), mask.name);
  }
  return { form, sourceNames: names };
}
async function execute(client, ctx, args, env = process.env) {
  const action = args.action === "edit" ? "edit" : args.action === "generate" || args.action === void 0 ? "generate" : null;
  if (!action) throw new Error("action \u5FC5\u987B\u662F generate \u6216 edit");
  const config = await resolveSettings(client, args, env);
  const fields = commonFields(args);
  const headers = { Authorization: "Bearer " + config.apiKey };
  let sourceNames = [];
  let init;
  if (action === "generate") {
    init = { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ model: config.model, ...fields }) };
  } else {
    const edited = await editBody(client, ctx.projectId, args, fields, config.model);
    sourceNames = edited.sourceNames;
    init = { method: "POST", headers, body: edited.form };
  }
  const response = await request(config.baseUrl + (action === "edit" ? "/images/edits" : "/images/generations"), init, config.timeoutMs);
  const result = await responseJson(response);
  if (!result.data.length) throw new Error("\u56FE\u50CF\u63A5\u53E3\u6CA1\u6709\u8FD4\u56DE\u56FE\u7247");
  const imported = [];
  let preview;
  for (let i = 0; i < result.data.length; i++) {
    const item = result.data[i];
    let raw;
    if (str(item?.b64_json)) raw = { data: Buffer.from(item.b64_json, "base64"), mediaType: "" };
    else if (str(item?.url)) raw = await download(item.url, config.timeoutMs);
    else throw new Error("\u56FE\u50CF\u7ED3\u679C\u7F3A\u5C11 b64_json \u6216 url");
    if (!raw.data.length || raw.data.length > MAX_IMAGE_BYTES) throw new Error("\u56FE\u50CF\u7ED3\u679C\u4E3A\u7A7A\u6216\u8D85\u8FC7 24MB \u4E0A\u9650");
    const kind = sniffImage(raw.data);
    const name3 = outputName(str(args.name), action, i, result.data.length, kind.ext);
    const asset = await client.post(p2(ctx.projectId) + "/assets/base64", { base64: raw.data.toString("base64"), name: name3 }, { timeoutMs: 12e4 });
    imported.push(asset);
    if (!preview) preview = { data: raw.data, mediaType: kind.mediaType };
  }
  const names = imported.map((a) => a.name);
  const revisedPrompts = result.data.map((x) => str(x?.revised_prompt)).filter(Boolean);
  const text = (action === "edit" ? "\u5DF2\u6539\u9020\u300C" + sourceNames.join("\u3001") + "\u300D" : "\u5DF2\u751F\u6210\u56FE\u7247") + "\u5E76\u5BFC\u5165 " + imported.length + " \u4E2A\u7D20\u6750\uFF1A" + names.map((n) => "\u300C" + n + "\u300D").join("\u3001") + "\n\u53EF\u7528 addClip/addOverlay \u7684 src \u4F7F\u7528\u8FD9\u4E9B\u6587\u4EF6\u540D\uFF1B\u539F\u7D20\u6750\u672A\u88AB\u8986\u76D6\u3002" + (revisedPrompts.length ? "\n\u6A21\u578B\u6539\u5199\u63D0\u793A\u8BCD\uFF1A" + revisedPrompts.join(" / ") : "");
  return {
    value: { action, model: config.model, assets: imported, name: names[0], names, revisedPrompts },
    text,
    image: preview
  };
}
var IMAGE_TOOL = {
  name: "djian_image",
  description: '\u8C03\u7528 OpenAI \u517C\u5BB9\u4E2D\u8F6C\u7AD9\u7684\u56FE\u50CF\u6A21\u578B\u751F\u6210\u6216\u6539\u9020\u56FE\u7247\uFF0C\u5E76\u81EA\u52A8\u5BFC\u5165\u5F53\u524D\u9879\u76EE\u7D20\u6750\u5E93\u3002action:"generate" \u6587\u751F\u56FE\uFF1Baction:"edit" \u7528 image/images \u6307\u5B9A\u7684\u9879\u76EE\u56FE\u7247\u505A\u53C2\u8003\u6539\u9020\uFF0C\u53EF\u53E6\u4F20 mask\u3002\u652F\u6301 size\u3001quality\u3001n(1\u20134)\u3001outputFormat\uFF1Bmodel \u53EF\u8986\u76D6\u9ED8\u8BA4\u6A21\u578B\u3002\u8FD4\u56DE\u5B9E\u9645\u7D20\u6750\u6587\u4EF6\u540D\u4E0E\u9884\u89C8\uFF0C\u518D\u7528 addClip/addOverlay \u653E\u5165\u65F6\u95F4\u7EBF\u3002\u5BC6\u94A5\u7531\u7528\u6237\u5728 D\u526A \u9762\u677F\u300C\u7D20\u6750 \u2192 AI \u751F\u56FE\u8BBE\u7F6E\u300D\u6216 DJIAN_IMAGE_* \u73AF\u5883\u53D8\u91CF\u914D\u7F6E\uFF1B\u672A\u914D\u7F6E\u65F6\u5F15\u5BFC\u7528\u6237\u6253\u5F00\u9762\u677F\u8BBE\u7F6E\uFF0C\u4E0D\u8981\u7D22\u8981\u6216\u4F20\u5165\u5BC6\u94A5\u3002',
  parameters: {
    type: "object",
    properties: {
      action: { type: "string", enum: ["generate", "edit"] },
      prompt: { type: "string", description: "\u753B\u9762\u6216\u6539\u9020\u8981\u6C42\uFF1B\u6539\u9020\u65F6\u8BF4\u660E\u8981\u4FDD\u7559\u548C\u8981\u6539\u53D8\u7684\u90E8\u5206" },
      image: { type: "string", description: "edit\uFF1A\u4E00\u5F20\u53C2\u8003\u56FE\u7684\u9879\u76EE\u7D20\u6750\u6587\u4EF6\u540D" },
      images: { type: "array", items: { type: "string" }, maxItems: 4, description: "edit\uFF1A\u6700\u591A 4 \u5F20\u53C2\u8003\u56FE\u7684\u9879\u76EE\u7D20\u6750\u6587\u4EF6\u540D" },
      mask: { type: "string", description: "edit\uFF1A\u53EF\u9009\u8499\u7248\u56FE\u7247\u7684\u9879\u76EE\u7D20\u6750\u6587\u4EF6\u540D" },
      model: { type: "string", description: "\u53EF\u9009\uFF0C\u8986\u76D6\u9ED8\u8BA4\u56FE\u50CF\u6A21\u578B\u540D" },
      size: { type: "string", description: "auto \u6216 \u5BBDx\u9AD8\uFF0C\u5982 1024x1024\u30011536x1024\u30011024x1536" },
      quality: { type: "string", enum: ["auto", "low", "medium", "high", "standard", "hd"] },
      outputFormat: { type: "string", enum: ["png", "jpeg", "webp"] },
      n: { type: "integer", minimum: 1, maximum: 4 },
      name: { type: "string", description: "\u4FDD\u5B58\u6587\u4EF6\u540D\uFF08\u53EF\u7701\u7565\u6269\u5C55\u540D\uFF09\uFF1B\u591A\u56FE\u4F1A\u81EA\u52A8\u52A0\u5E8F\u53F7\uFF0C\u91CD\u540D\u81EA\u52A8\u6539\u540D" }
    },
    required: ["action", "prompt"]
  },
  execute
};

// packages/host-bridge/lib/workflow.js
var p3 = (pid) => "/api/p/" + encodeURIComponent(pid);
var str2 = (v) => typeof v === "string" && v.trim() ? v.trim() : void 0;
var STYLE_TOOL = {
  name: "djian_style",
  description: '\u8BFB\u53D6\u6216\u7EF4\u62A4\u5F53\u524D\u9879\u76EE\u7684\u957F\u671F\u98CE\u683C\u5361\u3002action:"show" \u67E5\u770B\uFF1Baction:"set" \u66F4\u65B0\u4F20\u5165\u5B57\u6BB5\uFF08\u672A\u4F20\u5B57\u6BB5\u4FDD\u6301\u4E0D\u53D8\uFF09\uFF1Baction:"clear" \u6E05\u7A7A\u3002\u98CE\u683C\u5361\u4F1A\u5728\u6BCF\u4E2A\u65B0\u5BF9\u8BDD\u8F6E\u6B21\u81EA\u52A8\u6CE8\u5165\uFF0C\u907F\u514D\u957F\u4E0A\u4E0B\u6587\u540E\u914D\u8272\u3001\u6392\u7248\u548C\u52A8\u6548\u6F02\u79FB\u3002\u7528\u6237\u8BA4\u53EF\u4E00\u79CD\u98CE\u683C\u540E\u53CA\u65F6\u4FDD\u5B58\uFF1B\u4E0D\u8981\u6BCF\u8F6E\u91CD\u5199\u3002',
  parameters: {
    type: "object",
    properties: {
      action: { type: "string", enum: ["show", "set", "clear"] },
      audience: { type: "string", maxLength: 240, description: "\u76EE\u6807\u53D7\u4F17" },
      platform: { type: "string", maxLength: 240, description: "\u53D1\u5E03\u5E73\u53F0\u4E0E\u5C4F\u5E55" },
      mood: { type: "string", maxLength: 240, description: "\u60C5\u7EEA\u4E0E\u8868\u8FBE\u6C14\u8D28" },
      density: { type: "string", enum: ["sparse", "balanced", "dense"] },
      focalPoint: { type: "string", maxLength: 240, description: "\u6BCF\u4E2A\u573A\u666F\u4F18\u5148\u7A81\u51FA\u4EC0\u4E48" },
      typeHierarchy: { type: "string", maxLength: 240, description: "\u6807\u9898\u3001\u6B63\u6587\u3001\u6CE8\u91CA\u7684\u5C42\u7EA7\u89C4\u5219" },
      motionRules: { type: "string", maxLength: 240, description: "\u52A8\u6548\u4E3B\u6B21\u3001\u65F6\u957F\u548C\u505C\u7559\u89C4\u5219" },
      designStyle: { type: "string", description: "\u4ECE djian-style \u6280\u80FD\u9009\u5B9A\u7684 MG \u98CE\u683C\u540D\u79F0\u6216 id" },
      brief: { type: "string", description: "\u4E00\u53E5\u8BDD\u98CE\u683C\u5B9A\u4F4D\uFF0C\u6700\u591A 240 \u5B57" },
      background: { type: "string", description: "\u80CC\u666F\u8272\uFF0C\u5982 #0B0D12" },
      text: { type: "string", description: "\u6B63\u6587\u989C\u8272" },
      accent: { type: "string", description: "\u4E3B\u5F3A\u8C03\u8272" },
      secondary: { type: "string", description: "\u53EF\u9009\u8F85\u52A9\u5F3A\u8C03\u8272" },
      fontFamily: { type: "string", description: "\u5B57\u4F53 id\uFF0C\u5982 sans" },
      titleSize: { type: "number", minimum: 8, maximum: 400 },
      bodySize: { type: "number", minimum: 6, maximum: 300 },
      margin: { type: "number", minimum: 0, maximum: 0.3, description: "\u5B89\u5168\u8FB9\u8DDD\u6BD4\u4F8B\uFF0C0.08 = 8%" },
      maxColors: { type: "integer", minimum: 1, maximum: 6 },
      maxAnimations: { type: "integer", minimum: 0, maximum: 4 },
      rules: { type: "array", items: { type: "string" }, maxItems: 8, description: "\u6700\u591A 8 \u6761\u660E\u786E\u3001\u53EF\u68C0\u67E5\u7684\u89C4\u5219\uFF1B\u6574\u4F53\u66FF\u6362\u65E7 rules" }
    }
  },
  async execute(client, ctx, args) {
    const action = args.action ?? "show";
    if (action === "clear") {
      await client.request("DELETE", p3(ctx.projectId) + "/style");
      return { value: { style: null }, text: "\u5DF2\u6E05\u7A7A\u9879\u76EE\u98CE\u683C\u5361\uFF1B\u63A5\u4E0B\u6765\u4EE5\u7528\u6237\u5F53\u524D\u660E\u786E\u8981\u6C42\u4E3A\u51C6" };
    }
    if (action === "set") {
      const { action: _, ...patch } = args;
      if (!Object.keys(patch).length) throw new Error("set \u81F3\u5C11\u9700\u8981\u4E00\u9879\u98CE\u683C\u5B57\u6BB5");
      const r2 = await client.request("PUT", p3(ctx.projectId) + "/style", { body: { patch } });
      return { value: r2, text: "\u5DF2\u4FDD\u5B58\u9879\u76EE\u98CE\u683C\u5361\uFF0C\u540E\u7EED\u6BCF\u4E2A\u65B0\u5BF9\u8BDD\u8F6E\u6B21\u90FD\u4F1A\u7A33\u5B9A\u9075\u5FAA\uFF1A\n" + r2.text };
    }
    if (action !== "show") throw new Error("action \u5FC5\u987B\u662F show/set/clear");
    const r = await client.get(p3(ctx.projectId) + "/style");
    return { value: r, text: r.text ?? '\u5C1A\u672A\u8BBE\u7F6E\u9879\u76EE\u98CE\u683C\u5361\u3002\u7528\u6237\u8BA4\u53EF\u4E00\u79CD\u98CE\u683C\u540E\uFF0C\u7528 action:"set" \u4FDD\u5B58\u6838\u5FC3\u914D\u8272\u3001\u5B57\u53F7\u3001\u8FB9\u8DDD\u548C\u52A8\u6548\u7EA6\u675F\uFF0C\u4FDD\u6301\u7B80\u77ED\u3002' };
  }
};
var HANDOFF_TOOL = {
  name: "djian_handoff",
  description: "\u751F\u6210\u53EF\u7C98\u8D34\u5230\u65B0\u4F1A\u8BDD\u7684\u8F7B\u91CF\u63A5\u529B\u6458\u8981\uFF1A\u5F53\u524D\u4EFB\u52A1/\u8303\u56F4\u3001\u957F\u671F\u98CE\u683C\u5361\u3001\u65F6\u95F4\u7EBF\u5927\u7EB2\u3001\u7528\u6237\u5F53\u524D\u9009\u4E2D\u4E0E\u64AD\u653E\u5934\u3001\u6700\u8FD1\u68C0\u67E5\u70B9\u3002\u4E0A\u4E0B\u6587\u53D8\u957F\u6216\u5F00\u59CB\u65B0\u955C\u5934/\u9875\u9762\u65F6\u4F7F\u7528\uFF1B\u4E0D\u8981\u8F6C\u53D1\u6574\u6BB5\u804A\u5929\u3002task \u5199\u4E0B\u4E00\u6B65\uFF0Cscope \u9650\u5236\u53EA\u6539\u54EA\u4E2A\u955C\u5934/\u9875\u9762\u3002",
  parameters: {
    type: "object",
    properties: {
      task: { type: "string", description: "\u65B0\u4F1A\u8BDD\u8981\u5B8C\u6210\u7684\u4E00\u4EF6\u4E8B" },
      scope: { type: "string", description: "\u5141\u8BB8\u4FEE\u6539\u7684\u8303\u56F4\uFF0C\u5982\u201C\u53EA\u6539\u7B2C3\u9875\uFF0C\u4E0D\u52A8\u5176\u4ED6\u9875\u9762\u201D" },
      includeTimeline: { type: "boolean", description: "\u662F\u5426\u9644\u5F53\u524D\u65F6\u95F4\u7EBF\u5927\u7EB2\uFF0C\u9ED8\u8BA4 true" }
    }
  },
  async execute(client, ctx, args) {
    const base = p3(ctx.projectId);
    const [{ rev, timeline }, style, presence, history] = await Promise.all([
      client.get(base + "/timeline"),
      client.get(base + "/style"),
      client.get(base + "/presence").catch(() => ({ user: null })),
      client.get(base + "/history").catch(() => ({ snapshots: [] }))
    ]);
    const lines = ["--- D\u526A\u65B0\u4F1A\u8BDD\u63A5\u529B\uFF08\u7C98\u8D34\u4E3A\u65B0\u4F1A\u8BDD\u7B2C\u4E00\u6761\u6D88\u606F\uFF09---"];
    lines.push("\u4E0B\u4E00\u6B65\u4EFB\u52A1\uFF1A" + (str2(args.task) ?? "\u5EF6\u7EED\u5F53\u524D\u9879\u76EE\uFF0C\u5148\u786E\u8BA4\u72B6\u6001\u518D\u5904\u7406\u7528\u6237\u4E0B\u4E00\u6B65\u8981\u6C42"));
    lines.push("\u4FEE\u6539\u8303\u56F4\uFF1A" + (str2(args.scope) ?? "\u53EA\u5904\u7406\u7528\u6237\u660E\u786E\u8981\u6C42\u7684\u5BF9\u8C61\uFF0C\u4E0D\u505A\u5168\u9879\u76EE\u91CD\u505A"));
    lines.push("\u9879\u76EE\u4F1A\u7531 djian_* \u5DE5\u5177\u81EA\u52A8\u7ED1\u5B9A\u3002\u5148\u8BFB\u53D6 djian_timeline \u6838\u5BF9\u6700\u65B0 rev\uFF1B\u4E0B\u9762\u7684\u6458\u8981\u4E0D\u662F\u53EF\u7F16\u8F91\u7684 JSON\u3002");
    if (style.text) lines.push(style.text);
    else lines.push("\u9879\u76EE\u5C1A\u672A\u8BBE\u7F6E\u98CE\u683C\u5361\uFF1B\u4FDD\u6301\u73B0\u6709\u753B\u9762\u7684\u914D\u8272\u4E0E\u6392\u7248\uFF0C\u4E0D\u64C5\u81EA\u6362\u98CE\u683C\u3002");
    const user = presence?.user;
    if (user) {
      const selected = (user.selection ?? []).map((s2) => s2.id + (s2.label ? "\u300C" + s2.label + "\u300D" : "")).join("\u3001");
      lines.push("\u7528\u6237\u5F53\u524D\uFF1A\u64AD\u653E\u5934 " + Number(user.playhead ?? 0).toFixed(2) + "s" + (selected ? "\uFF1B\u9009\u4E2D " + selected : ""));
    }
    if (history.snapshots?.length) lines.push("\u6700\u8FD1\u68C0\u67E5\u70B9\uFF1A" + history.snapshots.slice(0, 3).map((s2) => s2.id + "\u300C" + s2.label + "\u300Drev " + s2.rev).join("\uFF1B") + "\u3002\u53EA\u6709\u7528\u6237\u660E\u786E\u8981\u6C42\u56DE\u9000\u65F6\u624D\u6062\u590D\u3002");
    if (args.includeTimeline !== false) lines.push("\u5F53\u524D\u65F6\u95F4\u7EBF\u5927\u7EB2\uFF08rev " + rev + "\uFF09\uFF1A\n" + outline(timeline, { name: ctx.projectName, rev }));
    lines.push("\u534F\u4F5C\u7EAA\u5F8B\uFF1A\u4E00\u6B21\u53EA\u5B8C\u6210\u4E0A\u8FF0\u4EFB\u52A1\uFF1B\u4E0D\u91CD\u505A\u5DF2\u786E\u8BA4\u90E8\u5206\uFF1B\u4E0D\u4E3A\u4E86\u201C\u66F4\u4E30\u5BCC\u201D\u589E\u52A0\u989C\u8272\u3001\u5143\u7D20\u6216\u52A8\u6548\uFF1B\u4FEE\u6539\u540E\u53D6\u5E27\u68C0\u67E5\u6EA2\u51FA\u3001\u5BF9\u9F50\u3001\u7559\u767D\u3001\u5BF9\u6BD4\u5EA6\u3002\u6EE1\u610F\u540E\u4FDD\u5B58\u68C0\u67E5\u70B9\uFF0C\u957F\u5BF9\u8BDD\u518D\u6B21\u53D8\u957F\u65F6\u91CD\u65B0\u751F\u6210\u672C\u6458\u8981\u3002");
    lines.push("--- \u63A5\u529B\u7ED3\u675F ---");
    const handoff = lines.join("\n\n");
    return { value: { rev, style: style.style, handoff }, text: handoff };
  }
};
var CHECKPOINT_TOOL = {
  name: "djian_checkpoint",
  description: '\u7BA1\u7406\u53EF\u56DE\u9000\u7684\u5B8C\u6574\u65F6\u95F4\u7EBF\u68C0\u67E5\u70B9\u3002action:"save" \u5728\u7528\u6237\u8BA4\u53EF\u7248\u672C\u6216\u5927\u6539\u524D\u4FDD\u5B58\uFF1Baction:"list" \u67E5\u770B\uFF1Baction:"restore" \u4EC5\u5728\u7528\u6237\u660E\u786E\u8981\u6C42\u56DE\u9000\u65F6\u6309 id \u6062\u590D\uFF08\u6062\u590D\u524D\u4F1A\u81EA\u52A8\u518D\u7559\u4E00\u4E2A\u5FEB\u7167\uFF09\u3002\u4E0D\u8981\u56E0 AI \u81EA\u5DF1\u4E0D\u6EE1\u610F\u5C31\u8986\u76D6\u6216\u56DE\u9000\u7528\u6237\u7248\u672C\u3002',
  parameters: {
    type: "object",
    properties: {
      action: { type: "string", enum: ["save", "list", "restore"] },
      label: { type: "string", description: "save\uFF1A\u7248\u672C\u540D\uFF0C\u5982\u201C\u7B2C3\u9875\u786E\u8BA4\u7248\u201D" },
      id: { type: "string", description: "restore\uFF1A\u68C0\u67E5\u70B9 id" }
    },
    required: ["action"]
  },
  async execute(client, ctx, args) {
    const base = p3(ctx.projectId) + "/history";
    if (args.action === "save") {
      const label = str2(args.label) ?? "AI \u9636\u6BB5\u786E\u8BA4\u7248";
      const r2 = await client.post(base, { label, actor: "ai" });
      return { value: r2, text: "\u5DF2\u4FDD\u5B58\u68C0\u67E5\u70B9 " + r2.id + "\u300C" + label + "\u300D\u3002\u540E\u7EED\u5927\u6539\u53EF\u56DE\u5230\u8FD9\u4E2A\u7248\u672C\u3002" };
    }
    if (args.action === "restore") {
      if (!str2(args.id)) throw new Error("restore \u9700\u8981\u68C0\u67E5\u70B9 id");
      const r2 = await client.post(base + "/" + encodeURIComponent(args.id) + "/restore", { actor: "ai", clientId: ctx.clientId });
      ctx.observe(r2.rev, r2.changed);
      return { value: { rev: r2.rev, changed: r2.changed }, text: "\u5DF2\u6062\u590D\u68C0\u67E5\u70B9 " + args.id + "\uFF08rev " + r2.rev + "\uFF09\uFF1B\u6062\u590D\u524D\u72B6\u6001\u4E5F\u5DF2\u81EA\u52A8\u7559\u6863" };
    }
    if (args.action !== "list") throw new Error("action \u5FC5\u987B\u662F save/list/restore");
    const r = await client.get(base);
    return { value: r, text: r.snapshots.length ? r.snapshots.slice(0, 20).map((s2) => s2.id + " \xB7 " + s2.label + " \xB7 rev " + s2.rev + " \xB7 " + s2.at).join("\n") : "\u8FD8\u6CA1\u6709\u68C0\u67E5\u70B9" };
  }
};
var WORKFLOW_TOOLS = [STYLE_TOOL, HANDOFF_TOOL, CHECKPOINT_TOOL];

// packages/host-bridge/lib/tools.js
var str3 = (v) => typeof v === "string" ? v : void 0;
var p4 = (pid) => "/api/p/" + encodeURIComponent(pid);
function receiptLines(result) {
  const lines = [];
  for (const r of result.receipts ?? []) {
    if (r.status === "applied") continue;
    const what = "#" + (r.index + 1) + " " + r.op;
    if (r.status === "rejected") lines.push("\u2717 " + what + " \u88AB\u62D2\u7EDD\uFF1A" + r.reason);
    else if (r.status === "ignored") lines.push("\xB7 " + what + " \u672A\u751F\u6548\uFF1A" + (r.warnings ?? [r.reason]).join("\uFF1B"));
    else lines.push("\u25B3 " + what + " \u90E8\u5206\u751F\u6548\uFF1A" + (r.warnings ?? []).join("\uFF1B"));
  }
  return lines;
}
var TOOLS = [
  ...AI_TOOLS,
  ...DESIGN_TOOLS,
  ...DELIVERY_TOOLS,
  ...PROJECT_TOOLS,
  {
    name: "djian_timeline",
    description: '\u8BFB\u53D6\u5F53\u524D\u4F1A\u8BDD\u526A\u8F91\u9879\u76EE\u7684\u65F6\u95F4\u7EBF\u3002\u9ED8\u8BA4\u8FD4\u56DE\u7CBE\u7B80\u5927\u7EB2\uFF08\u542B\u6BCF\u4E2A\u7247\u6BB5/\u5B57\u5E55/\u8F68\u9053\u7684 id\u3001\u65F6\u95F4\u533A\u95F4\u4E0E\u6548\u679C\uFF09\uFF0Cdetail:"full" \u8FD4\u56DE\u5B8C\u6574 JSON\u3002\u4FEE\u6539\u524D\u3001\u6216\u4E8B\u4EF6\u63D0\u793A\u7528\u6237\u6539\u8FC7\u4E4B\u540E\u8C03\u7528\uFF1Bid \u4E00\u5F8B\u4EE5\u8FD9\u91CC\u4E3A\u51C6\u3002',
    parameters: { type: "object", properties: { detail: { type: "string", enum: ["outline", "full"] }, assets: { type: "boolean", description: "\u540C\u65F6\u5217\u51FA\u7D20\u6750\u5E93" } } },
    async execute(client, ctx, args) {
      const [{ rev, timeline, readOnly }, assets] = await Promise.all([
        client.get(p4(ctx.projectId) + "/timeline"),
        args.assets ? client.get(p4(ctx.projectId) + "/assets") : Promise.resolve(null)
      ]);
      ctx.observe(rev);
      const text = [
        readOnly ? "\u26A0 \u9879\u76EE\u53EA\u8BFB\uFF1A" + readOnly : "",
        args.detail === "full" ? JSON.stringify(timeline) : outline(timeline, { name: ctx.projectName, rev }),
        assets ? "\u7D20\u6750\u5E93\uFF1A" + (assets.assets.map((a) => a.name + "(" + a.type + (a.duration ? " " + a.duration + "s" : "") + (a.width ? " " + a.width + "\xD7" + a.height : "") + ")").join("\u3001") || "\u7A7A") : ""
      ].filter(Boolean).join("\n\n");
      return { value: { rev, canvas: timeline.meta, ...args.detail === "full" ? { timeline } : {}, ...assets ? { assets: assets.assets.map(({ name: name3, type, duration, width, height }) => ({ name: name3, type, duration, width, height })) } : {} }, text };
    }
  },
  ...WORKFLOW_TOOLS,
  { name: "djian_check", description: "\u68C0\u67E5\u5F53\u524D\u9879\u76EE\uFF1A\u7F3A\u5931\u7D20\u6750\u3001\u6E90\u8303\u56F4\u3001\u6587\u5B57\u8D8A\u754C\u3001\u9605\u8BFB\u901F\u5EA6\u3001\u5BF9\u6BD4\u5EA6\u3001\u91CD\u53E0\u4E0E\u52A8\u753B\u7F16\u6392\u3002\u8FD4\u56DE\u53EF\u5B9A\u4F4D\u7684\u95EE\u9898\uFF1B\u9759\u6001\u4F30\u7B97\u4E0D\u4EE3\u8868\u6700\u7EC8\u50CF\u7D20\u6216\u54CD\u5EA6\u6D4B\u91CF\u3002", parameters: { type: "object", properties: {} }, async execute(client, ctx) {
    const result = await client.get(p4(ctx.projectId) + "/check");
    ctx.observe(result.rev);
    return { value: result, text: result.issues.length ? result.issues.map((i) => `${i.severity} @${i.time}s ${i.id ?? ""}: ${i.message}`).join("\n") : "\u672A\u53D1\u73B0\u9759\u6001\u89C4\u5219\u95EE\u9898" };
  } },
  {
    name: "djian_apply_ops",
    description: "\u6309\u987A\u5E8F\u5E94\u7528\u4E00\u6279\u64CD\u4F5C\uFF0C\u6BCF\u6761\u72EC\u7ACB\u56DE\u6267\u3002\u5148\u7528 djian_context \u83B7\u53D6\u76F8\u5173 id \u548C\u7EA6\u675F\uFF1B\u53C2\u6570\u4E0D\u660E\u65F6\u67E5 djian_operation\uFF1B\u8F83\u5927\u4FEE\u6539\u5148\u7528 djian_rehearse \u9884\u6F14\u3002\u4E0D\u786E\u5B9A\u6574\u4F53\u6548\u679C\u65F6\u5148\u9884\u6F14\u518D\u91C7\u7528\u3002\u65F6\u95F4\u4E3A\u79D2\uFF0Cx/y \u4E3A\u4E2D\u5FC3\u70B9\uFF0Cw/h \u4E3A\u753B\u5E03\u6BD4\u4F8B\u3002\u5DF2\u6709\u8BBE\u8BA1\u9501\u4E0D\u53EF\u7ED5\u8FC7\u3002\u5931\u8D25\u53EA\u8865\u5931\u8D25\u9879\u3002requestId \u5728\u540C\u4E00\u8BF7\u6C42\u91CD\u8BD5\u65F6\u590D\u7528\u3002",
    parameters: COMPACT_OPS_PARAMETERS,
    async execute(client, ctx, args) {
      if (!Array.isArray(args.ops) || !args.ops.length) throw new Error("ops \u5FC5\u987B\u662F\u975E\u7A7A\u6570\u7EC4");
      const baseRev = await ensureRevision(client, ctx);
      const result = await postEdit(client, p4(ctx.projectId) + "/ops", { ops: args.ops, actor: "ai", clientId: ctx.clientId, baseRev, batchId: args.requestId, conflictPolicy: args.conflictPolicy ?? "reject", label: str3(args.label) ?? null });
      ctx.observe(result.rev, result.changed);
      const lines = [
        result.summary?.length ? "\u5DF2\u5B8C\u6210\uFF08rev " + result.rev + "\uFF09\uFF1A\n- " + result.summary.join("\n- ") : "\u6CA1\u6709\u4EA7\u751F\u4EFB\u4F55\u53D8\u5316\uFF08rev " + result.rev + "\uFF09",
        ...receiptLines(result),
        ...result.conflicts?.length ? ["\u26A0 \u4EE5\u4E0B\u5BF9\u8C61\u5728\u4F60\u4E0A\u6B21\u8BFB\u53D6\u540E\u88AB\u7528\u6237\u6539\u8FC7\uFF08\u5DF2\u6309\u6700\u65B0\u72B6\u6001\u5E94\u7528\uFF0C\u8BF7\u786E\u8BA4\u6CA1\u6709\u8986\u76D6\u7528\u6237\u7684\u610F\u56FE\uFF09\uFF1A" + [...new Set(result.conflicts.map((c) => c.summary ?? c.key))].join("\uFF1B")] : []
      ];
      const created = (result.receipts ?? []).filter((r) => r.id && /^add|^split|^duplicate/.test(r.op)).map((r) => r.op + "\u2192" + (r.ids ?? [r.id]).join(","));
      if (created.length) lines.push("\u65B0 id\uFF1A" + created.join("\uFF1B"));
      return { value: { rev: result.rev, requestId: result.requestId, receipts: result.receipts, conflicts: result.conflicts }, text: lines.join("\n") };
    }
  },
  {
    name: "djian_changes",
    description: "\u67E5\u770B\u81EA\u67D0\u4E2A\u4FEE\u8BA2\u53F7\u4EE5\u6765\u7528\u6237\uFF08\u53CA\u64A4\u9500/\u6062\u590D\uFF09\u5BF9\u9879\u76EE\u505A\u7684\u4FEE\u6539\u3002\u901A\u5E38\u65E0\u9700\u4E3B\u52A8\u8C03\u7528\uFF1A\u6BCF\u4E00\u6B65\u5F00\u59CB\u65F6\u7CFB\u7EDF\u4F1A\u81EA\u52A8\u628A\u65B0\u4FEE\u6539\u4EE5 <editor-activity> \u544A\u8BC9\u4F60\uFF1B\u5F53\u63D0\u793A\u300C\u53E6\u6709 N \u9879\u4FEE\u6539\u300D\u65F6\u7528\u5B83\u67E5\u5168\u3002",
    parameters: { type: "object", properties: { since: { type: "integer", minimum: 0 }, include_ai: { type: "boolean" } } },
    async execute(client, ctx, args) {
      const since = Number.isInteger(args.since) ? args.since : 0;
      const r = await client.get(p4(ctx.projectId) + "/changes?since=" + since + "&limit=200" + (args.include_ai ? "" : "&actor=user,system"));
      const lines = r.events.map((e) => "rev " + e.rev + " " + e.at.slice(11, 19) + " " + (e.actor === "ai" ? "AI" : e.actor === "user" ? "\u7528\u6237" : "\u7CFB\u7EDF") + (e.label ? "\u300C" + e.label + "\u300D" : "") + "\uFF1A" + (e.summary ?? []).join("\uFF1B"));
      return { value: { rev: r.rev, events: r.events }, text: lines.length ? lines.join("\n") : "rev " + since + " \u4E4B\u540E\u6CA1\u6709" + (args.include_ai ? "" : "\u7528\u6237") + "\u4FEE\u6539\uFF08\u5F53\u524D rev " + r.rev + "\uFF09" };
    }
  },
  {
    name: "djian_frame",
    description: "\u67E5\u770B\u5408\u6210\u540E\u7684\u5B9E\u9645\u753B\u9762\uFF08\u4E0E\u5BFC\u51FA\u4E00\u81F4\uFF1A\u542B\u5B57\u5E55\u3001\u8F6C\u573A\u3001\u52A8\u753B\u3001\u753B\u4E2D\u753B\uFF09\u3002seconds \u53EF\u4F20\u4E00\u4E2A\u65F6\u95F4\u70B9\uFF0C\u6216 2\u201312 \u4E2A\u65F6\u95F4\u70B9\u62FC\u6210\u4E00\u5F20\u5E26\u65F6\u95F4\u6807\u7B7E\u7684\u8054\u7EDC\u56FE\uFF08\u4E00\u6B21\u6838\u5BF9\u591A\u5904\uFF09\u3002analyze:true \u9644\u5E26\u4EAE\u5EA6/\u4E3B\u8272/\u5E95\u90E8\u5B57\u5E55\u533A\u7EDF\u8BA1\uFF0C\u9002\u5408\u65E0\u6CD5\u770B\u56FE\u7684\u6A21\u578B\uFF1BactiveTextLayers \u53EA\u8868\u793A\u65F6\u95F4\u547D\u4E2D\uFF0C\u4E0D\u4FDD\u8BC1\u50CF\u7D20\u53EF\u89C1\u3002",
    parameters: { type: "object", properties: { seconds: { oneOf: [{ type: "number", minimum: 0 }, { type: "array", items: { type: "number", minimum: 0 }, minItems: 1, maxItems: 12 }] }, analyze: { type: "boolean" } }, required: ["seconds"] },
    async execute(client, ctx, args) {
      const r = await client.post(p4(ctx.projectId) + "/frame", { seconds: args.seconds, analyze: Boolean(args.analyze), maxSize: 768 }, { timeoutMs: 18e4 });
      const frames = r.frames.map((f) => "#" + f.frame + " @" + f.seconds + "s \u6587\u5B57\u5C42\uFF1A" + (f.activeTextLayers.map((l) => l.id + "\u300C" + l.text + "\u300D").join("\u3001") || "\u65E0"));
      const text = [(r.sheet ? "\u8054\u7EDC\u56FE " : "\u753B\u9762 ") + r.width + "\xD7" + r.height, ...frames, r.stats ? "\u753B\u9762\u7EDF\u8BA1\uFF1A" + JSON.stringify(r.stats) : ""].filter(Boolean).join("\n");
      return { value: { width: r.width, height: r.height, sheet: r.sheet, frames: r.frames, stats: r.stats }, text, image: { data: Buffer.from(r.imageBase64, "base64"), mediaType: r.mime } };
    }
  },
  {
    name: "djian_assets",
    description: "\u5217\u51FA\u5F53\u524D\u9879\u76EE\u7D20\u6750\u5E93\uFF08\u6587\u4EF6\u540D/\u7C7B\u578B/\u65F6\u957F/\u5206\u8FA8\u7387/\u88AB\u5F15\u7528\u6B21\u6570\uFF09\u3002addClip/addAudio \u7684 src \u53EA\u80FD\u7528\u8FD9\u91CC\u7684\u6587\u4EF6\u540D\u3002",
    parameters: { type: "object", properties: {} },
    async execute(client, ctx) {
      const r = await client.get(p4(ctx.projectId) + "/assets");
      const text = r.assets.length ? r.assets.map((a) => a.name + " \xB7 " + a.type + (a.duration ? " \xB7 " + a.duration + "s" : "") + (a.width ? " \xB7 " + a.width + "\xD7" + a.height : "") + (a.usage ? " \xB7 \u5DF2\u7528 " + a.usage + " \u5904" : "")).join("\n") : "\u7D20\u6750\u5E93\u662F\u7A7A\u7684";
      return { value: { assetsDir: r.assetsDir, assets: r.assets.map(({ name: name3, type, duration, width, height, usage }) => ({ name: name3, type, duration, width, height, usage })) }, text: text + "\n\u7D20\u6750\u76EE\u5F55\uFF1A" + r.assetsDir };
    }
  },
  {
    name: "djian_import_asset",
    description: "\u628A\u672C\u5730\u6587\u4EF6\uFF08\u4F60\u751F\u6210\u6216\u7528\u6237\u63D0\u4F9B\u7684\u89C6\u9891/\u56FE\u7247/\u97F3\u9891\uFF09\u5BFC\u5165\u5F53\u524D\u9879\u76EE\u7D20\u6750\u5E93\u3002\u4F18\u5148\u4F20\u672C\u5730\u7EDD\u5BF9\u8DEF\u5F84 path\uFF1B\u5C0F\u6587\u4EF6\u4E5F\u53EF\u4F20 base64+name\u3002\u91CD\u540D\u4F1A\u81EA\u52A8\u6539\u540D\u2014\u2014\u4E4B\u540E\u4E00\u5F8B\u4F7F\u7528\u8FD4\u56DE\u7684\u5B9E\u9645\u6587\u4EF6\u540D\u3002\u4E0D\u8981\u81EA\u5DF1\u590D\u5236\u6587\u4EF6\u5230\u7D20\u6750\u76EE\u5F55\u3002",
    parameters: { type: "object", properties: { path: { type: "string", description: "\u672C\u5730\u6587\u4EF6\u7EDD\u5BF9\u8DEF\u5F84" }, base64: { type: "string" }, name: { type: "string", description: "\u4FDD\u5B58\u7684\u6587\u4EF6\u540D\uFF08base64 \u65F6\u5FC5\u586B\uFF0C\u9700\u5E26\u6269\u5C55\u540D\uFF09" } } },
    async execute(client, ctx, args) {
      const r = args.path ? await client.post(p4(ctx.projectId) + "/assets/import", { path: args.path, name: str3(args.name) }, { timeoutMs: 12e4 }) : await client.post(p4(ctx.projectId) + "/assets/base64", { base64: args.base64, name: args.name }, { timeoutMs: 12e4 });
      return { value: r, text: "\u5DF2\u5BFC\u5165\u300C" + r.name + "\u300D\uFF08" + r.type + (r.duration ? "\uFF0C" + r.duration + "s" : "") + (r.width ? "\uFF0C" + r.width + "\xD7" + r.height : "") + "\uFF09" };
    }
  },
  IMAGE_TOOL,
  {
    name: "djian_search_media",
    description: "\u5728 Openverse\uFF08CC \u6388\u6743\u7684\u56FE\u7247/\u97F3\u9891\u805A\u5408\u5E93\uFF0C\u53EF\u5546\u7528\u9700\u770B\u5177\u4F53\u8BB8\u53EF\uFF09\u641C\u7D22\u7D20\u6750\u3002\u82F1\u6587\u5173\u952E\u8BCD\u6548\u679C\u66F4\u597D\u3002\u7ED3\u679C\u7528 djian_download_media \u4E0B\u8F7D\u8FDB\u7D20\u6750\u5E93\u3002",
    parameters: { type: "object", properties: { query: { type: "string" }, type: { type: "string", enum: ["image", "audio"] }, page: { type: "integer", minimum: 1 } }, required: ["query"] },
    async execute(client, ctx, args) {
      const r = await client.get("/api/library/search?q=" + encodeURIComponent(args.query) + "&type=" + (args.type === "audio" ? "audio" : "image") + "&page=" + (args.page ?? 1), { timeoutMs: 2e4 });
      const text = r.items.length ? r.items.map((x, i) => i + 1 + ". " + x.title + " \xB7 " + x.license + (x.duration ? " \xB7 " + x.duration + "s" : "") + (x.creator ? " \xB7 by " + x.creator : "") + "\n   " + x.url).join("\n") : "\u6CA1\u6709\u7ED3\u679C\uFF0C\u6362\u4E2A\u5173\u952E\u8BCD\u8BD5\u8BD5";
      return { value: r, text: "\u5171 " + r.total + " \u6761\uFF0C\u7B2C " + r.page + " \u9875\uFF1A\n" + text };
    }
  },
  {
    name: "djian_download_media",
    description: "\u628A djian_search_media \u627E\u5230\u7684\u7D20\u6750\u4E0B\u8F7D\u8FDB\u5F53\u524D\u9879\u76EE\u7D20\u6750\u5E93\uFF08\u4F1A\u8BB0\u5F55\u4F5C\u8005\u4E0E\u8BB8\u53EF\uFF09\u3002\u8FD4\u56DE\u5B9E\u9645\u6587\u4EF6\u540D\u3002",
    parameters: { type: "object", properties: { url: { type: "string" }, name: { type: "string" }, kind: { type: "string", enum: ["image", "audio"] }, title: { type: "string" }, license: { type: "string" }, creator: { type: "string" } }, required: ["url"] },
    async execute(client, ctx, args) {
      const r = await client.post(p4(ctx.projectId) + "/library/import", args, { timeoutMs: 12e4 });
      return { value: r, text: "\u5DF2\u4E0B\u8F7D\u4E3A\u300C" + r.name + "\u300D\uFF08" + r.type + (r.duration ? "\uFF0C" + r.duration + "s" : "") + "\uFF09" };
    }
  },
  {
    name: "djian_catalog",
    description: "\u67E5\u8BE2\u53EF\u7528\u7684\u5E7B\u706F\u7247\u8D44\u6E90\uFF1Aicons \u5185\u7F6E\u56FE\u6807\uFF08\u53EF\u6309 keyword \u8FC7\u6EE4\uFF0C\u4E2D\u6587\u540D\u6216\u82F1\u6587\u540D\uFF09\u3001shapes \u5F62\u72B6\u3001charts \u56FE\u8868\u3001templates \u5E7B\u706F\u7247\u6A21\u677F\u3001themes \u914D\u8272\u4E3B\u9898\u3001presets \u52A8\u753B\u9884\u8BBE\uFF08\u542B 3D\u3001\u7269\u7406\u5F39\u7C27\uFF09\u3001transitions \u8F6C\u573A\u3001fonts \u5B57\u4F53\u3002\u505A PPT \u5F0F\u753B\u9762\u524D\u5148\u67E5\u8FD9\u91CC\uFF0C\u7528\u539F\u751F\u5143\u7D20\u800C\u4E0D\u662F\u751F\u6210\u56FE\u7247\u3002",
    parameters: { type: "object", properties: { what: { type: "string", enum: ["icons", "shapes", "charts", "templates", "themes", "presets", "transitions", "fonts", "all"] }, keyword: { type: "string", description: "\u8FC7\u6EE4\u56FE\u6807\uFF1A\u5982 \u201C\u6570\u636E\u201D\u201Crocket\u201D\u201C\u7BAD\u5934\u201D" } }, required: ["what"] },
    async execute(client, ctx, args) {
      const c = await client.get("/api/catalog", { timeoutMs: 1e4 });
      const kw = str3(args.keyword)?.trim().toLowerCase();
      const parts = [];
      const want = (k) => args.what === k || args.what === "all";
      if (want("icons")) {
        const icons = kw ? c.icons.filter((i) => i.name.includes(kw) || i.label.includes(kw) || i.group.includes(kw)) : c.icons;
        const byGroup = /* @__PURE__ */ new Map();
        for (const i of icons) byGroup.set(i.group, [...byGroup.get(i.group) ?? [], i.name + " " + i.label]);
        parts.push("\u56FE\u6807\uFF08" + icons.length + " \u4E2A\uFF0Cicon:{name}\uFF09\uFF1A\n" + ([...byGroup].map(([g, l]) => g + "\uFF1A" + l.join("\u3001")).join("\n") || "\u6CA1\u6709\u5339\u914D\u7684\u56FE\u6807"));
      }
      if (want("shapes")) parts.push("\u5F62\u72B6 shape.type\uFF1A" + c.shapes.map((x) => x.type + " " + x.label).join("\u3001"));
      if (want("charts")) parts.push("\u56FE\u8868 chart.type\uFF1A" + c.charts.map((x) => x.type + " " + x.label).join("\u3001"));
      if (want("templates")) parts.push("\u5E7B\u706F\u7247\u6A21\u677F addSlide.template\uFF1A\n" + c.templates.map((x) => x.key + " " + x.label + "\uFF1A" + x.hint).join("\n"));
      if (want("themes")) parts.push("\u914D\u8272\u4E3B\u9898 addSlide.theme\uFF1A" + c.themes.map((x) => x.key + " " + x.label + (x.dark ? "\uFF08\u6DF1\u8272\uFF09" : "\uFF08\u6D45\u8272\uFF09") + " \u5F3A\u8C03\u8272 " + x.accent).join("\u3001"));
      if (want("presets")) parts.push("\u52A8\u753B\u9884\u8BBE\uFF1A\n" + Object.entries(c.presets.reduce((m, p5) => ({ ...m, [p5.group]: [...m[p5.group] ?? [], p5.key + " " + p5.label] }), {})).map(([g, l]) => g + "\uFF1A" + l.join("\u3001")).join("\n") + "\n\u9010\u5B57/\u9010\u8BCD/\u9010\u884C textEffect.type\uFF1A" + c.textEffects.join("\u3001"));
      if (want("transitions")) parts.push("\u8F6C\u573A transition:{type,duration,direction?,ease?,intensity?}\uFF1A" + c.transitions.map((t) => t.type + " " + t.label + (t.directional ? "\uFF08\u53EF\u9009\u65B9\u5411\uFF09" : "")).join("\u3001"));
      if (want("fonts")) parts.push("\u5B57\u4F53 fontFamily\uFF1A" + c.fonts.map((f) => f.id + " " + f.label).join("\u3001"));
      return { value: args.what === "all" ? c : { [args.what]: c[args.what] }, text: parts.join("\n\n") };
    }
  },
  {
    name: "djian_subtitles",
    description: "\u5B57\u5E55\u6587\u4EF6\uFF08SRT / WebVTT\uFF09\uFF1Aaction=import \u628A\u5B57\u5E55\u6587\u4EF6\u5BFC\u5165\u4E3A\u65F6\u95F4\u7EBF\u5B57\u5E55\uFF08path \u672C\u5730\u6587\u4EF6\u6216 text \u6587\u672C\uFF1B\u4E0E\u5DF2\u6709\u5B57\u5E55\u91CD\u53E0\u65F6\u81EA\u52A8\u653E\u5230\u65B0\u7684\u5B57\u5E55\u5C42\uFF0C\u6574\u6279\u4E00\u6B65\u53EF\u64A4\u9500\uFF09\uFF1Baction=export \u8FD4\u56DE\u5F53\u524D\u65F6\u95F4\u7EBF\u5B57\u5E55\u7684 SRT \u6587\u672C\uFF08titles=true \u8FDE\u6807\u9898\u4E00\u8D77\uFF09\u3002\u9010\u6761\u6539\u5B57\u5E55\u7528 djian_apply_ops\u3002",
    parameters: { type: "object", properties: { action: { type: "string", enum: ["import", "export"] }, path: { type: "string", description: "\u5B57\u5E55\u6587\u4EF6\u7EDD\u5BF9\u8DEF\u5F84\uFF08import\uFF09" }, text: { type: "string", description: "\u5B57\u5E55\u6587\u672C\uFF08import\uFF0C\u4E0E path \u4E8C\u9009\u4E00\uFF09" }, titles: { type: "boolean" } }, required: ["action"] },
    async execute(client, ctx, args) {
      if (args.action === "export") {
        const r2 = await client.request("GET", p4(ctx.projectId) + "/subtitles" + (args.titles ? "?titles=1" : ""), { raw: true });
        const srt = (await r2.text()).replace(/^\uFEFF/, "");
        return { value: { srt }, text: srt.trim() ? srt : "\u65F6\u95F4\u7EBF\u4E0A\u8FD8\u6CA1\u6709\u5B57\u5E55" };
      }
      let text = str3(args.text);
      if (!text && args.path) {
        const buf = await readFile2(String(args.path));
        try {
          text = new TextDecoder("utf-8", { fatal: true }).decode(buf);
        } catch {
          text = new TextDecoder("gb18030").decode(buf);
        }
      }
      if (!text) throw new Error("import \u9700\u8981 path \u6216 text");
      const r = await client.post(p4(ctx.projectId) + "/subtitles", { text, actor: "ai", clientId: ctx.clientId }, { timeoutMs: 6e4 });
      ctx.observe(r.rev, r.changed);
      return { value: { rev: r.rev, imported: r.imported, track: r.track }, text: "\u5DF2\u5BFC\u5165 " + r.imported + " \u6761\u5B57\u5E55" + (r.track ? "\uFF08\u4E0E\u5DF2\u6709\u5B57\u5E55\u91CD\u53E0\uFF0C\u653E\u5728\u7B2C " + (r.track + 1) + " \u5C42\uFF09" : "") + (r.truncated ? "\uFF1B\u8D85\u8FC7 2000 \u6761\u7684\u90E8\u5206\u672A\u5BFC\u5165" : "") + "\uFF08rev " + r.rev + "\uFF09" };
    }
  },
  {
    name: "djian_export",
    description: '\u5BFC\u51FA\u6210\u7247 mp4\u3002action:"start" \u5F00\u59CB\u5BFC\u51FA\uFF08scale 0.5/1/2\uFF0Cquality draft/standard/high\uFF09\uFF0C\u8FD4\u56DE jobId\uFF1Baction:"status" \u67E5\u8BE2\u8FDB\u5EA6\u3002\u81EA\u52A8\u9884\u68C0\uFF0C\u7F3A\u5931\u7D20\u6750/\u5B57\u4F53\u7B49\u9519\u8BEF\u4F1A\u963B\u65AD\u5BFC\u51FA\uFF1B\u5148\u7528 scale:0.5,quality:draft \u51FA\u4F4E\u6E05\u6837\u7247\u3002\u5BFC\u51FA\u5B8C\u6210\u540E\u63D0\u9192\u7528\u6237\u5728\u526A\u8F91\u9762\u677F\u4E0B\u8F7D\u3002',
    parameters: { type: "object", properties: { action: { type: "string", enum: ["start", "status"] }, jobId: { type: "string" }, scale: { type: "number", enum: [0.5, 1, 2] }, quality: { type: "string", enum: ["draft", "standard", "high"] } }, required: ["action"] },
    async execute(client, ctx, args) {
      if (args.action === "status") {
        const r2 = await client.get("/api/export/" + encodeURIComponent(args.jobId ?? ""));
        return { value: r2, text: r2.status === "done" ? "\u5BFC\u51FA\u5B8C\u6210\uFF1A" + r2.result.fileName + "\uFF08" + Math.round(r2.result.sizeBytes / 1024 / 1024 * 10) / 10 + "MB\uFF09\uFF0C\u53EF\u5728\u526A\u8F91\u9762\u677F\u4E0B\u8F7D" : r2.status === "rendering" ? "\u5BFC\u51FA\u4E2D " + r2.progress.percent + "%\uFF08" + r2.progress.stage + "\uFF09" : "\u5BFC\u51FA" + (r2.status === "cancelled" ? "\u5DF2\u53D6\u6D88" : "\u5931\u8D25\uFF1A" + r2.error) };
      }
      const checked = await client.get(p4(ctx.projectId) + "/delivery/preflight");
      ctx.observe(checked.rev);
      const r = await client.post(p4(ctx.projectId) + "/export", { scale: args.scale ?? 1, quality: args.quality ?? "standard", baseRev: checked.rev });
      return { value: r, text: "\u5DF2\u5F00\u59CB\u5BFC\u51FA\uFF0CjobId=" + r.jobId + '\uFF1B\u53EF\u7528 action:"status" \u67E5\u8BE2\u8FDB\u5EA6' };
    }
  }
];
var toolByName = new Map(TOOLS.map((t) => [t.name, t]));

// packages/host-bridge/lib/activity.js
var pad2 = (n) => String(n).padStart(2, "0");
var time = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());
};
var sec = (v) => {
  if (typeof v !== "number" || !Number.isFinite(v)) return "?";
  const m = Math.floor(v / 60);
  return m + ":" + (v - m * 60).toFixed(2).padStart(5, "0");
};
var MODE = { main: "\u4E3B\u8F68", pip: "\u753B\u4E2D\u753B", audio: "\u97F3\u9891", subs: "\u5B57\u5E55", text: "\u6587\u5B57", subtitle: "\u5B57\u5E55", title: "\u6807\u9898", shape: "\u5F62\u72B6", image: "\u56FE\u7247\u5143\u7D20", icon: "\u56FE\u6807", chart: "\u56FE\u8868", math: "\u516C\u5F0F", plot: "\u5750\u6807\u7CFB", camera: "\u955C\u5934" };
var SessionState = class {
  constructor(sessionId) {
    this.sessionId = sessionId;
    this.projectId = null;
    this.projectName = null;
    this.lastSeenRev = void 0;
    this.lastInjectedRev = void 0;
    this.presenceKey = null;
    this.aiTouched = /* @__PURE__ */ new Map();
    this.clientId = "ai:" + sessionId;
  }
  /** AI 自己读到/写入的修订：记录它改过哪些实体，便于提示“用户覆盖了你的修改” */
  observe(rev, changed = []) {
    if (Number.isInteger(rev)) this.lastSeenRev = Math.max(this.lastSeenRev ?? 0, rev);
    for (const key of changed) this.aiTouched.set(key, rev);
    if (this.aiTouched.size > 400) this.aiTouched = new Map([...this.aiTouched].slice(-200));
  }
};
function describeSelection(sel) {
  const where = (sel.track ? MODE[sel.track] ?? sel.track : "") + (sel.group ? " \xB7 \u5E7B\u706F\u7247 " + sel.group : "");
  const span = Number.isFinite(sel.start) && Number.isFinite(sel.end) ? " " + sec(sel.start) + "\u2013" + sec(sel.end) : "";
  return (sel.id ?? "?") + (sel.label ? "\u300C" + sel.label + "\u300D" : "") + (where ? "\uFF08" + where + span + "\uFF09" : span);
}
async function buildActivity(client, state, { step = 1, signal, maxEvents = 25 } = {}) {
  const base = "/api/p/" + encodeURIComponent(state.projectId);
  const since = state.lastInjectedRev ?? 0;
  const [changes, presence] = await Promise.all([
    client.get(base + "/changes?since=" + since + "&actor=user,system&limit=" + (maxEvents + 1), { timeoutMs: 800, signal }),
    client.get(base + "/presence", { timeoutMs: 800, signal }).catch(() => ({ user: null }))
  ]);
  const firstContact = state.lastInjectedRev === void 0;
  if (firstContact) state.lastSeenRev ??= changes.rev;
  const events = firstContact ? [] : changes.events;
  const user = presence?.user;
  const fresh = user && Date.now() - user.at < 12e4;
  const key = fresh ? JSON.stringify([(user.selection ?? []).map((s2) => s2.id), Math.round((user.playhead ?? 0) * 10), user.mode]) : null;
  const includePresence = Boolean(fresh && (events.length || step === 1 && key !== state.presenceKey));
  state.lastInjectedRev = changes.rev;
  if (!events.length && !includePresence) return null;
  if (includePresence) state.presenceKey = key;
  const lines = ['<editor-activity rev="' + changes.rev + '" since="' + since + '">'];
  if (events.length) {
    const shown = events.slice(0, maxEvents);
    lines.push("\u7528\u6237\u5728\u526A\u8F91\u9762\u677F\u91CC\u505A\u4E86\u4EE5\u4E0B\u4FEE\u6539\uFF08\u5DF2\u751F\u6548\uFF0C\u65F6\u95F4\u7EBF\u4EE5\u6B64\u4E3A\u51C6\uFF09\uFF1A");
    for (const ev of shown) {
      const overlap = (ev.changed ?? []).filter((k) => state.aiTouched.has(k));
      const who = ev.actor === "system" ? "\u7CFB\u7EDF" : "\u7528\u6237";
      lines.push("- " + time(ev.at) + " " + who + (ev.label ? "\u300C" + ev.label + "\u300D" : "") + "\uFF1A" + ((ev.summary ?? []).join("\uFF1B") || "\uFF08\u7ED3\u6784\u8C03\u6574\uFF09") + (overlap.length ? " \u2190 \u6539\u52A8\u4E86\u4F60\u4E4B\u524D\u4FEE\u6539\u8FC7\u7684\u5BF9\u8C61" : ""));
    }
    if (changes.truncated || events.length > maxEvents) lines.push("\u2026\u53E6\u6709\u66F4\u591A\u4FEE\u6539\uFF0C\u9700\u8981\u65F6\u8C03\u7528 djian_changes{since:" + since + "} \u67E5\u770B\u5168\u90E8");
  }
  if (includePresence) {
    const parts = ["\u64AD\u653E\u5934 " + sec(user.playhead ?? 0)];
    if (user.selection?.length) parts.push("\u9009\u4E2D " + user.selection.slice(0, 6).map(describeSelection).join("\u3001"));
    if (user.mode) parts.push("\u7F16\u8F91\u6A21\u5F0F " + (MODE[user.mode] ?? user.mode));
    lines.push("\u7528\u6237\u5F53\u524D\uFF1A" + parts.join("\uFF1B") + "\u3002\u7528\u6237\u8BF4\u201C\u8FD9\u6BB5/\u8FD9\u91CC/\u8FD9\u4E2A\u201D\u65F6\u4F18\u5148\u6307\u8FD9\u91CC\u3002");
  }
  lines.push("</editor-activity>");
  return lines.join("\n");
}
function parseInjectedRev(text) {
  const m = /<editor-activity rev="(\d+)"/.exec(String(text ?? ""));
  return m ? Number(m[1]) : void 0;
}

// packages/host-bridge/lib/spawn.js
import { spawn } from "node:child_process";
import fs3 from "node:fs";
import path4 from "node:path";
import { fileURLToPath } from "node:url";
var HERE = path4.dirname(fileURLToPath(import.meta.url));
var ENGINE_ENTRY_CANDIDATES = [
  path4.resolve(HERE, "vendor/node_modules/@djian/webui/server/index.mjs"),
  path4.resolve(HERE, "../../webui/server/index.mjs")
];
var ENGINE_ENTRY = ENGINE_ENTRY_CANDIDATES.find((p5) => fs3.existsSync(p5)) ?? ENGINE_ENTRY_CANDIDATES[ENGINE_ENTRY_CANDIDATES.length - 1];
async function spawnEngine(client, { port = 5180, log = () => {
} } = {}) {
  if (!fs3.existsSync(ENGINE_ENTRY)) throw new Error("\u627E\u4E0D\u5230\u5F15\u64CE\u5165\u53E3 " + ENGINE_ENTRY);
  const child = spawn(process.execPath, [ENGINE_ENTRY], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true
  });
  child.stdout.on("data", (c) => log(String(c).trimEnd()));
  child.stderr.on("data", (c) => log(String(c).trimEnd()));
  const deadline = Date.now() + 6e4;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error("\u5F15\u64CE\u8FDB\u7A0B\u63D0\u524D\u9000\u51FA\uFF08\u9000\u51FA\u7801 " + child.exitCode + "\uFF09");
    try {
      await client.discover(true);
      return child;
    } catch {
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  child.kill();
  throw new Error("\u5F15\u64CE 60 \u79D2\u5185\u6CA1\u6709\u5C31\u7EEA");
}

// packages/host-bridge/lib/skills.js
import fs4 from "node:fs";
import path5 from "node:path";
import { fileURLToPath as fileURLToPath2 } from "node:url";
var HERE2 = path5.dirname(fileURLToPath2(import.meta.url));
var PROVIDER_NAME = "djian";
var RANK = 600;
var SKILL_DIR_CANDIDATES = [
  path5.resolve(HERE2, "skills"),
  path5.resolve(HERE2, "../../../packages/pack/src/home/skills")
];
var SKILL_DIR = SKILL_DIR_CANDIDATES.find((p5) => fs4.existsSync(p5)) ?? null;
var FRONTMATTER_RE = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*\r?\n/;
function parseSkill(raw, fallbackName) {
  const m = FRONTMATTER_RE.exec(raw);
  if (!m) return void 0;
  const data = {};
  for (const line of m[1].split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx <= 0) continue;
    data[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
  }
  if (!data.name) data.name = fallbackName;
  return { data, content: raw.slice(m[0].length).trim() };
}
function loadSkills(dir) {
  if (!dir) return [];
  const out = [];
  let entries = [];
  try {
    entries = fs4.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  for (const e of entries) {
    const file = e.isDirectory() ? path5.join(dir, e.name, "SKILL.md") : e.name === "SKILL.md" ? path5.join(dir, e.name) : null;
    if (!file) continue;
    try {
      const parsed = parseSkill(fs4.readFileSync(file, "utf8"), e.name);
      if (parsed?.data?.name) out.push({ ...parsed.data, content: parsed.content });
    } catch {
    }
  }
  return out;
}
var DJIAN_SKILLS = loadSkills(SKILL_DIR);
function createSkillProvider() {
  return {
    name: PROVIDER_NAME,
    async list({ signal } = {}) {
      if (signal?.aborted) return [];
      return DJIAN_SKILLS.map((s2) => ({
        name: s2.name,
        description: s2.description,
        whenToUse: s2.whenToUse,
        invocation: { modelInvocable: true, userInvocable: true },
        source: "runtime",
        provider: PROVIDER_NAME,
        rank: RANK,
        locator: s2.name
      }));
    },
    async get(candidate) {
      const s2 = DJIAN_SKILLS.find((x) => x.name === candidate.name);
      if (!s2) return void 0;
      const note = SKILL_DIR ? `

---
\u6280\u80FD\u76EE\u5F55\uFF08\u652F\u6491\u6587\u4EF6\u7528\u6587\u4EF6\u5DE5\u5177\u6309\u7EDD\u5BF9\u8DEF\u5F84\u8BFB\u53D6\uFF0C\u5982 styles/STYLES-INDEX.md\uFF09\uFF1A\`${SKILL_DIR}\`` : "";
      return {
        name: s2.name,
        description: s2.description,
        whenToUse: s2.whenToUse,
        invocation: candidate.invocation,
        source: candidate.source,
        provider: candidate.provider,
        content: s2.content + note
      };
    }
  };
}

// packages/host-bridge/index.js
var name2 = "djian-host-bridge";
var inject = ["tools"];
var deepFreeze = (o) => {
  if (o && typeof o === "object" && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
};
var contextMessage = (text, kind) => deepFreeze({
  id: randomUUID2(),
  role: "user",
  content: [{ type: "text", text }],
  source: { kind, form: "snapshot", sections: [{ name: kind, text }] }
});
var activityMessage = (text) => contextMessage(text, "djian-activity");
var styleMessage = (text) => contextMessage(text, "djian-style");
var jsonSafe = (v) => JSON.parse(JSON.stringify(v ?? null));
function apply(ctx, config = {}) {
  const log = (msg) => {
    if (config.debug) console.log("[djian-host-bridge] " + msg);
  };
  const client = new EngineClient({ clientId: "djian-host-bridge" });
  const sessions = /* @__PURE__ */ new Map();
  const images = /* @__PURE__ */ new WeakMap();
  const stateFor = (sid) => {
    let s2 = sessions.get(sid);
    if (!s2) {
      s2 = new SessionState(sid);
      sessions.set(sid, s2);
    }
    return s2;
  };
  async function resolve(sid) {
    const state = stateFor(sid);
    if (!state.projectId) {
      const project = await client.projectFor(sid);
      state.projectId = project.id;
      state.projectName = project.name ?? null;
    }
    return state;
  }
  const presence = (state, status, label) => {
    if (!state?.projectId) return;
    client.post("/api/p/" + encodeURIComponent(state.projectId) + "/presence", { clientId: state.clientId, actor: "ai", status, label: label ?? null }, { timeoutMs: 1500 }).catch(() => {
    });
  };
  if (config.spawnEngine !== false && !process.env.DSHL_SERVICE_PORTS) {
    let child = null;
    ctx.effect(() => {
      client.discover().catch(async () => {
        try {
          child = await spawnEngine(client, { port: config.port ?? 5180, log });
          log("\u5F15\u64CE\u5DF2\u7531\u5BBF\u4E3B\u63D2\u4EF6\u62C9\u8D77");
        } catch (e) {
          log("\u62C9\u8D77\u5F15\u64CE\u5931\u8D25\uFF1A" + e.message);
        }
      });
      return () => {
        child?.kill();
        child = null;
      };
    }, "djian: engine supervisor");
  }
  if (config.registerSkills && DJIAN_SKILLS.length) {
    try {
      const skills = ctx.get("skills");
      if (skills?.registerProvider) {
        ctx.effect(() => skills.registerProvider(createSkillProvider), "djian: skills provider");
        log("\u5DF2\u6CE8\u518C " + DJIAN_SKILLS.length + " \u4E2A\u5185\u7F6E\u6280\u80FD");
      } else {
        log("skills \u670D\u52A1\u4E0D\u53EF\u7528\uFF0C\u8DF3\u8FC7\u5185\u7F6E\u6280\u80FD\u6CE8\u518C");
      }
    } catch (e) {
      log("\u6280\u80FD\u6CE8\u518C\u8DF3\u8FC7\uFF1A" + e.message);
    }
  }
  registerTools(ctx, { client, resolve, presence, images, log });
  registerActivity(ctx, { client, resolve, sessions, presence, config, log });
}
function registerTools(ctx, { client, resolve, presence, images, log }) {
  async function prepareImage(exec, value, image) {
    try {
      const attachments = ctx.get("attachments");
      const llm = ctx.get("llm");
      if (!attachments || !llm) return;
      const routed = exec.agent?.session?.requestHeader?.()?.config;
      const provider = routed?.provider ?? exec.agent?.options?.provider;
      const model = routed?.model ?? exec.agent?.options?.model;
      if (!provider || !model) return;
      const info = await llm.resolveModelInfo(provider, model, exec.signal);
      if (!info?.inputModalities?.includes("image")) return;
      const [ref] = await attachments.saveImages([{ data: new Uint8Array(image.data), mediaType: image.mediaType, name: "djian-frame" }]);
      if (ref) images.set(exec, [{ type: "text", text: value.message }, { type: "image", attachment: ref }]);
    } catch (e) {
      log("\u753B\u9762\u9644\u4EF6\u4FDD\u5B58\u5931\u8D25\uFF0C\u53EA\u8FD4\u56DE\u6587\u5B57\uFF1A" + e.message);
    }
  }
  for (const tool of TOOLS) {
    ctx.effect(() => ctx.tools.register({
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
      timeoutMs: tool.name === "djian_frame" ? 2e5 : tool.name === "djian_image" ? 6e5 : 13e4,
      output: {
        schema: { description: "D\u526A\u5DE5\u5177\u7ED3\u679C\uFF1Bmessage \u4E3A\u7ED9\u6A21\u578B\u7684\u6458\u8981" },
        render: (_args, value) => [{ type: "text", text: String(value?.message ?? JSON.stringify(value)) }]
      },
      async execute(args, exec) {
        const sid = exec.agent?.session?.id;
        if (!sid) throw new Error("D\u526A\u5DE5\u5177\u9700\u8981\u5728\u4F1A\u8BDD\u4E2D\u8C03\u7528");
        const state = await resolve(sid);
        presence(state, "editing", tool.name);
        const result = await tool.execute(client, state, args && typeof args === "object" ? args : {});
        const value = jsonSafe({ message: result.text, ...result.value });
        if (result.image) await prepareImage(exec, value, result.image);
        return value;
      },
      projectContent(exec, result) {
        const prepared = images.get(exec);
        if (!prepared) return void 0;
        images.delete(exec);
        return result.isError ? void 0 : prepared;
      }
    }), "djian: tool " + tool.name);
  }
}
function registerActivity(ctx, { client, resolve, sessions, presence, config, log }) {
  const recoverInjectedRev = (agent) => {
    try {
      const session = agent.session;
      for (let seq = session.seq - 1, scanned = 0; seq >= 0 && scanned < 3e3; seq--, scanned++) {
        const ev = session.eventAt(seq);
        if (ev?.type === "user/message" && ev.data?.source?.kind === "djian-activity") return parseInjectedRev(ev.data.content?.[0]?.text);
      }
    } catch {
    }
    return void 0;
  };
  ctx.on("agent/pre-step", async (payload, next) => {
    const decision = await next();
    if (decision.kind === "reject" || payload.signal?.aborted || config.injectActivity === false) return decision;
    const sid = payload.agent?.session?.id;
    if (!sid) return decision;
    try {
      const state = await Promise.race([resolve(sid), new Promise((_, rej) => setTimeout(() => rej(new Error("\u9879\u76EE\u89E3\u6790\u8D85\u65F6")), 1500))]);
      if (state.lastInjectedRev === void 0) state.lastInjectedRev = recoverInjectedRev(payload.agent);
      const [text, style] = await Promise.all([
        buildActivity(client, state, { step: payload.step, signal: payload.signal }),
        payload.step === 1 ? client.get("/api/p/" + encodeURIComponent(state.projectId) + "/style", { timeoutMs: 800, signal: payload.signal }).catch(() => null) : Promise.resolve(null)
      ]);
      const messages = [...decision.messages];
      if (style?.text) messages.push(styleMessage(style.text));
      if (text) messages.push(activityMessage(text));
      return messages.length === decision.messages.length ? decision : { ...decision, messages };
    } catch (e) {
      log("\u7F16\u8F91\u4E8B\u4EF6\u6CE8\u5165\u8DF3\u8FC7\uFF1A" + e.message);
      return decision;
    }
  }, { prepend: true });
  ctx.on("agent/status", ({ agent, status }) => {
    presence(sessions.get(agent?.session?.id), status === "running" ? "running" : "idle");
  });
}
export {
  activityMessage,
  apply,
  inject,
  name2 as name,
  styleMessage
};

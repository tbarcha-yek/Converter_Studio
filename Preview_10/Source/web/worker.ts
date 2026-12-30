// The numerical engine stays in JavaScript. The dispatcher owns transport, cancellation
// and ordering. A caller's lane name identifies the single calculation it still wants.
namespace Studio {
  type Calculation = "compareCuts" | "wbTm" | "psa" | "ratings" | "point" | "map" | "verify" | "step" | "measure" | "filter" | "worst" | "endpoints";
  type Job = Readonly<Record<string, unknown>>;
  type Progress = (part: number | null, extra?: unknown) => void;
  interface Engine {
    parts: readonly ((engine: Engine) => void)[];
    TASKS: Readonly<Record<Calculation, (job: Job, report: Progress) => unknown>>;
  }
  interface RequestMessage { id: number; task: Calculation; job: Job }
  type Result = { id: number; done: unknown } | { id: number; error: string };
  type ResponseMessage = Result | { id: number; part: number | null; extra?: unknown };

  // Serialized into the offline worker. Keep this function independent of outer bindings.
  function serve(scope: {
    PCM: Engine;
    onmessage: (event: MessageEvent<RequestMessage>) => void;
    postMessage: (message: ResponseMessage) => void;
  }): void {
    scope.onmessage = ({data: {id, task, job}}) => {
      try {
        const done = scope.PCM.TASKS[task](job, (part, extra) => scope.postMessage({id, part, extra}));
        scope.postMessage({id, done});
      } catch (error) {
        scope.postMessage({id, error: error instanceof Error ? error.message : String(error)});
      }
    };
  }

  interface Pending {
    message: RequestMessage;
    report?: Progress;
    reported: boolean;
    resolve: (value: unknown) => void;
    reject: (error: Error) => void;
  }
  interface Lane {
    name: string;
    active?: Pending;
    worker?: Worker;
    timer?: number;
  }
  function isJob(value: unknown): value is Job {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }
  function isMessage(value: unknown): value is ResponseMessage {
    if (typeof value !== "object" || value === null || !("id" in value) || typeof value.id !== "number") return false;
    if ("done" in value) return true;
    if ("error" in value) return typeof value.error === "string";
    return "part" in value && (typeof value.part === "number" || value.part === null);
  }

  export function createWorkerPool(engine: Engine) {
    const lanes = new Map<string, Lane>();
    let serial = 0;
    let script: Blob | undefined;
    const messageOf = (error: unknown) => error instanceof Error ? error.message : String(error);

    function terminate(lane: Lane): void {
      const worker = lane.worker;
      if (!worker) return;
      lane.worker = undefined;
      worker.onmessage = worker.onmessageerror = worker.onerror = null;
      worker.terminate();
    }
    function remove(lane: Lane): void {
      if (lanes.get(lane.name) !== lane) return;
      lanes.delete(lane.name);
      clearTimeout(lane.timer);
      terminate(lane);
    }
    function stop(name: string): void {
      const lane = lanes.get(name);
      if (!lane) return;
      const pending = lane.active;
      lane.active = undefined;
      remove(lane);
      pending?.reject(new Error("replaced"));
    }
    function finish(lane: Lane, pending: Pending, reply: Result): void {
      if (lane.active !== pending) return;
      lane.active = undefined;
      if (lane.worker) {
        // Reuse the engine across rapid edits without retaining an idle worker for every view.
        lane.timer = setTimeout(() => { if (!lane.active) remove(lane); }, 30000);
      } else remove(lane);
      if ("error" in reply) pending.reject(new Error(reply.error));
      else pending.resolve(reply.done);
    }

    function runLocally(lane: Lane, pending: Pending): void {
      const {id, task, job} = pending.message;
      lane.timer = setTimeout(() => {
        if (lane.active !== pending) return;
        try {
          const done = engine.TASKS[task](job, (part, extra) => {
            // On worker failure after partial delivery, avoid replaying earlier progress.
            if (lane.active === pending && !pending.reported && pending.report) {
              // verify() appends to dips after emitting its initial progress snapshot.
              pending.report(part, typeof structuredClone === "function" ? structuredClone(extra) : extra);
            }
            if (lane.active !== pending) throw new Error("replaced");
          });
          finish(lane, pending, {id, done});
        } catch (error) {
          finish(lane, pending, {id, error: messageOf(error)});
        }
      }, 10);
    }
    function failed(lane: Lane, worker: Worker): void {
      if (lane.worker !== worker) return;
      terminate(lane);
      if (lane.active) runLocally(lane, lane.active);
      else remove(lane);
    }
    function start(lane: Lane): Worker {
      // Same bundled engine text as the page. No imports, fetch or separate worker file.
      script ??= new Blob(["self.PCM={parts:[]};[", engine.parts.map(String).join(",\n"),
        "].forEach(f=>f(self.PCM));(", String(serve), ")(self);"], {type: "text/javascript"});
      const url = URL.createObjectURL(script);
      let worker: Worker;
      try { worker = new Worker(url); }
      finally { URL.revokeObjectURL(url); }
      lane.worker = worker;
      worker.onmessage = ({data}: MessageEvent<unknown>) => {
        const pending = lane.active;
        if (lane.worker !== worker || !pending) return;
        if (!isMessage(data)) return failed(lane, worker);
        if (data.id !== pending.message.id) return;
        if ("part" in data) {
          pending.reported = true;
          try { pending.report?.(data.part, data.extra); }
          catch (error) {
            terminate(lane);
            finish(lane, pending, {id: data.id, error: messageOf(error)});
          }
        } else finish(lane, pending, data);
      };
      worker.onmessageerror = () => failed(lane, worker);
      worker.onerror = event => { event.preventDefault(); failed(lane, worker); };
      return worker;
    }

    function run(task: Calculation, job: Job, name: string, report?: Progress): Promise<unknown> {
      return new Promise((resolve, reject) => {
        if (lanes.get(name)?.active) stop(name);
        if (!Object.prototype.hasOwnProperty.call(engine.TASKS, task)) throw new Error("Unknown calculation");
        // Preserve the existing wire format. Snapshot before scheduling, even without workers.
        const copy: unknown = JSON.parse(JSON.stringify(job));
        if (!isJob(copy)) throw new Error("Invalid calculation inputs");
        const lane: Lane = lanes.get(name) ?? {name};
        clearTimeout(lane.timer);
        lanes.set(name, lane);
        const pending: Pending = {message: {id: ++serial, task, job: copy}, report, reported: false, resolve, reject};
        lane.active = pending;
        try { (lane.worker ?? start(lane)).postMessage(pending.message); }
        catch {
          terminate(lane);
          runLocally(lane, pending);
        }
      });
    }
    return {run, stop, stopAll: () => lanes.forEach(lane => stop(lane.name))};
  }
}

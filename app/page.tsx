"use client";
import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

type Phase = "home" | "next" | "focus" | "done" | "reset";

type Task = {
  id: string;
  text: string;
  createdAt: number;
  completed: boolean;
  skipped: number;
};

const STORAGE_KEY = "start-app-v1";

const accent = "#F2C94C";

function makeId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
let audioContext: AudioContext | null = null;

function getAudioContext() {
  if (typeof window === "undefined") return null;

  const AudioContextClass =
    window.AudioContext ||
    (window as typeof window & {
      webkitAudioContext?: typeof AudioContext;
    }).webkitAudioContext;

  if (!AudioContextClass) return null;

  if (!audioContext) {
    audioContext = new AudioContextClass();
  }

  return audioContext;
}

function unlockAudio() {
  const ctx = getAudioContext();

  if (!ctx) return;

  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
}

function playCompletionChime() {
  const ctx = getAudioContext();

  if (!ctx) return;

  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime;

  const notes = [
    {
      frequency: 659.25,
      start: 0,
      duration: 0.55,
    },
    {
      frequency: 783.99,
      start: 0.14,
      duration: 0.65,
    },
    {
      frequency: 1046.5,
      start: 0.28,
      duration: 0.9,
    },
  ];

  notes.forEach(({ frequency, start, duration }) => {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();

    oscillator.type = "sine";

    oscillator.frequency.setValueAtTime(
      frequency,
      now + start,
    );

    gain.gain.setValueAtTime(
      0.001,
      now + start,
    );

    gain.gain.exponentialRampToValueAtTime(
      0.055,
      now + start + 0.025,
    );

    gain.gain.exponentialRampToValueAtTime(
      0.001,
      now + start + duration,
    );

    oscillator.connect(gain);
    gain.connect(ctx.destination);

    oscillator.start(now + start);
    oscillator.stop(now + start + duration);
  });
}

function cleanTask(text: string) {
  return text
    .replace(/^\s*[-•*]\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function estimateMinutes(text: string) {
  const t = text.toLowerCase();

  if (
    /clean|tidy|wash|reply|email|message|call|pay|book|send|submit|open/.test(
      t,
    )
  ) {
    return 5;
  }

  if (
    /study|read|revise|learn|practice|assignment|essay|report|project/.test(t)
  ) {
    return 15;
  }

  if (/gym|workout|exercise|run/.test(t)) {
    return 25;
  }

  return 10;
}



  



function scoreTask(task: Task) {
  const ageHours = (Date.now() - task.createdAt) / 3600000;

  const text = task.text.toLowerCase();

  let score = 0;

  // Older tasks get a small boost.
  score += Math.min(ageHours / 24, 5);

  // Small/easy tasks are useful for generating momentum.
  const effort = estimateMinutes(task.text);
  score += Math.max(0, 5 - effort / 5);

  // Common urgent words.
  if (
    /today|tonight|urgent|deadline|exam|due|tomorrow|asap|important/.test(text)
  ) {
    score += 8;
  }

  // Tasks repeatedly skipped get slightly deprioritized.
  score -= task.skipped * 1.5;

  return score;
}

export default function App() {
  const [phase, setPhase] = useState<Phase>("home");
  const [input, setInput] = useState("");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [currentTask, setCurrentTask] = useState<Task | null>(null);

  const [minutes, setMinutes] = useState(10);
  const [secondsLeft, setSecondsLeft] = useState(600);

  const [stuckLevel, setStuckLevel] = useState(0);
  const [firstActionInput, setFirstActionInput] = useState("");
  const [continueMode, setContinueMode] = useState(false);
  const [continuationFocus, setContinuationFocus] = useState(false);
  const [breakMode, setBreakMode] = useState(false);
  const [timeAvailable, setTimeAvailable] = useState<number | null>(null);
  const [energy, setEnergy] = useState<"low" | "okay" | "high" | null>(null);

  const [showSettings, setShowSettings] = useState(false);
 const [showReturnPrompt, setShowReturnPrompt] = useState(false);
const [wasAway, setWasAway] = useState(false);
const [sessionEndAt, setSessionEndAt] = useState<number | null>(null);
const [showTaskList, setShowTaskList] = useState(false);
const [showDistractedMessage, setShowDistractedMessage] = useState(false);
const [awaySessionEndAt, setAwaySessionEndAt] = useState<number | null>(null);

const timerFinishedRef = useRef(false);
useEffect(() => {
  if (phase !== "focus" || sessionEndAt === null) return;

  timerFinishedRef.current = false;

  const interval = window.setInterval(() => {
    const remaining = Math.max(
      0,
      Math.ceil((sessionEndAt - Date.now()) / 1000),
    );

    setSecondsLeft(remaining);

    if (remaining === 0 && !timerFinishedRef.current) {
      timerFinishedRef.current = true;

      window.clearInterval(interval);
      setSessionEndAt(null);
      playCompletionChime();
      setPhase("done");
    }
  }, 250);

  return () => window.clearInterval(interval);
}, [phase, sessionEndAt]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);

      if (saved) {
        const parsed = JSON.parse(saved);

        setTasks(parsed.tasks || []);
        setCurrentTask(parsed.currentTask || null);
      }
    } catch {
      // Ignore corrupted local data.
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          tasks,
          currentTask,
        }),
      );
    } catch {
      // Storage may be unavailable.
    }
  }, [tasks, currentTask]);


useEffect(() => {
  const handleVisibilityChange = () => {
    if (document.visibilityState === "hidden") {
      if (
        phase === "focus" &&
        sessionEndAt !== null &&
        !wasAway
      ) {
        const remaining = Math.max(
          0,
          Math.ceil((sessionEndAt - Date.now()) / 1000),
        );

        setSecondsLeft(remaining);

        // Save the original time when the timer was supposed to end
        setAwaySessionEndAt(sessionEndAt);

        // Pause the timer
        setSessionEndAt(null);
        setWasAway(true);
      }

      return;
    }

    if (
      document.visibilityState === "visible" &&
      wasAway &&
      phase === "focus"
    ) {
      setShowReturnPrompt(true);
      setWasAway(false);
    }
  };

  document.addEventListener(
    "visibilitychange",
    handleVisibilityChange,
  );

  return () => {
    document.removeEventListener(
      "visibilitychange",
      handleVisibilityChange,
    );
  };
}, [phase, sessionEndAt, wasAway]);
  const activeTasks = useMemo(
    () => tasks.filter((task) => !task.completed),
    [tasks],
  );

  function parseInput() {
    const lines = input
      .split("\n")
      .map(cleanTask)
      .filter(Boolean);

    return lines.map((text) => ({
      id: makeId(),
      text,
      createdAt: Date.now(),
      completed: false,
      skipped: 0,
    }));
  }

  function chooseNextTask(list: Task[]) {
    if (!list.length) return null;

    const sorted = [...list].sort(
      (a, b) => scoreTask(b) - scoreTask(a),
    );

    return sorted[0];
  }

  function go() {
    const newTasks = parseInput();

    if (newTasks.length) {
      const combined = [...tasks, ...newTasks];

      setTasks(combined);

      const selected = chooseNextTask(combined);

      if (selected) {
        prepareTask(selected);
      }
    } else if (activeTasks.length) {
      const selected = chooseNextTask(activeTasks);

      if (selected) {
        prepareTask(selected);
      }
    }
  }

  function prepareTask(task: Task) {
    const suggested = estimateMinutes(task.text);

    setCurrentTask(task);
setMinutes(10);
setSecondsLeft(10 * 60);
setStuckLevel(0);
setFirstActionInput("");
setPhase("next");
setInput("");
  }

 function startFocus() {
  if (!currentTask || !firstActionInput.trim()) return;

  unlockAudio();

  setContinuationFocus(false);
  setContinueMode(false);
  setBreakMode(false);
  setWasAway(false);
  setShowReturnPrompt(false);

  const duration = minutes * 60;

  setSecondsLeft(duration);
  setSessionEndAt(Date.now() + duration * 1000);
  setPhase("focus");
}

 function completeTask() {
  if (!currentTask) return;

  setTasks((old) =>
    old.map((task) =>
      task.id === currentTask.id
        ? {
            ...task,
            completed: true,
          }
        : task,
    ),
  );

  const remaining = tasks.filter(
    (task) =>
      !task.completed &&
      task.id !== currentTask.id,
  );

  const selected = chooseNextTask(remaining);

  if (selected) {
    setCurrentTask(selected);
    setMinutes(10);
    setSecondsLeft(10 * 60);
    setStuckLevel(0);
    setFirstActionInput("");
    setPhase("next");
  } else {
    setCurrentTask(null);
    setPhase("home");
  }
}
function notYet() {
  if (!currentTask) return;

  setSessionEndAt(null);
  setContinuationFocus(false);
  setContinueMode(false);
  setBreakMode(true);
  setPhase("done");
}
function startBreak(minutes: number) {
  const duration = minutes * 60;

  setBreakMode(true);
  setWasAway(false);
  setShowReturnPrompt(false);
  setMinutes(minutes);
  setSecondsLeft(duration);
  setSessionEndAt(Date.now() + duration * 1000);
  setPhase("focus");
}
function continueFocus(time: number) {
  unlockAudio();

  const duration = time * 60;

  setContinuationFocus(true);
  setContinueMode(false);
  setBreakMode(false);
  setWasAway(false);
  setShowReturnPrompt(false);
  setMinutes(time);
  setSecondsLeft(duration);
  setSessionEndAt(Date.now() + duration * 1000);
  setPhase("focus");
}
  
 

  function nextTask() {
    const remaining = tasks.filter(
      (task) =>
        !task.completed &&
        task.id !== currentTask?.id,
    );

    const selected = chooseNextTask(remaining);

    if (selected) {
      prepareTask(selected);
    } else {
      setCurrentTask(null);
      setPhase("home");
    }
  }

  function markSkipped() {
    if (!currentTask) return;

    setTasks((old) =>
      old.map((task) =>
        task.id === currentTask.id
          ? {
              ...task,
              skipped: task.skipped + 1,
            }
          : task,
      ),
    );
  }

  function makeSmaller() {
  if (!currentTask) return;

  setStuckLevel((level) => {
    const nextLevel = Math.min(level + 1, 3);

    if (nextLevel === 1) {
      setMinutes(5);
      setSecondsLeft(5 * 60);
    }

    if (nextLevel === 2) {
      setMinutes(2);
      setSecondsLeft(2 * 60);
    }

    if (nextLevel === 3) {
      setMinutes(1);
      setSecondsLeft(60);
    }

    return nextLevel;
  });

  setPhase("next");
}
  function resetEverything() {
    setCurrentTask(null);
    setInput("");
    setTimeAvailable(null);
    setEnergy(null);
    setStuckLevel(0);
    setPhase("reset");
  }

  function startReset() {
    const available = activeTasks;

    if (!available.length) {
      setPhase("home");
      return;
    }

    const selected = chooseNextTask(available);

    if (selected) {
      prepareTask(selected);
    }
  }

  function clearAllData() {
    localStorage.removeItem(STORAGE_KEY);

    setTasks([]);
    setCurrentTask(null);
    setInput("");
    setPhase("home");
    setShowSettings(false);
  }

  function formatTime(value: number) {
    const mins = Math.floor(value / 60)
      .toString()
      .padStart(2, "0");

    const secs = (value % 60)
      .toString()
      .padStart(2, "0");

    return `${mins}:${secs}`;
  }

  

  const completedCount = tasks.filter(
    (task) => task.completed,
  ).length;
  const totalTaskCount = tasks.length;

const currentTaskIndex = currentTask
  ? tasks.findIndex((task) => task.id === currentTask.id)
  : -1;

  return (
    <div className="min-h-screen bg-[#FAF9F5] text-[#171717]">
      <style>{`
        * {
          box-sizing: border-box;
        }

        body {
          margin: 0;
          background: #FAF9F5;
          font-family:
            Inter,
            ui-sans-serif,
            system-ui,
            -apple-system,
            BlinkMacSystemFont,
            "Segoe UI",
            sans-serif;
        }

        button,
        textarea {
          font: inherit;
        }

        textarea {
          resize: none;
        }

        ::selection {
          background: #F2C94C;
          color: #171717;
        }

        .start-button {
          transition:
            transform 140ms ease,
            box-shadow 140ms ease,
            background 140ms ease;
        }

        .start-button:hover {
          transform: translateY(-1px);
          box-shadow: 0 8px 24px rgba(0,0,0,.08);
        }

        .start-button:active {
          transform: translateY(1px);
          box-shadow: none;
        }

        .soft-button {
          transition:
            background 140ms ease,
            transform 140ms ease;
        }

        .soft-button:hover {
          background: #F0EEE8;
        }

        .soft-button:active {
          transform: scale(.98);
        }

        .fade-in {
          animation: fadeIn 240ms ease-out;
        }

        @keyframes fadeIn {
          from {
            opacity: 0;
            transform: translateY(5px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .fade-in,
          .start-button,
          .soft-button {
            animation: none;
            transition: none;
          }
        }
      `}</style>

      {/* Tiny top bar */}
      <header className="mx-auto flex w-full max-w-2xl items-center justify-between px-6 pt-6">
        <button
          onClick={() => {
            setPhase("home");
            setCurrentTask(null);
          }}
          className="text-[15px] font-semibold tracking-[-0.03em]"
        >
          start<span style={{ color: accent }}>.</span>beta version
        </button>

        <button
          onClick={() => setShowSettings(true)}
          className="rounded-full px-2 py-1 text-lg leading-none text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-700"
          aria-label="Settings"
        >
          ···
        </button>
      </header>

      {/* HOME */}
      {phase === "home" && (
        <main className="fade-in mx-auto flex min-h-[calc(100vh-90px)] w-full max-w-2xl flex-col justify-center px-6 pb-20">
          <div className="mx-auto w-full max-w-xl">
            <div className="mb-8">
              <div
                className="mb-4 inline-block h-2 w-2 rounded-full"
                style={{ background: accent }}
              />

              <h1 className="text-4xl font-semibold tracking-[-0.055em] sm:text-5xl">
                When your brain is stuck,
                <br />
                start here.
              </h1>

              <p className="mt-4 max-w-md text-[15px] leading-6 text-neutral-500">
                You don't have to figure out everything.
                Just give me what's on your mind.
              </p>
            </div>

            <div className="rounded-[24px] border border-neutral-200 bg-white p-3 shadow-[0_8px_40px_rgba(0,0,0,0.035)]">
              <textarea
                value={input}
                onChange={(event) =>
                  setInput(event.target.value)
                }
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    (event.metaKey || event.ctrlKey)
                  ) {
                    go();
                  }
                }}
                placeholder={`Study anatomy
Finish assignment
Reply to professor
Gym`}
                className="min-h-[190px] w-full border-0 bg-transparent px-4 py-4 text-[17px] leading-7 outline-none placeholder:text-neutral-300"
                autoFocus
              />

              <div className="flex items-center justify-between px-3 pb-2">
                <span className="text-[11px] text-neutral-300">
                  One thing at a time.
                </span>

                <button
                  onClick={go}
                  disabled={!input.trim() && !activeTasks.length}
                  className="start-button rounded-full px-6 py-3 text-sm font-semibold text-black disabled:cursor-not-allowed disabled:opacity-30"
                  style={{ background: accent }}
                >
                  GO
                </button>
              </div>
            </div>

            {activeTasks.length > 0 && (
              <button
                onClick={resetEverything}
                className="soft-button mx-auto mt-5 block rounded-full px-4 py-2 text-xs text-neutral-400"
              >
                I need a reset
              </button>
            )}
          </div>
        </main>
      )}

      {/* NEXT MOVE */}
     {phase === "next" && currentTask && (
<main className="fade-in mx-auto flex min-h-[calc(100vh-90px)] w-full max-w-2xl flex-col justify-center px-6 pb-20">

<div className="mx-auto w-full max-w-md text-center">

<p className="mb-5 text-[11px] font-semibold uppercase tracking-[0.22em] text-neutral-400">
Your next move
</p>

<h1 className="text-4xl font-semibold tracking-[-0.055em] sm:text-5xl">
{currentTask.text}
</h1>

<p className="mx-auto mt-5 max-w-sm text-sm leading-6 text-neutral-500">
What's the smallest thing you can physically do right now?
</p>


<input
value={firstActionInput}
onChange={(e)=>setFirstActionInput(e.target.value)}
placeholder="e.g. Open my notes"
className="mx-auto mt-5 block w-full max-w-sm rounded-2xl border border-neutral-200 bg-white px-5 py-4 text-center text-[16px] outline-none"
/>


<div className="mt-5 text-sm font-medium text-neutral-400">
{minutes} min
</div>


<div className="mt-8 flex flex-col items-center gap-3">

<button
onClick={startFocus}
disabled={!firstActionInput.trim()}
className="start-button rounded-full px-9 py-4 text-sm font-semibold text-black disabled:opacity-30"
style={{background:accent}}
>
START
</button>
<button
  onClick={makeSmaller}
  disabled={stuckLevel >= 3}
  className="soft-button rounded-full px-4 py-2 text-xs text-neutral-400 disabled:opacity-20"
>
  Make it smaller
</button>



</div>

</div>

</main>
)} 

  {/* FOCUS */}
{phase === "focus" && currentTask && (
  <main className="fade-in mx-auto flex min-h-[calc(100vh-90px)] w-full max-w-2xl flex-col justify-center px-6 pb-20">
    <div className="mx-auto w-full max-w-md text-center">

      <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-neutral-400">
        {currentTask.text}
      </p>

      <p className="mx-auto max-w-sm text-sm text-neutral-500">
        {firstActionInput}
      </p>

      <div className="mt-6 text-[82px] font-light tracking-[-0.07em] sm:text-[110px]">
        {formatTime(secondsLeft)}
      </div>

      {/* Task progress */}
      {totalTaskCount > 0 && (
        <div className="mx-auto mt-7 w-full max-w-sm">

          <button
            onClick={() => setShowTaskList((value) => !value)}
            className="soft-button mx-auto flex items-center gap-2 rounded-full px-3 py-2 text-xs text-neutral-400"
          >
            <span>
              {completedCount} of {totalTaskCount} tasks
            </span>

            <span className="text-[10px]">
              {showTaskList ? "↑" : "↓"}
            </span>
          </button>

          {/* Small progress line */}
          <div className="mx-auto mt-2 h-1 w-32 overflow-hidden rounded-full bg-neutral-100">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${
                  totalTaskCount === 0
                    ? 0
                    : (completedCount / totalTaskCount) * 100
                }%`,
                background: accent,
              }}
            />
          </div>

          {/* Task list */}
          {showTaskList && (
            <div className="fade-in mt-4 rounded-2xl border border-neutral-200 bg-white p-4 text-left shadow-[0_8px_30px_rgba(0,0,0,0.035)]">

              <div className="space-y-3">
                {tasks.map((task) => {
                  const isCurrent =
                    task.id === currentTask.id;

                  return (
                    <div
                      key={task.id}
                      className={`flex items-start gap-3 text-sm ${
                        isCurrent
                          ? "font-medium text-neutral-900"
                          : task.completed
                            ? "text-neutral-300"
                            : "text-neutral-500"
                      }`}
                    >
                      <span className="mt-[1px] w-4 shrink-0 text-center">
                        {task.completed
                          ? "✓"
                          : isCurrent
                            ? "●"
                            : "○"}
                      </span>

                      <span
                        className={
                          task.completed
                            ? "line-through"
                            : ""
                        }
                      >
                        {task.text}
                      </span>
                    </div>
                  );
                })}
              </div>

            </div>
          )}
        </div>
      )}

      <div className="mt-10 flex flex-col items-center gap-3">
        {!breakMode && !continuationFocus && (
          <button
            onClick={() => {
              markSkipped();
              makeSmaller();
              setPhase("next");
            }}
            className="soft-button rounded-full border border-neutral-200 bg-white px-6 py-3 text-sm"
          >
            I'm stuck
          </button>
        )}
      </div>

    </div>
  </main>
)}  

     {/* DONE */}
{phase === "done" && (
  <main className="fade-in mx-auto flex min-h-[calc(100vh-90px)] w-full max-w-2xl flex-col justify-center px-6 pb-20">
    <div className="mx-auto w-full max-w-md text-center">

      <div
        className="mx-auto mb-7 flex h-12 w-12 items-center justify-center rounded-full text-xl"
        style={{ background: accent }}
      >
        ✓
      </div>

      <h1 className="text-4xl font-semibold tracking-[-0.055em]">
        That counts.
      </h1>

      {!breakMode ? (
        <>
          <p className="mt-3 text-sm text-neutral-500">
            What happened?
          </p>

          {continueMode ? (
            /* KEEP GOING → only show the two time choices */
            <div className="mt-9 flex flex-col items-center gap-3">

              <p className="text-sm text-neutral-500">
                How much longer?
              </p>

              <button
                onClick={() => continueFocus(10)}
                className="soft-button rounded-full border border-neutral-200 bg-white px-7 py-3 text-sm"
              >
                Focus a little more · 10 min
              </button>

              <button
                onClick={() => continueFocus(25)}
                className="soft-button rounded-full border border-neutral-200 bg-white px-7 py-3 text-sm"
              >
                Deep focus · 25 min
              </button>

            </div>
          ) : (
            /* NORMAL TIMER FINISHED → show the 3 choices */
            <div className="mt-9 flex flex-col items-center gap-3">

              <button
                onClick={completeTask}
                className="start-button rounded-full px-8 py-4 text-sm font-semibold"
                style={{ background: accent }}
              >
                TASK DONE
              </button>

              <button
                onClick={() => setContinueMode(true)}
                className="soft-button rounded-full border border-neutral-200 bg-white px-7 py-3 text-sm"
              >
                KEEP GOING
              </button>

              <button
                onClick={notYet}
                className="soft-button rounded-full px-5 py-2 text-xs text-neutral-400"
              >
                I CANNOT FOCUS
              </button>

            </div>
          )}
        </>
      ) : (
        /* BREAK */
        <>
          <p className="mt-3 text-sm leading-6 text-neutral-500">
            Avoid digital devices. Walk, drink some water, stretch, nap, or meditate.
          </p>

          <div className="mt-9 flex flex-col items-center gap-3">

            <button
              onClick={() => startBreak(2)}
              className="soft-button rounded-full border border-neutral-200 bg-white px-7 py-3 text-sm"
            >
              2 min break
            </button>

            <button
              onClick={() => startBreak(5)}
              className="soft-button rounded-full border border-neutral-200 bg-white px-7 py-3 text-sm"
            >
              5 min break
            </button>

            <button
              onClick={() => {
  setBreakMode(false);
  setContinuationFocus(false);
  setContinueMode(false);
  setSessionEndAt(null);
  setPhase("next");
}}
              className="soft-button rounded-full px-5 py-2 text-xs text-neutral-400"
            >
              SKIP BREAK
            </button>

          </div>
        </>
      )}

    </div>
  </main>
)}

      {/* RESET */}
      {phase === "reset" && (
        <main className="fade-in mx-auto flex min-h-[calc(100vh-90px)] w-full max-w-2xl flex-col justify-center px-6 pb-20">
          <div className="mx-auto w-full max-w-md text-center">
            <div
              className="mx-auto mb-6 h-2 w-2 rounded-full"
              style={{ background: accent }}
            />

            <h1 className="text-4xl font-semibold tracking-[-0.055em]">
              You're here now.
            </h1>

            <p className="mt-4 text-[15px] leading-6 text-neutral-500">
              The old plan doesn't matter.
            </p>

            <div className="mt-10">
              <p className="mb-4 text-xs font-medium text-neutral-400">
                How much time do you have?
              </p>

              <div className="flex flex-wrap justify-center gap-2">
                {[10, 30, 60, 120].map((value) => (
                  <button
                    key={value}
                    onClick={() =>
                      setTimeAvailable(value)
                    }
                    className={`soft-button rounded-full border px-4 py-2.5 text-sm ${
                      timeAvailable === value
                        ? "border-black bg-black text-white"
                        : "border-neutral-200 bg-white text-neutral-700"
                    }`}
                  >
                    {value === 120
                      ? "2+ hrs"
                      : value === 60
                        ? "1 hr"
                        : `${value} min`}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-8">
              <p className="mb-4 text-xs font-medium text-neutral-400">
                How's your energy?
              </p>

              <div className="flex justify-center gap-2">
                {[
                  ["low", "Low"],
                  ["okay", "Okay"],
                  ["high", "High"],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    onClick={() =>
                      setEnergy(
                        value as "low" | "okay" | "high",
                      )
                    }
                    className={`soft-button rounded-full border px-4 py-2.5 text-sm ${
                      energy === value
                        ? "border-black bg-black text-white"
                        : "border-neutral-200 bg-white text-neutral-700"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={startReset}
              disabled={!timeAvailable}
              className="start-button mt-10 rounded-full px-9 py-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-30"
              style={{ background: accent }}
            >
              LET'S START
            </button>
          </div>
        </main>
      )}

      {/* SETTINGS */}
      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/20 p-4 sm:items-center">
          <div className="fade-in w-full max-w-sm rounded-[28px] bg-white p-6 shadow-2xl">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-lg font-semibold">
                Settings
              </h2>

              <button
                onClick={() => setShowSettings(false)}
                className="rounded-full px-2 py-1 text-neutral-400 hover:bg-neutral-100"
              >
                ×
              </button>
            </div>

            <div className="rounded-2xl bg-[#FAF9F5] p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-neutral-600">
                  Completed
                </span>

                <span className="text-sm font-semibold">
                  {completedCount}
                </span>
              </div>
            </div>

            <button
              onClick={clearAllData}
              className="mt-5 w-full rounded-full border border-neutral-200 px-4 py-3 text-sm text-red-500 transition hover:bg-red-50"
            >
              Clear all data
            </button>
          </div>
        </div>
      )}
      {showDistractedMessage && (
  <div className="fixed top-6 left-1/2 z-50 -translate-x-1/2">
    <div className="fade-in rounded-full bg-black px-5 py-3 text-sm text-white shadow-lg">
      No worries. You're back now. Let's keep going.
    </div>
  </div>
)}
{showReturnPrompt && phase === "focus" && (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/10 px-6">
    <div className="fade-in w-full max-w-sm rounded-[28px] bg-white p-7 text-center shadow-2xl">

      <h2 className="text-xl font-semibold tracking-[-0.03em]">
        Welcome back.
      </h2>

      <p className="mt-3 text-sm leading-6 text-neutral-500">
     Your focus session paused while you were away.
      </p>

      <div className="mt-7 flex flex-col items-center gap-3">

        <button
         onClick={() => {
  const remaining = Math.max(
    0,
    Math.ceil(
      ((awaySessionEndAt ?? Date.now()) - Date.now()) / 1000
    ),
  );

  setShowReturnPrompt(false);
  setWasAway(false);
  setAwaySessionEndAt(null);

  if (remaining <= 0) {
    setSecondsLeft(0);
    playCompletionChime();
    setPhase("done");
  } else {
    setSecondsLeft(remaining);
    setSessionEndAt(Date.now() + remaining * 1000);
  }
}}
        >
         
  I WAS WORKING
</button>
<button
 onClick={() => {
  const remaining = secondsLeft;

  setShowReturnPrompt(false);
  setWasAway(false);
  setAwaySessionEndAt(null);

  setShowDistractedMessage(true);

  window.setTimeout(() => {
    setShowDistractedMessage(false);
  }, 2500);

  if (remaining > 0) {
    setSessionEndAt(Date.now() + remaining * 1000);
  } else {
    setSecondsLeft(0);
    playCompletionChime();
    setPhase("done");
  }
}}
  className="start-button rounded-full px-8 py-3 text-sm font-semibold text-black"
  style={{ background: accent }}
>
  I GOT DISTRACTED
</button>

      </div>

    </div>
  </div>
)}
      {/* Tiny footer */}
      <div className="pointer-events-none fixed bottom-5 left-0 right-0 text-center">
        <span className="text-[9px] font-medium uppercase tracking-[0.25em] text-neutral-300">
          one thing at a time
        </span>
      </div>
    </div>
  );
}
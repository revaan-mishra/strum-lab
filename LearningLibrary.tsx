import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, ChevronDown, Play } from "lucide-react";
import { catalog, type Song } from "./engine";
import { learningPath, rhythmLessons } from "./learn";
import type { Lesson } from "./learn";
import { read, write } from "./storage";
import { useSaved } from "./shared";
import { PracticeLab } from "./PracticeLab";
import { drillTopics, studioDrills } from "./drills";

export const practiceKey = "sl-learning-practice";

export function normalizePractice(saved: unknown): string[] {
  return Array.isArray(saved)
    ? learningPath.filter(({ id }) => saved.includes(id)).map(({ id }) => id)
    : [];
}

export function readPractice(): string[] {
  return normalizePractice(read(practiceKey, []));
}

export const nextLesson = (practiced: string[]) =>
  learningPath.find(({ id }) => !practiced.includes(id));

// Remember a finished lesson. Returns false when this browser cannot store it.
export function markPracticed(id: string, checked = true) {
  const saved = new Set(readPractice());
  if (checked) saved.add(id);
  else saved.delete(id);
  try {
    write(practiceKey, normalizePractice([...saved]));
    return true;
  } catch {
    return false;
  }
}

// The lesson or exercise a chart belongs to. Whole songs count only when they were
// opened as a lesson.
const everything = [...learningPath, ...rhythmLessons, ...studioDrills];
export const lessonFor = (song: Song, id?: string) =>
  everything.find((l) => (id ? l.id === id : false)) ||
  everything.find((l) => l.song.id === song.id && !catalog.includes(l.song));

const opened: Record<string, string> = {}; // The last item chosen in each list.

export const lessonOptions = (lesson: Lesson) => ({
  lesson: lesson.id,
  mode: lesson.mode,
  loop: lesson.loop,
  click: lesson.mode !== "Play along",
});

// A short list beside the chosen item. On a phone, the item opens in the list.
function Browser({
  items,
  first,
  label,
  verb,
  start,
  done,
  mark,
}: {
  items: Lesson[];
  first?: string;
  label: string;
  verb: string;
  start: (lesson: Lesson) => void;
  done?: string[];
  mark?: (id: string, checked: boolean) => void;
}) {
  const [chosen, choose] = useState(first || opened[label] || items[0].id);
  const active = items.find(({ id }) => id === chosen) || items[0];
  return (
    <ol
      className="browser"
      role="list"
      aria-label={label}
      style={{ gridTemplateRows: `repeat(${items.length}, auto) 1fr` }}
    >
      {items.map((item, index) => {
        const open = item === active,
          finished = done?.includes(item.id);
        return (
          <li key={item.id} role="listitem">
            <button
              type="button"
              className="browserRow"
              aria-expanded={open}
              aria-label={item.title + (finished ? ", practiced" : "")}
              onClick={() => {
                opened[label] = item.id;
                choose(item.id);
              }}
            >
              {done && (
                <span className={"learningStep" + (finished ? " done" : "")}>
                  {finished ? <Check size={15} /> : index + 1}
                </span>
              )}
              <strong>{item.title}</strong>
              <small>{item.minutes} min</small>
              <ChevronDown size={16} aria-hidden="true" />
            </button>
            {open && (
              <article
                className="browserDetail"
                style={{ gridRow: `1 / ${items.length + 2}` }}
              >
                <h3>{item.title}</h3>
                <p>{item.description}</p>
                <p className="learningGoal">
                  <strong>Goal</strong> {item.goal}
                </p>
                <div className="learningCardActions">
                  <button
                    type="button"
                    className="primary"
                    aria-label={`${verb}: ${item.title}`}
                    onClick={() => start(item)}
                  >
                    <Play size={16} aria-hidden="true" /> {verb}
                  </button>
                  {mark && (
                    <label className="learningCheck">
                      <input
                        type="checkbox"
                        aria-label={`Practiced ${item.title}`}
                        checked={!!finished}
                        onChange={(event) =>
                          mark(item.id, event.target.checked)
                        }
                      />
                      Practiced
                    </label>
                  )}
                </div>
              </article>
            )}
          </li>
        );
      })}
    </ol>
  );
}

const groups: { name: string; items: Lesson[] }[] = [
  { name: "Strumming", items: rhythmLessons },
  ...drillTopics.map((topic) => ({
    name: topic === "Rhythm" ? "Timing" : topic,
    items: studioDrills.filter((drill) => drill.topic === topic),
  })),
];

export function LearningLibrary({
  open,
  onSongs,
  media,
}: {
  open: (song: Song, options?: ReturnType<typeof lessonOptions>) => void;
  onSongs: () => void;
  media?: React.ReactNode;
}) {
  const [practiced, setPracticed] = useState(readPractice);
  const [storageMessage, setStorageMessage] = useState("");
  const [saved, setTab] = useSaved("sl-library-tab", "Lessons");
  const [group, setGroup] = useState(
    () => groups.find((g) => g.name === opened.group) || groups[0],
  );
  const tabs = ["Lessons", "Exercises", "Practice tools"];
  if (media) tabs.push("My media");
  const tab = tabs.includes(saved) ? saved : "Lessons";
  const bar = useRef<HTMLDivElement>(null);
  const next = nextLesson(practiced);

  useEffect(() => {
    function syncPractice(event: StorageEvent) {
      if (!event.key || event.key === practiceKey) setPracticed(readPractice());
    }
    window.addEventListener("storage", syncPractice);
    return () => window.removeEventListener("storage", syncPractice);
  }, []);

  function markPractice(id: string, checked: boolean) {
    const kept = markPracticed(id, checked);
    if (kept) setPracticed(readPractice());
    setStorageMessage(
      kept ? "" : "Your practice check could not be saved in this browser.",
    );
  }
  const start = (lesson: Lesson) => open(lesson.song, lessonOptions(lesson));

  function handleKeys(event: React.KeyboardEvent) {
    const at = tabs.indexOf(tab),
      step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const to = (at + step + tabs.length) % tabs.length;
    setTab(tabs[to]);
    bar.current?.querySelectorAll("button")[to].focus();
  }

  return (
    <div className="learningLibrary">
      <div className="learningIntro">
        <h1>Learning Library</h1>
        <button type="button" className="outline" onClick={onSongs}>
          Find a song <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>
      <div
        className="libraryTabs"
        role="tablist"
        aria-label="Library sections"
        ref={bar}
        onKeyDown={handleKeys}
      >
        {tabs.map((name) => (
          <button
            type="button"
            key={name}
            role="tab"
            id={"library-" + name.replace(" ", "-")}
            aria-selected={tab === name}
            aria-controls="library-panel"
            tabIndex={tab === name ? 0 : -1}
            onClick={() => setTab(name)}
          >
            {name}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id="library-panel"
        aria-labelledby={"library-" + tab.replace(" ", "-")}
      >
        {tab === "Lessons" && (
          <>
            <div className="lessonProgress">
              <p>
                {next
                  ? practiced.length
                    ? `${practiced.length} of ${learningPath.length} lessons practiced. Next: ${next.title}`
                    : "New to guitar? Start with lesson 1 and work down the list."
                  : "You’ve practiced every lesson."}
              </p>
              <progress
                aria-label="Lessons marked practiced"
                value={practiced.length}
                max={learningPath.length}
              />
            </div>
            <div className="learningStorageMessage" role="status">
              {storageMessage}
            </div>
            <Browser
              label="Lessons"
              items={learningPath}
              first={next?.id}
              verb="Start lesson"
              start={start}
              done={practiced}
              mark={markPractice}
            />
          </>
        )}
        {tab === "Exercises" && (
          <>
            <div
              className="labChoices learningFilters"
              role="group"
              aria-label="Exercise type"
            >
              {groups.map((option) => (
                <button
                  type="button"
                  className="outline"
                  key={option.name}
                  aria-pressed={group === option}
                  onClick={() => {
                    opened.group = option.name;
                    setGroup(option);
                  }}
                >
                  {option.name} <small>{option.items.length}</small>
                </button>
              ))}
            </div>
            <Browser
              key={group.name}
              label={group.name + " exercises"}
              items={group.items}
              verb="Start exercise"
              start={start}
            />
          </>
        )}
        {tab === "Practice tools" && (
          <PracticeLab
            onStudio={(id) => {
              const drill = studioDrills.find((entry) => entry.id === id);
              if (drill) start(drill);
            }}
          />
        )}
        {tab === "My media" && media}
      </div>
      {tab !== "Lessons" && tab !== "My media" && (
        <p className="learningCredit">
          Informed by Revaan Mishra’s guitar collection.
        </p>
      )}
    </div>
  );
}

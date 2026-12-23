import React, { useEffect, useState } from "react";
import { ArrowDown, ArrowRight, Play } from "lucide-react";
import type { Song } from "./engine";
import { learningPath, rhythmLessons } from "./learn";
import type { Lesson } from "./learn";
import { read, write } from "./storage";
import { PracticeLab } from "./PracticeLab";
import { drillTopics, studioDrills, type DrillTopic } from "./drills";

export const practiceKey = "sl-learning-practice";

export function normalizePractice(saved: unknown): string[] {
  return Array.isArray(saved)
    ? learningPath.filter(({ id }) => saved.includes(id)).map(({ id }) => id)
    : [];
}

export function readPractice(): string[] {
  return normalizePractice(read(practiceKey, []));
}

function LessonText({ lesson }: { lesson: Lesson }) {
  return (
    <>
      <h3>{lesson.title}</h3>
      <p className="learningMetadata">
        {lesson.focus} <span aria-hidden="true">·</span> {lesson.minutes} min
      </p>
      <p>{lesson.description}</p>
      <p className="learningGoal">
        <strong>Goal</strong> {lesson.goal}
      </p>
    </>
  );
}

function ExerciseCard({
  lesson,
  label,
  start,
}: {
  lesson: Lesson;
  label: string;
  start: (lesson: Lesson) => void;
}) {
  return (
    <li>
      <article className="learningCard">
        <div className="learningCardBody">
          <LessonText lesson={lesson} />
          <div className="learningCardActions">
            <button
              type="button"
              className="outline"
              aria-label={`${label}: ${lesson.title}`}
              onClick={() => start(lesson)}
            >
              <Play size={14} aria-hidden="true" /> {label}
            </button>
          </div>
        </div>
      </article>
    </li>
  );
}

export function LearningLibrary({
  open,
  onSongs,
}: {
  open: (
    song: Song,
    options?: { mode?: string; loop?: boolean; click?: boolean },
  ) => void;
  onSongs: () => void;
}) {
  const [practiced, setPracticed] = useState(readPractice);
  const [storageMessage, setStorageMessage] = useState("");
  const [topic, setTopic] = useState<DrillTopic | "All">("All");
  const next = learningPath.find(({ id }) => !practiced.includes(id));

  useEffect(() => {
    function syncPractice(event: StorageEvent) {
      if (!event.key || event.key === practiceKey) setPracticed(readPractice());
    }
    window.addEventListener("storage", syncPractice);
    return () => window.removeEventListener("storage", syncPractice);
  }, []);

  function markPractice(id: string, checked: boolean) {
    const saved = new Set(readPractice());
    if (checked) saved.add(id);
    else saved.delete(id);
    try {
      const updated = [...saved];
      write(practiceKey, updated);
      setPracticed(updated);
      setStorageMessage("");
    } catch {
      setStorageMessage(
        "Your practice check could not be saved in this browser.",
      );
    }
  }

  function start(lesson: Lesson) {
    open(lesson.song, {
      mode: lesson.mode,
      loop: lesson.loop,
      click: lesson.mode !== "Play along",
    });
  }

  return (
    <div className="learningLibrary">
      <div className="learningIntro">
        <div>
          <h1>Learning Library</h1>
          <p>
            Train your ear, explore the fretboard, or take a specific skill into
            Studio with your guitar.
          </p>
        </div>
        <button type="button" className="outline" onClick={onSongs}>
          Find a song <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>

      <nav className="learningJump" aria-label="Library sections">
        <a href="#practice-lab">
          Practice lab <ArrowDown size={14} aria-hidden="true" />
        </a>
        <a href="#studio-drills">
          Studio drills <ArrowDown size={14} aria-hidden="true" />
        </a>
        <a href="#learning-path">
          Learning path <ArrowDown size={14} aria-hidden="true" />
        </a>
        <a href="#rhythm-exercises">
          Rhythm exercises <ArrowDown size={14} aria-hidden="true" />
        </a>
      </nav>

      <PracticeLab
        onStudio={(id) => {
          const drill = studioDrills.find((entry) => entry.id === id);
          if (drill) start(drill);
        }}
      />

      <section className="learningSection" aria-labelledby="studio-drills">
        <h2 id="studio-drills" tabIndex={-1}>
          Studio drills
        </h2>
        <p>Open a short score with a loop and metronome ready to play.</p>
        <div
          className="labChoices learningFilters"
          role="group"
          aria-label="Filter Studio drills"
        >
          {(["All", ...drillTopics] as const).map((option) => (
            <button
              type="button"
              className="outline"
              key={option}
              aria-pressed={topic === option}
              onClick={() => setTopic(option)}
            >
              {option}
            </button>
          ))}
        </div>
        <ul className="learningExercises" role="list">
          {studioDrills
            .filter((drill) => topic === "All" || drill.topic === topic)
            .map((drill) => (
              <ExerciseCard
                key={drill.id}
                lesson={drill}
                label="Open in Studio"
                start={start}
              />
            ))}
        </ul>
      </section>

      <section className="learningSection" aria-labelledby="learning-path">
        <h2 id="learning-path" tabIndex={-1}>
          Learning path
        </h2>
        <p>
          Start with the first lesson or pick a skill. After practicing, check
          it off to keep your place in this browser.
        </p>
        <div
          className="learningOverview"
          aria-labelledby="learning-next-heading"
        >
          <div>
            <h2 id="learning-next-heading">
              {next ? (
                <>
                  <span>Next lesson</span>
                  {next.title}
                </>
              ) : (
                "You’ve checked off every lesson"
              )}
            </h2>
            <p>
              {practiced.length} of {learningPath.length} lessons marked
              practiced
            </p>
            <progress
              aria-label="Lessons marked practiced"
              value={practiced.length}
              max={learningPath.length}
            />
          </div>
          <div className="learningOverviewActions">
            {next && (
              <button
                type="button"
                className="primary"
                aria-label={`Start next lesson: ${next.title}`}
                onClick={() => start(next)}
              >
                <Play size={16} aria-hidden="true" /> Start next lesson
              </button>
            )}
          </div>
        </div>
        <div className="learningStorageMessage" role="status">
          {storageMessage}
        </div>
        <ol className="learningPath" role="list">
          {learningPath.map((lesson, index) => (
            <li key={lesson.id}>
              <article className="learningCard">
                <span className="learningStep" aria-hidden="true">
                  {index + 1}
                </span>
                <div className="learningCardBody">
                  <LessonText lesson={lesson} />
                  <div className="learningCardActions">
                    <button
                      type="button"
                      className="outline"
                      aria-label={`Start lesson: ${lesson.title}`}
                      onClick={() => start(lesson)}
                    >
                      <Play size={14} aria-hidden="true" /> Start lesson
                    </button>
                    <label className="learningCheck">
                      <input
                        type="checkbox"
                        aria-label={`Practiced ${lesson.title}`}
                        checked={practiced.includes(lesson.id)}
                        onChange={(event) =>
                          markPractice(lesson.id, event.target.checked)
                        }
                      />
                      Practiced
                    </label>
                  </div>
                </div>
              </article>
            </li>
          ))}
        </ol>
      </section>

      <section className="learningSection" aria-labelledby="rhythm-exercises">
        <h2 id="rhythm-exercises" tabIndex={-1}>
          Rhythm exercises
        </h2>
        <p>
          Pick a pattern and repeat it until you can keep the pulse through
          every stroke and rest.
        </p>
        <ul className="learningExercises" role="list">
          {rhythmLessons.map((lesson) => (
            <ExerciseCard
              key={lesson.id}
              lesson={lesson}
              label="Start exercise"
              start={start}
            />
          ))}
        </ul>
      </section>
      <p className="learningCredit">
        Practice lab and Studio drills informed by Revaan Mishra’s guitar
        collection.
      </p>
    </div>
  );
}

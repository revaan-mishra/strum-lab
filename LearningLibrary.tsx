import React, { useEffect, useState } from "react";
import { ArrowDown, ArrowRight, Play } from "lucide-react";
import type { Song } from "./engine";
import { learningPath, rhythmLessons } from "./learn";
import type { Lesson } from "./learn";
import { read, write } from "./storage";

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
            Build a steady strum, learn to change chords in time, and put both
            skills to work in Studio.
          </p>
        </div>
        <button type="button" className="outline" onClick={onSongs}>
          Find a song <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="learningOverview" aria-labelledby="learning-next-heading">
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
            {practiced.length} of {learningPath.length} lessons marked practiced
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
          <a href="#rhythm-exercises">
            Rhythm exercises <ArrowDown size={16} aria-hidden="true" />
          </a>
        </div>
      </div>

      <section className="learningSection" aria-labelledby="learning-path">
        <h2 id="learning-path">Learning path</h2>
        <p>
          Start with the first lesson or pick a skill. After practicing, check
          it off to keep your place in this browser.
        </p>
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
            <li key={lesson.id}>
              <article className="learningCard">
                <div className="learningCardBody">
                  <LessonText lesson={lesson} />
                  <div className="learningCardActions">
                    <button
                      type="button"
                      className="outline"
                      aria-label={`Start exercise: ${lesson.title}`}
                      onClick={() => start(lesson)}
                    >
                      <Play size={14} aria-hidden="true" /> Start exercise
                    </button>
                  </div>
                </div>
              </article>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

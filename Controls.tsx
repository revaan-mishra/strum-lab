import React, {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Check, ChevronDown, Minus, Plus } from "lucide-react";

// A panel that floats above everything, dialogs included, next to its button.
// It closes on Escape or a click elsewhere.
function usePanel() {
  const button = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null),
    wasOpen = useRef(false);
  const [open, set] = useState(false);
  useLayoutEffect(() => {
    const box = panel.current!;
    box.setAttribute("popover", "auto");
    const sync = (e: any) => set(e.newState === "open");
    const most = box.classList.contains("flyout") ? 640 : 380;
    const place = () => {
      if (!box.matches(":popover-open")) return;
      const at = button.current!.getBoundingClientRect(),
        below = innerHeight - at.bottom - 16,
        above = at.top - 16;
      box.style.minWidth = at.width + "px";
      box.style.maxHeight = "";
      const want = Math.min(box.scrollHeight + 2, most),
        up = below < want && above > below;
      box.style.maxHeight = Math.min(most, up ? above : below) + "px";
      box.style.left =
        Math.max(8, Math.min(at.left, innerWidth - box.offsetWidth - 8)) + "px";
      box.style.top =
        (up ? at.top - box.offsetHeight - 6 : at.bottom + 6) + "px";
    };
    const scrolled = (e: globalThis.Event) => {
      if (!box.contains(e.target as Node)) place();
    };
    (box as any).place = place;
    box.addEventListener("toggle", sync);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", scrolled, true);
    return () => {
      box.removeEventListener("toggle", sync);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", scrolled, true);
    };
  }, []);
  useLayoutEffect(() => {
    if (open) (panel.current as any).place();
  }, [open]);
  const show = (on: boolean) => {
    const box = panel.current!;
    if (on === box.matches(":popover-open")) return;
    on ? box.showPopover() : box.hidePopover();
    set(on);
  };
  return {
    button,
    panel,
    open,
    show,
    // A press on the button closes the panel by itself; the click must not reopen it.
    press: {
      onPointerDown: () => {
        wasOpen.current = panel.current!.matches(":popover-open");
      },
      onClick: () => {
        show(!wasOpen.current && !open);
        wasOpen.current = false;
      },
    },
  };
}

// A button that opens a panel of related controls.
export function Flyout({
  label,
  icon,
  children,
}: {
  label: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  const { button, panel, open, show, press } = usePanel();
  return (
    <>
      <button
        ref={button}
        aria-haspopup="dialog"
        aria-expanded={open}
        {...press}
      >
        {icon} {label}
      </button>
      <div
        ref={panel}
        className="panelBox flyout"
        role="dialog"
        aria-label={label}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("[data-close]")) show(false);
        }}
      >
        {children}
      </div>
    </>
  );
}

export function Switch({
  label,
  help,
  on,
  set,
}: {
  label: string;
  help: string;
  on: boolean;
  set: (on: boolean) => void;
}) {
  return (
    <label className="switch">
      <input
        type="checkbox"
        role="switch"
        checked={on}
        onChange={() => set(!on)}
      />
      <span>
        {label}
        <small>{help}</small>
      </span>
    </label>
  );
}

const textOf = (node: React.ReactNode): string =>
  React.Children.toArray(node)
    .map((c: any) => (c?.props ? textOf(c.props.children) : String(c)))
    .join("");

// Takes the same children as a native select, and reports changes the same way.
export function Pick({
  value,
  onChange,
  children,
  "aria-label": label,
}: {
  value: string | number;
  onChange: (e: { target: { value: string } }) => void;
  children: React.ReactNode;
  "aria-label"?: string;
}) {
  const id = useId();
  const { button, panel, open, show, press } = usePanel();
  const [at, point] = useState(-1);
  const typed = useRef({ text: "", time: 0 }).current;
  const options = React.Children.toArray(children).map((c: any) => {
    const text = textOf(c.props.children);
    return {
      text,
      value: String(c.props.value ?? text),
      disabled: !!c.props.disabled,
      hidden: !!c.props.hidden,
    };
  });
  const current = options.findIndex((o) => o.value === String(value));
  const listed = options.map((_, i) => i).filter((i) => !options[i].hidden);
  const usable = listed.filter((i) => !options[i].disabled);
  useEffect(() => {
    if (open) point(usable.includes(current) ? current : (usable[0] ?? -1));
  }, [open]);
  useLayoutEffect(() => {
    if (open)
      panel
        .current!.querySelector("[data-at]")
        ?.scrollIntoView({ block: "nearest" });
  }, [open, at]);
  const choose = (i: number) => {
    show(false);
    button.current!.focus();
    if (i >= 0 && i !== current)
      onChange({ target: { value: options[i].value } });
  };
  const key = (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = usable.indexOf(at),
      last = usable.length - 1;
    const steps: Record<string, number> = {
      ArrowDown: Math.min(last, k + 1),
      ArrowUp: Math.max(0, k - 1),
      PageDown: Math.min(last, k + 8),
      PageUp: Math.max(0, k - 8),
      Home: 0,
      End: last,
    };
    if (e.key in steps) {
      e.preventDefault();
      if (open) point(usable[steps[e.key]] ?? -1);
      else show(true);
    } else if (open && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      choose(at);
    } else if (open && e.key === "Tab") show(false);
    else if (e.key.length === 1 && e.key !== " ") {
      const now = Date.now();
      typed.text = (now - typed.time < 700 ? typed.text : "") + e.key;
      typed.time = now;
      const found = usable.find((i) =>
        options[i].text.toLowerCase().startsWith(typed.text.toLowerCase()),
      );
      if (!open) show(true);
      if (found !== undefined) setTimeout(() => point(found));
    }
  };
  return (
    <span className="pick">
      <button
        type="button"
        ref={button}
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        aria-activedescendant={open && at >= 0 ? id + at : undefined}
        data-value={String(value)}
        onKeyDown={key}
        {...press}
      >
        <span>{options[current]?.text}</span>
        <ChevronDown size={15} aria-hidden />
      </button>
      <div
        ref={panel}
        id={id}
        role="listbox"
        aria-label={(label ? label + " " : "") + "choices"}
        className="panelBox pickList"
        // Inside a label, a click would otherwise press the button again.
        onClick={(e) => e.preventDefault()}
      >
        {open &&
          listed.map((i) => (
            <div
              key={i}
              id={id + i}
              role="option"
              aria-selected={i === current}
              aria-disabled={options[i].disabled || undefined}
              data-value={options[i].value}
              data-at={i === at ? "" : undefined}
              onPointerMove={() => !options[i].disabled && point(i)}
              onClick={() => !options[i].disabled && choose(i)}
            >
              <span>{options[i].text}</span>
              {i === current && <Check size={15} aria-hidden />}
            </div>
          ))}
      </div>
    </span>
  );
}

const SLOWEST = 30,
  FASTEST = 125;

// Speed is one tap away in either direction. The number opens the fine control.
export function Speed({
  speed,
  bpm,
  climb,
  change,
  setClimb,
}: {
  speed: number;
  bpm: number;
  climb: boolean;
  change: (v: number) => void;
  setClimb: (on: boolean) => void;
}) {
  const { button, panel, press } = usePanel();
  const [draft, set] = useState(speed);
  const late = useRef<any>(undefined);
  useEffect(() => {
    clearTimeout(late.current);
    set(speed);
  }, [speed]);
  useEffect(() => () => clearTimeout(late.current), []);
  // Wait for a drag or a run of taps to settle before the music follows.
  const go = (v: number) => {
    const next = Math.max(SLOWEST, Math.min(FASTEST, v));
    set(next);
    clearTimeout(late.current);
    late.current = setTimeout(() => change(next), 180);
  };
  // After a mouse click, Space should play the song again, not press this button.
  const step = (e: React.MouseEvent<HTMLButtonElement>, v: number) => {
    if (e.detail) e.currentTarget.blur();
    go(v);
  };
  const beats = Math.round((bpm * draft) / 100);
  return (
    <div className="speed" role="group" aria-label="Speed">
      <button
        aria-label="Slower"
        title="Slower"
        disabled={draft <= SLOWEST}
        onClick={(e) => step(e, (Math.ceil(draft / 5) - 1) * 5)}
      >
        <Minus size={17} />
      </button>
      <button
        ref={button}
        className="speedNow"
        aria-haspopup="dialog"
        aria-label={`Speed ${draft}%, ${beats} BPM`}
        {...press}
      >
        <strong>{draft}%</strong>
        <small>{beats} BPM</small>
      </button>
      <button
        aria-label="Faster"
        title="Faster"
        disabled={draft >= FASTEST}
        onClick={(e) => step(e, (Math.floor(draft / 5) + 1) * 5)}
      >
        <Plus size={17} />
      </button>
      <div
        ref={panel}
        className="panelBox speedBox"
        role="dialog"
        aria-label="Speed settings"
      >
        <input
          type="range"
          aria-label="Exact speed"
          min={SLOWEST}
          max={FASTEST}
          value={draft}
          onChange={(e) => go(+e.target.value)}
        />
        <div className="speedSteps">
          {[50, 60, 75, 90, 100].map((v) => (
            <button key={v} aria-pressed={draft === v} onClick={() => go(v)}>
              {v}%
            </button>
          ))}
        </div>
        <Switch
          label="Speed up as I loop"
          help="Adds 5% each time round, up to full speed"
          on={climb}
          set={setClimb}
        />
      </div>
    </div>
  );
}

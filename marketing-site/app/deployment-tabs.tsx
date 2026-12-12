"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";

type DeploymentMethod = {
  id: string;
  label: string;
  icon: ReactNode;
  preview: ReactNode;
};

export function DeploymentTabs({
  title,
  eyebrow,
  methods,
}: {
  title: string;
  eyebrow: string;
  methods: DeploymentMethod[];
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const tabButtons = useRef<(HTMLButtonElement | null)[]>([]);

  function handleTabKeys(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    const last = methods.length - 1;
    const destinations: Record<string, number> = {
      ArrowRight: (index + 1) % methods.length,
      ArrowLeft: (index + last) % methods.length,
      ArrowDown: (index + 1) % methods.length,
      ArrowUp: (index + last) % methods.length,
      Home: 0,
      End: last,
    };
    const next = destinations[event.key];
    if (typeof next !== "number") return;
    event.preventDefault();
    setActiveIndex(next);
    tabButtons.current[next]?.focus();
  }

  return (
    <section
      id="deploy"
      className="deployment-examples shell"
      aria-labelledby="deployment-examples-title"
    >
      <p className="deployment-eyebrow">{eyebrow}</p>
      <h2 id="deployment-examples-title">{title}</h2>
      <div
        className="deployment-tab-list"
        role="tablist"
        aria-orientation="horizontal"
        aria-labelledby="deployment-examples-title"
      >
        {methods.map(({ id, label, icon }, index) => (
          <button
            ref={(button) => {
              tabButtons.current[index] = button;
            }}
            key={id}
            id={`deployment-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={index === activeIndex}
            aria-controls={`deployment-panel-${id}`}
            tabIndex={index === activeIndex ? 0 : -1}
            onClick={() => setActiveIndex(index)}
            onKeyDown={(event) => handleTabKeys(event, index)}
          >
            {icon}
            {label}
          </button>
        ))}
      </div>
      <div className="deployment-preview">
        {methods.map(({ id, preview }, index) => (
          <div
            key={id}
            id={`deployment-panel-${id}`}
            role="tabpanel"
            aria-labelledby={`deployment-tab-${id}`}
            aria-hidden={index !== activeIndex}
            inert={index !== activeIndex}
            tabIndex={index === activeIndex ? 0 : -1}
          >
            {preview}
          </div>
        ))}
      </div>
    </section>
  );
}

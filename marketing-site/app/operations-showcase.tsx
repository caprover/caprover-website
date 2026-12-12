"use client";

import Image from "next/image";
import { useRef, useState, type ReactNode } from "react";
import type { Messages } from "@/i18n/messages";

export type OperationsItem = {
  id: "runtime" | "rollback" | "https";
  title: string;
  description: string;
  viewTitle: string;
  viewMeta: string;
  imageSrc: string;
  imageWidth: number;
  imageHeight: number;
  imageAlt: string;
  caption: string;
};

type View = OperationsItem["id"] | "deploy";

const icons = {
  deploy: "m3 5 5 5-5 5m8 0h6",
  https: "M6 9V6a4 4 0 0 1 8 0v3M4 9h12v9H4zM10 13v1",
  runtime: "M1 10h4l3-7 4 14 3-7h4",
  rollback: "M3 3v5h5M3 8a7.5 7.5 0 1 1 .5 6",
};

export function OperationsShowcase({
  title,
  switcherAriaLabel,
  tour,
  items,
  terminalLabel,
  terminalAriaLabel,
  dashboardLabel,
  dashboardSrc,
  dashboardAlt,
  mark,
  terminal,
}: {
  title: string;
  switcherAriaLabel: string;
  tour: Messages["homepage"]["operations"]["tour"];
  items: OperationsItem[];
  terminalLabel: string;
  terminalAriaLabel: string;
  dashboardLabel: string;
  dashboardSrc: string;
  dashboardAlt: string;
  mark: ReactNode;
  terminal: ReactNode;
}) {
  const [view, setView] = useState<View>("deploy");
  const [replay, setReplay] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const item = items.find((item) => item.id === view);
  const image = {
    src: item?.imageSrc ?? dashboardSrc,
    width: item?.imageWidth ?? 1420,
    height: item?.imageHeight ?? 778,
  };

  return (
    <div className="hero-specimen" id="features">
      <h2 id="operations-title" className="sr-only">
        {title}
      </h2>
      <div className="operations-stage" id="operations-bento-stage">
        {items.map((entry) => (
          <div
            key={entry.id}
            className="operations-copy"
            hidden={entry.id !== view}
          >
            <div className="specimen-bar">
              <span className="specimen-bar-meta">{entry.viewMeta}</span>
            </div>
            <div>
              <h3>{entry.title}</h3>
              <p>{entry.description}</p>
            </div>
          </div>
        ))}
        {!item && (
          <div
            className="hero-terminal-frame"
            role="region"
            aria-label={terminalAriaLabel}
          >
            <div className="specimen-bar">
              <span className="terminal-lights" aria-hidden="true" />
              <code className="specimen-bar-meta">
                <span className="sr-only">{terminalLabel} </span>~/web-api
              </code>
              <button
                type="button"
                aria-label={tour.replay}
                title={tour.replay}
                onClick={() => setReplay((n) => n + 1)}
              >
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <path d={icons.rollback} />
                </svg>
              </button>
            </div>
            <div key={replay}>{terminal}</div>
          </div>
        )}
        <figure className="operations-bento-frame">
          <button
            type="button"
            className="operations-zoom"
            aria-label={tour.expand}
            aria-describedby="screenshot-description"
            title={tour.expand}
            onClick={() => dialog.current?.showModal()}
          >
            <span className="specimen-bar">
              {mark}
              <span>{item?.viewTitle ?? dashboardLabel}</span>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M3 7V3h4m6 0h4v4m0 6v4h-4m-6 0H3v-4" />
              </svg>
            </span>
            <span
              className="operations-screenshot-surface"
              id="screenshot-description"
            >
              <Image
                unoptimized
                {...image}
                alt={item?.imageAlt ?? dashboardAlt}
                loading="eager"
                fetchPriority="high"
              />
            </span>
          </button>
        </figure>
      </div>

      <div
        className="operations-list"
        role="group"
        aria-label={switcherAriaLabel}
      >
        {(["deploy", "https", "runtime", "rollback"] as const).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === view}
            aria-controls="operations-bento-stage"
            onClick={() => setView(id)}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d={icons[id]} />
            </svg>
            {tour[id]}
          </button>
        ))}
      </div>

      <dialog
        ref={dialog}
        className="operations-dialog"
        aria-label={item?.viewTitle ?? dashboardLabel}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <div className="specimen-bar">
          {item?.viewTitle ?? dashboardLabel}
          <button
            type="button"
            aria-label={tour.close}
            onClick={() => dialog.current?.close()}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="m4 4 12 12M4 16 16 4" />
            </svg>
          </button>
        </div>
        <div className="operations-full-size">
          <Image unoptimized {...image} alt={item?.imageAlt ?? dashboardAlt} />
        </div>
        <p>{item?.caption ?? title}</p>
      </dialog>
    </div>
  );
}

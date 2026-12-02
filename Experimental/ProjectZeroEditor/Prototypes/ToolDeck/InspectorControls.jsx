//============================================================================================================================================
//                                                          INSPECTORCONTROLS.JSX
//============================================================================================================================================
// 🧩 Texture Studio inspector primitives ported to React in ToolDeck's monochrome dark + #3b82f6 blue theme:
//   • PropertyGroup   — collapsible 20 px rounded group with header icon / accent bar, right status tag, and optional hint
//   • MetricTrio      — 3-column 15 px rounded KPI strip
//   • SectionTabs     — full-bleed inspector tab bar with optional count indicator
//   • FilterSelect    — searchable dropdown with prefix, subtitle rows, and active radio dot
//   • ChannelSelector — removable PBR channel chips + searchable "+ Channel" popover with Add All / Clear
//   • MultiStopStrip  — live gradient preview + editable multi-stop swatches backed by ColourWheel
//   • FalloffCurve    — interactive SVG cubic Hermite spline editor with preset buttons
//   • OperationRow    — rounded pill button strip.

import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, Plus, Search, X } from "lucide-react";
import { ColourWheel, NormalizeHexColour } from "./ColourWheel.jsx";
import "./InspectorControls.css";

export function PropertyGroup({ Title, Symbol = null, RightNote = null, Hint = "", DefaultOpen = true, Content, children })
{
  const [Open, AssignOpen] = useState(DefaultOpen);
  const Body = Content ?? children;
  const Icon = Symbol;
  return (
    <section className={"ic-group" + (Open ? " open" : " closed")}>
      <button
        type="button"
        className="ic-group-head"
        aria-expanded={Open}
        onClick={() => AssignOpen(!Open)}
      >
        {Icon ? <Icon size={14} strokeWidth={1.65} className="ic-group-icon" /> : <i className="ic-group-bar" />}
        <span className="ic-group-title">{Title}</span>
        {RightNote !== null && RightNote !== undefined && <span className="ic-group-note">{RightNote}</span>}
        <ChevronDown size={13} className={"ic-group-chev" + (Open ? "" : " folded")} />
      </button>
      {Open && (
        <div className="ic-group-body">
          {Hint && <p className="ic-hint">{Hint}</p>}
          {Body}
        </div>
      )}
    </section>
  );
}

export function MetricTrio({ Metrics = [] })
{
  return (
    <div className="ic-trio">
      {Metrics.map((Entry) => (
        <div key={Entry.Label} className={"ic-kpi" + (Entry.Lit ? " lit" : "")}>
          <span className="ic-kpi-label">{Entry.Label}</span>
          <strong className="ic-kpi-reading">{Entry.Reading}</strong>
          {Entry.Sub && <small className="ic-kpi-sub">{Entry.Sub}</small>}
        </div>
      ))}
    </div>
  );
}

export function SectionTabs({ Tabs = [], Current, AssignCurrent, AriaLabel = "Inspector tabs" })
{
  return (
    <div className="ic-tabs" role="tablist" aria-label={AriaLabel}>
      {Tabs.map((Tab) =>
      {
        const Entry = typeof Tab === "string" ? { Key: Tab, Label: Tab } : Tab;
        const Active = Current === Entry.Key;
        const Icon = Entry.Symbol;
        return (
          <button
            key={Entry.Key}
            type="button"
            role="tab"
            aria-selected={Active}
            className={"ic-tab" + (Active ? " on" : "")}
            onClick={() => AssignCurrent(Entry.Key)}
          >
            {Icon && <Icon size={12} strokeWidth={1.7} />}
            <span>{Entry.Label}</span>
            {Entry.Count !== undefined && <em className="ic-tab-count">{Entry.Count}</em>}
          </button>
        );
      })}
    </div>
  );
}

export function FilterSelect({
  Label,
  Prefix = "",
  Options = [],
  Current,
  AssignCurrent,
  Placeholder = "Filter...",
  Disabled = false,
})
{
  const [Open, AssignOpen] = useState(false);
  const [Query, AssignQuery] = useState("");
  const RootRef = useRef(null);

  useEffect(() =>
  {
    if (!Open) return;
    const HandlePointer = (Event) =>
    {
      if (RootRef.current && !RootRef.current.contains(Event.target)) AssignOpen(false);
    };
    const HandleKey = (Event) =>
    {
      if (Event.key === "Escape") AssignOpen(false);
    };
    document.addEventListener("pointerdown", HandlePointer);
    window.addEventListener("keydown", HandleKey);
    return () =>
    {
      document.removeEventListener("pointerdown", HandlePointer);
      window.removeEventListener("keydown", HandleKey);
    };
  }, [Open]);

  const Normalized = Options.map((Entry) =>
    typeof Entry === "string" ? { Key: Entry, Label: Entry, Sub: "" } : Entry,
  );
  const ActiveEntry = Normalized.find((Entry) => String(Entry.Key) === String(Current)) || Normalized[0];
  const Needle = Query.trim().toLowerCase();
  const ShownOptions = Normalized.filter(
    (Entry) => !Needle || `${Entry.Label} ${Entry.Sub || ""}`.toLowerCase().includes(Needle),
  );

  return (
    <div className={"ic-filter" + (Disabled ? " disabled" : "")} ref={RootRef}>
      {Label && <span className="fd-label">{Label}</span>}
      <button
        type="button"
        disabled={Disabled}
        className="ic-filter-trigger"
        aria-haspopup="listbox"
        aria-expanded={Open}
        onClick={() => AssignOpen(!Open)}
      >
        {Prefix && <span className="ic-filter-prefix">{Prefix}</span>}
        <span className="ic-filter-current">{ActiveEntry?.Label || "Choose…"}</span>
        <span className="fd-caret-divider"><ChevronDown size={12} /></span>
      </button>

      {Open && (
        <div className="ic-popover" role="listbox" aria-label={Label || Prefix || "Options"}>
          <div className="ic-popover-search">
            <Search size={12} />
            <input
              type="text"
              autoFocus
              value={Query}
              placeholder={Placeholder}
              aria-label={Placeholder}
              onChange={(Event) => AssignQuery(Event.target.value)}
            />
          </div>
          <div className="ic-popover-list">
            {ShownOptions.map((Entry) =>
            {
              const Chosen = String(Entry.Key) === String(Current);
              return (
                <button
                  key={Entry.Key}
                  type="button"
                  role="option"
                  aria-selected={Chosen}
                  className={"ic-popover-option" + (Chosen ? " on" : "")}
                  onClick={() =>
                  {
                    AssignCurrent(Entry.Key, Entry);
                    AssignOpen(false);
                    AssignQuery("");
                  }}
                >
                  <span className="ic-popover-copy">
                    <strong>{Entry.Label}</strong>
                    {Entry.Sub && <small>{Entry.Sub}</small>}
                  </span>
                  {Chosen && <i className="ic-radio-dot" />}
                </button>
              );
            })}
            {!ShownOptions.length && <div className="ic-popover-empty">No matching entries</div>}
          </div>
        </div>
      )}
    </div>
  );
}

export function ChannelSelector({
  Label = "PBR Channels",
  Channels = [],
  ActiveKeys = [],
  AssignActiveKeys,
  AddLabel = "Channel",
  Disabled = false,
})
{
  const [Open, AssignOpen] = useState(false);
  const [Query, AssignQuery] = useState("");
  const RootRef = useRef(null);

  useEffect(() =>
  {
    if (!Open) return;
    const HandlePointer = (Event) =>
    {
      if (RootRef.current && !RootRef.current.contains(Event.target)) AssignOpen(false);
    };
    document.addEventListener("pointerdown", HandlePointer);
    return () => document.removeEventListener("pointerdown", HandlePointer);
  }, [Open]);

  const ActiveSet = new Set(ActiveKeys);
  const EnabledList = Channels.filter((Ch) => ActiveSet.has(Ch.Key));
  const Remaining = Channels.filter((Ch) => !ActiveSet.has(Ch.Key));
  const Needle = Query.trim().toLowerCase();
  const FilteredRemaining = Remaining.filter(
    (Ch) => !Needle || `${Ch.Label} ${Ch.Sub || ""} ${Ch.Key}`.toLowerCase().includes(Needle),
  );

  const RemoveKey = (Key) =>
  {
    if (Disabled) return;
    AssignActiveKeys(ActiveKeys.filter((Entry) => Entry !== Key));
  };

  const AppendKey = (Key) =>
  {
    if (Disabled || ActiveSet.has(Key)) return;
    AssignActiveKeys([...ActiveKeys, Key]);
  };

  return (
    <div className={"ic-ch-row" + (Disabled ? " disabled" : "")} ref={RootRef}>
      <span className="fd-label">{Label}</span>
      <div className="ic-ch-strip">
        <div className="ic-ch-chips">
          {EnabledList.map((Ch) => (
            <button
              key={Ch.Key}
              type="button"
              disabled={Disabled}
              className="ic-ch-chip"
              title={`Remove ${Ch.Label}`}
              onClick={() => RemoveKey(Ch.Key)}
            >
              <i />
              <span>{Ch.Label}</span>
              <X size={10} />
            </button>
          ))}
          {!EnabledList.length && <span className="ic-ch-empty">None enabled — add from selector</span>}
        </div>

        <button
          type="button"
          disabled={Disabled}
          className="ic-ch-add"
          aria-expanded={Open}
          onClick={() => AssignOpen(!Open)}
        >
          <Plus size={11} />
          <span>{AddLabel}</span>
          <em>{Remaining.length ? `(${Remaining.length})` : "✓"}</em>
          <span className="fd-caret-divider"><ChevronDown size={11} /></span>
        </button>
      </div>

      {Open && (
        <div className="ic-popover ic-ch-popover" role="group" aria-label={`Add ${Label}`}>
          <div className="ic-popover-search">
            <Search size={12} />
            <input
              type="text"
              autoFocus
              value={Query}
              placeholder="Filter channels..."
              onChange={(Event) => AssignQuery(Event.target.value)}
            />
          </div>
          <div className="ic-popover-list">
            {FilteredRemaining.map((Ch) => (
              <button
                key={Ch.Key}
                type="button"
                className="ic-popover-option"
                onClick={() => AppendKey(Ch.Key)}
              >
                <span className="ic-popover-copy">
                  <strong>{Ch.Label}</strong>
                  {Ch.Sub && <small>{Ch.Sub}</small>}
                </span>
                <span className="ic-add-tag">+ Add</span>
              </button>
            ))}
            {!FilteredRemaining.length && (
              <div className="ic-popover-empty">
                {Remaining.length ? "No matching channels" : "All channels enabled"}
              </div>
            )}
          </div>
          <div className="ic-popover-foot">
            <button type="button" onClick={() => { AssignActiveKeys(Channels.map((Ch) => Ch.Key)); AssignOpen(false); }}>
              Enable all
            </button>
            <button type="button" onClick={() => { AssignActiveKeys([]); AssignOpen(false); }}>
              Clear
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const FallbackStops = ["#1d3c78", "#3b82f6", "#7dd3fc", "#f8fafc", "#64748b", "#ef4444"];

export function MultiStopStrip({ Label = "Gradient stops", Stops = ["#18181b", "#e4e4e7"], AssignStops, Disabled = false })
{
  const SafeStops = Array.isArray(Stops) && Stops.length >= 2 ? Stops : ["#18181b", "#e4e4e7"];
  const [EditingIndex, AssignEditingIndex] = useState(null);
  const ActiveIndex = EditingIndex !== null && EditingIndex < SafeStops.length ? EditingIndex : null;
  const GradientCss = `linear-gradient(90deg, ${SafeStops.join(", ")})`;

  return (
    <div className={"ic-stops" + (Disabled ? " disabled" : "")}>
      <div className="fd-label-line">
        <span className="fd-label">{Label}</span>
        <small className="ic-stops-count">{SafeStops.length}/8</small>
      </div>
      <div className="ic-stops-bar" style={{ background: GradientCss }} />
      <div className="ic-stops-list">
        {SafeStops.map((Hex, Index) =>
        {
          const Clean = NormalizeHexColour(Hex);
          const Open = ActiveIndex === Index;
          return (
            <div key={Index} className={"ic-stop-chip" + (Open ? " on" : "")}>
              <button
                type="button"
                disabled={Disabled}
                className="ic-stop-dot"
                style={{ background: Clean }}
                aria-label={`Edit stop ${Index + 1}`}
                onClick={() => AssignEditingIndex(Open ? null : Index)}
              />
              <span onClick={() => !Disabled && AssignEditingIndex(Open ? null : Index)}>{Clean.toUpperCase()}</span>
              {SafeStops.length > 2 && (
                <button
                  type="button"
                  disabled={Disabled}
                  className="ic-stop-del"
                  aria-label={`Remove stop ${Index + 1}`}
                  onClick={() =>
                  {
                    const Next = SafeStops.filter((_, At) => At !== Index);
                    AssignStops(Next);
                    if (ActiveIndex === Index) AssignEditingIndex(null);
                  }}
                >
                  <X size={10} />
                </button>
              )}
            </div>
          );
        })}
        {SafeStops.length < 8 && (
          <button
            type="button"
            disabled={Disabled}
            className="ic-stop-add"
            onClick={() =>
            {
              const NextHex = FallbackStops[SafeStops.length % FallbackStops.length];
              AssignStops([...SafeStops, NextHex]);
              AssignEditingIndex(SafeStops.length);
            }}
          >
            <Plus size={11} />
            <span>Stop</span>
          </button>
        )}
      </div>
      {ActiveIndex !== null && (
        <ColourWheel
          Colour={SafeStops[ActiveIndex]}
          Label={`${Label} ${ActiveIndex + 1}`}
          Disabled={Disabled}
          AssignColour={(Hex) =>
          {
            const Next = SafeStops.map((Entry, At) => (At === ActiveIndex ? Hex : Entry));
            AssignStops(Next);
          }}
        />
      )}
    </div>
  );
}

const CurvePresets = [
  ["Linear", [[0, 0], [1, 1]]],
  ["Ease", [[0, 0], [0.35, 0.14], [0.7, 0.82], [1, 1]]],
  ["Punch", [[0, 0], [0.22, 0.72], [0.62, 0.94], [1, 1]]],
  ["S-Curve", [[0, 0], [0.28, 0.08], [0.72, 0.92], [1, 1]]],
  ["Bell", [[0, 0], [0.22, 0.86], [0.5, 1], [0.78, 0.86], [1, 0]]],
  ["Flat", [[0, 1], [1, 1]]],
];

function SampleHermite(Points, T)
{
  const X = Math.max(0, Math.min(1, T));
  if (!Array.isArray(Points) || !Points.length) return X;
  if (Points.length === 1) return Math.max(0, Math.min(1, Points[0][1]));
  const Sorted = [...Points].sort((A, B) => A[0] - B[0]);
  if (X <= Sorted[0][0]) return Math.max(0, Math.min(1, Sorted[0][1]));
  if (X >= Sorted[Sorted.length - 1][0]) return Math.max(0, Math.min(1, Sorted[Sorted.length - 1][1]));
  for (let At = 0; At < Sorted.length - 1; At++)
  {
    const [X0, Y0] = Sorted[At], [X1, Y1] = Sorted[At + 1];
    if (X >= X0 && X <= X1)
    {
      const Span = Math.max(1e-5, X1 - X0);
      const U = (X - X0) / Span;
      const P0 = Sorted[Math.max(0, At - 1)];
      const P3 = Sorted[Math.min(Sorted.length - 1, At + 2)];
      const M0 = ((Y1 - P0[1]) / Math.max(1e-4, X1 - P0[0])) * Span * 0.5;
      const M1 = ((P3[1] - Y0) / Math.max(1e-4, P3[0] - X0)) * Span * 0.5;
      const U2 = U * U, U3 = U2 * U;
      return Math.max(0, Math.min(1, (2 * U3 - 3 * U2 + 1) * Y0 + (U3 - 2 * U2 + U) * M0 + (-2 * U3 + 3 * U2) * Y1 + (U3 - U2) * M1));
    }
  }
  return Math.max(0, Math.min(1, Sorted[Sorted.length - 1][1]));
}

export function FalloffCurve({ Label = "Falloff curve", Detail = "", Points, AssignPoints, Disabled = false })
{
  const Width = 200, Height = 92, Pad = 8;
  const SvgRef = useRef(null);
  const [DragIndex, AssignDragIndex] = useState(-1);

  const Sorted = [...(Array.isArray(Points) && Points.length >= 2 ? Points : [[0, 0], [1, 1]])]
    .sort((A, B) => A[0] - B[0]);

  const ToSvg = (Nx, Ny) => [Pad + Nx * (Width - Pad * 2), Height - Pad - Ny * (Height - Pad * 2)];
  const FromPointer = (Event) =>
  {
    const Rect = SvgRef.current.getBoundingClientRect();
    const Rw = Math.max(1, Rect.width), Rh = Math.max(1, Rect.height);
    const Sx = ((Event.clientX - Rect.left) / Rw) * Width;
    const Sy = ((Event.clientY - Rect.top) / Rh) * Height;
    return [
      Math.max(0, Math.min(1, (Sx - Pad) / (Width - Pad * 2))),
      Math.max(0, Math.min(1, 1 - (Sy - Pad) / (Height - Pad * 2))),
    ];
  };

  let StrokePath = "";
  for (let StepAt = 0; StepAt <= 32; StepAt++)
  {
    const Tx = StepAt / 32;
    const Ty = SampleHermite(Sorted, Tx);
    const [Vx, Vy] = ToSvg(Tx, Ty);
    StrokePath += StepAt === 0 ? `M ${Vx.toFixed(1)} ${Vy.toFixed(1)}` : ` L ${Vx.toFixed(1)} ${Vy.toFixed(1)}`;
  }
  const AreaPath = `${StrokePath} L ${Width - Pad} ${Height - Pad} L ${Pad} ${Height - Pad} Z`;

  return (
    <div className={"ic-curve" + (Disabled ? " disabled" : "")}>
      <div className="ic-curve-head">
        <span className="fd-label">{Label}</span>
        {Detail && <small>{Detail}</small>}
      </div>
      <svg
        ref={SvgRef}
        viewBox={`0 0 ${Width} ${Height}`}
        className="ic-curve-svg"
        onContextMenu={(Event) => Event.preventDefault()}
        onPointerDown={(Event) =>
        {
          if (Disabled) return;
          const Working = Sorted.map(([Px, Py]) => [Px, Py]);
          const [Nx, Ny] = FromPointer(Event);
          let BestAt = -1, BestDist = 0.085;
          Working.forEach(([Px, Py], At) =>
          {
            const Dist = Math.hypot(Px - Nx, Py - Ny);
            if (Dist < BestDist) { BestDist = Dist; BestAt = At; }
          });
          if (Event.button === 2)
          {
            if (BestAt > 0 && BestAt < Working.length - 1 && Working.length > 2)
            {
              Working.splice(BestAt, 1);
              AssignPoints(Working);
            }
            return;
          }
          if (BestAt < 0)
          {
            Working.push([Nx, Ny]);
            Working.sort((A, B) => A[0] - B[0]);
            BestAt = Working.findIndex((Pt) => Pt[0] === Nx && Pt[1] === Ny);
            AssignPoints(Working);
          }
          AssignDragIndex(BestAt);
          Event.currentTarget.setPointerCapture?.(Event.pointerId);
        }}
        onPointerMove={(Event) =>
        {
          if (Disabled || DragIndex < 0) return;
          const Working = Sorted.map(([Px, Py]) => [Px, Py]);
          if (DragIndex >= Working.length) return;
          const [Nx, Ny] = FromPointer(Event);
          if (DragIndex === 0) Working[0] = [0, Ny];
          else if (DragIndex === Working.length - 1) Working[Working.length - 1] = [1, Ny];
          else
          {
            const Lo = Working[DragIndex - 1][0] + 0.02;
            const Hi = Working[DragIndex + 1][0] - 0.02;
            Working[DragIndex] = [Math.max(Lo, Math.min(Hi, Nx)), Ny];
          }
          AssignPoints(Working);
        }}
        onPointerUp={() => AssignDragIndex(-1)}
        onPointerCancel={() => AssignDragIndex(-1)}
      >
        <g className="ic-curve-grid">
          {[0.25, 0.5, 0.75].map((Frac) =>
          {
            const Gx = Pad + Frac * (Width - Pad * 2);
            const Gy = Pad + Frac * (Height - Pad * 2);
            return (
              <React.Fragment key={Frac}>
                <line x1={Gx} x2={Gx} y1={Pad} y2={Height - Pad} />
                <line x1={Pad} x2={Width - Pad} y1={Gy} y2={Gy} />
              </React.Fragment>
            );
          })}
        </g>
        <line x1={Pad} y1={Height - Pad} x2={Width - Pad} y2={Pad} className="ic-curve-diag" />
        <path d={AreaPath} className="ic-curve-area" />
        <path d={StrokePath} className="ic-curve-path" />
        {Sorted.map(([Px, Py], At) =>
        {
          const [Cx, Cy] = ToSvg(Px, Py);
          return (
            <circle
              key={At}
              cx={Cx}
              cy={Cy}
              r={At === DragIndex ? 5.2 : 4}
              className={"ic-curve-handle" + (At === DragIndex ? " on" : "")}
            />
          );
        })}
      </svg>
      <div className="ic-curve-presets">
        {CurvePresets.map(([PresetName, PresetPts]) => (
          <button
            key={PresetName}
            type="button"
            disabled={Disabled}
            onClick={() => AssignPoints(PresetPts.map(([X, Y]) => [X, Y]))}
          >
            {PresetName}
          </button>
        ))}
      </div>
    </div>
  );
}

export function OperationRow({ Buttons = [] })
{
  return (
    <div className="ic-ops">
      {Buttons.map((Btn) =>
      {
        const Icon = Btn.Symbol;
        return (
          <button
            key={Btn.Label}
            type="button"
            disabled={Btn.Disabled}
            title={Btn.Title || undefined}
            className={"ic-op-btn" + (Btn.Tone ? " " + Btn.Tone : "")}
            onClick={Btn.Run}
          >
            {Icon && <Icon size={13} strokeWidth={1.7} />}
            <span>{Btn.Label}</span>
          </button>
        );
      })}
    </div>
  );
}

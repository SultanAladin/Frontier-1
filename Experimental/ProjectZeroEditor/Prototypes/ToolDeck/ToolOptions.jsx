//============================================================================================================================================
//                                                              TOOLOPTIONS.JSX
//============================================================================================================================================
// 🧩 Split-view tool context panel (opened on right-click in the viewport or right-click on any tool button in the deck).
// Laid out like an Outliner + Inspector pair rather than a grid:
//   • Left rail  — searchable vertical list of setting categories (with live one-line summaries), sibling tools in the group, and actions.
//   • Right pane — full Inspector for the selected setting category (e.g. Stroke → thickness, radius, colour, angle, opacity, spacing…),
//                  including an interactive stroke preview pad on brush and vector stroke categories.

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { RotateCcw, Repeat, X, Search, ChevronRight } from "lucide-react";
import { Fields } from "./Fields.jsx";
import { CategoriesOf } from "./ToolSettings.js";
import "./ToolOptions.css";

function DefaultCurve()
{
  const Pts = [];
  for (let Step = 0; Step <= 44; Step++)
  {
    const T = Step / 44;
    Pts.push([0.1 + T * 0.8, 0.52 + Math.sin(T * Math.PI * 2) * 0.24 * (1 - T * 0.25), 0.35 + Math.sin(T * Math.PI) * 0.65]);
  }
  return Pts;
}

// Live stroke preview pad inspired by Texture Studio's DigitalStrokePreview: drag to paint your own path, or reset to the S-curve.
function StrokePad({ Read })
{
  const CanvasRef = useRef(null);
  const Drawn = useRef(null);
  const ActiveId = useRef(null);
  const [Revision, AssignRevision] = useState(0);

  const Thickness = Read("thickness", 18);
  const Radius = Read("radius", 40);
  const Colour = Read("colour", "#3b82f6");
  const Angle = Read("angle", 0);
  const Opacity = Read("strength", 80) / 100;
  const Spacing = Math.max(4, Read("spacing", 12)) / 100;
  const Hardness = Read("hardness", 65) / 100;
  const Roundness = Read("roundness", 100) / 100;
  const TaperStart = Read("taperStart", 10) / 100;
  const TaperEnd = Read("taperEnd", 15) / 100;
  const Tip = Read("tip", "Round");

  useEffect(() =>
  {
    const Canvas = CanvasRef.current;
    if (!Canvas) return;
    const Pen = Canvas.getContext("2d");
    const W = Canvas.width;
    const H = Canvas.height;
    Pen.clearRect(0, 0, W, H);

    // Subtle dark checker backdrop so opacity and thickness read clearly.
    const Cell = 14;
    for (let Y = 0; Y < H; Y += Cell)
    {
      for (let X = 0; X < W; X += Cell)
      {
        Pen.fillStyle = ((X / Cell + Y / Cell) & 1) ? "#161616" : "#121212";
        Pen.fillRect(X, Y, Cell, Cell);
      }
    }

    const Points = Drawn.current || DefaultCurve();
    const BaseRadius = Math.max(2, Math.min(34, (Thickness * 0.55 + Radius * 0.22)));
    const StepPx = Math.max(1.8, BaseRadius * Spacing * 1.35);
    const Rad = (Angle * Math.PI) / 180;
    const Flat = Tip === "Chisel flat" ? 0.32 : Roundness;

    let Distance = 0;
    let Total = 0;
    for (let I = 1; I < Points.length; I++)
      Total += Math.hypot((Points[I][0] - Points[I - 1][0]) * W, (Points[I][1] - Points[I - 1][1]) * H);
    Total = Math.max(1, Total);

    let Carry = 0;
    for (let I = 1; I < Points.length; I++)
    {
      const X0 = Points[I - 1][0] * W, Y0 = Points[I - 1][1] * H, P0 = Points[I - 1][2] ?? 1;
      const X1 = Points[I][0] * W, Y1 = Points[I][1] * H, P1 = Points[I][2] ?? 1;
      const Seg = Math.hypot(X1 - X0, Y1 - Y0);
      if (Seg < 0.001) continue;
      let At = Carry;
      while (At <= Seg)
      {
        const U = At / Seg;
        const X = X0 + (X1 - X0) * U;
        const Y = Y0 + (Y1 - Y0) * U;
        const Along = (Distance + At) / Total;
        const StartFactor = TaperStart > 0.01 ? Math.min(1, Along / (TaperStart * 0.45 + 0.02)) : 1;
        const EndFactor = TaperEnd > 0.01 ? Math.min(1, (1 - Along) / (TaperEnd * 0.45 + 0.02)) : 1;
        const Pressure = P0 + (P1 - P0) * U;
        const R = Math.max(1.2, BaseRadius * StartFactor * EndFactor * (0.45 + Pressure * 0.55));

        Pen.save();
        Pen.translate(X, Y);
        Pen.rotate(Rad);
        Pen.scale(1, Math.max(0.15, Flat));
        if (Tip === "Square")
        {
          Pen.globalAlpha = Math.min(1, Opacity * 0.75);
          Pen.fillStyle = Colour;
          Pen.fillRect(-R, -R, R * 2, R * 2);
        }
        else
        {
          const Grad = Pen.createRadialGradient(0, 0, R * Hardness * 0.85, 0, 0, R);
          Grad.addColorStop(0, Colour);
          Grad.addColorStop(1, Hardness >= 0.96 ? Colour : Colour + "00");
          Pen.globalAlpha = Math.min(1, Opacity * (Spacing < 0.2 ? 0.55 : 0.85));
          Pen.fillStyle = Grad;
          Pen.beginPath();
          Pen.arc(0, 0, R, 0, Math.PI * 2);
          Pen.fill();
        }
        Pen.restore();
        At += StepPx;
      }
      Carry = At - Seg;
      Distance += Seg;
    }
  }, [Thickness, Radius, Colour, Angle, Opacity, Spacing, Hardness, Roundness, TaperStart, TaperEnd, Tip, Revision]);

  const Locate = (Event) =>
  {
    const Rect = CanvasRef.current.getBoundingClientRect();
    return [
      Math.max(0, Math.min(1, (Event.clientX - Rect.left) / Rect.width)),
      Math.max(0, Math.min(1, (Event.clientY - Rect.top) / Rect.height)),
      Event.pointerType === "mouse" ? 0.85 : Math.max(0.15, Event.pressure || 0.85),
    ];
  };

  return (
    <div className="to-preview">
      <div className="to-preview-head">
        <span>Stroke preview</span>
        <small>Drag across pad to test</small>
        <button type="button" aria-label="Reset stroke preview" title="Reset sample curve" onClick={() => { Drawn.current = null; AssignRevision((N) => N + 1); }}>
          <RotateCcw size={11} />
        </button>
      </div>
      <canvas
        ref={CanvasRef}
        width={640}
        height={128}
        aria-label="Interactive stroke preview"
        onPointerDown={(Event) =>
        {
          if (Event.button !== 0) return;
          ActiveId.current = Event.pointerId;
          Drawn.current = [Locate(Event)];
          Event.currentTarget.setPointerCapture(Event.pointerId);
          AssignRevision((N) => N + 1);
        }}
        onPointerMove={(Event) =>
        {
          if (ActiveId.current !== Event.pointerId || !Drawn.current) return;
          if (Drawn.current.length < 360) Drawn.current.push(Locate(Event));
          AssignRevision((N) => N + 1);
        }}
        onPointerUp={(Event) =>
        {
          if (ActiveId.current !== Event.pointerId) return;
          ActiveId.current = null;
          if (Event.currentTarget.hasPointerCapture(Event.pointerId)) Event.currentTarget.releasePointerCapture(Event.pointerId);
        }}
      />
    </div>
  );
}

export function ToolOptions({ Spot, Workspace, Active, Read, Write, Run, Reset, ResetKeys, Last, Close })
{
  const Inside = useRef(null);
  const [Place, AssignPlace] = useState({ Left: Spot.X, Top: Spot.Y, Ready: false });
  const [ChosenKey, AssignChosenKey] = useState(null);
  const [Query, AssignQuery] = useState("");

  const Group = Workspace.Groups.find((Each) => Each.Key === Active?.Group) || Workspace.Groups[0];
  const Tool = Group?.Tools.find((Each) => Each.Key === Active?.Tool) || Group?.Tools[0];
  const Categories = useMemo(() => (Tool ? CategoriesOf(Workspace.Key, Group.Key, Tool.Key) : []), [Workspace.Key, Group?.Key, Tool?.Key]);

  const Needle = Query.trim().toLowerCase();
  const FilteredCategories = useMemo(() =>
  {
    if (!Needle) return Categories;
    return Categories.filter((Category) =>
      Category.Label.toLowerCase().includes(Needle) ||
      Category.Fields.some((Field) => (Field.Label || "").toLowerCase().includes(Needle)),
    );
  }, [Categories, Needle]);

  const ActiveCategory = FilteredCategories.find((Each) => Each.Key === ChosenKey) || FilteredCategories[0] || Categories[0];

  useEffect(() =>
  {
    if (Categories.length && !Categories.some((Each) => Each.Key === ChosenKey))
      AssignChosenKey(Categories[0].Key);
  }, [Workspace.Key, Group?.Key, Tool?.Key]);

  useEffect(() =>
  {
    const Press = (Event) => { if (!Inside.current?.contains(Event.target)) Close(); };
    const Key = (Event) => { if (Event.key === "Escape") { Event.preventDefault(); Close(); } };
    const Timer = setTimeout(() => { addEventListener("pointerdown", Press, true); addEventListener("keydown", Key); });
    return () => { clearTimeout(Timer); removeEventListener("pointerdown", Press, true); removeEventListener("keydown", Key); };
  }, []);

  useLayoutEffect(() =>
  {
    const Box = Inside.current?.getBoundingClientRect();
    if (!Box) return;
    const Left = Math.max(8, Math.min(Spot.X, innerWidth - Box.width - 8));
    const Top = Math.max(8, Math.min(Spot.Y, innerHeight - Box.height - 8));
    AssignPlace({ Left, Top, Ready: true });
  }, [Active?.Tool, ChosenKey]);

  if (!Tool)
    return createPortal(
      <div className="to to-empty-box ready" ref={Inside} style={{ left: Spot.X, top: Spot.Y }} role="dialog" aria-label="Tool settings">
        <p className="to-none">No tool is active in {Workspace.Label}. Pick one in the toolbar.</p>
      </div>,
      document.body,
    );

  const Symbol = Tool.Symbol;
  const Siblings = Group.Tools.filter((Each) => Each.Mode === "Tool");
  const ShownFields = Needle && ActiveCategory
    ? ActiveCategory.Fields.filter((Field) => (Field.Label || "").toLowerCase().includes(Needle) || ActiveCategory.Label.toLowerCase().includes(Needle))
    : ActiveCategory?.Fields || [];

  const ResetSection = () =>
  {
    if (!ActiveCategory) return;
    const Keys = ActiveCategory.Fields.map((Field) => Field.Key).filter(Boolean);
    if (ResetKeys) ResetKeys(Keys);
    else for (const Field of ActiveCategory.Fields) if (Field.Key && Field.Start !== undefined) Write(Field.Key, Field.Start);
  };

  return createPortal(
    <div
      className={"to to-split" + (Place.Ready ? " ready" : "")}
      ref={Inside}
      style={{ left: Place.Left, top: Place.Top }}
      role="dialog"
      aria-label={Tool.Label + " settings"}
      onContextMenu={(Event) => Event.preventDefault()}
    >
      <header className="to-head">
        <span className="to-icon"><Symbol size={17} strokeWidth={1.7} /></span>
        <span className="to-title">
          <strong>{Tool.Label}</strong>
          <small>{Group.Label} · {Workspace.Label} · {Tool.Hint}</small>
        </span>
        {Tool.Shortcut && <kbd className="td-key">{Tool.Shortcut}</kbd>}
        <button type="button" className="to-reset-all" onClick={Reset} title={"Reset all " + Tool.Label.toLowerCase() + " settings"}>
          <RotateCcw size={11} />Reset
        </button>
        <button type="button" className="to-close" aria-label="Close tool settings" title="Close (Esc)" onClick={Close}>
          <X size={14} />
        </button>
      </header>

      <div className="to-body">
        {/* Left Outliner-style rail: setting categories + group tools + one-shot actions (strictly vertical list, never a grid). */}
        <aside className="to-rail" aria-label="Tool settings outliner">
          <label className="to-search">
            <Search size={12} />
            <input
              value={Query}
              onChange={(Event) => AssignQuery(Event.target.value)}
              placeholder="Filter settings…"
              aria-label="Filter tool settings"
            />
            {Query && <button type="button" onClick={() => AssignQuery("")} aria-label="Clear filter">×</button>}
          </label>

          <div className="to-rail-scroll">
            <div className="to-rail-caption">SETTINGS</div>
            <nav className="to-categories" aria-label="Tool settings sections">
              {FilteredCategories.map((Category) =>
              {
                const CatIcon = Category.Symbol;
                const On = ActiveCategory?.Key === Category.Key;
                return (
                  <button
                    key={Category.Key}
                    type="button"
                    className={"to-cat-row" + (On ? " selected" : "")}
                    aria-pressed={On}
                    onClick={() => AssignChosenKey(Category.Key)}
                  >
                    <span className="to-cat-icon"><CatIcon size={14} strokeWidth={1.6} /></span>
                    <span className="to-cat-text">
                      <strong>{Category.Label}</strong>
                      <small>{Category.Summary ? Category.Summary(Read) : `${Category.Fields.length} settings`}</small>
                    </span>
                    <ChevronRight size={12} className="to-cat-chevron" />
                  </button>
                );
              })}
              {!FilteredCategories.length && <p className="to-rail-empty">No settings match “{Query}”</p>}
            </nav>

            {Siblings.length > 1 && !Needle && (
              <>
                <div className="to-rail-caption">{Group.Label.toUpperCase()}</div>
                <div className="to-siblings" role="list" aria-label={Group.Label + " tools"}>
                  {Siblings.map((Each) =>
                  {
                    const Mark = Each.Symbol;
                    const Current = Each.Key === Tool.Key;
                    return (
                      <button
                        key={Each.Key}
                        type="button"
                        className={"to-sibling-row" + (Current ? " on" : "")}
                        aria-pressed={Current}
                        onClick={() => Run(Group.Key, Each.Key)}
                      >
                        <Mark size={13} strokeWidth={1.7} />
                        <span>{Each.Label}</span>
                        {Each.Shortcut && <kbd className="td-key">{Each.Shortcut}</kbd>}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {!Needle && (
              <>
                <div className="to-rail-caption">COMMANDS</div>
                <div className="to-lines">
                  <button type="button" disabled={!Last} onClick={() => { Run(Last.Group, Last.Tool); Close(); }}>
                    <Repeat size={13} />
                    <span>{Last ? "Repeat " + Last.Label : "Repeat last command"}</span>
                    {Last?.Shortcut && <kbd className="td-key">{Last.Shortcut}</kbd>}
                  </button>
                  <button type="button" onClick={Reset}>
                    <RotateCcw size={13} />
                    <span>Reset {Tool.Label.toLowerCase()}</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </aside>

        {/* Right Inspector pane: full settings for the selected left-hand category. */}
        <section className="to-inspector" aria-label={(ActiveCategory?.Label || Tool.Label) + " inspector"}>
          {ActiveCategory ? (
            <>
              <div className="to-inspector-head">
                <div>
                  <small>{Tool.Label.toUpperCase()} / {ActiveCategory.Label.toUpperCase()}</small>
                  <h2>{ActiveCategory.Label}</h2>
                  {ActiveCategory.Note && <p>{ActiveCategory.Note}</p>}
                </div>
                <button type="button" className="to-section-reset" onClick={ResetSection} title={"Reset " + ActiveCategory.Label.toLowerCase()}>
                  <RotateCcw size={11} />Reset
                </button>
              </div>
              {ActiveCategory.Preview === "stroke" && <StrokePad Read={Read} />}
              <Fields List={ShownFields} Read={Read} Write={Write} Compact RowSwitches />
            </>
          ) : (
            <p className="to-none">Choose a category on the left to inspect its settings.</p>
          )}
        </section>
      </div>
    </div>,
    document.body,
  );
}

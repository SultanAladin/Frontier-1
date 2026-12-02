//============================================================================================================================================
//                                                                FIELDS.JSX
//============================================================================================================================================
// 🧩 Controls shared by the Inspector, LayerInspector and the split-view tool panel, in the Project Zero editor look (monochrome, one
// blue accent). A field is plain description:
//   { Type: "Slider",   Key, Label, Min, Max, Step, Unit, Start }   drag anywhere on the row, click number to type, double-click resets
//   { Type: "Switch",   Key, Label, Start, Symbol }                 tile with ON / OFF (or horizontal row when RowSwitches is true)
//   { Type: "Choice",   Key, Label, Options, Start }                segmented control
//   { Type: "Dropdown", Key, Label, Options, Start }                select dropdown for larger option sets
//   { Type: "Colour",   Key, Label, Start, Swatches? }              swatch + hex code + optional quick swatches
//   { Type: "Text",     Key, Label, Start, Placeholder? }           single-line text field
//   { Type: "Readout",  Label, Text }                               read-only line; Text may be a function of Read

import React, { useRef, useState } from "react";
import { Check, Minus, ChevronDown } from "lucide-react";
import "./Fields.css";

const Decimals = (Step = 1) => (Step >= 1 ? 0 : Math.min(3, String(Step).split(".")[1]?.length || 2));
const Tight = ["%", "°", "×"];
export const Shown = (Field, Number_) => Number(Number_ ?? Field.Start ?? 0).toFixed(Decimals(Field.Step)) + (Field.Unit ? (Tight.includes(Field.Unit) ? "" : " ") + Field.Unit : "");

function SliderField({ Field, Current, Write, Compact, Disabled })
{
  const Track = useRef(null);
  const [Typing, AssignTyping] = useState(null);
  const Span = Field.Max - Field.Min;
  const Step = Field.Step || 1;
  const Safe = Number.isFinite(Current) ? Current : Field.Start;
  const Clamp = (Next) => Math.min(Field.Max, Math.max(Field.Min, Math.round(Next / Step) * Step));
  const Place = (Event) =>
  {
    if (Disabled) return;
    const Rect = Track.current.getBoundingClientRect();
    Write(Field.Key, Clamp(Field.Min + ((Event.clientX - Rect.left) / Rect.width) * Span));
  };
  const Share = Math.max(0, Math.min(1, (Safe - Field.Min) / Span));
  const FinishTyping = () =>
  {
    if (Typing === null) return;
    const Parsed = parseFloat(Typing);
    if (Number.isFinite(Parsed)) Write(Field.Key, Clamp(Parsed));
    AssignTyping(null);
  };
  return (
    <div
      ref={Track}
      className={"fd-slider" + (Compact ? " compact" : "") + (Disabled ? " disabled" : "")}
      role="slider"
      tabIndex={Disabled ? -1 : 0}
      aria-label={Field.Label}
      aria-disabled={Disabled || undefined}
      aria-valuemin={Field.Min}
      aria-valuemax={Field.Max}
      aria-valuenow={Safe}
      aria-valuetext={Shown(Field, Safe)}
      title="Drag to change · click number to type · double-click to reset"
      onPointerDown={(Event) =>
      {
        if (Disabled || Event.button !== 0 || Event.target.closest?.(".fd-slider-edit, .fd-slider-number-btn")) return;
        Event.currentTarget.setPointerCapture(Event.pointerId);
        Place(Event);
      }}
      onPointerMove={(Event) => { if (!Disabled && Event.currentTarget.hasPointerCapture(Event.pointerId)) Place(Event); }}
      onDoubleClick={(Event) => { if (!Disabled && !Event.target.closest?.(".fd-slider-edit")) Write(Field.Key, Field.Start); }}
      onKeyDown={(Event) =>
      {
        if (Disabled || Typing !== null) return;
        const Nudge = (Event.shiftKey ? 10 : 1) * Step;
        if (Event.key === "ArrowRight" || Event.key === "ArrowUp") { Event.preventDefault(); Write(Field.Key, Clamp(Safe + Nudge)); }
        if (Event.key === "ArrowLeft" || Event.key === "ArrowDown") { Event.preventDefault(); Write(Field.Key, Clamp(Safe - Nudge)); }
      }}
    >
      <span className="fd-slider-label">{Field.Label}</span>
      {Typing !== null ? (
        <input
          className="fd-slider-edit"
          type="number"
          step={Step}
          min={Field.Min}
          max={Field.Max}
          value={Typing}
          autoFocus
          aria-label={Field.Label + " number"}
          onChange={(Event) => AssignTyping(Event.target.value)}
          onBlur={FinishTyping}
          onKeyDown={(Event) =>
          {
            if (Event.key === "Enter") { Event.preventDefault(); FinishTyping(); }
            if (Event.key === "Escape") { Event.preventDefault(); AssignTyping(null); }
          }}
        />
      ) : (
        <button
          type="button"
          className="fd-slider-number fd-slider-number-btn"
          disabled={Disabled}
          tabIndex={-1}
          onClick={(Event) => { Event.stopPropagation(); if (!Disabled) AssignTyping(String(Safe.toFixed(Decimals(Step)))); }}
        >
          {Shown(Field, Safe)}
        </button>
      )}
      <i className="fd-slider-track"><b style={{ width: Share * 100 + "%" }} /></i>
    </div>
  );
}

function SwitchTile({ Field, Current, Write, Disabled })
{
  const Symbol = Field.Symbol;
  return (
    <button type="button" disabled={Disabled} className={"fd-switch" + (Current ? " on" : "")} aria-pressed={!!Current} onClick={() => Write(Field.Key, !Current)}>
      <span className="fd-switch-icon">{Symbol ? <Symbol size={15} strokeWidth={1.7} /> : Current ? <Check size={14} /> : <Minus size={14} />}</span>
      <strong>{Field.Label}</strong>
      <small>{Current ? "ON" : "OFF"}</small>
    </button>
  );
}

function SwitchRow({ Field, Current, Write, Compact, Disabled })
{
  const Symbol = Field.Symbol;
  return (
    <button
      type="button"
      disabled={Disabled}
      role="switch"
      aria-checked={!!Current}
      className={"fd-switch-row" + (Current ? " on" : "") + (Compact ? " compact" : "")}
      onClick={() => Write(Field.Key, !Current)}
    >
      {Symbol && <span className="fd-switch-row-icon"><Symbol size={14} strokeWidth={1.7} /></span>}
      <span className="fd-switch-row-label">{Field.Label}</span>
      <span className="fd-switch-pill"><i /></span>
    </button>
  );
}

function ChoiceField({ Field, Current, Write, Disabled })
{
  return (
    <div className="fd-choice">
      <span>{Field.Label}</span>
      <div role="radiogroup" aria-label={Field.Label}>
        {Field.Options.map((Option) => (
          <button key={Option} type="button" disabled={Disabled} role="radio" aria-checked={Current === Option} className={Current === Option ? "on" : ""} onClick={() => Write(Field.Key, Option)}>{Option}</button>
        ))}
      </div>
    </div>
  );
}

function DropdownField({ Field, Current, Write, Compact, Disabled })
{
  return (
    <label className={"fd-dropdown" + (Compact ? " compact" : "")}>
      <span>{Field.Label}</span>
      <span className="fd-dropdown-box">
        <select aria-label={Field.Label} disabled={Disabled} value={Current} onChange={(Event) => Write(Field.Key, Event.target.value)}>
          {Field.Options.map((Option) =>
          {
            const Entry = typeof Option === "string" ? { Key: Option, Label: Option } : Option;
            return <option key={Entry.Key} value={Entry.Key}>{Entry.Label}</option>;
          })}
        </select>
        <ChevronDown size={12} />
      </span>
    </label>
  );
}

function ColourField({ Field, Current, Write, Compact, Disabled })
{
  const Safe = typeof Current === "string" && Current.startsWith("#") ? Current : Field.Start || "#3b82f6";
  return (
    <div className={"fd-colour-block" + (Compact ? " compact" : "")}>
      <label className={"fd-colour" + (Compact ? " compact" : "") + (Disabled ? " disabled" : "")}>
        <span>{Field.Label}</span>
        <i style={{ background: Safe }} />
        <code>{Safe.toUpperCase()}</code>
        <input type="color" disabled={Disabled} value={Safe} onChange={(Event) => Write(Field.Key, Event.target.value)} aria-label={Field.Label} />
      </label>
      {Field.Swatches?.length > 0 && (
        <div className="fd-swatches" role="group" aria-label={Field.Label + " swatches"}>
          {Field.Swatches.map((Hex) => (
            <button
              key={Hex}
              type="button"
              disabled={Disabled}
              className={Safe.toLowerCase() === Hex.toLowerCase() ? "on" : ""}
              style={{ background: Hex }}
              aria-label={`Choose ${Hex}`}
              aria-pressed={Safe.toLowerCase() === Hex.toLowerCase()}
              onClick={() => Write(Field.Key, Hex)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function TextField({ Field, Current, Write, Compact, Disabled })
{
  return (
    <label className={"fd-text" + (Compact ? " compact" : "")}>
      <span>{Field.Label}</span>
      <input
        type="text"
        disabled={Disabled}
        aria-label={Field.Label}
        value={Current ?? Field.Start ?? ""}
        placeholder={Field.Placeholder || ""}
        onChange={(Event) => Write(Field.Key, Event.target.value)}
      />
    </label>
  );
}

// Renders a list of fields; consecutive switches gather into a two-column grid unless RowSwitches is enabled.
export function Fields({ List, Read, Write, Compact = false, RowSwitches = false, Disabled = false })
{
  const Runs = [];
  for (const Field of List)
  {
    const Last = Runs[Runs.length - 1];
    if (!RowSwitches && Field.Type === "Switch" && Last && Last.Switches) Last.Switches.push(Field);
    else Runs.push(!RowSwitches && Field.Type === "Switch" ? { Switches: [Field] } : { Field });
  }
  return (
    <div className={"fd-list" + (Compact ? " compact" : "")}>
      {Runs.map((Run, At) =>
      {
        if (Run.Switches)
          return (
            <div key={"switches" + At} className="fd-switches">
              {Run.Switches.map((Field) => <SwitchTile key={Field.Key} Field={Field} Current={Read(Field.Key, Field.Start)} Write={Write} Disabled={Disabled} />)}
            </div>
          );
        const Field = Run.Field;
        if (Field.Type === "Switch") return <SwitchRow key={Field.Key} Field={Field} Current={Read(Field.Key, Field.Start)} Write={Write} Compact={Compact} Disabled={Disabled} />;
        if (Field.Type === "Slider") return <SliderField key={Field.Key} Field={Field} Current={Read(Field.Key, Field.Start)} Write={Write} Compact={Compact} Disabled={Disabled} />;
        if (Field.Type === "Choice") return <ChoiceField key={Field.Key} Field={Field} Current={Read(Field.Key, Field.Start)} Write={Write} Disabled={Disabled} />;
        if (Field.Type === "Dropdown") return <DropdownField key={Field.Key} Field={Field} Current={Read(Field.Key, Field.Start)} Write={Write} Compact={Compact} Disabled={Disabled} />;
        if (Field.Type === "Colour") return <ColourField key={Field.Key} Field={Field} Current={Read(Field.Key, Field.Start)} Write={Write} Compact={Compact} Disabled={Disabled} />;
        if (Field.Type === "Text") return <TextField key={Field.Key} Field={Field} Current={Read(Field.Key, Field.Start)} Write={Write} Compact={Compact} Disabled={Disabled} />;
        return (
          <div key={Field.Label} className="fd-readout">
            <span>{Field.Label}</span>
            <strong>{typeof Field.Text === "function" ? Field.Text(Read) : Field.Text}</strong>
          </div>
        );
      })}
    </div>
  );
}

// Short constructors used by the dock, inspector and tool lists.
export const Slide = (Key, Label, Min, Max, Start, Unit = "", Step = 1) => ({ Type: "Slider", Key, Label, Min, Max, Start, Unit, Step });
export const Flip = (Key, Label, Start = false, Symbol = null) => ({ Type: "Switch", Key, Label, Start, Symbol });
export const Pick = (Key, Label, Options, Start = Options[0]) => ({ Type: "Choice", Key, Label, Options, Start });
export const Drop = (Key, Label, Options, Start = typeof Options[0] === "string" ? Options[0] : Options[0]?.Key) => ({ Type: "Dropdown", Key, Label, Options, Start });
export const Tint = (Key, Label, Start, Swatches = []) => ({ Type: "Colour", Key, Label, Start, Swatches });
export const Entry = (Key, Label, Start = "", Placeholder = "") => ({ Type: "Text", Key, Label, Start, Placeholder });
export const Line = (Label, Text) => ({ Type: "Readout", Label, Text });

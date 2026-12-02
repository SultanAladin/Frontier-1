//============================================================================================================================================
//                                                                FIELDS.JSX
//============================================================================================================================================
// 🧩 Texture Studio control geometry adapted to ToolDeck's monochrome + #3b82f6 blue theme:
//   • SliderField   — label above, scrubbable dark number+unit capsule on left, 26 px rounded range track with crisp circular thumb on right
//   • SwitchRow     — clean horizontal toggle row with 42×24 px capsule switch
//   • ChoiceField   — rounded segmented track
//   • DropdownField — 32 px rounded select capsule with right caret divider
//   • ColourField   — 34 px rounded swatch+label+hex capsule with expandable inline ColourWheel (HSV square + Hue + Swatches + Named + Generate)
//   • TextField     — 32 px rounded dark text input
//   • Readout       — key / reading line.

import React, { useEffect, useRef, useState } from "react";
import { Check, Minus, ChevronDown, Pipette } from "lucide-react";
import { ColourWheel, NormalizeHexColour } from "./ColourWheel.jsx";
import "./Fields.css";

const Decimals = (Step = 1) => (Step >= 1 ? 0 : Math.min(4, String(Step).split(".")[1]?.length || 2));
const Tight = ["%", "°", "×"];
export const Shown = (Field, Number_) =>
  Number(Number_ ?? Field.Start ?? 0).toFixed(Decimals(Field.Step)) +
  (Field.Unit ? (Tight.includes(Field.Unit) ? "" : " ") + Field.Unit : "");

function SliderField({ Field, Current, Write, Compact, Disabled })
{
  const Step = Field.Step || 1;
  const Digits = Decimals(Step);
  const Span = (Field.Max - Field.Min) || 1;
  const Safe = Number.isFinite(Current) ? Current : Field.Start;
  const [Draft, AssignDraft] = useState(Safe.toFixed(Digits));
  const [Focused, AssignFocused] = useState(false);
  const Scrub = useRef(null);

  useEffect(() =>
  {
    if (!Focused) AssignDraft(Safe.toFixed(Digits));
  }, [Safe, Digits, Focused]);

  const Clamp = (Raw) =>
  {
    const Snapped = Math.round(Raw / Step) * Step;
    const Bounded = Math.min(Field.Max, Math.max(Field.Min, Snapped));
    return Number(Bounded.toFixed(Digits));
  };

  const Fraction = Math.max(0, Math.min(1, (Safe - Field.Min) / Span));

  const FinalizeDraft = (RawText) =>
  {
    const Parsed = parseFloat(RawText);
    if (Number.isFinite(Parsed))
    {
      const Bounded = Clamp(Parsed);
      Write(Field.Key, Bounded);
      AssignDraft(Bounded.toFixed(Digits));
    }
    else
    {
      AssignDraft(Safe.toFixed(Digits));
    }
  };

  return (
    <div
      className={"fd-slider-row" + (Compact ? " compact" : "") + (Disabled ? " disabled" : "")}
      onDoubleClick={(Event) =>
      {
        if (!Disabled && Event.target.tagName !== "INPUT") Write(Field.Key, Field.Start);
      }}
    >
      <div className="fd-label-line">
        <label className="fd-label" title="Double-click to reset">{Field.Label}</label>
      </div>
      <div className="fd-slider-control">
        <div className="fd-number-capsule">
          <input
            type="number"
            className="fd-cap-number"
            aria-label={Field.Label + " number"}
            disabled={Disabled}
            min={Field.Min}
            max={Field.Max}
            step={Step}
            value={Draft}
            onFocus={() => AssignFocused(true)}
            onBlur={() =>
            {
              AssignFocused(false);
              FinalizeDraft(Draft);
            }}
            onChange={(Event) =>
            {
              AssignDraft(Event.target.value);
              const Parsed = parseFloat(Event.target.value);
              if (Number.isFinite(Parsed) && Parsed >= Field.Min && Parsed <= Field.Max)
                Write(Field.Key, Clamp(Parsed));
            }}
            onKeyDown={(Event) =>
            {
              if (Event.key === "Enter") Event.currentTarget.blur();
              if (Event.key === "Escape")
              {
                AssignDraft(Safe.toFixed(Digits));
                Event.currentTarget.blur();
              }
            }}
            onPointerDown={(Event) =>
            {
              if (Disabled || Event.button !== 0 || Focused) return;
              Scrub.current = { X: Event.clientX, Moved: false, Start: Safe };
              Event.currentTarget.setPointerCapture?.(Event.pointerId);
            }}
            onPointerMove={(Event) =>
            {
              if (!Scrub.current || Disabled) return;
              const DeltaX = Event.clientX - Scrub.current.X;
              if (!Scrub.current.Moved && Math.abs(DeltaX) < 3) return;
              Scrub.current.Moved = true;
              const Speed = Event.shiftKey ? 0.15 : Event.altKey ? 4 : 1;
              const Next = Clamp(Scrub.current.Start + (DeltaX / 170) * Span * Speed);
              Write(Field.Key, Next);
            }}
            onPointerUp={(Event) =>
            {
              if (!Scrub.current) return;
              const DidMove = Scrub.current.Moved;
              Scrub.current = null;
              if (DidMove) Event.preventDefault();
            }}
            onPointerCancel={() => { Scrub.current = null; }}
          />
          <span className="fd-unit-cell">{Field.Unit || "—"}</span>
        </div>

        <input
          type="range"
          className="fd-cap-range"
          role="slider"
          aria-label={Field.Label}
          aria-valuemin={Field.Min}
          aria-valuemax={Field.Max}
          aria-valuenow={Safe}
          aria-valuetext={Shown(Field, Safe)}
          disabled={Disabled}
          min={Field.Min}
          max={Field.Max}
          step={Step}
          value={Safe}
          style={{ "--fraction": Fraction.toFixed(4) }}
          onChange={(Event) => Write(Field.Key, Clamp(Number(Event.target.value)))}
          onDoubleClick={() => { if (!Disabled) Write(Field.Key, Field.Start); }}
        />
      </div>
    </div>
  );
}

function SwitchTile({ Field, Current, Write, Disabled })
{
  const Symbol = Field.Symbol;
  return (
    <button
      type="button"
      disabled={Disabled}
      className={"fd-switch" + (Current ? " on" : "")}
      aria-pressed={!!Current}
      onClick={() => Write(Field.Key, !Current)}
    >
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
    <div className={"fd-toggle-row" + (Compact ? " compact" : "") + (Disabled ? " disabled" : "")}>
      <div className="fd-toggle-copy" onClick={() => !Disabled && Write(Field.Key, !Current)}>
        {Symbol && <span className="fd-toggle-icon"><Symbol size={13} strokeWidth={1.7} /></span>}
        <div className="fd-toggle-labels">
          <span className="fd-label">{Field.Label}</span>
          {Field.Detail && <small className="fd-detail">{Field.Detail}</small>}
        </div>
      </div>
      <button
        type="button"
        disabled={Disabled}
        role="switch"
        aria-label={Field.Label}
        aria-checked={!!Current}
        className={"fd-toggle-switch" + (Current ? " on" : "")}
        onClick={() => Write(Field.Key, !Current)}
      >
        <i />
      </button>
    </div>
  );
}

function ChoiceField({ Field, Current, Write, Compact, Disabled })
{
  return (
    <div className={"fd-choice" + (Compact ? " compact" : "")}>
      <span className="fd-label">{Field.Label}</span>
      <div className="fd-segmented" role="radiogroup" aria-label={Field.Label}>
        {Field.Options.map((Option) =>
        {
          const EntryObj = typeof Option === "string" ? { Key: Option, Label: Option } : Option;
          const Active = String(Current) === String(EntryObj.Key);
          return (
            <button
              key={EntryObj.Key}
              type="button"
              disabled={Disabled}
              role="radio"
              aria-checked={Active}
              className={Active ? "on" : ""}
              onClick={() => Write(Field.Key, EntryObj.Key)}
            >
              {EntryObj.Label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function DropdownField({ Field, Current, Write, Compact, Disabled })
{
  return (
    <label className={"fd-dropdown" + (Compact ? " compact" : "") + (Disabled ? " disabled" : "")}>
      <span className="fd-label">{Field.Label}</span>
      <span className="fd-select-wrap">
        <select aria-label={Field.Label} disabled={Disabled} value={Current} onChange={(Event) => Write(Field.Key, Event.target.value)}>
          {Field.Options.map((Option) =>
          {
            const EntryObj = typeof Option === "string" ? { Key: Option, Label: Option } : Option;
            return <option key={EntryObj.Key} value={EntryObj.Key}>{EntryObj.Label}</option>;
          })}
        </select>
        <span className="fd-caret-divider"><ChevronDown size={12} /></span>
      </span>
    </label>
  );
}

function ColourField({ Field, Current, Write, Compact, Disabled })
{
  const Safe = NormalizeHexColour(typeof Current === "string" ? Current : Field.Start || "#3b82f6");
  const [HexText, AssignHexText] = useState(Safe.toUpperCase());
  const [WheelOpen, AssignWheelOpen] = useState(false);

  useEffect(() =>
  {
    AssignHexText(Safe.toUpperCase());
  }, [Safe]);

  return (
    <div className={"fd-colour-block" + (Compact ? " compact" : "") + (Disabled ? " disabled" : "")}>
      <div className={"fd-colour-capsule" + (WheelOpen ? " open" : "")}>
        <button
          type="button"
          className="fd-colour-circle"
          disabled={Disabled}
          style={{ background: Safe }}
          aria-label={`${Field.Label} swatch`}
          title="Click to open colour picker"
          onClick={() => !Disabled && AssignWheelOpen(!WheelOpen)}
        />
        <span
          className="fd-colour-title"
          onClick={() => !Disabled && AssignWheelOpen(!WheelOpen)}
        >
          {Field.Label}
        </span>
        <input
          type="text"
          className="fd-colour-hex"
          aria-label={Field.Label + " hex"}
          disabled={Disabled}
          maxLength={7}
          spellCheck={false}
          value={HexText}
          onChange={(Event) =>
          {
            const Next = Event.target.value;
            AssignHexText(Next);
            if (/^#[0-9a-fA-F]{6}$/.test(Next)) Write(Field.Key, Next.toLowerCase());
          }}
          onBlur={() =>
          {
            if (!/^#[0-9a-fA-F]{6}$/.test(HexText)) AssignHexText(Safe.toUpperCase());
          }}
        />
        <label className="fd-colour-native" title="System colour dialog">
          <input
            type="color"
            disabled={Disabled}
            value={Safe}
            aria-label={Field.Label}
            onChange={(Event) => Write(Field.Key, Event.target.value.toLowerCase())}
          />
        </label>
        <button
          type="button"
          className={"fd-colour-expand" + (WheelOpen ? " on" : "")}
          disabled={Disabled}
          aria-label={`Toggle ${Field.Label} colour picker`}
          aria-expanded={WheelOpen}
          onClick={() => AssignWheelOpen(!WheelOpen)}
        >
          <Pipette size={12} />
        </button>
      </div>

      {!WheelOpen && Field.Swatches?.length > 0 && (
        <div className="fd-swatches" role="group" aria-label={Field.Label + " swatches"}>
          {Field.Swatches.map((Hex) => (
            <button
              key={Hex}
              type="button"
              disabled={Disabled}
              className={Safe === Hex.toLowerCase() ? "on" : ""}
              style={{ background: Hex }}
              aria-label={`Choose ${Hex}`}
              aria-pressed={Safe === Hex.toLowerCase()}
              onClick={() => Write(Field.Key, Hex.toLowerCase())}
            />
          ))}
        </div>
      )}

      {WheelOpen && (
        <ColourWheel
          Colour={Safe}
          AssignColour={(Hex) => Write(Field.Key, Hex)}
          Label={Field.Label}
          Disabled={Disabled}
          Swatches={Field.Swatches || []}
        />
      )}
    </div>
  );
}

function TextField({ Field, Current, Write, Compact, Disabled })
{
  return (
    <label className={"fd-text" + (Compact ? " compact" : "") + (Disabled ? " disabled" : "")}>
      <span className="fd-label">{Field.Label}</span>
      <input
        type="text"
        className="fd-cap-text"
        disabled={Disabled}
        aria-label={Field.Label}
        value={Current ?? Field.Start ?? ""}
        placeholder={Field.Placeholder || ""}
        onChange={(Event) => Write(Field.Key, Event.target.value)}
      />
    </label>
  );
}

// Renders a list of fields; switches default to Texture Studio's clean horizontal toggle rows (pass RowSwitches={false} for tiles).
export function Fields({ List, Read, Write, Compact = false, RowSwitches = true, Disabled = false })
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
        if (Field.Type === "Choice") return <ChoiceField key={Field.Key} Field={Field} Current={Read(Field.Key, Field.Start)} Write={Write} Compact={Compact} Disabled={Disabled} />;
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
export const Flip = (Key, Label, Start = false, Symbol = null, Detail = "") => ({ Type: "Switch", Key, Label, Start, Symbol, Detail });
export const Pick = (Key, Label, Options, Start = typeof Options[0] === "string" ? Options[0] : Options[0]?.Key) => ({ Type: "Choice", Key, Label, Options, Start });
export const Drop = (Key, Label, Options, Start = typeof Options[0] === "string" ? Options[0] : Options[0]?.Key) => ({ Type: "Dropdown", Key, Label, Options, Start });
export const Tint = (Key, Label, Start, Swatches = []) => ({ Type: "Colour", Key, Label, Start, Swatches });
export const Entry = (Key, Label, Start = "", Placeholder = "") => ({ Type: "Text", Key, Label, Start, Placeholder });
export const Line = (Label, Text) => ({ Type: "Readout", Label, Text });

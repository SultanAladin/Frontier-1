//============================================================================================================================================
//                                                              COLOURWHEEL.JSX
//============================================================================================================================================
// 🧩 Surface authoring inline sRGB colour picker in ToolDeck's monochrome + blue theme:
//   • 2D HSV saturation × brightness square with pointer capture + keyboard nudging
//   • Hue rainbow track (0° – 360°) with scrubbable degree capsule
//   • Hex input + live RGB / HSL readout
//   • Swatch groups (Spectrum, Vivid, Warm metallic, Cool metallic), Named Colour Registry, and Harmony Generators.

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pipette, Shuffle, Check, BookOpen } from "lucide-react";
import "./ColourWheel.css";

export function NormalizeHexColour(Input, Fallback = "#3b82f6")
{
  const Raw = String(Input || "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(Raw)) return Raw.toLowerCase();
  if (/^[0-9a-fA-F]{6}$/.test(Raw)) return "#" + Raw.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(Raw))
    return ("#" + Raw[1] + Raw[1] + Raw[2] + Raw[2] + Raw[3] + Raw[3]).toLowerCase();
  return Fallback.toLowerCase();
}

export function HexToRgbChannels(Hex)
{
  const Clean = NormalizeHexColour(Hex).slice(1);
  return {
    R: parseInt(Clean.slice(0, 2), 16),
    G: parseInt(Clean.slice(2, 4), 16),
    B: parseInt(Clean.slice(4, 6), 16),
  };
}

export function HexToHsvChannels(Hex)
{
  const { R, G, B } = HexToRgbChannels(Hex);
  const Rn = R / 255, Gn = G / 255, Bn = B / 255;
  const Peak = Math.max(Rn, Gn, Bn), Floor = Math.min(Rn, Gn, Bn);
  const Span = Peak - Floor;
  let H = 0;
  if (Span > 1e-6)
  {
    if (Peak === Rn) H = ((Gn - Bn) / Span) % 6;
    else if (Peak === Gn) H = (Bn - Rn) / Span + 2;
    else H = (Rn - Gn) / Span + 4;
    H *= 60;
    if (H < 0) H += 360;
  }
  const S = Peak <= 1e-6 ? 0 : Span / Peak;
  return { H: Math.round(H), S, V: Peak };
}

export function HsvToHexColour(H, S, V)
{
  const Hue = ((Number(H) % 360) + 360) % 360;
  const Sat = Math.max(0, Math.min(1, Number(S)));
  const Bri = Math.max(0, Math.min(1, Number(V)));
  const Chroma = Bri * Sat;
  const Second = Chroma * (1 - Math.abs(((Hue / 60) % 2) - 1));
  const Lift = Bri - Chroma;
  let Rn = 0, Gn = 0, Bn = 0;
  if (Hue < 60) { Rn = Chroma; Gn = Second; }
  else if (Hue < 120) { Rn = Second; Gn = Chroma; }
  else if (Hue < 180) { Gn = Chroma; Bn = Second; }
  else if (Hue < 240) { Gn = Second; Bn = Chroma; }
  else if (Hue < 300) { Rn = Second; Bn = Chroma; }
  else { Rn = Chroma; Bn = Second; }
  const Byte = (Unit) => Math.max(0, Math.min(255, Math.round((Unit + Lift) * 255))).toString(16).padStart(2, "0");
  return `#${Byte(Rn)}${Byte(Gn)}${Byte(Bn)}`;
}

export const SwatchCollections = {
  Spectrum: ["#c6db89", "#59bea3", "#ab8bc9", "#d17b83", "#82a3d5"],
  "Vivid spectrum": ["#ec5667", "#50c38c", "#ae67e5", "#5999ee", "#edc25c"],
  "Warm metallic": ["#f0cb8a", "#d99a5d", "#b97046", "#e6bf83", "#e7d6a9"],
  "Cool metallic": ["#93bbdc", "#a49cdc", "#6ed0c5", "#c0cedd", "#789cab"],
};

export const NamedColourRegistry = [
  { Name: "Obsidian", Hex: "#141518", Group: "Neutrals" },
  { Name: "Charcoal", Hex: "#2b2d2f", Group: "Neutrals" },
  { Name: "Graphite", Hex: "#474b52", Group: "Neutrals" },
  { Name: "Slate", Hex: "#5b6770", Group: "Neutrals" },
  { Name: "Silver Alloy", Hex: "#c0cedd", Group: "Neutrals" },
  { Name: "Ivory", Hex: "#f5f1e6", Group: "Neutrals" },
  { Name: "Arctic", Hex: "#f8fafc", Group: "Neutrals" },
  { Name: "Midnight", Hex: "#191970", Group: "Blues" },
  { Name: "Cobalt", Hex: "#1e40af", Group: "Blues" },
  { Name: "Sapphire", Hex: "#0f52ba", Group: "Blues" },
  { Name: "Royal Blue", Hex: "#2454ff", Group: "Blues" },
  { Name: "Signal Blue", Hex: "#3b82f6", Group: "Blues" },
  { Name: "Glacier", Hex: "#7dd3fc", Group: "Blues" },
  { Name: "Cherry", Hex: "#990f2b", Group: "Reds" },
  { Name: "Crimson", Hex: "#b81d24", Group: "Reds" },
  { Name: "Raspberry", Hex: "#d72660", Group: "Reds" },
  { Name: "Strawberry", Hex: "#e63956", Group: "Reds" },
  { Name: "Coral", Hex: "#ff6f7d", Group: "Reds" },
  { Name: "Forest Pine", Hex: "#1b4332", Group: "Greens" },
  { Name: "Teal", Hex: "#0d9488", Group: "Greens" },
  { Name: "Matcha", Hex: "#74a12e", Group: "Greens" },
  { Name: "Emerald", Hex: "#10b981", Group: "Greens" },
  { Name: "Terracotta", Hex: "#c85a32", Group: "Earth" },
  { Name: "Copper", Hex: "#b87333", Group: "Earth" },
  { Name: "Tangerine", Hex: "#f28500", Group: "Earth" },
  { Name: "Amber", Hex: "#f59e0b", Group: "Yellows" },
  { Name: "Pineapple", Hex: "#f6b800", Group: "Yellows" },
  { Name: "Sandstone", Hex: "#c9b49a", Group: "Earth" },
  { Name: "Fig", Hex: "#3b1f3a", Group: "Purples" },
  { Name: "Plum", Hex: "#58284f", Group: "Purples" },
  { Name: "Lavender", Hex: "#a78bfa", Group: "Purples" },
];

const HarmonyRules = [
  { Key: "complement", Label: "Complementary", Shift: [180, 0, 0] },
  { Key: "warm-analog", Label: "Analogous warm", Shift: [-28, 0.04, 0.04] },
  { Key: "cool-analog", Label: "Analogous cool", Shift: [28, 0.02, 0] },
  { Key: "triad", Label: "Triadic accent", Shift: [120, 0, 0.03] },
  { Key: "split", Label: "Split complement", Shift: [150, -0.05, 0.05] },
  { Key: "tint", Label: "Luminous tint", Shift: [0, -0.26, 0.22] },
  { Key: "shade", Label: "Deep shadow", Shift: [4, 0.12, -0.28] },
];

function DeriveHarmonyHex(BaseHex, Shift, Jitter = 0)
{
  const { H, S, V } = HexToHsvChannels(BaseHex);
  const NextH = (H + Shift[0] + Jitter + 360) % 360;
  const NextS = Math.max(0.04, Math.min(1, S + Shift[1]));
  const NextV = Math.max(0.08, Math.min(1, V + Shift[2]));
  return HsvToHexColour(NextH, NextS, NextV);
}

export function ColourWheel({
  Colour = "#3b82f6",
  AssignColour,
  Label = "Colour",
  Disabled = false,
  Swatches = [],
  ShowSources = true,
})
{
  const Safe = NormalizeHexColour(Colour);
  const Hsv = useMemo(() => HexToHsvChannels(Safe), [Safe]);
  const Rgb = useMemo(() => HexToRgbChannels(Safe), [Safe]);
  const [Hue, AssignHue] = useState(Hsv.H);
  const [HexDraft, AssignHexDraft] = useState(Safe.toUpperCase());
  const [SourceTab, AssignSourceTab] = useState(null);
  const [RegistryGroup, AssignRegistryGroup] = useState("All");
  const ActivePointer = useRef(null);

  useEffect(() =>
  {
    AssignHexDraft(Safe.toUpperCase());
    const Parsed = HexToHsvChannels(Safe);
    if (Parsed.S > 0.002 && Parsed.V > 0.002) AssignHue(Parsed.H);
  }, [Safe]);

  const PickSatBri = (Sat, Bri) =>
  {
    if (!Disabled) AssignColour(HsvToHexColour(Hue, Sat, Bri));
  };

  const SampleSquare = (Event) =>
  {
    const Box = Event.currentTarget.getBoundingClientRect();
    if (!Box.width || !Box.height) return;
    const Sat = Math.min(1, Math.max(0, (Event.clientX - Box.left) / Box.width));
    const Bri = 1 - Math.min(1, Math.max(0, (Event.clientY - Box.top) / Box.height));
    PickSatBri(Sat, Bri);
  };

  const Groups = ["All", "Neutrals", "Blues", "Reds", "Greens", "Earth", "Yellows", "Purples"];
  const FilteredRegistry = RegistryGroup === "All"
    ? NamedColourRegistry
    : NamedColourRegistry.filter((Entry) => Entry.Group === RegistryGroup);

  return (
    <section className="cw" aria-label={`${Label} picker`}>
      <header className="cw-head">
        <Pipette size={12} />
        <span>Colour picker</span>
        <small>sRGB · RGB {Rgb.R}, {Rgb.G}, {Rgb.B}</small>
      </header>

      <div
        className="cw-square"
        role="slider"
        tabIndex={Disabled ? -1 : 0}
        aria-label={`${Label} saturation brightness`}
        aria-disabled={Disabled || undefined}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(Hsv.S * 100)}
        style={{ "--hue-colour": HsvToHexColour(Hue, 1, 1) }}
        onPointerDown={(Event) =>
        {
          if (Disabled || Event.button !== 0) return;
          Event.preventDefault();
          Event.currentTarget.focus();
          ActivePointer.current = Event.pointerId;
          Event.currentTarget.setPointerCapture?.(Event.pointerId);
          SampleSquare(Event);
        }}
        onPointerMove={(Event) =>
        {
          if (!Disabled && ActivePointer.current === Event.pointerId) SampleSquare(Event);
        }}
        onPointerUp={() => { ActivePointer.current = null; }}
        onPointerCancel={() => { ActivePointer.current = null; }}
        onKeyDown={(Event) =>
        {
          if (Disabled) return;
          const Step = Event.shiftKey ? 0.1 : 0.02;
          if (Event.key === "ArrowRight") { Event.preventDefault(); PickSatBri(Math.min(1, Hsv.S + Step), Hsv.V); }
          if (Event.key === "ArrowLeft") { Event.preventDefault(); PickSatBri(Math.max(0, Hsv.S - Step), Hsv.V); }
          if (Event.key === "ArrowUp") { Event.preventDefault(); PickSatBri(Hsv.S, Math.min(1, Hsv.V + Step)); }
          if (Event.key === "ArrowDown") { Event.preventDefault(); PickSatBri(Hsv.S, Math.max(0, Hsv.V - Step)); }
        }}
      >
        <i
          style={{
            left: `${Hsv.S * 100}%`,
            top: `${(1 - Hsv.V) * 100}%`,
            background: Safe,
          }}
        />
      </div>

          {/* Hue Slider */}
      <div className="cw-hue">
        <span className="cw-hue-label">Hue</span>
        <div className="cw-hue-row">
          <div className="cw-hue-num">
            <input
              type="number"
              min={0}
              max={360}
              step={1}
              disabled={Disabled}
              aria-label={`${Label} hue degrees`}
              value={Math.round(Hue)}
              onChange={(Event) =>
              {
                const Next = Math.max(0, Math.min(360, Number(Event.target.value) || 0));
                AssignHue(Next);
                AssignColour(HsvToHexColour(Next, Hsv.S, Hsv.V));
              }}
            />
            <span>°</span>
          </div>
          <input
            type="range"
            className="cw-hue-range"
            aria-label={`${Label} hue`}
            disabled={Disabled}
            min={0}
            max={360}
            step={1}
            value={Hue}
            onChange={(Event) =>
            {
              const Next = Number(Event.target.value);
              AssignHue(Next);
              AssignColour(HsvToHexColour(Next, Hsv.S, Hsv.V));
            }}
          />
        </div>
      </div>

          {/* Hex capsule */}
      <div className="cw-hex">
        <i style={{ background: Safe }} />
        <input
          type="text"
          aria-label={`${Label} hex`}
          disabled={Disabled}
          value={HexDraft}
          maxLength={7}
          spellCheck={false}
          onChange={(Event) =>
          {
            const Next = Event.target.value;
            AssignHexDraft(Next);
            if (/^#[0-9a-fA-F]{6}$/.test(Next)) AssignColour(Next.toLowerCase());
          }}
          onBlur={() =>
          {
            if (!/^#[0-9a-fA-F]{6}$/.test(HexDraft)) AssignHexDraft(Safe.toUpperCase());
          }}
        />
        <span>HEX</span>
      </div>

      {Swatches.length > 0 && (
        <div className="cw-swatches" role="group" aria-label={`${Label} quick swatches`}>
          {Swatches.map((Hex) => (
            <button
              key={Hex}
              type="button"
              disabled={Disabled}
              title={Hex.toUpperCase()}
              aria-label={`Choose ${Hex}`}
              aria-pressed={Safe === Hex.toLowerCase()}
              style={{ background: Hex }}
              onClick={() => AssignColour(Hex.toLowerCase())}
            >
              {Safe === Hex.toLowerCase() && <Check size={10} />}
            </button>
          ))}
        </div>
      )}

      {ShowSources && (
        <>
          <div className="cw-source-tabs" role="group" aria-label={`${Label} colour sources`}>
            <button
              type="button"
              disabled={Disabled}
              aria-pressed={SourceTab === "groups"}
              onClick={() => AssignSourceTab(SourceTab === "groups" ? null : "groups")}
            >
              <Pipette size={11} />
              Swatches
            </button>
            <button
              type="button"
              disabled={Disabled}
              aria-pressed={SourceTab === "named"}
              onClick={() => AssignSourceTab(SourceTab === "named" ? null : "named")}
            >
              <BookOpen size={11} />
              Named
            </button>
            <button
              type="button"
              disabled={Disabled}
              aria-pressed={SourceTab === "generate"}
              onClick={() => AssignSourceTab(SourceTab === "generate" ? null : "generate")}
            >
              <Shuffle size={11} />
              Generate
            </button>
          </div>

          {SourceTab === "groups" && (
            <div className="cw-groups">
              {Object.entries(SwatchCollections).map(([GroupName, Colours]) => (
                <div key={GroupName} className="cw-group-row">
                  <small>{GroupName}</small>
                  <div className="cw-swatches">
                    {Colours.map((Hex) => (
                      <button
                        key={Hex}
                        type="button"
                        disabled={Disabled}
                        title={`${GroupName} · ${Hex.toUpperCase()}`}
                        aria-pressed={Safe === Hex.toLowerCase()}
                        style={{ background: Hex }}
                        onClick={() => AssignColour(Hex.toLowerCase())}
                      >
                        {Safe === Hex.toLowerCase() && <Check size={10} />}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {SourceTab === "named" && (
            <div className="cw-named">
              <div className="cw-filter-strip">
                {Groups.map((Grp) => (
                  <button
                    key={Grp}
                    type="button"
                    className={RegistryGroup === Grp ? "on" : ""}
                    onClick={() => AssignRegistryGroup(Grp)}
                  >
                    {Grp}
                  </button>
                ))}
              </div>
              <div className="cw-named-grid">
                {FilteredRegistry.map((Entry) => (
                  <button
                    key={Entry.Name}
                    type="button"
                    disabled={Disabled}
                    className={"cw-named-chip" + (Safe === Entry.Hex.toLowerCase() ? " on" : "")}
                    onClick={() => AssignColour(Entry.Hex.toLowerCase())}
                    title={`${Entry.Name} (${Entry.Hex.toUpperCase()})`}
                  >
                    <i style={{ background: Entry.Hex }} />
                    <span>{Entry.Name}</span>
                    <code>{Entry.Hex.toUpperCase()}</code>
                  </button>
                ))}
              </div>
            </div>
          )}

          {SourceTab === "generate" && (
            <div className="cw-generate">
              {HarmonyRules.map((Rule) =>
              {
                const PreviewHex = DeriveHarmonyHex(Safe, Rule.Shift);
                return (
                  <button
                    key={Rule.Key}
                    type="button"
                    disabled={Disabled}
                    onClick={() => AssignColour(DeriveHarmonyHex(Safe, Rule.Shift, Math.round((Math.random() - 0.5) * 14)))}
                  >
                    <i style={{ background: PreviewHex }} />
                    <span>{Rule.Label}</span>
                    <code>{PreviewHex.toUpperCase()}</code>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}

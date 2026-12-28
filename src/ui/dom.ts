/** dom.ts: one small function for making page elements. Text is always set as text, never as HTML. */
type Child = Node | string | null | false | undefined;
type Props = Record<string, unknown>;

/** h("button.big", { onclick, "data-anchor": "x" }, "Label") */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K | `${K}.${string}`, props?: Props | null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const [name, ...classes] = tag.split(".") as [K, ...string[]];
  const e = document.createElement(name);
  if (classes.length) e.className = classes.join(" ");
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === false || value === null) continue;
    if (key.startsWith("on") || key in e && !key.includes("-") && key !== "list") (e as unknown as Props)[key] = value;
    else e.setAttribute(key, value === true ? "" : String(value));
  }
  e.append(...children.filter((c): c is Node | string => c !== null && c !== undefined && c !== false));
  return e;
}
export const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

/** Simple line icons, drawn here so nothing has to be downloaded. */
const PATHS: Record<string, string> = {
  hand: "M8 12V5a1.5 1.5 0 0 1 3 0v5V3.5a1.5 1.5 0 0 1 3 0V10V5a1.5 1.5 0 0 1 3 0v8c0 4-2.5 7-6 7-2.6 0-4-1-5.400-3.200L3.500 13a1.500 1.500 0 0 1 2.500-1.600z",
  flag: "M5 21V4M5 4h11l-2 4 2 4H5", check: "M5 12.500l4.500 4.500L19 7.500", cross: "M6 6l12 12M18 6L6 18", lock: "M6 11h12v9H6zM8.500 11V7.500a3.500 3.500 0 0 1 7 0V11",
  mail: "M3 6h18v12H3zM3 7l9 7 9-7", chat: "M4 5h16v11H9l-5 4z", call: "M6 3h3l2 5-2.500 1.500a12 12 0 0 0 6 6L16 13l5 2v3c0 2-1.500 3-3 3C10 21 3 14 3 6c0-1.500 1-3 3-3z",
  usb: "M9 8V3h6v5M7 8h10v9a4 4 0 0 1-4 4h-2a4 4 0 0 1-4-4z", door: "M5 21V4l9-1v18M14 5h5v16M10.500 12v1", eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  pause: "M8 5v14M16 5v14",
  plug: "M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4", screen: "M3 5h18v11H3zM9 20h6M12 16v4", folder: "M3 6h6l2 2h10v11H3z", trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13", reply: "M9 6l-5 5 5 5M4 11h9a6 6 0 0 1 6 6", forward: "M15 6l5 5-5 5M20 11h-9a6 6 0 0 0-6 6", more: "M12 5v.010M12 12v.010M12 19v.010",
  star: "M12 3l2.700 5.800 6.300.800-4.600 4.300 1.200 6.200L12 17l-5.600 3.100 1.200-6.200L3 9.600l6.300-.800z", bolt: "M13 2L5 14h6l-1 8 8-12h-6z", shield: "M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4.500 3.500-7 8-7s8 2.500 8 7", search: "M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM15.500 15.500L21 21",
};
export function icon(name: string, size = 22): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg"), path = document.createElementNS(ns, "path");
  for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", width: size, height: size, fill: "none", stroke: "currentColor", "stroke-width": 1.8, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) svg.setAttribute(k, String(v));
  path.setAttribute("d", PATHS[name] ?? PATHS["star"]!);
  svg.append(path);
  return svg;
}
export const BADGE_ICONS: Record<string, string> = {
  "Phish Finder": "mail", "Bait Breaker": "usb", "Door Guardian": "door", "Ransom Resister": "lock", "Scam Blocker": "chat", "Call Checker": "call", "Screen Shield": "eye",
  "Clean Escape": "shield", "Speed Escaper": "bolt", Reporter: "flag",
};

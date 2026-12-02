"use client";

import { useEffect, useRef, useState } from "react";
import { Map as GlMap, Marker, NavigationControl, Popup, setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { COUNTRY, LAYERS, PARISHES, type LayerId } from "@/lib/rules";

export type Stop = { name: string; people: number; lng: number; lat: number };
export type Dot = { id: string; name: string; where: string; lng: number; lat: number; need: number; vouches: number; unseen: boolean };

const RAMP: Record<LayerId, string> = { impact: "#c8402b", hazard: "#6d4aa8", poverty: "#2b6cb0" };
const fill = (layer: LayerId) => ["interpolate", ["linear"], ["get", layer], 0, "#f6f3ec", 1, RAMP[layer]];

// No basemap tiles: the island is drawn from one small local file, so it loads on a weak signal.
export default function IslandMap({ dots, links, stops }: { dots: Dot[]; links: [number, number][][]; stops: Stop[] }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<GlMap | null>(null);
  const [layer, setLayer] = useState<LayerId>("impact");
  const [hover, setHover] = useState("");
  const [venues, setVenues] = useState(true);

  useEffect(() => {
    setWorkerUrl("/maplibre-gl-worker.mjs"); // copied into public/ by postinstall
    const m = new GlMap({
      container: el.current!, center: COUNTRY.center, zoom: COUNTRY.zoom, attributionControl: false,
      style: { version: 8, sources: {}, layers: [{ id: "sea", type: "background", paint: { "background-color": "#dbe7e6" } }] },
    });
    map.current = m;
    m.addControl(new NavigationControl({ showCompass: false }), "bottom-right");
    m.on("load", async () => {
      const parishes = await (await fetch("/parishes.geojson")).json();
      for (const f of parishes.features) Object.assign(f.properties, PARISHES[f.properties.name]);
      m.addSource("parishes", { type: "geojson", data: parishes });
      m.addLayer({ id: "parish-fill", type: "fill", source: "parishes", paint: { "fill-color": fill("impact") as never, "fill-opacity": 0.85 } });
      m.addLayer({ id: "parish-line", type: "line", source: "parishes", paint: { "line-color": "#10292d", "line-width": 0.6, "line-opacity": 0.5 } });

      // Meeting places from OpenStreetMap: where a field team can set up. A white ring means a phone number is on record.
      m.addSource("venues", { type: "geojson", data: "/venues.json" });
      m.addLayer({ id: "venues", type: "circle", source: "venues", paint: {
        "circle-radius": ["case", ["!=", ["get", "phone"], ""], 5, 3],
        "circle-color": ["match", ["get", "kind"], "Market", "#7c3aed", "Community centre", "#0f766e", "Town hall", "#111827", "#2b6cb0"],
        "circle-stroke-color": "#ffffff", "circle-stroke-width": ["case", ["!=", ["get", "phone"], ""], 2, 0], "circle-opacity": 0.85,
      } });

      m.addSource("links", { type: "geojson", data: { type: "FeatureCollection",
        features: links.map((coordinates) => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates } })) } });
      m.addLayer({ id: "links", type: "line", source: "links", paint: { "line-color": "#10292d", "line-width": 1, "line-opacity": 0.35 } });

      m.addSource("people", { type: "geojson", data: { type: "FeatureCollection",
        features: dots.map((d) => ({ type: "Feature", properties: d, geometry: { type: "Point", coordinates: [d.lng, d.lat] } })) } });
      m.addLayer({ id: "people", type: "circle", source: "people", paint: {
        "circle-radius": ["min", 13, ["+", 3.5, ["*", 1.6, ["get", "vouches"]]]],
        "circle-color": ["interpolate", ["linear"], ["get", "need"], 20, "#8fa8a0", 50, "#e8a13a", 80, "#7a1408"],
        "circle-stroke-color": ["case", ["get", "unseen"], "#10292d", "#ffffff"],
        "circle-stroke-width": ["case", ["get", "unseen"], 2.5, 1],
      } });

      // Where to send a field team: the communities with the most people waiting to be onboarded.
      for (const s of stops) {
        const pin = document.createElement("div");
        pin.className = "stop-pin"; pin.textContent = String(s.people); pin.title = `${s.name}: ${s.people} people to onboard`;
        new Marker({ element: pin }).setLngLat([s.lng, s.lat]).addTo(m);
      }

      m.on("mousemove", "parish-fill", (e) => setHover(e.features?.[0]?.properties.name ?? ""));
      m.on("mouseleave", "parish-fill", () => setHover(""));
      m.on("mouseenter", "venues", () => (m.getCanvas().style.cursor = "pointer"));
      m.on("mouseleave", "venues", () => (m.getCanvas().style.cursor = ""));
      m.on("click", "venues", (e) => {
        if (m.queryRenderedFeatures(e.point, { layers: ["people"] }).length) return; // a person is on top
        const v = e.features![0].properties as { name: string; kind: string; phone: string };
        const box = document.createElement("div"), name = document.createElement("b"), meta = document.createElement("div");
        name.textContent = v.name; meta.textContent = `${v.kind} · ${v.phone || "no phone number on record"}`;
        box.append(name, meta);
        new Popup({ closeButton: false }).setLngLat(e.lngLat).setDOMContent(box).addTo(m);
      });
      m.on("mouseenter", "people", () => (m.getCanvas().style.cursor = "pointer"));
      m.on("mouseleave", "people", () => (m.getCanvas().style.cursor = ""));
      m.on("click", "people", (e) => {
        const d = e.features![0].properties as Dot;
        // Built with textContent: names can come from a call transcript, so never as HTML.
        const box = document.createElement("div"), name = document.createElement("b"), meta = document.createElement("div"), a = document.createElement("a");
        name.textContent = d.name;
        meta.textContent = `${d.where} · need ${d.need} · ${d.vouches} vouch${d.vouches === 1 ? "" : "es"}`;
        a.textContent = "Open profile →"; a.href = `/people/${d.id}`; a.style.cssText = "font-weight:600;text-decoration:underline";
        box.append(name, meta, a);
        new Popup({ closeButton: false }).setLngLat([d.lng, d.lat]).setDOMContent(box).addTo(m);
      });
    });
    return () => m.remove();
  }, [dots, links, stops]);

  useEffect(() => {
    const m = map.current;
    if (m?.getLayer("parish-fill")) m.setPaintProperty("parish-fill", "fill-color", fill(layer) as never);
  }, [layer]);

  useEffect(() => {
    const m = map.current;
    if (m?.getLayer("venues")) m.setLayoutProperty("venues", "visibility", venues ? "visible" : "none");
  }, [venues]);

  return (
    <div className="relative h-[60dvh] min-h-[420px] lg:h-[calc(100dvh-44px)]">
      {/* MapLibre sets position: relative on this element, so it needs a real height, not inset-0. */}
      <div ref={el} className="h-full w-full" />
      <div className="absolute left-3 top-3 max-w-[270px] rounded-xl border border-line bg-white/95 p-3 shadow-sm">
        <div className="label mb-2">Area layer</div>
        <div className="flex flex-col gap-1">
          {(Object.keys(LAYERS) as LayerId[]).map((id) => (
            <button key={id} onClick={() => setLayer(id)} aria-pressed={layer === id}
              className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-left text-sm font-medium ${layer === id ? "bg-ink text-white" : "hover:bg-paper"}`}>
              {LAYERS[id].label}
            </button>
          ))}
        </div>
        <div className="mt-2 h-2 rounded-full" style={{ background: `linear-gradient(90deg, #f6f3ec, ${RAMP[layer]})` }} />
        <div className="mt-1 flex justify-between text-[11px] text-ink/60"><span>lower</span><span>higher</span></div>
        <p className="mt-2 text-[11px] leading-snug text-ink/60">{LAYERS[layer].source}</p>
        <div className="mt-3 border-t border-line pt-2 text-[11px] leading-relaxed text-ink/70">
          <div><Swatch c="#7a1408" /> high need <Swatch c="#e8a13a" /> medium <Swatch c="#8fa8a0" /> lower</div>
          <div>Bigger dot = more neighbours vouched</div>
          <div><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full border-2 border-ink bg-white align-middle" /> found only through neighbours</div>
          <div><span className="mr-1 inline-block h-3 w-3 rounded-sm border-2 border-ink bg-amber align-middle" /> outreach stop, with people to onboard</div>
          <label className="mt-2 flex cursor-pointer items-center gap-1.5 border-t border-line pt-2 font-semibold">
            <input type="checkbox" checked={venues} onChange={(e) => setVenues(e.target.checked)} /> Meeting places (600)
          </label>
          <div><Swatch c="#2b6cb0" /> church <Swatch c="#7c3aed" /> market <Swatch c="#0f766e" /> community centre</div>
          <div>White ring = phone number on record. © OpenStreetMap contributors</div>
        </div>
      </div>
      {hover && (
        <div className="absolute bottom-3 left-3 rounded-lg bg-ink px-3 py-1.5 text-sm font-semibold text-white">
          {hover} · {Math.round(PARISHES[hover]?.[layer] * 100)}%
        </div>
      )}
    </div>
  );
}

const Swatch = ({ c }: { c: string }) => <span className="ml-1 mr-1 inline-block h-2.5 w-2.5 rounded-full align-middle first:ml-0" style={{ background: c }} />;

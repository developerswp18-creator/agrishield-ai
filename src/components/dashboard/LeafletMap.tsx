"use client";

import { useEffect } from "react";
import "leaflet/dist/leaflet.css";
import { CircleMarker, MapContainer, Polygon, TileLayer, Tooltip, useMap } from "react-leaflet";
import type { PlumeResult } from "@/lib/types";

const COLORS = { 6: "#EF4444", 12: "#F59E0B", 24: "#FACC15" } as const;

function FitBounds({ plume }: { plume: PlumeResult }) {
  const map = useMap();
  useEffect(() => {
    const pts: Array<[number, number]> = [plume.origin, ...plume.horizons[2].polygon];
    map.fitBounds(pts, { padding: [24, 24], maxZoom: 11 });
  }, [map, plume]);
  return null;
}

export default function LeafletMap({ plume, farmName }: { plume: PlumeResult; farmName: string }) {
  const alerted = new Set(plume.horizons.flatMap((h) => h.alertedVillages.map((v) => v.name)));
  return (
    <MapContainer
      center={plume.origin}
      zoom={9}
      scrollWheelZoom={false}
      className="h-[360px] w-full rounded-xl"
      style={{ background: "#0b120e" }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
        url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
      />
      {[...plume.horizons].reverse().map((h) => (
        <Polygon
          key={h.hours}
          positions={h.polygon}
          pathOptions={{ color: COLORS[h.hours], weight: 1.5, fillColor: COLORS[h.hours], fillOpacity: h.hours === 6 ? 0.35 : h.hours === 12 ? 0.22 : 0.12 }}
        >
          <Tooltip sticky>{`${h.hours}h cone · reach ${h.reachKm.toFixed(0)} km`}</Tooltip>
        </Polygon>
      ))}
      <CircleMarker center={plume.origin} radius={9} pathOptions={{ color: "#10B981", fillColor: "#10B981", fillOpacity: 0.9 }}>
        <Tooltip permanent direction="top">{farmName}</Tooltip>
      </CircleMarker>
      {plume.villages.map((v) => (
        <CircleMarker
          key={v.name}
          center={[v.latitude, v.longitude]}
          radius={alerted.has(v.name) ? 7 : 4}
          pathOptions={{ color: alerted.has(v.name) ? "#EF4444" : "#94A3B8", fillColor: alerted.has(v.name) ? "#EF4444" : "#94A3B8", fillOpacity: 0.9 }}
        >
          <Tooltip>{`${v.name} · ${v.distanceKm.toFixed(0)} km`}</Tooltip>
        </CircleMarker>
      ))}
      <FitBounds plume={plume} />
    </MapContainer>
  );
}

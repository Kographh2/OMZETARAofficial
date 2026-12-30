"use client";
import { useEffect, useRef } from "react";
import type { Map, Marker } from "leaflet";
import "leaflet/dist/leaflet.css";
export function CourierMap({ lat, lng }: { lat: number; lng: number }) {
  const el = useRef<HTMLDivElement>(null),
    ref = useRef<{ map: Map; marker: Marker } | null>(null);
  useEffect(() => {
    let live = true;
    void import("leaflet").then((L) => {
      if (!live || !el.current) return;
      if (!ref.current) {
        const map = L.map(el.current).setView([lat, lng], 15);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          maxZoom: 19,
        }).addTo(map);
        const marker = L.marker([lat, lng], {
          icon: L.divIcon({
            html: "",
            className: "os-pin",
            iconSize: [22, 22],
          }),
        }).addTo(map);
        ref.current = { map, marker };
      } else {
        ref.current.marker.setLatLng([lat, lng]);
        ref.current.map.panTo([lat, lng]);
      }
    });
    return () => {
      live = false;
    };
  }, [lat, lng]);
  useEffect(
    () => () => {
      ref.current?.map.remove();
      ref.current = null;
    },
    [],
  );
  return <div ref={el} className="os-map" aria-label="Lokasi terakhir kurir" />;
}

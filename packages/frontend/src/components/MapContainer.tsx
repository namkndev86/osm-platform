'use client';

import React, { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

// Simple IndexedDB Tile Cache Manager for Offline Mapping
const DB_NAME = 'tile-cache-db';
const STORE_NAME = 'tiles';

function initDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      reject(new Error('IndexedDB is only available in browser environments'));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function getCachedTile(url: string): Promise<ArrayBuffer | null> {
  try {
    const db = await initDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const req = store.get(url);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.error('IndexedDB get failed:', err);
    return null;
  }
}

async function setCachedTile(url: string, data: ArrayBuffer): Promise<void> {
  try {
    const db = await initDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      store.put(data, url);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  } catch (err) {
    console.error('IndexedDB put failed:', err);
  }
}

// Define Drawing Modes
export type DrawingMode = 'none' | 'point' | 'line' | 'polygon';

export interface DrawnFeature {
  id: string;
  type: 'Point' | 'LineString' | 'Polygon';
  coordinates: any;
  tags?: Record<string, any>;
}

export interface SearchResult {
  lon: number;
  lat: number;
  name: string;
}

interface MapContainerProps {
  mode: DrawingMode;
  onModeChange: (mode: DrawingMode) => void;
  drawnFeatures: DrawnFeature[];
  onAddFeature: (feature: DrawnFeature) => void;
  onClearFeatures: () => void;
  selectedLocation?: SearchResult | null;
  showClusters: boolean;
  isGeofenceChecking: boolean;
  isIsochroneMode: boolean;
  isochroneDuration: number;
  isCorridorSearchMode: boolean;
  corridorBuffer: number;
  showGeohashGrid: boolean;
  geohashPrecision: number;
  isRedisProximityAlert: boolean;
  selectedFloor: number;
  is3dMode: boolean;
}

export default function MapContainer({
  mode,
  onModeChange,
  drawnFeatures,
  onAddFeature,
  onClearFeatures,
  selectedLocation,
  showClusters,
  isGeofenceChecking,
  isIsochroneMode,
  isochroneDuration,
  isCorridorSearchMode,
  corridorBuffer,
  showGeohashGrid,
  geohashPrecision,
  isRedisProximityAlert,
  selectedFloor,
  is3dMode
}: MapContainerProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const currentCoordsRef = useRef<[number, number][]>([]);
  const [activeCoords, setActiveCoords] = useState<[number, number][]>([]);
  const searchPopupRef = useRef<maplibregl.Popup | null>(null);

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current) return;

    // Center of Liechtenstein
    const center: [number, number] = [9.52, 47.16];

    // Add custom 'martin' protocol handler for offline IndexedDB cache integration
    maplibregl.addProtocol('martin', async (params, abortController) => {
      const cleanUrl = params.url.replace('martin://', 'http://').replace('.mvt', '');
      try {
        const cached = await getCachedTile(cleanUrl);
        if (cached) {
          return { data: cached };
        }
        const res = await fetch(cleanUrl, { signal: abortController.signal });
        if (!res.ok) throw new Error('Fetch tile failed');
        const buffer = await res.arrayBuffer();
        await setCachedTile(cleanUrl, buffer);
        return { data: buffer };
      } catch (err: any) {
        throw err;
      }
    });

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: '/style.json',
      center,
      zoom: 12.5,
      pitch: 0,
      bearing: 0
    });

    mapRef.current = map;

    // Add navigation controls
    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right');

    map.on('load', () => {
      // Add source for custom drawn geometries
      map.addSource('drawn-geometries', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: []
        }
      });

      // Add source for preview/active line during drawing
      map.addSource('drawing-preview', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: []
        }
      });

      // RENDER LAYERS FOR DRAWN FEATURES:
      // 1. Polygon Fill
      map.addLayer({
        id: 'drawn-polygon-fill',
        type: 'fill',
        source: 'drawn-geometries',
        filter: ['==', '$type', 'Polygon'],
        paint: {
          'fill-color': '#10b981',
          'fill-opacity': 0.25
        }
      });

      // 2. Polygon and Line borders
      map.addLayer({
        id: 'drawn-lines',
        type: 'line',
        source: 'drawn-geometries',
        filter: ['in', '$type', 'LineString', 'Polygon'],
        paint: {
          'line-color': '#10b981',
          'line-width': 3,
          'line-dasharray': [1, 0]
        }
      });

      // 3. Points
      map.addLayer({
        id: 'drawn-points',
        type: 'circle',
        source: 'drawn-geometries',
        filter: ['==', '$type', 'Point'],
        paint: {
          'circle-radius': 7,
          'circle-color': '#10b981',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2
        }
      });

      // 4. Drawing Preview Line
      map.addLayer({
        id: 'preview-line',
        type: 'line',
        source: 'drawing-preview',
        paint: {
          'line-color': '#ef4444',
          'line-width': 2,
          'line-dasharray': [2, 2]
        }
      });

      // 5. Drawing Preview Points (anchors)
      map.addLayer({
        id: 'preview-points',
        type: 'circle',
        source: 'drawing-preview',
        paint: {
          'circle-radius': 5,
          'circle-color': '#ef4444',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 1.5
        }
      });

      // 6. DBSCAN Clusters Source & Layer
      map.addSource('dbscan-source', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] }
      });

      map.addLayer({
        id: 'dbscan-layer',
        type: 'circle',
        source: 'dbscan-source',
        paint: {
          'circle-radius': [
            'case',
            ['==', ['get', 'cluster_id'], -1], 5,
            10
          ],
          'circle-color': [
            'match',
            ['get', 'cluster_id'],
            -1, '#94a3b8',       // Outliers (noise) are gray
            0, '#ec4899',        // Cluster 0 is pink
            1, '#3b82f6',        // Cluster 1 is blue
            2, '#10b981',        // Cluster 2 is green
            3, '#f59e0b',        // Cluster 3 is amber
            '#a78bfa'            // Fallback purple for larger clusters
          ],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 1.5,
          'circle-opacity': 0.85
        }
      });

      // Show popup on cluster point click
      map.on('click', 'dbscan-layer', (e) => {
        if (!e.features || e.features.length === 0) return;
        const feature = e.features[0];
        const props = feature.properties as any;
        const coord = (feature.geometry as any).coordinates;
        
        const clusterText = props.cluster_id !== -1 
          ? `<strong style="color: #c084fc;">Cluster #${props.cluster_id}</strong>` 
          : '<span style="color: #94a3b8;">Outlier (Noise)</span>';

        new maplibregl.Popup()
          .setLngLat(coord)
          .setHTML(`
            <div style="padding: 8px 12px; font-family: sans-serif; font-size: 12px; color: #f8fafc; background: #1e293b; border-radius: 8px; box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1);">
              <strong style="color: #c084fc;">${props.name}</strong><br/>
              <span style="font-size: 11px; color: #94a3b8;">Category: ${props.category}</span><br/>
              <span style="font-size: 11px;">DBSCAN: ${clusterText}</span>
            </div>
          `)
          .addTo(map);
      });

      // 7. Telemetry Vehicles Source & Layer
      map.addSource('telemetry-source', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] }
      });

      map.addLayer({
        id: 'telemetry-layer',
        type: 'circle',
        source: 'telemetry-source',
        paint: {
          'circle-radius': 8,
          'circle-color': '#ef4444',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2,
          'circle-opacity': 0.95
        }
      });

      // Show vehicle detail on click
      map.on('click', 'telemetry-layer', (e) => {
        if (!e.features || e.features.length === 0) return;
        const feature = e.features[0];
        const props = feature.properties as any;
        const coord = (feature.geometry as any).coordinates;
        
        new maplibregl.Popup()
          .setLngLat(coord)
          .setHTML(`
            <div style="padding: 8px 12px; font-family: sans-serif; font-size: 12px; color: #f8fafc; background: #0f172a; border-radius: 8px; box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1);">
              <strong style="color: #ef4444;">Vehicle: ${props.id}</strong><br/>
              <span style="font-size: 11px; color: #94a3b8;">Road: ${props.road_name}</span><br/>
              <span style="font-size: 11px;">Inside Geofences: <span style="color: #a78bfa;">${props.geofences}</span></span>
            </div>
          `)
          .addTo(map);
      });

      // 8. Isochrone Reachability Source & Layer
      map.addSource('isochrone-source', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] }
      });

      map.addLayer({
        id: 'isochrone-layer',
        type: 'fill',
        source: 'isochrone-source',
        paint: {
          'fill-color': '#22c55e',
          'fill-opacity': 0.35,
          'fill-outline-color': '#16a34a'
        }
      });

      // 9. Corridor Search Sources & Layers
      map.addSource('corridor-source', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] }
      });

      map.addLayer({
        id: 'corridor-layer',
        type: 'fill',
        source: 'corridor-source',
        paint: {
          'fill-color': '#3b82f6',
          'fill-opacity': 0.20,
          'fill-outline-color': '#2563eb'
        }
      });

      map.addSource('corridor-pois-source', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] }
      });

      map.addLayer({
        id: 'corridor-pois-layer',
        type: 'circle',
        source: 'corridor-pois-source',
        paint: {
          'circle-radius': 7,
          'circle-color': '#f59e0b',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 1.5
        }
      });

      // Show along-route POI detail on click
      map.on('click', 'corridor-pois-layer', (e) => {
        if (!e.features || e.features.length === 0) return;
        const feature = e.features[0];
        const props = feature.properties as any;
        const coord = (feature.geometry as any).coordinates;
        
        new maplibregl.Popup()
          .setLngLat(coord)
          .setHTML(`
            <div style="padding: 8px 12px; font-family: sans-serif; font-size: 12px; color: #f8fafc; background: #0f172a; border-radius: 8px; box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1);">
              <strong style="color: #f59e0b;">${props.name}</strong><br/>
              <span style="font-size: 11px; color: #94a3b8;">Category: ${props.category}</span><br/>
              <span style="font-size: 11px; color: #60a5fa;">Proximity: ${props.distance}m from route</span>
            </div>
          `)
          .addTo(map);
      });

      // 11. Redis Proximity Alert Sources & Layers
      map.addSource('redis-proximity-source', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] }
      });

      map.addLayer({
        id: 'redis-proximity-layer',
        type: 'circle',
        source: 'redis-proximity-source',
        paint: {
          'circle-radius': 9,
          'circle-color': '#ef4444',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2,
          'circle-opacity': 0.85
        }
      });

      // Show redis proximity detail on click
      map.on('click', 'redis-proximity-layer', (e) => {
        if (!e.features || e.features.length === 0) return;
        const feature = e.features[0];
        const props = feature.properties as any;
        const coord = (feature.geometry as any).coordinates;
        
        new maplibregl.Popup()
          .setLngLat(coord)
          .setHTML(`
            <div style="padding: 8px 12px; font-family: sans-serif; font-size: 12px; color: #f8fafc; background: #0f172a; border-radius: 8px; box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1);">
              <strong style="color: #ef4444;">🚨 Proximity Trigger (Redis)</strong><br/>
              <span style="font-size: 11px; color: #94a3b8;">POI: <strong>${props.name}</strong></span><br/>
              <span style="font-size: 11px; color: #ef4444;">Distance: ${props.distance}m (In-Memory Match)</span>
            </div>
          `)
          .addTo(map);
      });

      // 10. Geohash Density Grid Source & Layer
      map.addSource('geohash-source', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] }
      });

      map.addLayer({
        id: 'geohash-layer',
        type: 'fill',
        source: 'geohash-source',
        paint: {
          'fill-color': [
            'interpolate',
            ['linear'],
            ['get', 'count'],
            1, '#22c55e',   // green
            5, '#eab308',   // yellow
            15, '#f97316',  // orange
            30, '#ef4444'   // red
          ],
          'fill-opacity': 0.4,
          'fill-outline-color': 'rgba(255,255,255,0.2)'
        }
      });

      // Show geohash cell detail on click
      map.on('click', 'geohash-layer', (e) => {
        if (!e.features || e.features.length === 0) return;
        const feature = e.features[0];
        const props = feature.properties as any;
        const coord = e.lngLat;
        
        new maplibregl.Popup()
          .setLngLat(coord)
          .setHTML(`
            <div style="padding: 8px 12px; font-family: sans-serif; font-size: 12px; color: #f8fafc; background: #0f172a; border-radius: 8px; box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1);">
              <strong style="color: #eab308;">Geohash Cell</strong><br/>
              <span style="font-size: 11px; color: #94a3b8;">Hash: <code style="color: #a78bfa;">${props.geohash}</code></span><br/>
              <span style="font-size: 11px; color: #f59e0b;">POI Count: ${props.count} points</span>
            </div>
          `)
          .addTo(map);
      });
    });

    // Hover effect for dynamic roads and POIs
    const hoverPopup = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      className: 'custom-map-popup'
    });

    map.on('mousemove', 'pois-circle', (e) => {
      if (!e.features || e.features.length === 0) return;
      map.getCanvas().style.cursor = 'pointer';
      
      const feature = e.features[0];
      const props = feature.properties || {};
      const coord = (feature.geometry as any).coordinates;
      
      const content = `
        <div style="padding: 6px 10px; font-family: sans-serif; font-size: 13px; color: #f3f4f6; background: #1f2937; border-radius: 6px; box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1);">
          <strong style="color: #c084fc;">${props.name || 'Unnamed POI'}</strong><br/>
          ${props.amenity ? `<span style="font-size: 11px; opacity: 0.8;">Amenity: ${props.amenity}</span>` : ''}
          ${props.shop ? `<span style="font-size: 11px; opacity: 0.8;">Shop: ${props.shop}</span>` : ''}
        </div>
      `;

      hoverPopup.setLngLat(coord).setHTML(content).addTo(map);
    });

    map.on('mouseleave', 'pois-circle', () => {
      map.getCanvas().style.cursor = '';
      hoverPopup.remove();
    });

    return () => {
      map.remove();
    };
  }, []);

  // Center map and drop marker on geocoding result selection
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedLocation) return;

    if (searchPopupRef.current) {
      searchPopupRef.current.remove();
    }

    const coord: [number, number] = [selectedLocation.lon, selectedLocation.lat];

    map.flyTo({
      center: coord,
      zoom: 16,
      essential: true
    });

    const popup = new maplibregl.Popup({ closeOnClick: true })
      .setLngLat(coord)
      .setHTML(`
        <div style="padding: 6px 10px; font-family: sans-serif; font-size: 13px; color: #f3f4f6; background: #1f2937; border-radius: 6px; box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1);">
          <strong style="color: #c084fc;">${selectedLocation.name}</strong>
        </div>
      `)
      .addTo(map);

      searchPopupRef.current = popup;
    }, [selectedLocation]);

    // Fetch POI density clusters from database when showClusters is enabled
    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;

      if (!showClusters) {
        const source = map.getSource('dbscan-source') as maplibregl.GeoJSONSource;
        if (source) {
          source.setData({ type: 'FeatureCollection', features: [] });
        }
        return;
      }

      fetch('/api/analytics/clusters')
        .then((res) => res.json())
        .then((data) => {
          const features = data.map((poi: any) => ({
            type: 'Feature',
            geometry: {
              type: 'Point',
              coordinates: [poi.lon, poi.lat]
            },
            properties: {
              id: poi.id,
              name: poi.name,
              cluster_id: poi.cluster_id !== null ? poi.cluster_id : -1,
              category: poi.category
            }
          }));

          const source = map.getSource('dbscan-source') as maplibregl.GeoJSONSource;
          if (source) {
            source.setData({
              type: 'FeatureCollection',
              features
            });
          }
        })
        .catch((err) => console.error('DBSCAN cluster fetch failed:', err));
    }, [showClusters]);

    // Poll active vehicle positions from telemetry API every 2 seconds
    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;

      const intervalId = setInterval(() => {
        fetch('/api/telemetry')
          .then((res) => res.json())
          .then((data) => {
            const features = data.map((vehicle: any) => ({
              type: 'Feature',
              geometry: {
                type: 'Point',
                coordinates: [vehicle.snapped_lon, vehicle.snapped_lat]
              },
              properties: {
                id: vehicle.vehicle_id,
                road_name: vehicle.road_name,
                geofences: vehicle.geofences.join(', ') || 'None'
              }
            }));

            const source = map.getSource('telemetry-source') as maplibregl.GeoJSONSource;
            if (source) {
              source.setData({
                type: 'FeatureCollection',
                features
              });
            }

            // Trigger Redis Proximity Query on simulated coordinates
            if (isRedisProximityAlert && data.length > 0) {
              const activeVehicle = data[0];
              fetch('/api/telemetry/proximity-redis', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  vehicle_id: activeVehicle.vehicle_id,
                  lon: activeVehicle.snapped_lon,
                  lat: activeVehicle.snapped_lat,
                  radius_meters: 350
                })
              })
                .then((res) => res.json())
                .then((resData) => {
                  const redisSource = map.getSource('redis-proximity-source') as maplibregl.GeoJSONSource;
                  if (redisSource && resData.nearby) {
                    const features = resData.nearby.map((poi: any) => ({
                      type: 'Feature',
                      geometry: {
                        type: 'Point',
                        coordinates: poi.coordinates
                      },
                      properties: {
                        name: poi.name,
                        distance: poi.distance
                      }
                    }));
                    redisSource.setData({
                      type: 'FeatureCollection',
                      features
                    });
                  }
                })
                .catch((err) => console.error('Redis proximity check failed:', err));
            }
          })
          .catch((err) => console.error('Telemetry fetch failed:', err));
      }, 2000);

      return () => clearInterval(intervalId);
    }, [isRedisProximityAlert]);

    // Update map source features whenever list changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const source = map.getSource('drawn-geometries') as maplibregl.GeoJSONSource;
    if (!source) return;

    const features = drawnFeatures.map((f) => {
      const geomType: 'Point' | 'LineString' | 'Polygon' = f.type;
      return {
        type: 'Feature',
        geometry: {
          type: geomType,
          coordinates: f.coordinates
        },
        properties: f.tags || {}
      };
    });

    source.setData({
      type: 'FeatureCollection',
      features: features as any
    });
  }, [drawnFeatures]);

  // Handle map clicks for drawing coordinates
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    // Reset temporary states on mode change
    currentCoordsRef.current = [];
    setActiveCoords([]);
    const previewSource = map.getSource('drawing-preview') as maplibregl.GeoJSONSource;
    if (previewSource) {
      previewSource.setData({ type: 'FeatureCollection', features: [] });
    }

    if (isGeofenceChecking) {
      map.getCanvas().style.cursor = 'help';
      
      const handleProbeClick = (e: maplibregl.MapMouseEvent) => {
        const lngLat: [number, number] = [e.lngLat.lng, e.lngLat.lat];
        
        fetch(`/api/geofence/check?lon=${lngLat[0]}&lat=${lngLat[1]}`)
          .then((res) => res.json())
          .then((data) => {
            const list = data.map((gf: any) => gf.name).join(', ');
            new maplibregl.Popup()
              .setLngLat(lngLat)
              .setHTML(`
                <div style="padding: 8px 12px; font-family: sans-serif; font-size: 12px; color: #f8fafc; background: #1e293b; border-radius: 8px; box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1);">
                  <strong style="color: #ef4444;">Geofence Probe</strong><br/>
                  ${data.length > 0 ? `Inside: <span style="color: #c084fc;">${list}</span>` : 'Outside drawn zones'}
                </div>
              `)
              .addTo(map);
          })
          .catch((err) => console.error('Geofence check error:', err));
      };

      map.on('click', handleProbeClick);

      return () => {
        map.off('click', handleProbeClick);
      };
    }

    if (mode === 'none') {
      map.getCanvas().style.cursor = '';
      return;
    }

    map.getCanvas().style.cursor = 'crosshair';

    const handleMapClick = (e: maplibregl.MapMouseEvent) => {
      const lngLat: [number, number] = [e.lngLat.lng, e.lngLat.lat];

      if (mode === 'point') {
        // Point drawing completed on first click
        onAddFeature({
          id: `f_${Date.now()}`,
          type: 'Point',
          coordinates: lngLat,
          tags: { name: `Custom Point POI`, created_at: new Date().toISOString() }
        });
        onModeChange('none');
      } else if (mode === 'line') {
        if (currentCoordsRef.current.length === 0) {
          currentCoordsRef.current.push(lngLat);
          setActiveCoords([...currentCoordsRef.current]);
          updatePreview();
        } else {
          const start = currentCoordsRef.current[0];
          const end = lngLat;
          currentCoordsRef.current = [];
          setActiveCoords([]);
          
          const previewSource = map.getSource('drawing-preview') as maplibregl.GeoJSONSource;
          if (previewSource) {
            previewSource.setData({ type: 'FeatureCollection', features: [] });
          }
          
          onModeChange('none');

          fetch(`http://localhost:5000/route/v1/driving/${start[0]},${start[1]};${end[0]},${end[1]}?geometries=geojson&overview=full`)
            .then((res) => res.json())
            .then((data) => {
              if (data.routes && data.routes.length > 0) {
                const route = data.routes[0];
                onAddFeature({
                  id: `r_${Date.now()}`,
                  type: 'LineString',
                  coordinates: route.geometry.coordinates,
                  tags: {
                    name: `Route (${(route.distance / 1000).toFixed(2)} km, ${(route.duration / 60).toFixed(1)} mins)`,
                    created_at: new Date().toISOString()
                  }
                });

                if (isCorridorSearchMode) {
                  fetch('/api/analytics/proximity', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      coordinates: route.geometry.coordinates,
                      buffer: corridorBuffer
                    })
                  })
                    .then((res) => res.json())
                    .then((resData) => {
                      const source = map.getSource('corridor-source') as maplibregl.GeoJSONSource;
                      if (source) {
                        source.setData(resData.corridor);
                      }

                      const poisSource = map.getSource('corridor-pois-source') as maplibregl.GeoJSONSource;
                      if (poisSource) {
                        const features = resData.pois.map((poi: any) => ({
                          type: 'Feature',
                          geometry: {
                            type: 'Point',
                            coordinates: [poi.lon, poi.lat]
                          },
                          properties: {
                            name: poi.name,
                            category: poi.category,
                            distance: poi.distance
                          }
                        }));
                        poisSource.setData({
                          type: 'FeatureCollection',
                          features
                        });
                      }
                    })
                    .catch((err) => console.error('Corridor search failed:', err));
                }
              }
            })
            .catch((err) => {
              console.error("OSRM Routing Error:", err);
            });
        }
      } else if (mode === 'polygon') {
        currentCoordsRef.current.push(lngLat);
        setActiveCoords([...currentCoordsRef.current]);
        updatePreview();
      }
    };

    const handleMouseMove = (e: maplibregl.MapMouseEvent) => {
      if (currentCoordsRef.current.length === 0) return;
      const mouseLngLat: [number, number] = [e.lngLat.lng, e.lngLat.lat];
      
      const tempCoords = [...currentCoordsRef.current, mouseLngLat];
      const source = map.getSource('drawing-preview') as maplibregl.GeoJSONSource;
      if (!source) return;

      if (mode === 'line') {
        source.setData({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              geometry: {
                type: 'LineString',
                coordinates: tempCoords
              },
              properties: {}
            }
          ]
        });
      } else if (mode === 'polygon') {
        // Create closed polygon loop for visual check
        const polyCoords = [...tempCoords, currentCoordsRef.current[0]];
        source.setData({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              geometry: {
                type: 'Polygon',
                coordinates: [polyCoords]
              },
              properties: {}
            }
          ]
        });
      }
    };

    const handleDblClick = (e: maplibregl.MapMouseEvent) => {
      // Prevent zooming on double click during drawing
      e.preventDefault();
      
      if (currentCoordsRef.current.length < 2) return;

      if (mode === 'polygon') {
        if (currentCoordsRef.current.length < 3) return;
        // Close polygon loop matching geojson format
        const finalCoords = [...currentCoordsRef.current, currentCoordsRef.current[0]];
        onAddFeature({
          id: `f_${Date.now()}`,
          type: 'Polygon',
          coordinates: [finalCoords],
          tags: { name: `Custom Geofence Area`, created_at: new Date().toISOString() }
        });
      }

      onModeChange('none');
    };

    const updatePreview = () => {
      const source = map.getSource('drawing-preview') as maplibregl.GeoJSONSource;
      if (!source) return;

      if (mode === 'line') {
        source.setData({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              geometry: {
                type: 'LineString',
                coordinates: currentCoordsRef.current
              },
              properties: {}
            }
          ]
        });
      } else if (mode === 'polygon' && currentCoordsRef.current.length > 0) {
        const polyCoords = [...currentCoordsRef.current, currentCoordsRef.current[0]];
        source.setData({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              geometry: {
                type: 'Polygon',
                coordinates: [polyCoords]
              },
              properties: {}
            }
          ]
        });
      }
    };

    map.on('click', handleMapClick);
    map.on('mousemove', handleMouseMove);
    map.on('dblclick', handleDblClick);

    return () => {
      map.off('click', handleMapClick);
      map.off('mousemove', handleMouseMove);
      map.off('dblclick', handleDblClick);
    };
  }, [mode, isGeofenceChecking]);

  // Handle Map clicks in Isochrone reachability mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (isIsochroneMode) {
      map.getCanvas().style.cursor = 'help';

      const handleIsochroneClick = (e: maplibregl.MapMouseEvent) => {
        const lngLat: [number, number] = [e.lngLat.lng, e.lngLat.lat];
        
        fetch(`/api/analytics/isochrone?lon=${lngLat[0]}&lat=${lngLat[1]}&duration=${isochroneDuration}`)
          .then((res) => res.json())
          .then((polygonGeojson) => {
            const source = map.getSource('isochrone-source') as maplibregl.GeoJSONSource;
            if (source) {
              source.setData(polygonGeojson);
            }
          })
          .catch((err) => console.error('Isochrone generation error:', err));
      };

      map.on('click', handleIsochroneClick);

      return () => {
        map.off('click', handleIsochroneClick);
      };
    } else {
      const source = map.getSource('isochrone-source') as maplibregl.GeoJSONSource;
      if (source) {
        source.setData({ type: 'FeatureCollection', features: [] });
      }
    }
  }, [isIsochroneMode, isochroneDuration]);

  // Clear route corridors if mode is disabled
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!isCorridorSearchMode) {
      const source = map.getSource('corridor-source') as maplibregl.GeoJSONSource;
      if (source) {
        source.setData({ type: 'FeatureCollection', features: [] });
      }
      const poisSource = map.getSource('corridor-pois-source') as maplibregl.GeoJSONSource;
      if (poisSource) {
        poisSource.setData({ type: 'FeatureCollection', features: [] });
      }
    }
  }, [isCorridorSearchMode]);

  // Fetch and populate geohash density cells
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!showGeohashGrid) {
      const source = map.getSource('geohash-source') as maplibregl.GeoJSONSource;
      if (source) {
        source.setData({ type: 'FeatureCollection', features: [] });
      }
      return;
    }

    fetch(`/api/analytics/geohash?precision=${geohashPrecision}`)
      .then((res) => res.json())
      .then((geojson) => {
        const source = map.getSource('geohash-source') as maplibregl.GeoJSONSource;
        if (source) {
          source.setData(geojson);
        }
      })
      .catch((err) => console.error('Geohash grid query failed:', err));
  }, [showGeohashGrid, geohashPrecision]);

  // Clear Redis proximity markers if disabled
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!isRedisProximityAlert) {
      const source = map.getSource('redis-proximity-source') as maplibregl.GeoJSONSource;
      if (source) {
        source.setData({ type: 'FeatureCollection', features: [] });
      }
    }
  }, [isRedisProximityAlert]);

  // Handle 3D Extrusions and camera perspective adjustments
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (is3dMode) {
      map.easeTo({
        pitch: 55,
        bearing: 25,
        duration: 1000
      });

      if (map.getLayer('buildings-fill')) {
        map.setPaintProperty('buildings-fill', 'fill-opacity', 0);
      }

      if (!map.getLayer('buildings-3d')) {
        map.addLayer({
          id: 'buildings-3d',
          type: 'fill-extrusion',
          source: 'osm_buildings',
          'source-layer': 'osm_buildings',
          paint: {
            'fill-extrusion-color': '#1c1c24',
            'fill-extrusion-height': [
              'coalesce',
              ['to-number', ['get', 'height']],
              15
            ],
            'fill-extrusion-base': 0,
            'fill-extrusion-opacity': 0.85
          }
        }, 'pois-circle');
      } else {
        map.setPaintProperty('buildings-3d', 'fill-extrusion-opacity', 0.85);
      }
    } else {
      map.easeTo({
        pitch: 0,
        bearing: 0,
        duration: 1000
      });

      if (map.getLayer('buildings-fill')) {
        map.setPaintProperty('buildings-fill', 'fill-opacity', 0.85);
      }

      if (map.getLayer('buildings-3d')) {
        map.setPaintProperty('buildings-3d', 'fill-extrusion-opacity', 0);
      }
    }
  }, [is3dMode]);

  // Handle Floor Level POI filtering
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (map.getLayer('pois-circle')) {
      if (selectedFloor === 0) {
        map.setFilter('pois-circle', [
          'any',
          ['!', ['has', 'floor']],
          ['==', ['coalesce', ['to-number', ['get', 'floor']], 0], 0]
        ]);
      } else {
        map.setFilter('pois-circle', [
          '==',
          ['coalesce', ['to-number', ['get', 'floor']], 0],
          selectedFloor
        ]);
      }
    }
  }, [selectedFloor]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      {/* Map Target Canvas Container */}
      <div ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />

      {/* Drawing state notification */}
      {mode !== 'none' && (
        <div style={{
          position: 'absolute',
          bottom: '24px',
          left: '50%',
          transform: 'translateX(-50%)',
          padding: '10px 16px',
          background: 'rgba(15, 23, 42, 0.85)',
          backdropFilter: 'blur(12px)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          borderRadius: '12px',
          color: '#f8fafc',
          fontSize: '13px',
          fontFamily: 'sans-serif',
          zIndex: 10,
          boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.5)',
          display: 'flex',
          gap: '12px',
          alignItems: 'center'
        }}>
          <span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: '#ef4444', animation: 'pulse 1.5s infinite' }} />
          <span>
            {mode === 'point' && 'Click on the map to add a POI Pin'}
            {mode === 'line' && 'Click to add points, Double Click to finish Line path'}
            {mode === 'polygon' && 'Click to define corners, Double Click to close Geofence Area'}
          </span>
          <button 
            onClick={() => onModeChange('none')}
            style={{
              background: '#334155',
              border: 'none',
              borderRadius: '4px',
              color: '#94a3b8',
              padding: '2px 8px',
              cursor: 'pointer',
              fontSize: '11px'
            }}>
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

'use client';

import React, { useState } from 'react';
import MapContainer, { DrawingMode, DrawnFeature, SearchResult } from '../components/MapContainer';
import DrawingControls from '../components/DrawingControls';

export default function Home() {
  const [mode, setMode] = useState<DrawingMode>('none');
  const [features, setFeatures] = useState<DrawnFeature[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<SearchResult | null>(null);
  const [showClusters, setShowClusters] = useState(false);
  const [isGeofenceChecking, setIsGeofenceChecking] = useState(false);
  const [isIsochroneMode, setIsIsochroneMode] = useState(false);
  const [isochroneDuration, setIsochroneDuration] = useState(300); // Default 5 mins
  const [isCorridorSearchMode, setIsCorridorSearchMode] = useState(false);
  const [corridorBuffer, setCorridorBuffer] = useState(150); // Default 150m
  const [showGeohashGrid, setShowGeohashGrid] = useState(false);
  const [geohashPrecision, setGeohashPrecision] = useState(6);
  const [isRedisProximityAlert, setIsRedisProximityAlert] = useState(false);
  const [selectedFloor, setSelectedFloor] = useState(0);
  const [is3dMode, setIs3dMode] = useState(false);

  const handleAddFeature = (newFeature: DrawnFeature) => {
    setFeatures((prev) => [newFeature, ...prev]);
  };

  const handleClearFeatures = () => {
    setFeatures([]);
  };

  const handleModeChange = (newMode: DrawingMode) => {
    setMode(newMode);
    if (newMode !== 'none') {
      setIsGeofenceChecking(false);
      setIsIsochroneMode(false);
      setIsCorridorSearchMode(false);
    }
  };

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh', overflow: 'hidden' }}>
      {/* Background WebGL Map Canvas */}
      <MapContainer
        mode={mode}
        onModeChange={handleModeChange}
        drawnFeatures={features}
        onAddFeature={handleAddFeature}
        onClearFeatures={handleClearFeatures}
        selectedLocation={selectedLocation}
        showClusters={showClusters}
        isGeofenceChecking={isGeofenceChecking}
        isIsochroneMode={isIsochroneMode}
        isochroneDuration={isochroneDuration}
        isCorridorSearchMode={isCorridorSearchMode}
        corridorBuffer={corridorBuffer}
        showGeohashGrid={showGeohashGrid}
        geohashPrecision={geohashPrecision}
        isRedisProximityAlert={isRedisProximityAlert}
        selectedFloor={selectedFloor}
        is3dMode={is3dMode}
      />

      {/* Foreground Floating Controls sidebar */}
      <div style={{
        position: 'absolute',
        top: '24px',
        left: '24px',
        zIndex: 5
      }}>
        <DrawingControls
          mode={mode}
          onModeChange={handleModeChange}
          drawnFeatures={features}
          onClearFeatures={handleClearFeatures}
          onSelectSearchResult={setSelectedLocation}
          showClusters={showClusters}
          onToggleClusters={setShowClusters}
          isGeofenceChecking={isGeofenceChecking}
          onToggleGeofenceChecking={(checking) => {
            setIsGeofenceChecking(checking);
            if (checking) {
              setIsIsochroneMode(false);
              setIsCorridorSearchMode(false);
              setMode('none');
            }
          }}
          isIsochroneMode={isIsochroneMode}
          onToggleIsochroneMode={(active) => {
            setIsIsochroneMode(active);
            if (active) {
              setIsGeofenceChecking(false);
              setIsCorridorSearchMode(false);
              setMode('none');
            }
          }}
          isochroneDuration={isochroneDuration}
          onIsochroneDurationChange={setIsochroneDuration}
          isCorridorSearchMode={isCorridorSearchMode}
          onToggleCorridorSearchMode={(active) => {
            setIsCorridorSearchMode(active);
            if (active) {
              setIsGeofenceChecking(false);
              setIsIsochroneMode(false);
              setMode('line');
            } else {
              setMode('none');
            }
          }}
          corridorBuffer={corridorBuffer}
          onCorridorBufferChange={setCorridorBuffer}
          showGeohashGrid={showGeohashGrid}
          onToggleGeohashGrid={setShowGeohashGrid}
          geohashPrecision={geohashPrecision}
          onGeohashPrecisionChange={setGeohashPrecision}
          isRedisProximityAlert={isRedisProximityAlert}
          onToggleRedisProximityAlert={setIsRedisProximityAlert}
          selectedFloor={selectedFloor}
          onSelectedFloorChange={setSelectedFloor}
          is3dMode={is3dMode}
          onToggle3dMode={setIs3dMode}
        />
      </div>
    </div>
  );
}

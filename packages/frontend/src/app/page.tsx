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

  const handleAddFeature = (newFeature: DrawnFeature) => {
    setFeatures((prev) => [newFeature, ...prev]);
  };

  const handleClearFeatures = () => {
    setFeatures([]);
  };

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh', overflow: 'hidden' }}>
      {/* Background WebGL Map Canvas */}
      <MapContainer
        mode={mode}
        onModeChange={setMode}
        drawnFeatures={features}
        onAddFeature={handleAddFeature}
        onClearFeatures={handleClearFeatures}
        selectedLocation={selectedLocation}
        showClusters={showClusters}
        isGeofenceChecking={isGeofenceChecking}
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
          onModeChange={setMode}
          drawnFeatures={features}
          onClearFeatures={handleClearFeatures}
          onSelectSearchResult={setSelectedLocation}
          showClusters={showClusters}
          onToggleClusters={setShowClusters}
          isGeofenceChecking={isGeofenceChecking}
          onToggleGeofenceChecking={setIsGeofenceChecking}
        />
      </div>
    </div>
  );
}

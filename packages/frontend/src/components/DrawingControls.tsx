'use client';

import React, { useState } from 'react';
import { MapPin, Activity, Grid, Trash2, Layers, Search } from 'lucide-react';
import { DrawingMode, DrawnFeature } from './MapContainer';

interface DrawingControlsProps {
  mode: DrawingMode;
  onModeChange: (mode: DrawingMode) => void;
  drawnFeatures: DrawnFeature[];
  onClearFeatures: () => void;
  onSelectSearchResult: (result: { lon: number; lat: number; name: string }) => void;
  showClusters: boolean;
  onToggleClusters: (show: boolean) => void;
  isGeofenceChecking: boolean;
  onToggleGeofenceChecking: (checking: boolean) => void;
  isIsochroneMode: boolean;
  onToggleIsochroneMode: (active: boolean) => void;
  isochroneDuration: number;
  onIsochroneDurationChange: (duration: number) => void;
  isCorridorSearchMode: boolean;
  onToggleCorridorSearchMode: (active: boolean) => void;
  corridorBuffer: number;
  onCorridorBufferChange: (buffer: number) => void;
  showGeohashGrid: boolean;
  onToggleGeohashGrid: (show: boolean) => void;
  geohashPrecision: number;
  onGeohashPrecisionChange: (precision: number) => void;
  isRedisProximityAlert: boolean;
  onToggleRedisProximityAlert: (active: boolean) => void;
  selectedFloor: number;
  onSelectedFloorChange: (floor: number) => void;
  is3dMode: boolean;
  onToggle3dMode: (active: boolean) => void;
}

export default function DrawingControls({
  mode,
  onModeChange,
  drawnFeatures,
  onClearFeatures,
  onSelectSearchResult,
  showClusters,
  onToggleClusters,
  isGeofenceChecking,
  onToggleGeofenceChecking,
  isIsochroneMode,
  onToggleIsochroneMode,
  isochroneDuration,
  onIsochroneDurationChange,
  isCorridorSearchMode,
  onToggleCorridorSearchMode,
  corridorBuffer,
  onCorridorBufferChange,
  showGeohashGrid,
  onToggleGeohashGrid,
  geohashPrecision,
  onGeohashPrecisionChange,
  isRedisProximityAlert,
  onToggleRedisProximityAlert,
  selectedFloor,
  onSelectedFloorChange,
  is3dMode,
  onToggle3dMode
}: DrawingControlsProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(searchQuery)}`);
      if (res.ok) {
        const data = await res.json();
        setSearchResults(data);
      }
    } catch (err) {
      console.error('Search query failed:', err);
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div style={{
      width: '320px',
      background: 'rgba(15, 23, 42, 0.75)',
      backdropFilter: 'blur(20px)',
      border: '1px solid rgba(255, 255, 255, 0.08)',
      borderRadius: '16px',
      padding: '20px',
      boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.5), 0 8px 10px -6px rgb(0 0 0 / 0.5)',
      color: '#f8fafc',
      fontFamily: 'sans-serif',
      display: 'flex',
      flexDirection: 'column',
      gap: '20px'
    }}>
      {/* Platform Title */}
      <div>
        <h2 style={{ fontSize: '18px', fontWeight: 600, margin: 0, color: '#c084fc', letterSpacing: '0.5px' }}>
          OSM GIS Platform
        </h2>
        <p style={{ fontSize: '11px', color: '#94a3b8', margin: '4px 0 0 0' }}>
          Phase 8 - Geocoding & Spatial Search
        </p>
      </div>

      <hr style={{ border: 'none', borderTop: '1px solid rgba(255, 255, 255, 0.08)', margin: 0 }} />

      {/* Search Input Bar */}
      <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: '6px' }}>
        <input
          type="text"
          placeholder="Search POIs or roads..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{
            flex: 1,
            background: 'rgba(255, 255, 255, 0.05)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            borderRadius: '8px',
            padding: '8px 12px',
            color: '#f8fafc',
            fontSize: '13px',
            outline: 'none'
          }}
        />
        <button
          type="submit"
          disabled={isSearching}
          style={{
            background: '#c084fc',
            border: 'none',
            borderRadius: '8px',
            width: '36px',
            height: '36px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#0f172a',
            cursor: 'pointer',
            opacity: isSearching ? 0.6 : 1
          }}
        >
          <Search size={16} />
        </button>
      </form>

      {/* Autocomplete Results Dropdown */}
      {searchResults.length > 0 && (
        <div style={{
          background: 'rgba(30, 41, 59, 0.95)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          borderRadius: '12px',
          maxHeight: '200px',
          overflowY: 'auto',
          marginTop: '-12px',
          boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.5)',
          zIndex: 20
        }}>
          {searchResults.map((result, idx) => (
            <div
              key={idx}
              onClick={() => {
                onSelectSearchResult({ lon: result.lon, lat: result.lat, name: result.name });
                setSearchResults([]);
                setSearchQuery('');
              }}
              style={{
                padding: '10px 14px',
                borderBottom: idx < searchResults.length - 1 ? '1px solid rgba(255, 255, 255, 0.05)' : 'none',
                cursor: 'pointer',
                fontSize: '12px',
                transition: 'background 0.2s'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255, 255, 255, 0.05)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
            >
              <strong style={{ color: '#c084fc' }}>{result.name}</strong>
              <div style={{ fontSize: '10px', color: '#64748b', marginTop: '2px' }}>
                {result.type} &bull; {result.detail}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Mode Buttons Grid */}
      <div>
        <h3 style={{ fontSize: '12px', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '1px', margin: '0 0 10px 0' }}>
          Interactive Drawing Tools
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
          {/* Point Button */}
          <button
            onClick={() => onModeChange(mode === 'point' ? 'none' : 'point')}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              height: '70px',
              background: mode === 'point' ? '#a78bfa' : 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '12px',
              color: mode === 'point' ? '#0f172a' : '#f8fafc',
              cursor: 'pointer',
              transition: 'all 0.2s',
              fontSize: '11px'
            }}>
            <MapPin size={18} />
            <span>POI Pin</span>
          </button>

          {/* Line Button */}
          <button
            onClick={() => onModeChange(mode === 'line' ? 'none' : 'line')}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              height: '70px',
              background: mode === 'line' ? '#a78bfa' : 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '12px',
              color: mode === 'line' ? '#0f172a' : '#f8fafc',
              cursor: 'pointer',
              transition: 'all 0.2s',
              fontSize: '11px'
            }}>
            <Activity size={18} />
            <span>Route</span>
          </button>

          {/* Polygon Button */}
          <button
            onClick={() => onModeChange(mode === 'polygon' ? 'none' : 'polygon')}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              height: '70px',
              background: mode === 'polygon' ? '#a78bfa' : 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '12px',
              color: mode === 'polygon' ? '#0f172a' : '#f8fafc',
              cursor: 'pointer',
              transition: 'all 0.2s',
              fontSize: '11px'
            }}>
            <Grid size={18} />
            <span>Geofence</span>
          </button>
        </div>
      </div>

      <hr style={{ border: 'none', borderTop: '1px solid rgba(255, 255, 255, 0.08)', margin: 0 }} />

      {/* Spatial Analytics Section */}
      <div>
        <h3 style={{ fontSize: '12px', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '1px', margin: '0 0 10px 0' }}>
          Spatial Analytics
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {/* DBSCAN Clusters Toggle */}
          <button
            onClick={() => onToggleClusters(!showClusters)}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 14px',
              background: showClusters ? 'rgba(192, 132, 252, 0.15)' : 'rgba(255, 255, 255, 0.04)',
              border: showClusters ? '1px solid #c084fc' : '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '10px',
              color: '#f8fafc',
              cursor: 'pointer',
              fontSize: '12px',
              transition: 'all 0.2s',
              textAlign: 'left'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Layers size={16} style={{ color: '#c084fc' }} />
              <span>POI Density Clusters (DBSCAN)</span>
            </div>
            <div style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: showClusters ? '#c084fc' : 'rgba(255, 255, 255, 0.2)'
            }} />
          </button>

          {/* Geofence Check Toggle */}
          <button
            onClick={() => {
              onToggleGeofenceChecking(!isGeofenceChecking);
              if (!isGeofenceChecking) {
                onModeChange('none'); // Disable active drawing modes when probing
              }
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 14px',
              background: isGeofenceChecking ? 'rgba(239, 68, 68, 0.15)' : 'rgba(255, 255, 255, 0.04)',
              border: isGeofenceChecking ? '1px solid #ef4444' : '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '10px',
              color: '#f8fafc',
              cursor: 'pointer',
              fontSize: '12px',
              transition: 'all 0.2s',
              textAlign: 'left'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <MapPin size={16} style={{ color: '#ef4444' }} />
              <span>Geofence Containment Probe</span>
            </div>
            <div style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: isGeofenceChecking ? '#ef4444' : 'rgba(255, 255, 255, 0.2)'
            }} />
          </button>

          {/* Isochrone Reachability Toggle */}
          <button
            onClick={() => {
              onToggleIsochroneMode(!isIsochroneMode);
              if (!isIsochroneMode) {
                onModeChange('none');
                onToggleGeofenceChecking(false);
              }
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 14px',
              background: isIsochroneMode ? 'rgba(34, 197, 94, 0.15)' : 'rgba(255, 255, 255, 0.04)',
              border: isIsochroneMode ? '1px solid #22c55e' : '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '10px',
              color: '#f8fafc',
              cursor: 'pointer',
              fontSize: '12px',
              transition: 'all 0.2s',
              textAlign: 'left'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Layers size={16} style={{ color: '#22c55e' }} />
              <span>Reachability Zones (Isochrone)</span>
            </div>
            <div style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: isIsochroneMode ? '#22c55e' : 'rgba(255, 255, 255, 0.2)'
            }} />
          </button>

          {isIsochroneMode && (
            <div style={{
              padding: '10px 14px',
              background: 'rgba(255, 255, 255, 0.02)',
              borderRadius: '10px',
              border: '1px solid rgba(255, 255, 255, 0.04)',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#94a3b8' }}>
                <span>Max Travel Time</span>
                <span style={{ color: '#22c55e', fontWeight: 600 }}>{Math.round(isochroneDuration / 60)} min</span>
              </div>
              <input
                type="range"
                min="60"
                max="900"
                step="60"
                value={isochroneDuration}
                onChange={(e) => onIsochroneDurationChange(parseInt(e.target.value))}
                style={{
                  width: '100%',
                  accentColor: '#22c55e',
                  cursor: 'pointer'
                }}
              />
            </div>
          )}

          {/* Corridor Proximity Search Toggle */}
          <button
            onClick={() => {
              onToggleCorridorSearchMode(!isCorridorSearchMode);
              if (!isCorridorSearchMode) {
                onModeChange('line');
                onToggleGeofenceChecking(false);
                onToggleIsochroneMode(false);
              } else {
                onModeChange('none');
              }
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 14px',
              background: isCorridorSearchMode ? 'rgba(59, 130, 246, 0.15)' : 'rgba(255, 255, 255, 0.04)',
              border: isCorridorSearchMode ? '1px solid #3b82f6' : '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '10px',
              color: '#f8fafc',
              cursor: 'pointer',
              fontSize: '12px',
              transition: 'all 0.2s',
              textAlign: 'left'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Layers size={16} style={{ color: '#3b82f6' }} />
              <span>Along-Route Search (Corridor)</span>
            </div>
            <div style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: isCorridorSearchMode ? '#3b82f6' : 'rgba(255, 255, 255, 0.2)'
            }} />
          </button>

          {isCorridorSearchMode && (
            <div style={{
              padding: '10px 14px',
              background: 'rgba(255, 255, 255, 0.02)',
              borderRadius: '10px',
              border: '1px solid rgba(255, 255, 255, 0.04)',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#94a3b8' }}>
                <span>Corridor Buffer Width</span>
                <span style={{ color: '#3b82f6', fontWeight: 600 }}>{corridorBuffer} meters</span>
              </div>
              <input
                type="range"
                min="50"
                max="500"
                step="50"
                value={corridorBuffer}
                onChange={(e) => onCorridorBufferChange(parseInt(e.target.value))}
                style={{
                  width: '100%',
                  accentColor: '#3b82f6',
                  cursor: 'pointer'
                }}
              />
            </div>
          )}

          {/* Geohash Density Grid Toggle */}
          <button
            onClick={() => {
              onToggleGeohashGrid(!showGeohashGrid);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 14px',
              background: showGeohashGrid ? 'rgba(234, 179, 8, 0.15)' : 'rgba(255, 255, 255, 0.04)',
              border: showGeohashGrid ? '1px solid #eab308' : '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '10px',
              color: '#f8fafc',
              cursor: 'pointer',
              fontSize: '12px',
              transition: 'all 0.2s',
              textAlign: 'left'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Layers size={16} style={{ color: '#eab308' }} />
              <span>POI Density Grid (Geohash)</span>
            </div>
            <div style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: showGeohashGrid ? '#eab308' : 'rgba(255, 255, 255, 0.2)'
            }} />
          </button>

          {showGeohashGrid && (
            <div style={{
              padding: '10px 14px',
              background: 'rgba(255, 255, 255, 0.02)',
              borderRadius: '10px',
              border: '1px solid rgba(255, 255, 255, 0.04)',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#94a3b8' }}>
                <span>Grid Precision (Hash Length)</span>
                <span style={{ color: '#eab308', fontWeight: 600 }}>Level {geohashPrecision}</span>
              </div>
              <input
                type="range"
                min="5"
                max="7"
                step="1"
                value={geohashPrecision}
                onChange={(e) => onGeohashPrecisionChange(parseInt(e.target.value))}
                style={{
                  width: '100%',
                  accentColor: '#eab308',
                  cursor: 'pointer'
                }}
              />
            </div>
          )}

          {/* Redis Proximity Alert Toggle */}
          <button
            onClick={() => {
              onToggleRedisProximityAlert(!isRedisProximityAlert);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 14px',
              background: isRedisProximityAlert ? 'rgba(239, 68, 68, 0.15)' : 'rgba(255, 255, 255, 0.04)',
              border: isRedisProximityAlert ? '1px solid #ef4444' : '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '10px',
              color: '#f8fafc',
              cursor: 'pointer',
              fontSize: '12px',
              transition: 'all 0.2s',
              textAlign: 'left'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Layers size={16} style={{ color: '#ef4444' }} />
              <span>Redis Proximity Alerts</span>
            </div>
            <div style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: isRedisProximityAlert ? '#ef4444' : 'rgba(255, 255, 255, 0.2)'
            }} />
          </button>

          {/* Floor Level Selector */}
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            padding: '10px 14px',
            background: 'rgba(255, 255, 255, 0.04)',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            borderRadius: '10px'
          }}>
            <span style={{ fontSize: '11px', color: '#94a3b8' }}>Indoor Floor Level</span>
            <div style={{ display: 'flex', gap: '8px' }}>
              {[0, 1, 2].map((floor) => (
                <button
                  key={floor}
                  onClick={() => onSelectedFloorChange(floor)}
                  style={{
                    flex: 1,
                    padding: '6px 0',
                    background: selectedFloor === floor ? 'rgba(167, 139, 250, 0.25)' : 'rgba(255, 255, 255, 0.04)',
                    border: selectedFloor === floor ? '1px solid #a78bfa' : '1px solid rgba(255, 255, 255, 0.08)',
                    borderRadius: '6px',
                    color: selectedFloor === floor ? '#a78bfa' : '#94a3b8',
                    cursor: 'pointer',
                    fontSize: '11px',
                    fontWeight: selectedFloor === floor ? 600 : 400,
                    transition: 'all 0.2s'
                  }}
                >
                  Floor {floor}
                </button>
              ))}
            </div>
          </div>

          {/* 3D Map View Toggle */}
          <button
            onClick={() => {
              onToggle3dMode(!is3dMode);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 14px',
              background: is3dMode ? 'rgba(245, 158, 11, 0.15)' : 'rgba(255, 255, 255, 0.04)',
              border: is3dMode ? '1px solid #f59e0b' : '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '10px',
              color: '#f8fafc',
              cursor: 'pointer',
              fontSize: '12px',
              transition: 'all 0.2s',
              textAlign: 'left'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Layers size={16} style={{ color: '#f59e0b' }} />
              <span>3D Urban Footprints</span>
            </div>
            <div style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: is3dMode ? '#f59e0b' : 'rgba(255, 255, 255, 0.2)'
            }} />
          </button>
        </div>
      </div>

      <hr style={{ border: 'none', borderTop: '1px solid rgba(255, 255, 255, 0.08)', margin: 0 }} />

      {/* Drawn Features Catalog List */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: '120px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
          <h3 style={{ fontSize: '12px', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '1px', margin: 0 }}>
            Drawn Features ({drawnFeatures.length})
          </h3>
          {drawnFeatures.length > 0 && (
            <button
              onClick={onClearFeatures}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#ef4444',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                padding: '2px 4px',
                borderRadius: '4px'
              }}>
              <Trash2 size={12} />
              Clear
            </button>
          )}
        </div>

        {/* Features Scroll Area */}
        <div style={{
          flex: 1,
          overflowY: 'auto',
          maxHeight: '240px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          paddingRight: '4px'
        }}>
          {drawnFeatures.length === 0 ? (
            <div style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              color: '#64748b',
              fontSize: '12px',
              textAlign: 'center',
              padding: '20px 0'
            }}>
              <Layers size={24} style={{ opacity: 0.5 }} />
              <span>No custom shapes drawn yet. Select a tool above to begin.</span>
            </div>
          ) : (
            drawnFeatures.map((feat) => (
              <div
                key={feat.id}
                style={{
                  padding: '10px 12px',
                  background: 'rgba(255, 255, 255, 0.03)',
                  border: '1px solid rgba(255, 255, 255, 0.05)',
                  borderRadius: '10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}>
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 500, color: '#f1f5f9' }}>
                    {feat.tags?.name || 'Feature'}
                  </div>
                  <div style={{ fontSize: '10px', color: '#64748b', marginTop: '2px' }}>
                    Type: <span style={{ color: '#a78bfa' }}>{feat.type}</span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <hr style={{ border: 'none', borderTop: '1px solid rgba(255, 255, 255, 0.08)', margin: 0 }} />

      {/* Layer Statistics Card */}
      <div style={{
        background: 'rgba(255, 255, 255, 0.02)',
        border: '1px solid rgba(255, 255, 255, 0.04)',
        borderRadius: '12px',
        padding: '12px',
        fontSize: '11px',
        color: '#94a3b8'
      }}>
        <strong style={{ color: '#f8fafc', display: 'block', marginBottom: '6px' }}>Active Tile Server Layer Feeds</strong>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
          <span>Road Network:</span>
          <span style={{ color: '#10b981' }}>osm_roads (MVT)</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
          <span>Building Outlines:</span>
          <span style={{ color: '#10b981' }}>osm_buildings (MVT)</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>Points of Interest:</span>
          <span style={{ color: '#10b981' }}>osm_pois (MVT)</span>
        </div>
      </div>
    </div>
  );
}

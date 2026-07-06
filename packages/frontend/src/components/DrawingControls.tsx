'use client';

import React from 'react';
import { MapPin, Activity, Grid, Trash2, Layers } from 'lucide-react';
import { DrawingMode, DrawnFeature } from './MapContainer';

interface DrawingControlsProps {
  mode: DrawingMode;
  onModeChange: (mode: DrawingMode) => void;
  drawnFeatures: DrawnFeature[];
  onClearFeatures: () => void;
}

export default function DrawingControls({
  mode,
  onModeChange,
  drawnFeatures,
  onClearFeatures
}: DrawingControlsProps) {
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
          Phase 6 - Client Vector Map Rendering
        </p>
      </div>

      <hr style={{ border: 'none', borderTop: '1px solid rgba(255, 255, 255, 0.08)', margin: 0 }} />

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

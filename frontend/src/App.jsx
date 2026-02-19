import { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import MarkerClusterGroup from 'react-leaflet-cluster';
import { PieChart, Pie, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, Cell, Label, CartesianGrid } from 'recharts';
import 'leaflet/dist/leaflet.css';
import RouteAnalyzer from './RouteAnalyzer';
import AddAircraftForm from './AddAircraftForm';
import './App.css';

import L from 'leaflet';

// --- HELPER FUNCTIONS ---
function calculateBearing(startLat, startLng, destLat, destLng) {
  const toRad = (deg) => deg * (Math.PI / 180);
  const toDeg = (rad) => rad * (180 / Math.PI);
  const lat1 = toRad(startLat);
  const lat2 = toRad(destLat);
  const dLon = toRad(destLng - startLng);
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; 
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; 
}

// --- ICONS ---
const fleetPlaneIcon = L.divIcon({
  className: 'custom-plane-icon',
  html: `<div style="transform: rotate(45deg); display:flex; align-items:center; justify-content:center; width:100%; height:100%;">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="28" height="28" fill="#2563eb" stroke="white" stroke-width="2">
        <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/>
      </svg></div>`,
  iconSize: [30, 30],
  iconAnchor: [15, 15]
});

// --- CUSTOM CLUSTER ICON (RESTORED) ---
const createClusterCustomIcon = function (cluster) {
  return L.divIcon({
    html: `<span class="cluster-icon">${cluster.getChildCount()}</span>`,
    className: 'custom-marker-cluster',
    iconSize: L.point(40, 40, true),
  });
};

// Modern Palette
const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

// --- FALLBACK STATS ---
const FALLBACK_STATS = {
  "A320":       { speed: 828, cost: 2000, range: 6100 },
  "B737-800":   { speed: 838, cost: 2100, range: 5700 },
  "E190":       { speed: 811, cost: 1500, range: 4500 },
  "A330-300":   { speed: 871, cost: 4500, range: 11750 },
  "B787-9":     { speed: 903, cost: 4800, range: 14140 },
  "A350-900":   { speed: 903, cost: 5000, range: 15000 },
  "B777-300ER": { speed: 892, cost: 5500, range: 13600 },
  "A380-800":   { speed: 903, cost: 12000, range: 15000 },
  "B747-8F":    { speed: 908, cost: 13000, range: 8000 },
  "MD-11F":     { speed: 876, cost: 9000, range: 7300 },
  "B767-300F":  { speed: 850, cost: 6000, range: 6025 },
  "C172":       { speed: 226, cost: 100, range: 1100 }
};

function MapController({ bounds, center }) {
  const map = useMap();
  useEffect(() => { if (bounds) map.fitBounds(bounds, { padding: [50, 50] }); }, [bounds, map]);
  useEffect(() => { if (center) map.flyTo(center, 8, { duration: 2 }); }, [center, map]);
  useEffect(() => {
    const resizeObserver = new ResizeObserver(() => map.invalidateSize());
    const container = map.getContainer();
    if (container) resizeObserver.observe(container);
    return () => resizeObserver.disconnect();
  }, [map]);
  return null;
}

function App() {
  const [fleet, setFleet] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showAnalyzer, setShowAnalyzer] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [activeRoute, setActiveRoute] = useState(null);
  const [mapCenter, setMapCenter] = useState(null);
  const [analysisResults, setAnalysisResults] = useState(null);
  const [viewCategory, setViewCategory] = useState('all');
  
  const [modelStats, setModelStats] = useState(FALLBACK_STATS);
  const [airportList, setAirportList] = useState([]); 

  useEffect(() => {
    fetchFleetData();
    fetchModelSpecs();
    fetchAirports(); 
    const interval = setInterval(fetchFleetData, 20000);
    return () => clearInterval(interval);
  }, []);

  const fetchFleetData = async () => {
    try {
      const response = await axios.get('http://127.0.0.1:8000/api/fleet');
      // SAFETY CHECK: Ensure data is an array
      if (Array.isArray(response.data)) {
        setFleet(response.data);
        setError(null); 
      } else {
        console.warn("API returned invalid fleet data structure", response.data);
      }
      setLoading(false);
    } catch (err) {
      console.error(err);
      setLoading(false);
    }
  };

  const fetchModelSpecs = async () => {
    try {
      const response = await axios.get('http://127.0.0.1:8000/api/specs/all');
      if (response.data && Object.keys(response.data).length > 0) {
        setModelStats(response.data);
      }
    } catch (err) { 
      console.warn("Using fallback specs."); 
    }
  };

  const fetchAirports = async () => {
    try {
      const response = await axios.get('https://raw.githubusercontent.com/mwgg/Airports/master/airports.json');
      const airports = Object.values(response.data)
        .filter(a => a.iata && a.name)
        .map(a => ({ code: a.iata, name: `${a.name} (${a.city})` }))
        .sort((a, b) => a.code.localeCompare(b.code)); 
      setAirportList(airports);
    } catch (err) {
      setAirportList([{ code: 'JFK', name: 'New York JFK' }, { code: 'LHR', name: 'London Heathrow' }]);
    }
  };

  const handleAnalysisComplete = (data) => {
    const bearing = calculateBearing(data.origin_coords[0], data.origin_coords[1], data.dest_coords[0], data.dest_coords[1]);
    setActiveRoute({
      start: data.origin_coords,
      end: data.dest_coords,
      bearing: bearing,
      path: [[data.origin_coords[0], data.origin_coords[1]], [data.dest_coords[0], data.dest_coords[1]]]
    });
    setAnalysisResults(data);
    setShowAnalyzer(false);
    setMapCenter(null);
  };

  const handleTrackPlane = (tailNumber) => {
    const plane = fleet.find(p => p.tail_number === tailNumber);
    if (plane && plane.latitude) {
      setActiveRoute(null);
      setMapCenter([plane.latitude, plane.longitude]);
    } else {
      alert("Cannot track this aircraft (No live signal).");
    }
  };

  const clearRoute = () => {
    setActiveRoute(null);
    setAnalysisResults(null);
    setMapCenter(null);
  };

  const chartData = useMemo(() => {
    // Safety check: ensure suitable_aircraft exists if results are present
    if (analysisResults && Array.isArray(analysisResults.suitable_aircraft)) {
        return analysisResults.suitable_aircraft;
    }
    return Array.isArray(fleet) ? fleet : [];
  }, [analysisResults, fleet]);

  const getModel = (p) => p.model_name || p.model || "Unknown";

  const fleetStats = useMemo(() => {
    const data = {};
    chartData.forEach(plane => {
      const model = getModel(plane);
      data[model] = (data[model] || 0) + 1;
    });
    return Object.keys(data).map(name => ({ name, value: data[name] }));
  }, [chartData]);

  const topFastest = useMemo(() => {
    const uniqueModels = [...new Set(chartData.map(p => getModel(p)))];
    return uniqueModels.map(model => ({ name: model, speed: modelStats[model]?.speed || 0 })).sort((a, b) => b.speed - a.speed).slice(0, 5);
  }, [chartData, modelStats]);

  const topRange = useMemo(() => {
    const uniqueModels = [...new Set(chartData.map(p => getModel(p)))];
    return uniqueModels.map(model => ({ name: model, range: modelStats[model]?.range || 0 })).sort((a, b) => b.range - a.range).slice(0, 5);
  }, [chartData, modelStats]);

  const topCheapest = useMemo(() => {
    const uniqueModels = [...new Set(chartData.map(p => getModel(p)))];
    return uniqueModels.filter(model => modelStats[model]?.cost).map(model => ({ name: model, cost: modelStats[model]?.cost || 0 })).sort((a, b) => a.cost - b.cost).slice(0, 5);
  }, [chartData, modelStats]);

  const deliveryEstimates = useMemo(() => {
    if (!analysisResults || !analysisResults.suitable_aircraft) return [];
    const uniqueModels = [...new Set(analysisResults.suitable_aircraft.map(p => p.model))];
    return uniqueModels.map(model => {
      const speed = modelStats[model]?.speed || 800; 
      const time = analysisResults.distance_km / speed;
      return { name: model, time: parseFloat(time.toFixed(1)) };
    }).sort((a, b) => a.time - b.time).slice(0, 5);
  }, [analysisResults, modelStats]);

  const sortedSuitableFleet = useMemo(() => {
    if (!analysisResults || !analysisResults.suitable_aircraft) return [];
    const origin = analysisResults.origin_coords;
    if (!origin) return analysisResults.suitable_aircraft;
    return [...analysisResults.suitable_aircraft].map(plane => {
        const livePlane = fleet.find(p => p.tail_number === plane.tail_number);
        let dist = 99999;
        if (livePlane && livePlane.latitude) {
            dist = calculateDistance(origin[0], origin[1], livePlane.latitude, livePlane.longitude);
        }
        return { ...plane, distanceToOrigin: dist };
    }).sort((a, b) => a.distanceToOrigin - b.distanceToOrigin);
  }, [analysisResults, fleet]);

  const categorizedFleet = useMemo(() => {
    // Safety check for fleet
    if (!Array.isArray(fleet)) return [];
    
    let sorted = [...fleet];
    if (viewCategory === 'fastest') sorted.sort((a, b) => (modelStats[b.model_name]?.speed || 0) - (modelStats[a.model_name]?.speed || 0));
    else if (viewCategory === 'cheapest') sorted.sort((a, b) => (modelStats[a.model_name]?.cost || 0) - (modelStats[b.model_name]?.cost || 0));
    else sorted.sort((a, b) => a.id - b.id);
    return sorted;
  }, [fleet, viewCategory, modelStats]);

  return (
    <>
      <style>{`
        /* RESPONSIVE LAYOUT */
        .app-container { display: flex; flex-direction: column; height: 100vh; overflow: hidden; padding: 15px; gap: 15px; box-sizing: border-box; width: 100%; max-width: 1600px; margin: 0 auto; background: #f8fafc; }
        .dashboard-grid { display: grid; gap: 15px; flex: 1; min-height: 0; width: 100%; grid-template-columns: 2.5fr 1fr 1fr; grid-template-rows: 1fr 1fr; grid-template-areas: "map pie speed" "list range cost"; }
        
        @media (max-width: 1300px) {
          .dashboard-grid { grid-template-columns: 1.5fr 1fr; grid-template-rows: 400px 300px 1fr 1fr; grid-template-areas: "map map" "list list" "pie speed" "range cost"; overflow-y: auto; }
          .app-container { overflow-y: auto; height: auto; min-height: 100vh; }
        }
        @media (max-width: 768px) {
          .app-container { height: 100vh; overflow-y: auto; padding: 10px; -webkit-overflow-scrolling: touch; }
          .dashboard-grid { display: flex; flex-direction: column; overflow-y: visible; height: auto; }
          .card { min-height: 300px; flex: 0 0 auto; }
          .control-panel { flex-direction: column; align-items: stretch; gap: 15px; padding: 15px; }
          .header-content { flex-direction: column; align-items: flex-start; gap: 15px; width: 100%; }
          .header-stats { border-left: none; padding-left: 0; width: 100%; border-top: 1px solid #e2e8f0; padding-top: 10px; justify-content: flex-start; }
          .header-actions { width: 100%; display: flex; gap: 10px; justify-content: space-between; }
          .action-btn { flex: 1; text-align: center; padding: 12px; }
        }

        .area-map { grid-area: map; position: relative; display: flex; flex-direction: column; padding: 0 !important; }
        .area-list { grid-area: list; display: flex; flex-direction: column; min-height: 0; padding: 0 !important; }
        .area-pie { grid-area: pie; padding: 10px !important; display: flex; flex-direction: column; align-items: center; justify-content: center; }
        .area-speed { grid-area: speed; padding: 10px !important; display: flex; flex-direction: column; align-items: center; }
        .area-range { grid-area: range; padding: 10px !important; display: flex; flex-direction: column; align-items: center; }
        .area-cost { grid-area: cost; padding: 10px !important; display: flex; flex-direction: column; align-items: center; }
        .card h4 { text-align: center; width: 100%; margin-top: 5px; }
        .fleet-table th, .fleet-table td { text-align: center !important; }
        
        /* CUSTOM CLUSTER CSS */
        .custom-marker-cluster {
          background-color: rgba(59, 130, 246, 0.9);
          border-radius: 50%;
          color: white;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: bold;
          font-size: 1.1em;
          border: 3px solid rgba(255, 255, 255, 0.5);
          box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
        }
        
        .cluster-icon {
          line-height: 40px;
        }
      `}</style>
    
      <div className="app-container">
        <div className="card control-panel">
          <div className="header-content">
            <div>
              <h1 style={{ fontSize: '1.4rem', margin: 0, color: '#1e293b' }}>✈️ AeroLogistics</h1>
              <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Live Mission Control • {fleet.length} Aircraft</span>
            </div>
            <div className="header-stats">
              {/* MINI PIE CHART IN HEADER */}
              <div style={{ width: 100, height: 60 }}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={fleetStats} cx="50%" cy="50%" innerRadius={15} outerRadius={28} fill="#8884d8" paddingAngle={2} dataKey="value" cornerRadius={4}>
                      {fleetStats.map((entry, index) => <Cell key={index} fill={COLORS[index % COLORS.length]} />)}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div>
                <div style={{ fontWeight: 'bold', fontSize: '1.2rem', color: '#334155' }}>{fleet.length}</div>
                <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>ACTIVE</div>
              </div>
            </div>
          </div>
          <div className="header-actions">
            <button className="action-btn" onClick={() => setShowAnalyzer(true)}>📍 Analyze Route</button>
            <button className="action-btn secondary" onClick={() => setShowAddForm(true)}>➕ Add Plane</button>
          </div>
        </div>

        {error && <div className="error-box">{error}</div>}

        <div className="dashboard-grid">
          {/* MAP */}
          <div className="card area-map">
            <div style={{ position: 'absolute', top: '15px', right: '15px', zIndex: 999, background: 'rgba(255,255,255,0.9)', padding: '5px 10px', borderRadius: '6px', fontSize: '0.8rem', fontWeight: 'bold', color: '#64748b' }}>
              {activeRoute ? "ROUTE ANALYSIS MODE" : "LIVE TRACKING ACTIVE"}
              {activeRoute && <button onClick={clearRoute} style={{ marginLeft: '10px', cursor: 'pointer', border: 'none', background: '#fee2e2', color: '#ef4444', padding: '2px 6px', borderRadius: '4px' }}>Clear</button>}
            </div>
            <MapContainer center={[30, 0]} zoom={2} scrollWheelZoom={true} style={{ height: '100%', width: '100%' }}>
              <TileLayer attribution='&copy; Google Maps' url="https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&hl=en" />
              <MapController bounds={activeRoute ? [activeRoute.start, activeRoute.end] : null} center={mapCenter} />
              {activeRoute ? (
                <>
                  <Marker position={activeRoute.start}><Popup>Origin</Popup></Marker>
                  <Marker position={activeRoute.end} icon={L.divIcon({ className: 'custom-plane-icon', html: `<div style="transform: rotate(${activeRoute.bearing}deg); display:flex; align-items:center; justify-content:center; width:100%; height:100%;"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="30" height="30" fill="#2563eb" stroke="white" stroke-width="2"><path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/></svg></div>`, iconSize: [32, 32], iconAnchor: [16, 16] })}><Popup>Destination</Popup></Marker>
                  <Polyline positions={activeRoute.path} pathOptions={{ color: '#2563eb', weight: 4, dashArray: '10, 10' }} />
                </>
              ) : (
                <MarkerClusterGroup 
                  chunkedLoading 
                  iconCreateFunction={createClusterCustomIcon}
                  maxClusterRadius={60}
                >
                  {fleet.map((plane) => plane.latitude && plane.longitude ? <Marker key={plane.id} position={[plane.latitude, plane.longitude]} icon={fleetPlaneIcon}><Popup><strong>{plane.tail_number}</strong><br/>{plane.model_name}</Popup></Marker> : null)}
                </MarkerClusterGroup>
              )}
            </MapContainer>
          </div>

          {/* LIST */}
          <div className="card area-list">
            <div className="tabs-header" style={{ padding: '0 20px', display: 'flex', alignItems: 'center', height: '50px', borderBottom: '1px solid #eee', background: '#fafafa' }}>
              {analysisResults ? (
                <div style={{display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center'}}>
                  <span style={{color: '#047857', fontWeight: 'bold', fontSize: '0.9rem'}}>✅ Suitable Aircraft</span>
                  <span style={{fontSize: '0.8rem', color: '#64748b'}}>{analysisResults.suitable_aircraft.length} Options</span>
                </div>
              ) : (
                ['all', 'fastest', 'cheapest'].map(cat => <button key={cat} onClick={() => setViewCategory(cat)} style={{ padding: '0 15px', height: '100%', border: 'none', background: 'transparent', cursor: 'pointer', borderBottom: viewCategory === cat ? '3px solid #2563eb' : '3px solid transparent', fontWeight: viewCategory === cat ? 'bold' : 'normal', color: viewCategory === cat ? '#2563eb' : '#64748b', textTransform: 'capitalize', fontSize: '0.9rem' }}>{cat}</button>)
              )}
            </div>
            <div className="table-scroll-area" style={{ flexGrow: 1, overflowY: 'auto' }}>
              <table className="fleet-table">
                <thead style={{ position: 'sticky', top: 0, background: 'white', zIndex: 10, boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
                  <tr>
                    <th>Tail #</th>
                    <th>Model</th>
                    <th>{analysisResults ? 'Distance' : 'Loc'}</th>
                    <th>{analysisResults ? 'Payload' : 'Spec'}</th>
                    {analysisResults && <th>Est. Cost</th>}
                    {analysisResults && <th>Action</th>}
                  </tr>
                </thead>
                <tbody>
                  {analysisResults ? sortedSuitableFleet.map(p => {
                    const stats = modelStats[p.model] || { speed: 800, cost: 0 };
                    const flightTime = analysisResults.distance_km / stats.speed;
                    const weight = analysisResults.cargo_weight || 0;
                    const maxPayload = p.max_payload || 1;
                    const loadFactor = 1 + ((weight / maxPayload) * 0.5);
                    const estimatedCost = flightTime * stats.cost * loadFactor;
                    return (
                      <tr key={p.tail_number}>
                        <td className="font-bold">{p.tail_number}</td>
                        <td>{p.model}</td>
                        <td style={{ color: '#059669', fontWeight: 'bold' }}>{p.distanceToOrigin < 99999 ? `${Math.round(p.distanceToOrigin)} km` : '...'}</td>
                        <td>{p.max_payload} kg</td>
                        <td style={{ color: '#d97706', fontWeight: 'bold' }}>${Math.round(estimatedCost).toLocaleString()}</td>
                        <td><button onClick={() => handleTrackPlane(p.tail_number)} style={{ background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1d4ed8', padding: '2px 6px', borderRadius: '4px', cursor: 'pointer', fontSize: '0.75rem' }}>Track</button></td>
                      </tr>
                    );
                  }) : categorizedFleet.map(p => (
                    <tr key={p.id}>
                      <td className="font-bold">{p.tail_number}</td>
                      <td>{p.model_name}</td>
                      <td>{p.latitude ? `${p.latitude.toFixed(2)}, ${p.longitude.toFixed(2)}` : p.current_location}</td>
                      <td>{viewCategory === 'fastest' ? `${modelStats[p.model_name]?.speed || 'N/A'} km/h` : 'Active'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* PIE CHART (Donut Style) */}
          <div className="card area-pie">
            <h4 style={{ margin: '0 0 5px 0', fontSize: '0.85rem', color: '#64748b' }}>
                📊 {analysisResults ? 'Analysis Composition' : 'Fleet Composition'}
            </h4>
            <div style={{ flex: 1, width: '100%' }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={fleetStats} cx="50%" cy="50%" innerRadius={50} outerRadius={65} paddingAngle={5} dataKey="value" cornerRadius={5}>
                    {fleetStats.map((entry, index) => <Cell key={index} fill={COLORS[index % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                  <Legend layout="horizontal" verticalAlign="bottom" align="center" wrapperStyle={{fontSize: '10px'}}/>
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* SPEED CHART */}
          <div className="card area-speed">
            <h4 style={{ margin: '0 0 5px 0', fontSize: '0.85rem', color: '#64748b' }}>🚀 Top Speed (km/h)</h4>
            <div style={{ flex: 1, width: '100%' }}>
              <ResponsiveContainer>
                <BarChart data={topFastest} layout="vertical" margin={{ left: 0, right: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="name" width={60} style={{ fontSize: '10px' }} />
                  <Tooltip />
                  <Bar dataKey="speed" fill="#0ea5e9" radius={[0, 4, 4, 0]} barSize={12} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* RANGE CHART */}
          <div className="card area-range">
            <h4 style={{ margin: '0 0 5px 0', fontSize: '0.85rem', color: '#64748b' }}>🌍 Max Range (km)</h4>
            <div style={{ flex: 1, width: '100%' }}>
              <ResponsiveContainer>
                <BarChart data={topRange} layout="vertical" margin={{ left: 0, right: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="name" width={60} style={{ fontSize: '10px' }} />
                  <Tooltip />
                  <Bar dataKey="range" fill="#8b5cf6" radius={[0, 4, 4, 0]} barSize={12} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* COST CHART */}
          <div className="card area-cost">
            <h4 style={{ margin: '0 0 5px 0', fontSize: '0.85rem', color: '#64748b' }}>
              {analysisResults ? '⏱️ Est. Time (Hours)' : '💰 Best Cost ($/hr)'}
            </h4>
            <div style={{ flex: 1, width: '100%' }}>
              <ResponsiveContainer>
                <BarChart data={analysisResults ? deliveryEstimates : topCheapest} layout="vertical" margin={{ left: 0, right: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="name" width={60} style={{ fontSize: '10px' }} />
                  <Tooltip />
                  <Bar dataKey={analysisResults ? "time" : "cost"} fill={analysisResults ? "#10b981" : "#f59e0b"} radius={[0, 4, 4, 0]} barSize={12} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

        </div>

        {showAnalyzer && <RouteAnalyzer onClose={() => setShowAnalyzer(false)} onAnalysisComplete={handleAnalysisComplete} airports={airportList} />}
        {showAddForm && <AddAircraftForm onClose={() => setShowAddForm(false)} onSuccess={fetchFleetData} />}
      </div>
    </>
  );
}

export default App;
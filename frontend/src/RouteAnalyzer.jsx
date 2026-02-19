import { useState } from 'react';
import axios from 'axios';

// Default list if prop is empty (Safety)
const DEFAULT_AIRPORTS = [
  { code: 'JFK', name: 'New York (JFK)' }, 
  { code: 'LHR', name: 'London (LHR)' },
  { code: 'DXB', name: 'Dubai (DXB)' }
];

function RouteAnalyzer({ onClose, onAnalysisComplete, airports }) { 
  const [formData, setFormData] = useState({
    origin: '',
    destination: '',
    cargo_weight_kg: 5000
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const availableAirports = airports && airports.length > 0 ? airports : DEFAULT_AIRPORTS;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    if (formData.origin === formData.destination) {
      setError("Origin and Destination cannot be the same.");
      setLoading(false);
      return;
    }

    try {
      const response = await axios.post('http://127.0.0.1:8000/api/analyze-route', formData);
      if (onAnalysisComplete) {
        // PASS THE WEIGHT SO APP.JSX CAN CALCULATE DYNAMIC COST
        onAnalysisComplete({ 
            ...response.data, 
            cargo_weight: Number(formData.cargo_weight_kg) 
        });
      }
    } catch (err) {
      setError("Analysis Failed: " + (err.response?.data?.detail || err.message));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-content" style={{width: '500px'}}>
        <div className="modal-header">
          <h2>✈️ Logistics Decision Engine</h2>
          <button className="close-btn" onClick={onClose}>&times;</button>
        </div>

        <form onSubmit={handleSubmit} className="analyzer-form">
          <div style={{display:'flex', gap:'10px'}}>
            <div className="form-group" style={{flex:1}}>
              <label>Origin</label>
              <input 
                list="airport-options" 
                type="text" 
                maxLength="3" 
                value={formData.origin} 
                onChange={(e) => setFormData({...formData, origin: e.target.value.toUpperCase()})} 
                placeholder="IATA Code"
                style={{width:'100%', padding:'10px', borderRadius:'6px', border:'1px solid #ccc'}} 
                required
              />
            </div>
            <div className="form-group" style={{flex:1}}>
              <label>Destination</label>
              <input 
                list="airport-options" 
                type="text" 
                maxLength="3" 
                value={formData.destination} 
                onChange={(e) => setFormData({...formData, destination: e.target.value.toUpperCase()})} 
                placeholder="IATA Code"
                style={{width:'100%', padding:'10px', borderRadius:'6px', border:'1px solid #ccc'}} 
                required
              />
            </div>
          </div>
          
          <datalist id="airport-options">
            {availableAirports.map(a => <option key={a.code} value={a.code}>{a.name}</option>)}
          </datalist>

          <div className="form-group">
            <label>Cargo Load (kg)</label>
            <input type="number" value={formData.cargo_weight_kg} onChange={(e) => setFormData({...formData, cargo_weight_kg: Number(e.target.value)})} style={{width:'100%', padding:'10px', borderRadius:'6px', border:'1px solid #ccc'}} />
          </div>

          {error && <div className="error-message" style={{color:'red', marginBottom:'10px'}}>{error}</div>}

          <button type="submit" className="analyze-submit-btn" disabled={loading}>
            {loading ? "Calculating Physics..." : "Find Suitable Aircraft"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default RouteAnalyzer;
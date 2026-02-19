import { useState } from 'react';
import axios from 'axios';

function AddAircraftForm({ onClose, onSuccess }) {
  const [formData, setFormData] = useState({
    tail_number: '',
    model_name: 'A320', // Default
    current_location: 'JFK', // Default
    user_id: 1
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      await axios.post('http://127.0.0.1:8000/api/fleet/add', formData);
      onSuccess();
      onClose();
    } catch (err) {
      console.error(err);
      setError("Failed to add plane. Ensure Tail Number is unique and Airport Code is valid.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-content">
        <div className="modal-header">
          <h2>➕ Add New Aircraft</h2>
          <button className="close-btn" onClick={onClose}>&times;</button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Tail Number</label>
            <input 
              type="text" 
              placeholder="e.g. N999XX"
              required
              value={formData.tail_number}
              onChange={(e) => setFormData({...formData, tail_number: e.target.value.toUpperCase()})}
            />
          </div>

          <div className="form-group">
            <label>Model Type</label>
            <select 
              value={formData.model_name}
              onChange={(e) => setFormData({...formData, model_name: e.target.value})}
              style={{width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1'}}
            >
              <optgroup label="Narrow Body (Regional)">
                <option value="A320">Airbus A320</option>
                <option value="B737-800">Boeing 737-800</option>
                <option value="E190">Embraer E190</option>
              </optgroup>
              <optgroup label="Wide Body (Long Haul)">
                <option value="B787-9">Boeing 787-9 Dreamliner</option>
                <option value="A350-900">Airbus A350-900</option>
                <option value="A330-300">Airbus A330-300</option>
                <option value="B777-300ER">Boeing 777-300ER</option>
              </optgroup>
              <optgroup label="Heavy Cargo / Jumbo">
                <option value="B747-8F">Boeing 747-8 Freighter</option>
                <option value="MD-11F">McDonnell Douglas MD-11F</option>
                <option value="B767-300F">Boeing 767-300F</option>
                <option value="A380-800">Airbus A380-800</option>
              </optgroup>
              <optgroup label="General Aviation">
                <option value="C172">Cessna 172</option>
              </optgroup>
            </select>
          </div>

          <div className="form-group">
            <label>Home Base (Airport Code)</label>
            <input 
              type="text" 
              maxLength="3"
              required
              value={formData.current_location}
              onChange={(e) => setFormData({...formData, current_location: e.target.value.toUpperCase()})}
              placeholder="e.g. JFK, LHR, BOM, NRT"
            />
          </div>

          {error && <div style={{color: 'red', marginBottom: '10px'}}>{error}</div>}

          <button type="submit" className="analyze-submit-btn" disabled={loading}>
            {loading ? "Adding..." : "Add to Fleet"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default AddAircraftForm;
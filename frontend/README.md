# PROJECT TITLE: AeroLogistics
# PURPOSE: Physics-Based Cargo & Fleet Tracking System
# AUTHOR: Sebby
# TECH STACK: FastAPI, React.js, SQLite, OpenAP, OpenSky API

================================================================================
1. PROJECT OVERVIEW
================================================================================
AeroLogistics is a high-fidelity, full-stack decision-support system designed to 
bridge the gap between logistics management and aeronautical engineering. 
Developed as a Master’s level project, it optimizes aircraft selection for 
cargo transport by integrating real-world physics constraints with live 
global flight data.

================================================================================
2. CORE FEATURES
================================================================================
* Live Global Fleet Tracking: Visualizes real-time positions for up to 200 
  aircraft simultaneously using the OpenSky Network API and Mapbox GL JS.
* Aeronautical Physics Engine: Integrates the OpenAP library to model fuel 
  consumption, maximum payload capacity, and range feasibility.
* Dynamic Optimization Logic: Custom sorting engine ranking fleet options by:
    - Fastest: Prioritizes cruise speed and direct routing.
    - Cheapest: Optimizes for fuel efficiency and operational costs.
    - Earliest: Calculates the quickest ETA based on real-time coordinates.
* Asynchronous Architecture: Built with Python’s asyncio for non-blocking 
  high-frequency data polling.

================================================================================
3. INFORMATION SECURITY & RELIABILITY
================================================================================
Designed with a "Security-by-Design" mindset (CompTIA Security+ framework):
* Data Integrity: Strict Pydantic schema validation for all incoming API data.
* Secure Dependency Management: Isolated environments and .env variable usage.
* Input Sanitization: Validation of cargo weight and coordinate inputs.
* Resilient Middleware: Custom error-handling for API rate-limiting/outages.

================================================================================
4. TECHNICAL STACK
================================================================================
- Frontend: React.js, Tailwind CSS, Mapbox GL JS
- Backend: FastAPI (Python), Uvicorn
- Database: SQLite
- Physics Modeling: OpenAP (Open Aircraft Performance Coordinator)
- APIs: OpenSky Network (ADS-B data)

================================================================================
5. API DOCUMENTATION
================================================================================
Endpoint: POST /v1/fleet/analyze

Request Body example:
{
  "cargo_weight_kg": 5000,
  "origin_coords": [40.7128, -74.0060],
  "destination_coords": [19.0760, 72.8777],
  "optimization_priority": "cheapest" 
}

Response example:
{
  "status": "success",
  "recommendation": {
    "aircraft_id": "B738-EX12",
    "model": "Boeing 737-800",
    "estimated_fuel_burn": 12450.5,
    "range_feasibility": true,
    "eta": "2026-02-20T14:30:00Z"
  }
}

================================================================================
6. INSTALLATION
================================================================================
Backend:
1. cd backend
2. python -m venv venv && source venv/bin/activate
3. pip install -r requirements.txt
4. uvicorn main:app --reload

Frontend:
1. cd frontend
2. npm install
3. npm start
================================================================================
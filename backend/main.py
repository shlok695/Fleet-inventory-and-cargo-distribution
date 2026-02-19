from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from pydantic import BaseModel
from contextlib import asynccontextmanager
from apscheduler.schedulers.background import BackgroundScheduler
from openap.prop import aircraft
import math
import airportsdata # Global Database Library

import models
from database import engine, get_db
from tasks import update_fleet_locations

# 1. Initialize Database
models.Base.metadata.create_all(bind=engine)

# 2. Load Global Airport Data (IATA Codes)
print("Loading Global Airport Database...")
GLOBAL_AIRPORTS = airportsdata.load('IATA')
print(f"Loaded {len(GLOBAL_AIRPORTS)} airports.")

# 3. Setup Scheduler
scheduler = BackgroundScheduler()

@asynccontextmanager
async def lifespan(app: FastAPI):
    print("🚀 System Starting: Initializing Scheduler...")
    
    # UPDATED: Scan OpenSky every 20 seconds (was 1 minute)
    scheduler.add_job(update_fleet_locations, 'interval', seconds=20)
    
    scheduler.start()
    yield
    print("🛑 System Stopping: Shutting down Scheduler...")
    scheduler.shutdown()

app = FastAPI(lifespan=lifespan)

origins = ["http://localhost:5173", "http://127.0.0.1:5173"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- MODELS ---
class PlaneCreate(BaseModel):
    tail_number: str
    model_name: str
    current_location: str
    user_id: int 

class RouteRequest(BaseModel):
    origin: str
    destination: str
    cargo_weight_kg: float

# --- SPECS TRANSLATOR (Fallback for OpenAP) ---
SPECS_DB = {
    "A320": {"icao": "A320", "range": 6100, "payload": 16000},
    "B737-800": {"icao": "B738", "range": 5700, "payload": 20000},
    "E190": {"icao": "E190", "range": 4500, "payload": 13000},
    "A330-300": {"icao": "A333", "range": 11750, "payload": 45000},
    "B787-9": {"icao": "B789", "range": 14140, "payload": 52000},
    "A350-900": {"icao": "A359", "range": 15000, "payload": 53000},
    "B777-300ER": {"icao": "B77W", "range": 13600, "payload": 100000},
    "A380-800": {"icao": "A388", "range": 15000, "payload": 84000},
    "B747-8F": {"icao": "B748", "range": 8000, "payload": 137000},
    "MD-11F": {"icao": "MD11", "range": 7300, "payload": 90000},
    "B767-300F": {"icao": "B763", "range": 6025, "payload": 52000},
    "C172": {"icao": None, "range": 1100, "payload": 400},
}

def calculate_distance(lat1, lon1, lat2, lon2):
    R = 6371
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2)**2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2)**2
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return R * c

@app.post("/api/analyze-route")
def analyze_route(request: RouteRequest, db: Session = Depends(get_db)):
    # 1. Global Lookup
    try:
        origin_airport = GLOBAL_AIRPORTS.get(request.origin)
        dest_airport = GLOBAL_AIRPORTS.get(request.destination)
        
        if not origin_airport: 
            raise ValueError(f"Origin '{request.origin}' not found in Global Database.")
        if not dest_airport: 
            raise ValueError(f"Destination '{request.destination}' not found in Global Database.")
            
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    # 2. Physics Calculation
    dist_km = calculate_distance(origin_airport['lat'], origin_airport['lon'], dest_airport['lat'], dest_airport['lon'])
    
    # 3. Fleet Analysis
    my_fleet = db.query(models.Fleet).all()
    suitable_planes = []
    rejected_planes = []

    for plane in my_fleet:
        max_range_km = 0
        max_payload_kg = 0
        
        # Try to match model name to ICAO code
        specs_info = SPECS_DB.get(plane.model_name)
        
        if specs_info:
            max_range_km = specs_info['range']
            max_payload_kg = specs_info['payload']
            
            if specs_info['icao']:
                try:
                    openap_data = aircraft(specs_info['icao'])
                    real_range = openap_data['limits']['range'] * 1.852
                    real_payload = openap_data['limits']['MTOW'] - openap_data['limits']['OEW']
                    max_range_km = int(real_range)
                    max_payload_kg = int(real_payload)
                except:
                    pass
        else:
            rejected_planes.append({
                "tail_number": plane.tail_number,
                "model": plane.model_name,
                "reason": "Unknown Specifications"
            })
            continue

        is_range_ok = max_range_km >= dist_km
        is_payload_ok = max_payload_kg >= request.cargo_weight_kg
        
        plane_data = {
            "tail_number": plane.tail_number,
            "model": plane.model_name,
            "max_range": max_range_km,
            "max_payload": max_payload_kg
        }

        if is_range_ok and is_payload_ok:
            suitable_planes.append(plane_data)
        else:
            reason = []
            if not is_range_ok: reason.append(f"Range")
            if not is_payload_ok: reason.append(f"Payload")
            rejected_planes.append({**plane_data, "reason": ", ".join(reason)})

    return {
        "route": f"{request.origin} -> {request.destination}",
        "distance_km": int(dist_km),
        "origin_coords": [origin_airport['lat'], origin_airport['lon']],
        "dest_coords": [dest_airport['lat'], dest_airport['lon']],
        "suitable_aircraft": suitable_planes,
        "rejected_aircraft": rejected_planes
    }

# --- STANDARD ENDPOINTS ---
@app.get("/")
def read_root(): return {"Status": "Online"}

@app.post("/api/fleet/add")
def add_plane(plane: PlaneCreate, db: Session = Depends(get_db)):
    # Validate location against GLOBAL DB
    if plane.current_location not in GLOBAL_AIRPORTS:
        lat, lon = 0.0, 0.0
    else:
        airport = GLOBAL_AIRPORTS[plane.current_location]
        lat, lon = airport['lat'], airport['lon']
    
    db_plane = models.Fleet(
        tail_number=plane.tail_number,
        model_name=plane.model_name,
        current_location=plane.current_location,
        user_id=plane.user_id, 
        latitude=lat,
        longitude=lon,
        altitude_ft=0
    )
    db.add(db_plane)
    db.commit()
    db.refresh(db_plane)
    return db_plane

@app.get("/api/fleet")
def get_fleet(db: Session = Depends(get_db)):
    return db.query(models.Fleet).all()

@app.get("/api/specs/{model}")
def get_plane_specs(model: str):
    specs_info = SPECS_DB.get(model)
    if not specs_info: raise HTTPException(status_code=404, detail="Aircraft not found")
    return {"model": model, "max_range_km": specs_info['range'], "max_payload_kg": specs_info['payload']}

@app.get("/api/specs/all")
def get_all_specs():
    """Returns the full dictionary of model specs for the frontend dashboard"""
    enriched_specs = {}
    for model, data in SPECS_DB.items():
        enriched_specs[model] = {
            "range": data["range"],
            "payload": data["payload"],
            "speed": 850, 
            "cost": 5000  
        }
        
        if "747" in model: enriched_specs[model].update({"speed": 910, "cost": 14000})
        if "380" in model: enriched_specs[model].update({"speed": 903, "cost": 13000})
        if "777" in model: enriched_specs[model].update({"speed": 892, "cost": 8000})
        if "320" in model: enriched_specs[model].update({"speed": 828, "cost": 2500})
        if "C172" in model: enriched_specs[model].update({"speed": 226, "cost": 150})
        if "330" in model: enriched_specs[model].update({"speed": 871, "cost": 4500})
        if "787" in model: enriched_specs[model].update({"speed": 903, "cost": 4800})
        if "350" in model: enriched_specs[model].update({"speed": 903, "cost": 5000})
        if "11F" in model: enriched_specs[model].update({"speed": 876, "cost": 9000})
        if "767" in model: enriched_specs[model].update({"speed": 850, "cost": 6000})
        if "190" in model: enriched_specs[model].update({"speed": 811, "cost": 1500})
        
    return enriched_specs
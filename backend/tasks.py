import requests
import random
from sqlalchemy.orm import Session
from models import Fleet, User
from database import SessionLocal

# OpenSky Network API
OPENSKY_URL = "https://opensky-network.org/api/states/all"

# CONFIGURATION
MAX_FLEET_SIZE = 1000 # <--- UPDATED
NEW_PLANES_PER_CYCLE = 25 # <--- UPDATED (Faster growth)

# Supported Models
SUPPORTED_MODELS = ["B777-300ER", "A320", "B737-800", "A380-800", "C172"]

def update_fleet_locations():
    """
    1. Fetches GLOBAL real-time aviation data.
    2. Updates locations of existing fleet (Live or Simulated fallback).
    3. Auto-recruits NEW planes.
    """
    print("📡 INGESTION: Scanning Global Airspace...")
    
    db: Session = SessionLocal()
    live_flights = []
    api_success = False
    
    try:
        # --- 1. TRY FETCHING LIVE DATA ---
        try:
            headers = {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
            }
            # Short timeout so we don't hang
            response = requests.get(OPENSKY_URL, headers=headers, timeout=10)
            
            if response.status_code == 200:
                data = response.json()
                live_flights = data.get('states', [])
                api_success = True
            else:
                print(f"⚠️ API BUSY: OpenSky responded with {response.status_code}. Switching to Simulation Mode.")
        except Exception as api_err:
            print(f"⚠️ API CONNECTION ERROR: {api_err}. Switching to Simulation Mode.")

        # --- 2. ENSURE USER EXISTS ---
        user = db.query(User).filter(User.id == 1).first()
        if not user:
            user = User(id=1, username="admin", company_name="Global Logistics")
            db.add(user)
            db.commit()

        # --- 3. UPDATE EXISTING FLEET ---
        my_planes = db.query(Fleet).all()
        
        if api_success and live_flights:
            # LIVE MODE: Piggyback on real flights
            random.shuffle(live_flights)
            for i, plane in enumerate(my_planes):
                real_flight = live_flights[i % len(live_flights)]
                # Check if lat/lon exists in the response
                if real_flight[5] and real_flight[6]:
                    plane.longitude = real_flight[5]
                    plane.latitude = real_flight[6]
                    plane.altitude_ft = real_flight[7] or 0
            print(f"✅ LIVE UPDATE: Synced {len(my_planes)} aircraft with OpenSky.")
            
        else:
            # SIMULATION MODE: Move planes mathematically
            print("🔄 SIMULATION: API unavailable. Moving fleet locally...")
            for plane in my_planes:
                # Add random movement (approx 0.05 degrees is ~5km)
                plane.latitude += random.uniform(-0.05, 0.05)
                plane.longitude += random.uniform(-0.05, 0.05)
                
                # Bounds checking
                plane.latitude = max(-90, min(90, plane.latitude))
                plane.longitude = ((plane.longitude + 180) % 360) - 180
                
            db.commit()

        # --- 4. GROWTH LOGIC (Live or Simulated) ---
        current_count = len(my_planes)
        
        if current_count < MAX_FLEET_SIZE:
            print(f"🚀 GROWTH: Fleet ({current_count}/{MAX_FLEET_SIZE})...")
            
            # Use live flights if available, else generate synthetic ones
            source_pool = live_flights if (api_success and live_flights) else []
            
            for _ in range(NEW_PLANES_PER_CYCLE):
                if source_pool:
                    # Recruit from real life
                    flight = random.choice(source_pool)
                    callsign = flight[1].strip() or f"LOG{random.randint(1000,9999)}"
                    lat, lon, alt = flight[6], flight[5], flight[7]
                else:
                    # Generate Synthetic Plane
                    callsign = f"SIM{random.randint(1000,9999)}"
                    lat = random.uniform(-60, 60)
                    lon = random.uniform(-180, 180)
                    alt = 30000
                
                # Ensure unique tail number
                callsign = f"{callsign}-{random.randint(10,99)}"
                model = random.choice(SUPPORTED_MODELS)
                
                new_plane = Fleet(
                    tail_number=callsign,
                    model_name=model,
                    current_location="AIR",
                    user_id=1,
                    latitude=lat or 0.0,
                    longitude=lon or 0.0,
                    altitude_ft=alt or 0.0
                )
                db.add(new_plane)
            
            db.commit()
            print(f"   ➕ ACQUIRED: {NEW_PLANES_PER_CYCLE} new aircraft.")

    except Exception as e:
        print(f"❌ CRITICAL ERROR: {e}")
        db.rollback()
    finally:
        db.close()
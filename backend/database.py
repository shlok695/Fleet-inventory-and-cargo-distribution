from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker

# 1. Database URL
# For now, we use a local file.
SQLALCHEMY_DATABASE_URL = "sqlite:///./aerologistics.db"

# 2. Create the Engine
# check_same_thread is needed only for SQLite
engine = create_engine(
    SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False}
)

# 3. Create the Session
# This is the "handle" we use to talk to the DB
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# 4. Base Class
# All our tables will inherit from this
Base = declarative_base()

# Dependency function to get the DB session in API endpoints
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
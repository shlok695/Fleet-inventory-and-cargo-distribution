from sqlalchemy import Column, Integer, String, Float, ForeignKey
from sqlalchemy.orm import relationship
from database import Base

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True)
    company_name = Column(String)
    fleet = relationship("Fleet", back_populates="owner")

class Fleet(Base):
    __tablename__ = "fleet"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    
    tail_number = Column(String, unique=True)
    model_name = Column(String)
    
    # NEW: Store exact location
    latitude = Column(Float, default=0.0)
    longitude = Column(Float, default=0.0)
    altitude_ft = Column(Float, default=0.0)
    
    # We keep this for the "Home Base"
    current_location = Column(String) 
    
    owner = relationship("User", back_populates="fleet")
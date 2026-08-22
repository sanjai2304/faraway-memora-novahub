import uuid
from datetime import datetime
from app import db

def generate_uuid():
    return str(uuid.uuid4())

class LegacyProfile(db.Model):
    __tablename__ = 'legacy_profiles'
    
    id = db.Column(db.String(36), primary_key=True, default=generate_uuid)
    user_id = db.Column(db.String(36), db.ForeignKey('users.id'), nullable=False)
    full_name = db.Column(db.String(255), nullable=False)
    date_of_birth = db.Column(db.Date)
    biography = db.Column(db.Text)
    occupation = db.Column(db.String(255))
    location = db.Column(db.String(255))
    avatar_url = db.Column(db.String(500))
    agent_name = db.Column(db.String(255))
    agent_status = db.Column(db.String(50), default='building')
    completion_pct = db.Column(db.Integer, default=0)
    family_description = db.Column(db.Text)
    values_beliefs = db.Column(db.Text)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    memories = db.relationship('Memory', backref='profile', lazy=True, cascade='all, delete-orphan')
    wisdom_entries = db.relationship('WisdomEntry', backref='profile', lazy=True, cascade='all, delete-orphan')
    family_members = db.relationship('FamilyMember', backref='profile', lazy=True, cascade='all, delete-orphan')
    
    def to_dict(self):
        return {
            'id': self.id,
            'user_id': self.user_id,
            'full_name': self.full_name,
            'date_of_birth': self.date_of_birth.isoformat() if self.date_of_birth else None,
            'biography': self.biography,
            'occupation': self.occupation,
            'location': self.location,
            'avatar_url': self.avatar_url,
            'agent_name': self.agent_name,
            'agent_status': self.agent_status,
            'completion_pct': self.completion_pct,
            'family_description': self.family_description,
            'values_beliefs': self.values_beliefs,
            'created_at': self.created_at.isoformat() if self.created_at else None,
        }

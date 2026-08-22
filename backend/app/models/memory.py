import uuid
from datetime import datetime
from app import db

def generate_uuid():
    return str(uuid.uuid4())

class Memory(db.Model):
    __tablename__ = 'memories'
    
    id = db.Column(db.String(36), primary_key=True, default=generate_uuid)
    profile_id = db.Column(db.String(36), db.ForeignKey('legacy_profiles.id'), nullable=False)
    title = db.Column(db.String(500), nullable=False)
    content = db.Column(db.Text)
    file_url = db.Column(db.String(1000))
    file_type = db.Column(db.String(50))  # audio|video|photo|document|text
    category = db.Column(db.String(100))  # Family|Education|Career|Faith|etc
    life_period = db.Column(db.String(100))  # childhood|education|career|marriage
    transcript = db.Column(db.Text)
    is_processed = db.Column(db.Boolean, default=False)
    vector_id = db.Column(db.String(255))
    tags = db.Column(db.JSON, default=list)
    year = db.Column(db.Integer)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    def to_dict(self):
        return {
            'id': self.id,
            'profile_id': self.profile_id,
            'title': self.title,
            'content': self.content,
            'file_url': self.file_url,
            'file_type': self.file_type,
            'category': self.category,
            'life_period': self.life_period,
            'transcript': self.transcript,
            'is_processed': self.is_processed,
            'tags': self.tags,
            'year': self.year,
            'created_at': self.created_at.isoformat() if self.created_at else None,
        }


class WisdomEntry(db.Model):
    __tablename__ = 'wisdom_entries'
    
    id = db.Column(db.String(36), primary_key=True, default=generate_uuid)
    profile_id = db.Column(db.String(36), db.ForeignKey('legacy_profiles.id'), nullable=False)
    memory_id = db.Column(db.String(36), db.ForeignKey('memories.id'))
    wisdom_type = db.Column(db.String(50))  # quote|lesson|advice|value
    content = db.Column(db.Text, nullable=False)
    category = db.Column(db.String(100))
    extracted_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    def to_dict(self):
        return {
            'id': self.id,
            'profile_id': self.profile_id,
            'memory_id': self.memory_id,
            'wisdom_type': self.wisdom_type,
            'content': self.content,
            'category': self.category,
            'extracted_at': self.extracted_at.isoformat() if self.extracted_at else None,
        }


class ChatSession(db.Model):
    __tablename__ = 'chat_sessions'
    
    id = db.Column(db.String(36), primary_key=True, default=generate_uuid)
    profile_id = db.Column(db.String(36), db.ForeignKey('legacy_profiles.id'), nullable=False)
    user_id = db.Column(db.String(36), db.ForeignKey('users.id'), nullable=False)
    started_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    messages = db.relationship('ChatMessage', backref='session', lazy=True, cascade='all, delete-orphan')
    
    def to_dict(self):
        return {
            'id': self.id,
            'profile_id': self.profile_id,
            'user_id': self.user_id,
            'started_at': self.started_at.isoformat() if self.started_at else None,
        }


class ChatMessage(db.Model):
    __tablename__ = 'chat_messages'
    
    id = db.Column(db.String(36), primary_key=True, default=generate_uuid)
    session_id = db.Column(db.String(36), db.ForeignKey('chat_sessions.id'), nullable=False)
    role = db.Column(db.String(10))  # user | agent
    content = db.Column(db.Text, nullable=False)
    source_memories = db.Column(db.JSON, default=list)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    def to_dict(self):
        return {
            'id': self.id,
            'session_id': self.session_id,
            'role': self.role,
            'content': self.content,
            'source_memories': self.source_memories,
            'created_at': self.created_at.isoformat() if self.created_at else None,
        }


class FamilyMember(db.Model):
    __tablename__ = 'family_members'
    
    id = db.Column(db.String(36), primary_key=True, default=generate_uuid)
    profile_id = db.Column(db.String(36), db.ForeignKey('legacy_profiles.id'), nullable=False)
    invited_by = db.Column(db.String(36), db.ForeignKey('users.id'))
    email = db.Column(db.String(255))
    name = db.Column(db.String(255))
    relationship = db.Column(db.String(100))
    access_level = db.Column(db.String(50), default='view')
    status = db.Column(db.String(50), default='pending')
    joined_at = db.Column(db.DateTime)
    
    def to_dict(self):
        return {
            'id': self.id,
            'profile_id': self.profile_id,
            'email': self.email,
            'name': self.name,
            'relationship': self.relationship,
            'access_level': self.access_level,
            'status': self.status,
            'joined_at': self.joined_at.isoformat() if self.joined_at else None,
        }


class ScheduledMessage(db.Model):
    __tablename__ = 'scheduled_messages'
    
    id = db.Column(db.String(36), primary_key=True, default=generate_uuid)
    profile_id = db.Column(db.String(36), db.ForeignKey('legacy_profiles.id'), nullable=False)
    title = db.Column(db.String(255))
    content = db.Column(db.Text)
    trigger_type = db.Column(db.String(50))  # birthday|anniversary|graduation|date
    trigger_date = db.Column(db.Date)
    recipient_email = db.Column(db.String(255))
    is_sent = db.Column(db.Boolean, default=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    def to_dict(self):
        return {
            'id': self.id,
            'profile_id': self.profile_id,
            'title': self.title,
            'content': self.content,
            'trigger_type': self.trigger_type,
            'trigger_date': self.trigger_date.isoformat() if self.trigger_date else None,
            'recipient_email': self.recipient_email,
            'is_sent': self.is_sent,
        }

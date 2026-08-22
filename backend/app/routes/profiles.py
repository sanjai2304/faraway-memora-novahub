from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from app import db
from app.models.legacy_profile import LegacyProfile
from app.models.memory import Memory, WisdomEntry

profiles_bp = Blueprint('profiles', __name__)

@profiles_bp.route('', methods=['POST'])
@jwt_required()
def create_profile():
    user_id = get_jwt_identity()
    data = request.get_json()
    
    profile = LegacyProfile(
        user_id=user_id,
        full_name=data.get('full_name', ''),
        date_of_birth=data.get('date_of_birth'),
        biography=data.get('biography'),
        occupation=data.get('occupation'),
        location=data.get('location'),
        agent_name=data.get('agent_name', f"{data.get('full_name', 'Legacy')} Agent"),
        family_description=data.get('family_description'),
        values_beliefs=data.get('values_beliefs'),
    )
    db.session.add(profile)
    db.session.commit()
    return jsonify({'profile': profile.to_dict()}), 201

@profiles_bp.route('', methods=['GET'])
@jwt_required()
def list_profiles():
    user_id = get_jwt_identity()
    profiles = LegacyProfile.query.filter_by(user_id=user_id).all()
    return jsonify({'profiles': [p.to_dict() for p in profiles]}), 200

@profiles_bp.route('/<profile_id>', methods=['GET'])
@jwt_required()
def get_profile(profile_id):
    profile = LegacyProfile.query.get_or_404(profile_id)
    return jsonify({'profile': profile.to_dict()}), 200

@profiles_bp.route('/<profile_id>', methods=['PUT'])
@jwt_required()
def update_profile(profile_id):
    user_id = get_jwt_identity()
    profile = LegacyProfile.query.get_or_404(profile_id)
    
    if profile.user_id != user_id:
        return jsonify({'error': 'Unauthorized'}), 403
    
    data = request.get_json()
    for field in ['full_name', 'biography', 'occupation', 'location', 
                  'agent_name', 'family_description', 'values_beliefs']:
        if field in data:
            setattr(profile, field, data[field])
    
    if 'date_of_birth' in data:
        profile.date_of_birth = data['date_of_birth']
    
    db.session.commit()
    return jsonify({'profile': profile.to_dict()}), 200

@profiles_bp.route('/<profile_id>/stats', methods=['GET'])
@jwt_required()
def get_stats(profile_id):
    profile = LegacyProfile.query.get_or_404(profile_id)
    
    total_memories = Memory.query.filter_by(profile_id=profile_id).count()
    audio_count = Memory.query.filter_by(profile_id=profile_id, file_type='audio').count()
    video_count = Memory.query.filter_by(profile_id=profile_id, file_type='video').count()
    stories_count = Memory.query.filter_by(profile_id=profile_id, file_type='text').count()
    wisdom_count = WisdomEntry.query.filter_by(profile_id=profile_id).count()
    processed = Memory.query.filter_by(profile_id=profile_id, is_processed=True).count()
    
    completion = min(100, int((processed / max(total_memories, 1)) * 100)) if total_memories > 0 else 0
    
    # Update completion in profile
    profile.completion_pct = completion
    if total_memories >= 5 and profile.agent_status == 'building':
        profile.agent_status = 'active'
    db.session.commit()
    
    return jsonify({
        'total_memories': total_memories,
        'audio_recordings': audio_count,
        'video_recordings': video_count,
        'stories': stories_count,
        'wisdom_extracted': wisdom_count,
        'completion_pct': completion,
        'agent_status': profile.agent_status,
    }), 200

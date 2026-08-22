from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from app import db
from app.models.memory import WisdomEntry

wisdom_bp = Blueprint('wisdom', __name__)

@wisdom_bp.route('', methods=['GET'])
@jwt_required()
def list_wisdom():
    profile_id = request.args.get('profile_id')
    wisdom_type = request.args.get('type')
    
    query = WisdomEntry.query.filter_by(profile_id=profile_id)
    if wisdom_type:
        query = query.filter_by(wisdom_type=wisdom_type)
    
    entries = query.order_by(WisdomEntry.extracted_at.desc()).all()
    return jsonify({'wisdom': [w.to_dict() for w in entries]}), 200

@wisdom_bp.route('', methods=['POST'])
@jwt_required()
def add_wisdom():
    data = request.get_json()
    entry = WisdomEntry(
        profile_id=data.get('profile_id'),
        wisdom_type=data.get('wisdom_type', 'lesson'),
        content=data.get('content'),
        category=data.get('category'),
    )
    db.session.add(entry)
    db.session.commit()
    return jsonify({'wisdom': entry.to_dict()}), 201

from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required
from app.services.vector_store import search_memories

search_bp = Blueprint('search', __name__)

@search_bp.route('', methods=['POST'])
@jwt_required()
def search():
    data = request.get_json()
    profile_id = data.get('profile_id')
    query = data.get('query', '')
    limit = data.get('limit', 10)
    
    if not query or not profile_id:
        return jsonify({'error': 'Missing query or profile_id'}), 400
    
    results = search_memories(profile_id, query, limit=limit)
    return jsonify({'results': results}), 200

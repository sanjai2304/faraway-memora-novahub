from flask import Blueprint, request, jsonify
# pyrefly: ignore [missing-import]
from flask_jwt_extended import jwt_required, get_jwt_identity
from app import db
from app.models.memory import ChatSession, ChatMessage, Memory
from app.models.legacy_profile import LegacyProfile
from app.services.rag_service import query_agent

agent_bp = Blueprint('agent', __name__)

@agent_bp.route('/chat', methods=['POST'])
@jwt_required()
def chat():
    user_id = get_jwt_identity()
    data = request.get_json()
    
    profile_id = data.get('profile_id')
    message = data.get('message', '').strip()
    session_id = data.get('session_id')
    
    if not message or not profile_id:
        return jsonify({'error': 'Missing message or profile_id'}), 400
    
    profile = LegacyProfile.query.get_or_404(profile_id)
    
    # Get or create session
    if session_id:
        session = ChatSession.query.get(session_id)
    else:
        session = ChatSession(profile_id=profile_id, user_id=user_id)
        db.session.add(session)
        db.session.commit()
    
    # Save user message
    user_msg = ChatMessage(
        session_id=session.id,
        role='user',
        content=message
    )
    db.session.add(user_msg)
    
    # Query the RAG agent
    result = query_agent(profile_id, message, profile.agent_name or profile.full_name)
    
    # Save agent response
    agent_msg = ChatMessage(
        session_id=session.id,
        role='agent',
        content=result['answer'],
        source_memories=result.get('source_memories', [])
    )
    db.session.add(agent_msg)
    db.session.commit()
    
    # Fetch source memory details
    source_details = []
    for mem_id in result.get('source_memories', []):
        mem = Memory.query.get(mem_id)
        if mem:
            source_details.append({
                'id': mem.id,
                'title': mem.title,
                'file_type': mem.file_type,
                'category': mem.category,
                'snippet': (mem.content or mem.transcript or '')[:200]
            })
    
    return jsonify({
        'session_id': session.id,
        'answer': result['answer'],
        'source_memories': source_details,
        'confidence': result.get('confidence', 'high')
    }), 200

@agent_bp.route('/sessions/<profile_id>', methods=['GET'])
@jwt_required()
def get_sessions(profile_id):
    user_id = get_jwt_identity()
    sessions = ChatSession.query.filter_by(
        profile_id=profile_id, user_id=user_id
    ).order_by(ChatSession.started_at.desc()).limit(10).all()
    
    result = []
    for s in sessions:
        msgs = ChatMessage.query.filter_by(session_id=s.id).order_by(ChatMessage.created_at).all()
        result.append({**s.to_dict(), 'messages': [m.to_dict() for m in msgs]})
    
    return jsonify({'sessions': result}), 200
